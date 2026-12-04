import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('design-system.css enforces global horizontal overflow prevention and responsive shell rules', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('html {'));
  assert.ok(css.includes('overflow-x: hidden;'));
  assert.ok(css.includes('body {'));
  assert.ok(css.includes('max-width: 100%;'));

  // Shell lateral padding and container widths across breakpoints
  assert.ok(css.includes('.shell {'));
  assert.ok(css.includes('width: min(var(--shell-max-width, 1360px), calc(100% - 80px));'));
  assert.ok(css.includes('@media (max-width: 900px)'));
  assert.ok(css.includes('width: calc(100% - 48px);'));
  assert.ok(css.includes('@media (max-width: 680px)'));
  assert.ok(css.includes('width: calc(100% - 32px);'));
  assert.ok(css.includes('@media (max-width: 480px)'));
  assert.ok(css.includes('width: calc(100% - 24px);'));
});

test('design-system.css enforces accessible minimum touch targets for primary interactive buttons', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.btn-primary {'));
  assert.ok(css.includes('min-height: 44px;'));
  assert.ok(css.includes('.btn-cyan {'));
  assert.ok(css.includes('select.input {'));
  assert.ok(css.includes('min-height: 44px;'));
});

test('dashboard.css preserves shell widths and touch targets on mobile drawer navigation', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-mobile-nav-toggle {'));
  assert.ok(css.includes('min-height:44px'));
  assert.ok(css.includes('.portal-header .shell, .portal-main.shell { width:calc(100% - 32px);'));
  assert.ok(css.includes('.portal-header .shell, .portal-main.shell { width:calc(100% - 24px);'));
});
