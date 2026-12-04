import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('design-system.css applies BeUI motion tokens to base .card component', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.card {'));
  assert.ok(css.includes('transition: transform var(--duration-base'));
  assert.ok(css.includes('.card:is(a, button, [tabindex="0"], .interactive):hover'));
  assert.ok(css.includes('transform: translateY(-2px);'));
});

test('dashboard.css enhances .portal-podium-card with staggered entrance and smooth lift', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-podium-card'));
  assert.ok(css.includes('animation:cj-motion-slide-up'));
  assert.ok(css.includes('animation-delay:60ms'));
  assert.ok(css.includes('animation-delay:120ms'));
  assert.ok(css.includes('animation-delay:180ms'));
  assert.ok(css.includes('transform:translateY(-4px)'));
});
