import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {CJ7_TEAMS} from '../modules/pickem-core.mjs';

const config = JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
test('clean URLs resolve every individual CJ7 team to the Times App Router page', () => {
  for (const team of CJ7_TEAMS) {
    const rewrite = config.rewrites.find(rule => new RegExp(`^${rule.source}$`).test(`/times/${team.id}`));
    assert.ok(rewrite,`Missing route for ${team.id}`);
    assert.ok(!config.cleanUrls || !rewrite.destination.endsWith('.html'),`cleanUrls removes ${rewrite.destination} before rewrites run`);
    assert.ok(existsSync(new URL(`../src/app${rewrite.destination}/page.tsx`,import.meta.url)));
  }
});

test('every shared frontend rewrite targets an existing App Router page', () => {
  for (const rewrite of config.rewrites.filter(rule => !rule.source.startsWith('/api/'))) {
    assert.ok(!rewrite.destination.endsWith('.html'),rewrite.destination);
    assert.ok(existsSync(new URL(`../src/app${rewrite.destination}/page.tsx`,import.meta.url)),rewrite.destination);
  }
});
