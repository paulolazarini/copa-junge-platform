import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CJ7_TEAMS} from '../modules/pickem-core.mjs';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url),'utf8');
test('all six team pages use the common CJ7 palette without historical or matchup branding', () => {
  assert.equal(CJ7_TEAMS.length,6);
  const html=read('times/index.html');
  assert.match(html,/href="\/styles\/cj7-team-theme.css"/);
  assert.match(html,/href="\/styles\/cj7-team-page-theme.css"/);
  const code=read('modules/cj7-team-page.js');
  const renderTeam=code.slice(code.indexOf('function renderTeam('),code.indexOf('function renderMatchup('));
  assert.match(renderTeam,/root.dataset.cj7Team = team.id/);
  assert.equal(code.match(/root.dataset.cj7Team =/g).length,1);
  assert.match(renderTeam,/cj7-team-hero-logo/);
  assert.match(renderTeam,/cj7-team-title/);
});
test('route ornaments preserve photos and transparent statistic interiors', () => {
  const css=read('styles/cj7-team-page-theme.css');
  const shared=read('styles/cj7-team-theme.css');
  assert.match(shared,/object-fit:contain/);
  assert.match(shared,/border:1px solid var\(--cj7-team-color,var\(--border-light\)\)/);
  assert.match(css,/background: transparent/);
  assert.match(css,/--cj7-team-heading-color/);
  assert.doesNotMatch(css,/overflow:\s*hidden|opacity:|filter:|box-shadow:/);
  assert.match(read('modules/cj7-team-page.js'),/sizes="80px"/);
});
