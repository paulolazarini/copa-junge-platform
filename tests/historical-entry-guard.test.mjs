import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import { CJ7_PINNED_ROUTES, CJ7_PINNED_SLUGS, cj7PinnedRoute } from '../modules/cj7-pinned-routes.mjs';

const root = new URL('..', import.meta.url).pathname;
const boundaryPath = join(root, 'src/components/portal/HistoricalEntryBoundary.tsx');
const boundarySource = readFileSync(boundaryPath, 'utf8');
const scriptMatch = boundarySource.match(/export const historicalEntryHeadScript = `([\s\S]*?)`;/);
assert.ok(scriptMatch, 'head classifier source not found');
const headScript = vm.runInNewContext(`\`${scriptMatch[1]}\``, {CJ7_PINNED_ROUTES});

function executeHeadScript(href) {
  const documentElement = {dataset: {}};
  const url = new URL(href);
  const listeners = new Map();
  const replacements = [];
  const location = {
    href: url.href,
    pathname: url.pathname,
    replace: value => replacements.push(value),
  };
  vm.runInNewContext(headScript, {
    URL,
    location,
    document: {documentElement},
    addEventListener: (type, listener) => listeners.set(type, listener),
  });
  return {documentElement, listeners, replacements};
}

test('parser classifier protects all three current routes for CJ1 through CJ6', () => {
  for (const pathname of ['/', '/classificacao', '/partidas']) {
    for (let edition = 1; edition <= 6; edition += 1) {
      const state = executeHeadScript(`https://example.com${pathname}?tab=matches&ed=cj7&season=COPA_JUNGE_${edition}&utm_source=h1#round`);
      assert.equal(state.documentElement.dataset.historicalEntry, `cj${edition}`);
      assert.ok(state.listeners.has('load'));
      state.listeners.get('load')();
      const destination = new URL(state.replacements[0], 'https://example.com');
      assert.equal(destination.pathname, '/historico');
      assert.equal(destination.searchParams.get('ed'), `cj${edition}`);
      assert.equal(destination.searchParams.get('season'), `COPA_JUNGE_${edition}`);
      assert.equal(destination.searchParams.get('tab'), null);
      assert.equal(destination.searchParams.get('utm_source'), 'h1');
      assert.equal(destination.hash, '#round');
    }
  }
});

test('classifier is inert for CJ7, malformed seasons and routes outside the boundary', () => {
  for (const href of [
    'https://example.com/',
    'https://example.com/?season=',
    'https://example.com/?season=copa_junge_6',
    'https://example.com/?season=COPA_JUNGE_0',
    'https://example.com/?season=COPA_JUNGE_7',
    'https://example.com/?season=COPA_JUNGE_8',
    'https://example.com/?season=SEASON_2',
    'https://example.com/historico?season=COPA_JUNGE_6',
    'https://example.com/draft?season=COPA_JUNGE_6',
  ]) {
    const state = executeHeadScript(href);
    assert.equal(state.documentElement.dataset.historicalEntry, undefined, href);
    assert.equal(state.listeners.size, 0, href);
    assert.deepEqual(state.replacements, [], href);
  }
});

test('CJ7 aliases canonicalize before historical classification and preserve query/hash', () => {
  for (const slug of CJ7_PINNED_SLUGS) {
    for (const season of ['COPA_JUNGE_5', 'COPA_JUNGE_6']) {
      const href = `https://example.com/?tab=${slug}&season=${season}&ref=qa#round`;
      const state = executeHeadScript(href);
      assert.equal(state.documentElement.dataset.historicalEntry, undefined, slug);
      assert.equal(state.listeners.size, 0, slug);
      assert.equal(state.replacements[0], cj7PinnedRoute(slug, new URL(href).searchParams, '#round'), slug);
    }
  }
});

test('guard is hidden by default and the boundary reaches exactly the three intended routes', () => {
  assert.match(boundarySource, /\[data-historical-status\]\{display:none!important\}/);
  assert.match(boundarySource, /html\[data-historical-entry\] \[data-historical-status\]\{display:grid!important\}/);
  assert.match(boundarySource, /grid grid-cols-1 gap-3 sm:grid-cols-2/);
  assert.match(boundarySource, /cj-btn-primary min-h-12 w-full text-center/);
  assert.doesNotMatch(headScript, /\.sheet|\.disabled=/);

  const layout = readFileSync(join(root, 'src/app/layout.tsx'), 'utf8');
  assert.doesNotMatch(layout, /next\/script|beforeInteractive|suppressHydrationWarning/);
  assert.ok(layout.indexOf('historical-entry-guard') < layout.indexOf('dangerouslySetInnerHTML'));
  assert.match(boundarySource, /className="shell /);

  const pageFiles = [];
  const walk = directory => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name === 'page.tsx') pageFiles.push(file);
    }
  };
  walk(join(root, 'src/app'));
  const guarded = pageFiles
    .filter(file => readFileSync(file, 'utf8').includes('<HistoricalEntryBoundary>'))
    .map(file => file.slice(join(root, 'src/app').length).replace(/\/page\.tsx$/, '') || '/');
  assert.deepEqual(guarded.sort(), ['/', '/classificacao', '/partidas']);
});
