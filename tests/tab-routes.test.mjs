import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CJ7_PINNED_SLUGS, cj7PinnedRoute } from '../modules/cj7-pinned-routes.mjs';
import { legacyDraftShareRoute, tabRoute } from '../src/lib/tab-routes.ts';

test('community entra nas Tendências internas do Draft, fixa CJ7 e preserva query/hash', () => {
  const query = new URLSearchParams('tab=community&season=SEASON_2&ref=qa');
  assert.equal(
    tabRoute('community', query, '#tendencias'),
    '/draft?view=community&season=COPA_JUNGE_7&ref=qa#tendencias',
  );
});

test('todos os aliases CJ7 compartilham a resolução canônica e ignoram seasons históricas', () => {
  assert.deepEqual(CJ7_PINNED_SLUGS, ['community', 'draft', 'pickem', 'cj7', 'times']);
  for (const slug of CJ7_PINNED_SLUGS) {
    for (const season of ['COPA_JUNGE_5', 'COPA_JUNGE_6']) {
      const query = new URLSearchParams(`tab=${slug}&season=${season}&ref=qa`);
      assert.equal(tabRoute(slug, query, '#round'), cj7PinnedRoute(slug, query, '#round'));
      const target = new URL(tabRoute(slug, query, '#round'), 'https://example.com');
      assert.equal(target.searchParams.get('season'), 'COPA_JUNGE_7', slug);
      assert.equal(target.searchParams.get('tab'), null, slug);
      assert.equal(target.searchParams.get('ref'), 'qa', slug);
      assert.equal(target.hash, '#round', slug);
    }
  }
});

test('resultado legado na raiz entra no Draft CJ7 e preserva query/hash', () => {
  assert.equal(
    legacyDraftShareRoute(new URLSearchParams('s=compact&ref=qa&season=SEASON_2'), '#result'),
    '/draft?s=compact&ref=qa&season=COPA_JUNGE_7#result',
  );
  assert.equal(
    legacyDraftShareRoute(new URLSearchParams('ref=qa'), '#s=legacy-token'),
    '/draft?ref=qa&season=COPA_JUNGE_7#s=legacy-token',
  );
  assert.equal(legacyDraftShareRoute(new URLSearchParams('ref=qa'), '#ranking'), null);
});

test('ports legado e Next pinam as quatro rotas de produto na CJ7', () => {
  const paths = source => {
    const body = /const CJ7_PATHS = \[([\s\S]*?)\];/.exec(source)?.[1] || '';
    return [...body.matchAll(/'([^']+)'/g)].map(match => match[1]);
  };
  const legacy = paths(readFileSync(new URL('../modules/portal-header.js', import.meta.url), 'utf8'));
  const next = paths(readFileSync(new URL('../src/components/portal/portal-data.ts', import.meta.url), 'utf8'));
  assert.deepEqual(next, legacy);
  for (const pathname of ['/draft', '/fantasy', '/pickem', '/times']) assert.ok(next.includes(pathname), pathname);
});
