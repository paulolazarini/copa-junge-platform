import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const [page, auth, styles] = await Promise.all([
  readFile(new URL('../player/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../modules/player-auth.js', import.meta.url), 'utf8'),
  readFile(new URL('../styles/player-directory.css', import.meta.url), 'utf8'),
]);

test('player directory uses the shared auth modal and connected auth client', () => {
  assert.match(page, /id="auth-nav-btn" type="button">Entrar<\/button>/);
  assert.doesNotMatch(page, /id="auth-nav-btn"[^>]*onclick=/);
  assert.match(page, /src="\/modules\/player-auth\.js"/);
  assert.match(auth, /import '\.\/auth-modal\.js'/);
  assert.match(auth, /loadFantasyClient\(\)/);
  assert.match(auth, /authClient\.login\(email, password\)/);
  assert.match(auth, /authClient\.signup\(email, password, redirectUrl, signupMetadata\)/);
  assert.match(auth, /return \{authenticated: true\}/);
  assert.match(auth, /window\.openAuthModal\?\.\('login'\)/);
  assert.match(auth, /window\.addEventListener\('popstate'/);
  assert.match(auth, /window\.history\.pushState/);
  assert.match(auth, /window\.history\.back\(\)/);
  assert.match(styles, /@media \(max-width: 360px\)[\s\S]*?\.portal-season-control[\s\S]*?\.portal-status/);
});
