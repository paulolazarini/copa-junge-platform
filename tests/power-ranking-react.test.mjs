// Power Ranking React: tiers, PR e filtros iguais ao script inline legado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as m from '../src/lib/ranking/power.mjs';

const canonicalScout = JSON.parse(readFileSync(new URL('../scout-cj7.json', import.meta.url)));
const canonicalConsolidated = JSON.parse(readFileSync(new URL('../scripts/all-seasons-consolidated.json', import.meta.url)));

test('tiers e PR', () => {
  assert.deepEqual([1.25, 1.15, 1.02, 0.9, 0.89].map(v => m.getTier(v).name), ['S+', 'S', 'A', 'B', 'C']);
  const [p] = m.playersFromScout({participants: [{id: '1', name: 'a', statsCJ: {rating: 1.1}}]});
  assert.equal(p.pr, 1.122); assert.equal(p.tier.name, 'A'); assert.equal(p.adr, 75);
  const ps = [{name: 'b', pr: 1, tier: {name: 'B'}, role: 'player', pote: 2}, {name: 'a', pr: 2, tier: {name: 'S+'}, role: 'captain', pote: 1}];
  assert.deepEqual(m.sortPlayers(ps, 'pr', 'desc').map(p => p.name), ['a', 'b']);
  assert.deepEqual(m.filterPlayers(ps, {pot: 'captain'}).map(p => p.name), ['a']);
  assert.deepEqual(m.filterPlayers(ps, {pot: '2', search: 'B'}).map(p => p.name), ['b']);
  assert.equal(m.sparkBars([{rating: 1.3}, {rating: 0.65}])[1].height, 12);
});

test('proveniência só homologa as duas fontes canônicas auditadas', () => {
  assert.equal(m.classifyRankingSource({ scoutOk: true, scout: canonicalScout, consolidatedOk: true, consolidated: canonicalConsolidated }), 'canonical');
  assert.equal(m.classifyRankingSource({ scoutOk: true, scout: canonicalScout, consolidatedOk: false }), 'cj7-partial');
  assert.equal(m.classifyRankingSource({ hub: { source: 'network' } }), 'auxiliary');
  assert.equal(m.classifyRankingSource({ hub: { source: 'cache', cachedSource: 'network' } }), 'auxiliary');
  assert.equal(m.classifyRankingSource({ hub: { source: 'mock_fallback' } }), 'sample');
  assert.equal(m.classifyRankingSource({ scoutOk: true, scout: { participants: Array(30).fill({ name: 'rhandreco' }) }, hub: { source: 'unknown' } }), 'unverified');
});

test('fonte canônica preserva 30 atletas e a ordem por simulatorPR', () => {
  const players = m.playersFromScout(canonicalScout, canonicalConsolidated);
  const expected = canonicalScout.participants.toSorted((a, b) => b.simulatorPR - a.simulatorPR).map((p) => p.name);
  assert.equal(players.length, 30);
  assert.equal(m.sortPlayers(players, 'pr', 'desc')[0].name, 'rhandreco');
  assert.deepEqual(m.sortPlayers(players, 'pr', 'desc').map((p) => p.name), expected);
});
