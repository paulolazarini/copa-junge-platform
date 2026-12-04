import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../dashboard.js', import.meta.url), 'utf8');
const start = source.indexOf("document.querySelectorAll('.portal-header ");
const end = source.indexOf("document.addEventListener('error'", start);
assert.ok(start >= 0 && end > start, 'dashboard navigation binding is present');

function navigation({tab = 'times', season = 'COPA_JUNGE_7', current = 'SEASON_2'} = {}) {
  const handlers = new Map();
  const button = {tagName:'BUTTON', dataset:{portalTab:'times'}, addEventListener:(type, fn) => handlers.set('button', fn)};
  // Browser HTMLAnchorElement.href resolves relative href attributes to absolute URLs.
  const anchor = {tagName:'A', href:new URL(`/?tab=${tab}&season=${season}`, 'https://copajunge.games').href,
    dataset:{portalTab:tab}, addEventListener:(type, fn) => handlers.set('anchor', fn)};
  const calls = [];
  const seasonSelect = {value:current, dispatchEvent:event => calls.push(['season', seasonSelect.value, event.type, event.bubbles])};
  const context = {
    document:{querySelectorAll:selector => [button, anchor].filter(node =>
      (!selector.includes('a[') || node.tagName === 'A') && (!selector.includes('[href]') || node.href !== undefined))},
    URL, Event, seasons:[{key:'SEASON_2'}, {key:'COPA_JUNGE_7'}], seasonKey:current,
    normalizePortalTab:tab => tab,
    $:id => {assert.equal(id, 'portal-season'); return seasonSelect;},
    activateTab:tab => calls.push(['tab', tab]), window:{showView:view => calls.push(['view', view])},
  };
  vm.runInNewContext(source.slice(start, end), context);
  return {handlers, calls, click(overrides = {}) {
    const event = {button:0, preventDefault:() => calls.push(['preventDefault']), ...overrides};
    handlers.get('anchor')(event);
  }};
}

test('Times disclosure without href is left to the shared menu handler', () => {
  const {handlers} = navigation();
  assert.equal(handlers.has('button'), false);
  assert.equal(handlers.has('anchor'), true);
});

test('dashboard anchors select the requested season and activate the tab', () => {
  const nav = navigation();
  nav.click();
  assert.deepEqual(nav.calls, [['preventDefault'], ['season', 'COPA_JUNGE_7', 'change', true], ['tab', 'times']]);
});

test('same or unknown seasons do not dispatch a season change', () => {
  for (const season of ['COPA_JUNGE_7', 'unknown']) {
    const nav = navigation({season, current:'COPA_JUNGE_7'});
    nav.click();
    assert.deepEqual(nav.calls, [['preventDefault'], ['tab', 'times']]);
  }
});

test('draft and community anchors preserve their existing view behavior', () => {
  for (const [tab, view] of [['draft', 'draft'], ['community', 'stats']]) {
    const nav = navigation({tab, current:'COPA_JUNGE_7'});
    nav.click();
    assert.deepEqual(nav.calls, [['preventDefault'], ['view', view]]);
  }
});

test('modified clicks retain native browser navigation', () => {
  for (const overrides of [{button:1}, {metaKey:true}, {ctrlKey:true}, {shiftKey:true}, {altKey:true}]) {
    const nav = navigation();
    nav.click(overrides);
    assert.deepEqual(nav.calls, []);
  }
});
