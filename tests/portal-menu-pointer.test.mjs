import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function menuEvents() {
  const source = readFileSync(new URL('../modules/portal-header.js', import.meta.url), 'utf8');
  const handlers = new Map();
  const states = [];
  const trigger = {getAttribute:() => 'menu-panel', addEventListener(){}};
  const panel = {contains:() => false, addEventListener(){}};
  const menu = {
    dataset:{}, classList:{contains:name => name === 'portal-nav-menu'},
    querySelector:() => trigger, contains:() => false,
    addEventListener:(name, handler) => handlers.set(name, handler),
  };
  const context = {
    portalMenuEventsBound:false,
    document:{querySelectorAll:() => [menu], getElementById:() => panel, addEventListener(){}, activeElement:null},
    window:{addEventListener(){}},
    setMenuOpen:(_, open) => states.push(open),
  };
  vm.runInNewContext(`${source.slice(source.indexOf('function initializeMenus()'), source.indexOf('export function markPortalTab'))}\ninitializeMenus();`, context);
  return {handlers, states};
}

test('touch pointerleave before click leaves the dropdown available for link activation', () => {
  const {handlers, states} = menuEvents();
  handlers.get('pointerleave')({pointerType:'touch', relatedTarget:null});
  assert.deepEqual(states, []);
});

test('mouse and pen hover continue to open and close the dropdown', () => {
  for (const pointerType of ['mouse', 'pen']) {
    const {handlers, states} = menuEvents();
    handlers.get('pointerenter')({pointerType});
    handlers.get('pointerleave')({pointerType, relatedTarget:null});
    assert.deepEqual(states, [true, false]);
  }
});
