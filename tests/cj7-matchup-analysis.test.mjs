import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchupAnalysis } from '../modules/cj7-matchup-analysis.mjs';
import { normalizeNickname } from '../modules/cj7-team-analysis.mjs';
import { CJ7_TEAMS, CJ7_GROUP_MATCHES } from '../modules/pickem-core.mjs';

const fantasy = JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json', import.meta.url)));
const scout = JSON.parse(readFileSync(new URL('../scout-cj7.json', import.meta.url)));
const byName = new Map(scout.participants.map(player => [normalizeNickname(player.name), player]));

const getRoster = teamName => fantasy.players
  .filter(player => player.real_team === teamName)
  .sort((a, b) => a.pot - b.pot)
  .map(player => {
    const raw = byName.get(normalizeNickname(player.nickname));
    const period = raw?.statsByTimeframe?.['1y'];
    return { ...player, scout: raw && { ...raw, ...period, matchProvenance: raw.provenanceByTimeframe?.['1y'] || raw.matchProvenance } };
  });

test('matchup analysis computes veto recommendations, composition analysis and advice for LBasqueira vs iAgoLas', () => {
  const teamBasq = CJ7_TEAMS.find(t => t.id === 'lbasqueira');
  const teamIago = CJ7_TEAMS.find(t => t.id === 'iagolas');
  const rosterBasq = getRoster(teamBasq.name);
  const rosterIago = getRoster(teamIago.name);

  assert.equal(rosterBasq.length, 5);
  assert.equal(rosterIago.length, 5);

  const matchup = matchupAnalysis(teamBasq, rosterBasq, teamIago, rosterIago);

  // Veto recommendations
  assert.ok(matchup.vetoA.ban, 'Team A ban recommendation should exist');
  assert.ok(matchup.vetoA.pick, 'Team A pick recommendation should exist');
  assert.ok(matchup.vetoB.ban, 'Team B ban recommendation should exist');
  assert.ok(matchup.vetoB.pick, 'Team B pick recommendation should exist');

  // Verify LBasqueira picks Ancient (strongest edge) and bans Inferno (iAgoLas strong, Basq weak)
  assert.equal(matchup.vetoA.pick.name, 'Ancient');
  assert.equal(matchup.vetoA.ban.name, 'Inferno');

  // Verify iAgoLas bans Ancient (Basq strongest, iAgoLas weak)
  assert.equal(matchup.vetoB.ban.name, 'Ancient');

  // Maps comparison has all 7 maps
  assert.equal(matchup.maps.length, 7);

  // Tactical advice exists
  assert.ok(matchup.adviceA.length >= 2);
  assert.ok(matchup.adviceB.length >= 2);
});

test('evaluates all 15 official CJ7 group matches seamlessly', () => {
  const teamsById = new Map(CJ7_TEAMS.map(t => [t.id, t]));

  for (const match of CJ7_GROUP_MATCHES) {
    const homeTeam = teamsById.get(match.home);
    const awayTeam = teamsById.get(match.away);
    const rosterHome = getRoster(homeTeam.name);
    const rosterAway = getRoster(awayTeam.name);

    assert.equal(rosterHome.length, 5, `Home team roster ${homeTeam.name} must have 5 players`);
    assert.equal(rosterAway.length, 5, `Away team roster ${awayTeam.name} must have 5 players`);

    const result = matchupAnalysis(homeTeam, rosterHome, awayTeam, rosterAway);
    assert.equal(result.maps.length, 7);
    assert.ok(result.vetoA.ban);
    assert.ok(result.vetoA.pick);
    assert.ok(result.vetoB.ban);
    assert.ok(result.vetoB.pick);
    assert.ok(result.adviceA.length > 0);
    assert.ok(result.adviceB.length > 0);
  }
});
