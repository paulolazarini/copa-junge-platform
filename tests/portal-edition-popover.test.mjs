import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function harness(edition = true) {
  const source = readFileSync(new URL('../modules/portal-header.js', import.meta.url), 'utf8');
  const events = [];
  let mobile = true, shown = false;
  const attrs = new Map([['popover','manual']]);
  const panel = {
    id:'editions', offsetWidth:220, hidden:true,
    style:{removeProperty:key => events.push(`remove:${key}`)},
    hasAttribute:key => attrs.has(key),
    setAttribute:(key,value) => { attrs.set(key,value); events.push(`set:${key}`); },
    removeAttribute:key => { attrs.delete(key); events.push(`remove:${key}`); },
    matches:() => shown,
    showPopover:() => { shown = true; events.push('show'); },
    hidePopover:() => { shown = false; events.push('hide'); },
  };
  const trigger = {getAttribute:() => 'editions',setAttribute(){},getBoundingClientRect:() => ({left:40,bottom:130})};
  const menu = {querySelector:() => trigger,classList:{contains:name => name === 'portal-nav-menu' || (edition && name === 'portal-edition-menu'),toggle(){}}};
  const context = {document:{getElementById:() => panel},window:{dispatchEvent(){},matchMedia:() => ({matches:mobile}),innerWidth:1280},CustomEvent:class {}};
  vm.runInNewContext(source.slice(source.indexOf('function setMenuOpen('),source.indexOf('function setMobileNavigationOpen(')),context);
  return {panel,attrs,events,open:value => context.setMenuOpen(menu,value),resize:value => {mobile=value;}};
}

test('edition panel opens inline at mobile width and reuses desktop popover after resize', () => {
  const h = harness();
  h.open(true);
  assert.equal(h.attrs.has('popover'),false);
  assert.equal(h.panel.hidden,false);
  assert.equal(h.panel.style.left,undefined);
  h.resize(false); h.open(true);
  assert.equal(h.attrs.get('popover'),'manual');
  assert.equal(h.panel.style.left,'40px');
  assert.ok(h.events.includes('show'));
  h.events.length=0;
  h.resize(true); h.open(true);
  assert.ok(h.events.indexOf('hide') < h.events.indexOf('remove:popover'));
  h.open(false);
  assert.equal(h.panel.hidden,true);
});

test('other navigation menus retain their original popover behavior on mobile', () => {
  const h = harness(false);
  h.open(true);
  assert.equal(h.attrs.get('popover'),'manual');
  assert.equal(h.panel.style.left,'40px');
  assert.ok(h.events.includes('show'));
  assert.ok(!h.events.includes('remove:popover'));
});
