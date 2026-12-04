import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('design-system.css defines BeUI motion tokens in :root', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('--ease-out-cubic: cubic-bezier(0.215, 0.61, 0.355, 1);'));
  assert.ok(css.includes('--ease-in-out-cubic: cubic-bezier(0.645, 0.045, 0.355, 1);'));
  assert.ok(css.includes('--ease-spring: cubic-bezier(0.175, 0.885, 0.32, 1.1);'));
  assert.ok(css.includes('--duration-fast: 120ms;'));
  assert.ok(css.includes('--duration-base: 180ms;'));
});

test('design-system.css defines core motion utility classes', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.motion-fade-in'));
  assert.ok(css.includes('.motion-slide-up'));
  assert.ok(css.includes('.motion-scale-in'));
  assert.ok(css.includes('.motion-interactive'));
  assert.ok(css.includes('.cj-skeleton'));
});

test('design-system.css enforces prefers-reduced-motion compliance', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('animation-duration: 0.01ms !important'));
  assert.ok(css.includes('transition-duration: 0.01ms !important'));
});
