import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';

const data = readFileSync('src/components/site/footer-data.ts', 'utf8');
const footer = readFileSync('src/components/site/SiteFooter.tsx', 'utf8');

test('footer links only point to existing app routes', () => {
  const hrefs = [...data.matchAll(/href: "([^"]+)"/g)].map(m => m[1]);
  assert.ok(hrefs.length >= 14);
  for (const href of hrefs) {
    const dir = href === '/' ? 'src/app' : `src/app${href.split(/[?#]/)[0]}`;
    assert.ok(existsSync(`${dir}/page.tsx`), `rota inexistente: ${href}`);
  }
});

test('footer icons exist in versioned assets/icons8', () => {
  for (const [, name] of data.matchAll(/icon: "([^"]+)"/g)) assert.ok(existsSync(`assets/icons8/${name}.png`), name);
});

test('no placeholder or invented data is published', () => {
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const src of [data, footer].map(strip)) {
    assert.doesNotMatch(src, /PLACEHOLDER|instagram|discord|twitter|twitch|CNPJ|mailto:|\/termos|\/privacidade/i);
    assert.doesNotMatch(src, /https?:\/\//);
  }
});

test('sponsors keep legacy alt texts, files and visibility rule', async () => {
  const legacy = readFileSync('modules/cj7-sponsors.mjs', 'utf8');
  for (const s of ['clans-branco.png', 'flabicar-verde.png', 'alt="ClansBR"', 'alt="Flabicar Veículos"']) assert.ok(legacy.includes(s));
  assert.match(data, /alt: "ClansBR"/);
  assert.match(data, /alt: "Flabicar Veículos"/);
  assert.match(data, /season\?\.key === "COPA_JUNGE_7" && season\?\.type === "tournament"/);
  assert.doesNotMatch(data, /url: "/, 'sem URL oficial no repo: logo sem link');
});

test('login CTA uses the shared auth modal bridge', () => {
  assert.match(footer, /requestLogin\(/);
  assert.match(footer, /from "@\/components\/portal\/AuthModalBridge"/);
});
