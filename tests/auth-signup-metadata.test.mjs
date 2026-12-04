import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const [modal, home, fantasy, account] = await Promise.all([
  readFile(new URL('../modules/auth-modal.js', import.meta.url), 'utf8'),
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../services/fantasy.js', import.meta.url), 'utf8'),
  readFile(new URL('../modules/account.js', import.meta.url), 'utf8'),
]);

test('signup modal requires a Copa Junge username only in signup mode', () => {
  assert.match(modal, /name="username"[^>]*required/);
  assert.match(modal, /if \(usernameInput\) usernameInput\.required = !isLogin/);
  assert.match(modal, /createAuthSignupMetadata\(values\.get\('username'\), values\.get\('steam_username'\), values\.get\('steam_profile_url'\)\)/);
  assert.match(modal, /signupMetadata\}\)/);
});

test('Auth signup payload stores the handle in user metadata and leaves Steam optional', () => {
  assert.match(home, /reqBody\.data = \{\s*username,/);
  assert.match(home, /signupMetadata\.steam_username/);
  assert.match(home, /signupMetadata\.steam_profile_url/);
  assert.match(fantasy, /data:\{\s*username,/);
  assert.match(fantasy, /signupMetadata\.steam_username/);
  assert.match(fantasy, /signupMetadata\.steam_profile_url/);
});

test('email-confirmation recovery restores Auth metadata and profile completion persists the same handle', () => {
  const recoveryStart = home.indexOf('async function handleAuthHash()');
  const recoveryEnd = home.indexOf('function checkStoredAuth()', recoveryStart);
  assert.ok(recoveryStart >= 0 && recoveryEnd > recoveryStart, 'Auth hash recovery handler exists');
  const recovery = home.slice(recoveryStart, recoveryEnd);
  assert.match(recovery, /fetch\(`\$\{url\}\/auth\/v1\/user`/);
  assert.match(recovery, /if \(res\.ok\)[\s\S]*?user = uData/);
  assert.match(recovery, /user_metadata: user\.user_metadata \|\| \{\}/);
  assert.match(account, /const metadata = \{ \.\.\.oldMetadata, username \}/);
  assert.match(account, /authRequest\('\/auth\/v1\/user', \{ method: 'PUT', body: \{ data: metadata \} \}\)/);
});
