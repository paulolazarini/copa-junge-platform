import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('api/polls.js must never trust user_metadata for admin authorization', () => {
  const src = readFileSync(new URL('../api/polls.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /meta\.is_admin/, 'user_metadata.is_admin must not grant admin access');
  assert.doesNotMatch(src, /meta\.role\s*===\s*["']admin["']/, 'user_metadata.role must not grant admin access');
  assert.match(src, /appMeta\.is_admin\s*===\s*true/, 'app_metadata.is_admin should remain supported');
});
