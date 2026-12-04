import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeFaceitStats, applyFaceitStats, FACEIT_TOTALS} from '../services/cj7-faceit-stats.mjs';

const dataset = JSON.parse(readFileSync(new URL('../data/cj7-stats.json', import.meta.url), 'utf8'));
const extended = JSON.parse(readFileSync(new URL('../data/cj7-faceit-stats.json', import.meta.url), 'utf8'));

test('FACEIT extended stats: normalize validates all 5 matches and 10 maps with provenance hashes', () => {
  const norm = normalizeFaceitStats(extended, dataset);
  assert.equal(norm.schemaVersion, 1);
  assert.equal(norm.edition, 'COPA_JUNGE_7');
  assert.equal(norm.sourceKind, 'faceit-scoreboard-extended');
  assert.equal(norm.matches.length, 5);
  
  const totalPlayerMaps = norm.matches.flatMap(m => m.maps.flatMap(mp => mp.players)).length;
  assert.equal(totalPlayerMaps, 98);
});

test('FACEIT extended stats: apply merges official extended metrics idempotently', () => {
  const applied = applyFaceitStats(dataset, extended);
  assert.equal(applied.matches.length, 17);
  const extendedRoomIds = new Set(extended.matches.map(m => m.matchId));
  
  // Verify extended fields are populated where official extended capture exists
  for (const match of applied.matches) {
    if (!extendedRoomIds.has(match.matchId)) {
      assert.equal(match.extendedSource, undefined);
      continue;
    }
    assert.ok(match.extendedSource);
    assert.equal(match.extendedSource.kind, 'faceit-scoreboard-extended');
    assert.ok(match.extendedSource.metadataSha256);
    
    for (const map of match.maps) {
      assert.ok(map.summarySha256);
      assert.ok(map.utilitySha256);
      
      for (const p of map.players) {
        assert.ok(typeof p.headshots === 'number');
        assert.ok(typeof p.firstKills === 'number');
        assert.ok(typeof p.firstDeaths === 'number');
        assert.ok(typeof p.tradeKills === 'number');
        assert.ok(typeof p.deathsTraded === 'number');
        assert.ok(typeof p.clutchWins === 'number');
        assert.ok(typeof p.clutchAttempts === 'number');
        assert.ok(typeof p.shots === 'number');
        assert.ok(typeof p.hits === 'number');
        assert.ok(p.hits <= p.shots);
        assert.ok(p.headshots <= p.kills);
        assert.ok(p.firstKills <= map.rounds);
        assert.ok(p.firstDeaths <= map.rounds);
        assert.ok(p.roundsSurvived <= map.rounds);
      }
    }
  }

  // Idempotence check
  const reapplied = applyFaceitStats(applied, extended);
  assert.deepEqual(reapplied, applied);
});

test('FACEIT extended stats: bounds and fail-closed validation', () => {
  for (const mutate of [
    r => r.schemaVersion = 2,
    r => r.edition = 'SEASON_1',
    r => r.sourceKind = 'invalid-source',
    r => r.matches.push(r.matches[0]),
    r => r.matches[0].source = 'https://wrong.url',
    r => r.matches[0].metadataSha256 = 'bad-hash',
    r => r.matches[0].maps[0].summarySha256 = 'bad-hash',
    r => r.matches[0].maps[0].players[0].kills = 999, // KDA conflict
    r => r.matches[0].maps[0].players[0].headshots = 999, // HS > kills
    r => r.matches[0].maps[0].players[0].firstKills = 999, // firstKills > rounds
    r => r.matches[0].maps[0].players[0].hits = 9999, // hits > shots
    r => r.matches[0].maps[0].players[0].faceitKast = 105, // kast > 100
  ]) {
    const copy = structuredClone(extended);
    mutate(copy);
    assert.throws(() => normalizeFaceitStats(copy, dataset));
  }
});

test('FACEIT extended stats: FACEIT_TOTALS contains all canonical metrics', () => {
  assert.ok(FACEIT_TOTALS.includes('headshots'));
  assert.ok(FACEIT_TOTALS.includes('tradeKills'));
  assert.ok(FACEIT_TOTALS.includes('deathsTraded'));
  assert.ok(FACEIT_TOTALS.includes('clutchWins'));
  assert.ok(FACEIT_TOTALS.includes('clutchAttempts'));
  assert.ok(FACEIT_TOTALS.includes('shots'));
  assert.ok(FACEIT_TOTALS.includes('hits'));
  assert.ok(FACEIT_TOTALS.includes('roundsSurvived'));
  assert.ok(FACEIT_TOTALS.includes('utilityThrown'));
});

test('FACEIT extended stats: modules/cj7-stats.js progressive fetch and sources display are verified', () => {
  const ui = readFileSync(new URL('../modules/cj7-stats.js', import.meta.url), 'utf8');
  assert.match(ui, /applyFaceitStats\(dataset,await extRes\.json\(\)\)/);
  assert.match(ui, /Scoreboard estendido FACEIT/);
  assert.match(ui, /fetch\('\/data\/cj7-faceit-stats\.json'\)/);
});
