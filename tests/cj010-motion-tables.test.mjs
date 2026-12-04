import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('design-system.css applies BeUI motion tokens and scrollbars to .table-container', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.table-container tbody tr {'));
  assert.ok(css.includes('transition: background-color var(--duration-fast) var(--ease-out-cubic);'));
  assert.ok(css.includes('.table-container::-webkit-scrollbar'));
  assert.ok(css.includes('.table-container::-webkit-scrollbar-thumb'));
  assert.ok(css.includes('.table-skeleton-row'));
});

test('dashboard.css enhances .portal-table row transitions with BeUI motion tokens', () => {
  const css = readFileSync('styles/dashboard.css', 'utf8');
  assert.ok(css.includes('.portal-table tbody tr { transition:transform var(--duration-fast) var(--ease-out-cubic)'));
  assert.ok(css.includes('background-color var(--duration-fast) var(--ease-out-cubic)'));
});
