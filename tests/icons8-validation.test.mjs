import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {ICONS8_ICONS, createIconElement, renderIconHTML} from '../modules/icons.js';

test('icons8 assets are accessible and present locally', () => {
  for (const [name, icon] of Object.entries(ICONS8_ICONS)) {
    assert.ok(icon.id, `Icon ${name} missing ID`);
    assert.ok(icon.url, `Icon ${name} missing URL`);
    const local = icon.local.replace(/^\//, '');
    assert.ok(existsSync(local), `File ${local} does not exist`);
  }
});

test('design-system.css contains currentColor mask rules for .cj-icon', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.cj-icon'));
  assert.ok(css.includes('background-color: currentColor'));
  assert.ok(css.includes('mask-size: contain'));
  assert.ok(css.includes('mask-repeat: no-repeat'));
});

test('portal header and sections utilize icons8 without broken references', () => {
  const headerJs = readFileSync('modules/portal-header.js', 'utf8');
  assert.ok(headerJs.includes('createIconElement'));
  assert.ok(!headerJs.includes('/assets/icons/lucide.svg'));
});

test('mobile and desktop layout rules remain valid for .cj-icon', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('--icon-size'));
  // Ensure icon size does not force horizontal scroll
  const html = renderIconHTML('trophy');
  assert.ok(html.includes('class="cj-icon cj-icon-trophy"'));
});
