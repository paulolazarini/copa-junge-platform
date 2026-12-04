import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

test('CJ7 Player Compare: dataset validation and real metrics integrity', () => {
  const filePath = path.join(root, 'public/data/cj7-player-compare.json');
  assert(fs.existsSync(filePath), 'public/data/cj7-player-compare.json must exist');

  const raw = fs.readFileSync(filePath, 'utf-8');
  const data = JSON.parse(raw);

  assert.strictEqual(data.edition, 'CJ7', 'edition must be CJ7');
  assert(data.players && typeof data.players === 'object', 'players must be an object');

  const playerKeys = Object.keys(data.players);
  assert.strictEqual(playerKeys.length, 32, 'must contain exactly 32 athletes');

  for (const key of playerKeys) {
    const player = data.players[key];
    assert.strictEqual(player.name, key, 'player.name must match dictionary key');
    assert(player.team, `${key} must have a valid team`);
    assert(player.pot, `${key} must have a pot defined`);

    // Verify rating and rounds
    assert(typeof player.rating === 'number' && player.rating > 0, `${key} must have positive rating`);
    assert(typeof player.rounds === 'number' && player.rounds > 0, `${key} must have rounds > 0`);
    assert(typeof player.adr === 'number' && player.adr > 0, `${key} must have adr > 0`);
    assert(typeof player.kd === 'number' && player.kd > 0, `${key} must have kd > 0`);
    assert(typeof player.kast === 'number' && player.kast > 0, `${key} must have kast > 0`);

    // Verify real swing metrics
    assert(typeof player.swing === 'number' && !Number.isNaN(player.swing), `${key} swing must be a number`);
    assert(typeof player.killSwing === 'number', `${key} killSwing must be a number`);
    assert(typeof player.damageSwing === 'number', `${key} damageSwing must be a number`);
    assert(typeof player.supportSwing === 'number', `${key} supportSwing must be a number`);
    assert(typeof player.objectiveSwing === 'number', `${key} objectiveSwing must be a number`);

    // Verify real clutches metrics
    assert(typeof player.clutchWins === 'number', `${key} clutchWins must be a number`);
    assert(typeof player.clutchAttempts === 'number', `${key} clutchAttempts must be a number`);
    assert(player.clutchWins <= player.clutchAttempts, `${key} clutchWins cannot exceed clutchAttempts`);
  }

  // Verify H2H matchups
  assert(data.h2h && typeof data.h2h === 'object', 'h2h matchups must be an object');
  const h2hKeys = Object.keys(data.h2h);
  assert(h2hKeys.length > 50, `must have significant number of matchups, got ${h2hKeys.length}`);

  // Test symmetry for each pair A|B
  for (const pairKey of h2hKeys) {
    const [pA, pB] = pairKey.split('|');
    assert(pA && pB, `pairKey ${pairKey} must contain two player names separated by |`);
    const reverseKey = `${pB}|${pA}`;
    const reverse = data.h2h[reverseKey];
    assert(reverse, `reverse matchup ${reverseKey} must exist for ${pairKey}`);
    assert.strictEqual(data.h2h[pairKey].a, reverse.b, `kills symmetry failed for ${pairKey}`);
    assert.strictEqual(data.h2h[pairKey].b, reverse.a, `kills symmetry failed for ${pairKey}`);
  }

  // Verify presets exist
  assert(Array.isArray(data.presets), 'presets must be an array');
  assert(data.presets.length >= 3, 'must have at least 3 presets');
});
