import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const [page,home,hub,share,styles] = await Promise.all([
  readFile(new URL('../fantasy/index.html',import.meta.url),'utf8'),
  readFile(new URL('../index.html',import.meta.url),'utf8'),
  readFile(new URL('../modules/cj7-hub.js',import.meta.url),'utf8'),
  readFile(new URL('../modules/fantasy-share.js',import.meta.url),'utf8'),
  readFile(new URL('../styles/fantasy.css',import.meta.url),'utf8'),
]);

test('Pastola branding keeps the requested primary, subtitle, and edition hierarchy', () => {
  assert.match(page,/<title>Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7/);
  const title = page.indexOf('<h1 class="font-display">Pastola</h1>');
  const subtitle = page.indexOf('<p class="fantasy-brand-subtitle">CINCO AO MESMO TEMPO</p>');
  const edition = page.indexOf('<small class="fantasy-brand-edition">EDIÇÃO CJ7</small>');
  assert.ok(title >= 0 && title < subtitle && subtitle < edition);
  assert.match(styles,/\.fantasy-heading h1\s*\{[^}]*text-transform:none;/);
});

test('compact navigation and lineup exports use Pastola without changing the route', () => {
  assert.match(home,/<a class="portal-menu-item" data-portal-route="\/fantasy" href="\/fantasy">Pastola<\/a>/);
  assert.match(hub,/>Pastola<\/a>/);
  assert.match(share,/Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7/);
  assert.match(share,/pastola-cj7-rodada-/);
});
