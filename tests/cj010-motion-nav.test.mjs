import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('dashboard.css applies smooth motion to portal menu panels', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-menu-panel'));
  assert.ok(css.includes('animation:cj-motion-scale-in'));
  assert.ok(css.includes('transform-origin:top right'));
});

test('dashboard.css applies smooth slide-up to mobile drawer navigation', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-header.is-mobile-nav-open .portal-nav'));
  assert.ok(css.includes('animation:cj-motion-slide-up'));
});

test('dashboard.css enhances menu items and chevrons with smooth transitions', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-menu-item'));
  assert.ok(css.includes('transition:color'));
  assert.ok(css.includes('rotate(-135deg)'));
});
