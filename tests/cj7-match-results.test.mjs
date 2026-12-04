import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import {
  CJ7_GROUP_MATCHES,
  CJ7_PICKEM_DEADLINE,
  CJ7_TEAMS,
} from '../modules/pickem-core.mjs';

const require = createRequire(import.meta.url);
const matchRegistry = require('../modules/cj7-match-results.js');
const standingsCalculator = require('../modules/cj7-standings.js');
const hub = require('../modules/cj7-hub.js');
const statsDataset = JSON.parse(readFileSync(new URL('../data/cj7-stats.json', import.meta.url), 'utf8'));
const r1ThirdEvidence = JSON.parse(readFileSync(new URL('./fixtures/cj7-r1-3-stats-reconciliation.json', import.meta.url), 'utf8'));

const third = matchRegistry.matches.find(match => match.id === 'r1-3');
const scheduledThird = CJ7_GROUP_MATCHES.find(match => match.id === 'r1-3');

test('result registry records reviewed FACEIT series in the scheduled team orientation', () => {
  assert.deepEqual(matchRegistry.matches.map(({ id }) => id), ['r1-1', 'r1-2', 'r1-3', 'r2-1', 'r2-2', 'r2-3', 'r3-1', 'r3-2', 'r3-3', 'r4-1', 'r4-2', 'r4-3', 'r5-1', 'r5-2', 'r5-3', 'semifinal1', 'semifinal2']);
  const sundayFirst = matchRegistry.matches.find(match => match.id === 'r4-1');
  const sundaySecond = matchRegistry.matches.find(match => match.id === 'r4-2');
  assert.equal(sundayFirst.teamA, 'lbasqueira');
  assert.equal(sundayFirst.teamB, 'daftzera');
  assert.deepEqual(sundayFirst.maps.map(({ name, teamAScore, teamBScore }) => [name, teamAScore, teamBScore]), [
    ['Dust II', 13, 11],
    ['Anubis', 13, 7],
  ]);
  assert.equal(sundaySecond.teamA, 'imb4');
  assert.equal(sundaySecond.teamB, 'umone1');
  assert.deepEqual(sundaySecond.maps.map(({ name, teamAScore, teamBScore }) => [name, teamAScore, teamBScore]), [
    ['Anubis', 5, 13],
    ['Mirage', 13, 10],
  ]);
  const mondayThird = matchRegistry.matches.find(match => match.id === 'r4-3');
  assert.equal(mondayThird.teamA, 'iagolas');
  assert.equal(mondayThird.teamB, 'jubalecsttv');
  assert.deepEqual(mondayThird.maps.map(({ name, teamAScore, teamBScore }) => [name, teamAScore, teamBScore]), [
    ['Nuke', 13, 11],
    ['Inferno', 8, 13],
  ]);
  assert.ok(matchRegistry.matches.every(match => match.edition === 'COPA_JUNGE_7'));

  const first = matchRegistry.matches[0];
  assert.equal(first.teamA, 'imb4');
  assert.equal(first.teamB, 'iagolas');
  assert.equal(first.faceitRoomId, '1-53532e21-cdad-42ab-9d65-acabe3c08549');
  assert.deepEqual(first.maps.map(({ name, teamAScore, teamBScore }) => [name, teamAScore, teamBScore]), [
    ['Anubis', 8, 13],
    ['Nuke', 13, 7],
  ]);

  const second = matchRegistry.matches[1];
  assert.equal(second.teamA, 'lbasqueira');
  assert.equal(second.teamB, 'jubalecsttv');
  assert.equal(second.faceitRoomId, '1-60e17d36-0e3a-40d2-af02-0cfee29302d5');
  assert.deepEqual(second.maps.map(({ name, teamAScore, teamBScore }) => [name, teamAScore, teamBScore]), [
    ['Ancient', 10, 13],
    ['Anubis', 10, 13],
  ]);

  assert.equal(third.teamA, 'umone1');
  assert.equal(third.teamB, 'daftzera');
  assert.equal(third.round, 1);
  assert.equal(third.faceitRoomId, '1-7629a8de-427a-45fa-a883-d12cfcd9fd65');
  assert.deepEqual(third.maps.map(({ map, name, teamAScore, teamBScore }) => [map, name, teamAScore, teamBScore]), [
    ['de_cache', 'Cache', 7, 13],
    ['de_anubis', 'Anubis', 16, 13],
  ]);
  assert.equal(matchRegistry.resultForFixture({ id: 'r1-3', home: scheduledThird.home, away: scheduledThird.away }), third);

  const secondRound = matchRegistry.matches[3];
  const scheduledSecondRound = CJ7_GROUP_MATCHES.find(match => match.id === 'r2-1');
  assert.equal(secondRound.teamA, 'jubalecsttv');
  assert.equal(secondRound.teamB, 'daftzera');
  assert.equal(secondRound.round, 2);
  assert.equal(secondRound.faceitRoomId, '1-8f78f554-9ccb-4355-8047-de13dfea8364');
  assert.deepEqual(secondRound.maps.map(({ map, name, teamAScore, teamBScore }) => [map, name, teamAScore, teamBScore]), [
    ['de_cache', 'Cache', 10, 13],
    ['de_anubis', 'Anubis', 6, 13],
  ]);
  assert.equal(matchRegistry.resultForFixture({ id: 'r2-1', home: scheduledSecondRound.home, away: scheduledSecondRound.away }), secondRound);

  const roundTwoMatchTwo = matchRegistry.matches[4];
  const scheduledRoundTwoMatchTwo = CJ7_GROUP_MATCHES.find(match => match.id === 'r2-2');
  assert.deepEqual([roundTwoMatchTwo.teamA, roundTwoMatchTwo.teamB, roundTwoMatchTwo.round], ['iagolas', 'umone1', 2]);
  assert.equal(roundTwoMatchTwo.faceitRoomId, '1-63325c77-038d-4523-9bed-fa8913b6ba0a');
  assert.deepEqual(roundTwoMatchTwo.maps.map(({ map, teamAScore, teamBScore }) => [map, teamAScore, teamBScore]), [
    ['de_anubis', 10, 13],
    ['de_ancient', 13, 7],
  ]);
  assert.equal(matchRegistry.resultForFixture({ id: 'r2-2', home: scheduledRoundTwoMatchTwo.home, away: scheduledRoundTwoMatchTwo.away }), roundTwoMatchTwo);
});

test('fixture lookup requires exact ID and team orientation; incomplete results are not valid', () => {
  const first = matchRegistry.matches[0];
  assert.equal(matchRegistry.isValidResult(first), true);
  assert.equal(matchRegistry.resultForFixture({ id: 'r1-1', home: 'imb4', away: 'iagolas' }), first);
  assert.equal(matchRegistry.resultForFixture({ id: 'r1-1', home: 'iagolas', away: 'imb4' }), null);
  assert.equal(matchRegistry.resultForFixture({ id: 'r1-3', home: 'daftzera', away: 'umone1' }), null);
  assert.equal(matchRegistry.isValidResult({ ...third, maps: third.maps.slice(0, 1) }), false);
  assert.equal(matchRegistry.isValidResult({ ...first, faceitUrl: 'https://www.faceit.com/other-room' }), false);
  assert.equal(matchRegistry.isValidResult({ ...first, edition: 'COPA_JUNGE_6' }), false);
});

test('R1-3 StatsCJ source reconciles by exact room and FACEIT player IDs to official team rosters', () => {
  assert.equal(r1ThirdEvidence.edition, 'COPA_JUNGE_7');
  assert.equal(r1ThirdEvidence.round, 1);
  assert.equal(r1ThirdEvidence.matchId, third.faceitRoomId);
  assert.equal(r1ThirdEvidence.faceitUrl, third.faceitUrl);
  assert.match(r1ThirdEvidence.sourceResponseSha256, /^[a-f0-9]{64}$/);
  assert.equal(scheduledThird.scheduledAt, '2026-10-19T21:00:00-03:00');

  const officialByFaceitId = new Map(statsDataset.roster.flatMap(player =>
    (player.faceitIds || []).map(faceitId => [faceitId, player])));
  assert.deepEqual(r1ThirdEvidence.teams.map(team => [team.teamId, team.officialTeamName, team.sourceLabel]), [
    ['umone1', 'LUMINOIA', 'Luminoia Gaming'],
    ['daftzera', 'REFLUXO', 'REFX'],
  ]);
  const allIds = [];
  for (const side of r1ThirdEvidence.teams) {
    assert.equal(side.faceitPlayerIds.length, 5);
    const mapped = side.faceitPlayerIds.map(faceitId => officialByFaceitId.get(faceitId));
    assert.ok(mapped.every(Boolean), 'every source FACEIT ID must match the official roster; nicknames are display-only');
    assert.deepEqual([...new Set(mapped.map(player => player.teamId))], [side.teamId]);
    assert.deepEqual([...new Set(mapped.map(player => player.team))], [side.officialTeamName]);
    allIds.push(...side.faceitPlayerIds);
  }
  assert.equal(new Set(allIds).size, 10);

  assert.equal(r1ThirdEvidence.maps.length, 2);
  for (let index = 0; index < r1ThirdEvidence.maps.length; index++) {
    const sourceMap = r1ThirdEvidence.maps[index];
    const resultMap = third.maps[index];
    assert.equal(sourceMap.index, index + 1);
    assert.equal(sourceMap.mapId, resultMap.map);
    assert.deepEqual([sourceMap.scoreA, sourceMap.scoreB], [resultMap.teamAScore, resultMap.teamBScore]);
    for (const side of r1ThirdEvidence.teams) {
      const mapIds = sourceMap.playersByTeamId[side.teamId];
      assert.equal(mapIds.length, 5);
      assert.deepEqual([...mapIds].sort(), [...side.faceitPlayerIds].sort());
    }
  }
});

test('available Stats rooms reconcile by exact edition and FACEIT room ID with explicit side conversion', () => {
  assert.equal(statsDataset.edition, 'COPA_JUNGE_7');
  const teamIdByOfficialName = new Map(statsDataset.roster.map(player => [player.team, player.teamId]));
  const importedResults = matchRegistry.matches.filter(result => statsDataset.matches.some(match =>
    statsDataset.edition === result.edition && match.matchId === result.faceitRoomId));
  assert.deepEqual(importedResults.map(result => result.id), ['r1-1', 'r1-2', 'r1-3', 'r2-1', 'r2-2', 'r2-3', 'r3-1', 'r3-2', 'r3-3', 'r4-1', 'r4-2', 'r4-3', 'r5-1', 'r5-2', 'r5-3', 'semifinal1', 'semifinal2']);

  for (const result of importedResults) {
    const matchingStats = statsDataset.matches.filter(match =>
      statsDataset.edition === result.edition && match.matchId === result.faceitRoomId);
    assert.equal(matchingStats.length, 1, `${result.edition}/${result.faceitRoomId} must identify one Stats room`);
    const statsMatch = matchingStats[0];
    assert.equal(statsMatch.round, result.round);
    assert.equal(statsMatch.faceitUrl, result.faceitUrl);
    const statsTeams = statsMatch.teams.map(name => teamIdByOfficialName.get(name));
    assert.ok(statsTeams.every(Boolean), 'Stats team names must map through the official roster');
    assert.deepEqual([...statsTeams].sort(), [result.teamA, result.teamB].sort());

    assert.equal(statsMatch.maps.length, result.maps.length);
    for (let index = 0; index < result.maps.length; index++) {
      const resultMap = result.maps[index];
      const statsMap = statsMatch.maps.find(map => map.index === index + 1);
      assert.ok(statsMap, `Stats map index ${index + 1} must remain 1-based and unique`);
      assert.equal(statsMap.name, resultMap.map);
      const [statsAScore, statsBScore] = statsMap.score;
      const scoresInAgendaOrder = statsTeams[0] === result.teamA
        ? [statsAScore, statsBScore]
        : [statsBScore, statsAScore];
      assert.deepEqual(scoresInAgendaOrder, [resultMap.teamAScore, resultMap.teamBScore]);
    }
  }
});

test('recorded results award one point per map while keeping standings provisional', () => {
  assert.deepEqual(matchRegistry.seriesScore(matchRegistry.matches[0]), { teamA: 1, teamB: 1 });
  assert.deepEqual(matchRegistry.seriesScore(third), { teamA: 1, teamB: 1 });
  assert.deepEqual(matchRegistry.seriesScore(matchRegistry.matches[4]), { teamA: 1, teamB: 1 });

  const table = standingsCalculator.buildStandings(hub.teams, hub.groupMatches, matchRegistry.matches);
  const byId = new Map(table.rows.map(row => [row.id, row]));
  assert.deepEqual([byId.get('imb4').played, byId.get('imb4').draws, byId.get('imb4').points, byId.get('imb4').roundDiff], [5, 4, 6, -8]);
  assert.deepEqual([byId.get('iagolas').played, byId.get('iagolas').draws, byId.get('iagolas').points, byId.get('iagolas').roundDiff], [5, 4, 6, 13]);
  assert.deepEqual([byId.get('jubalecsttv').played, byId.get('jubalecsttv').wins, byId.get('jubalecsttv').points, byId.get('jubalecsttv').roundDiff], [5, 2, 5, 1]);
  assert.deepEqual([byId.get('lbasqueira').played, byId.get('lbasqueira').losses, byId.get('lbasqueira').points, byId.get('lbasqueira').roundDiff], [5, 1, 5, 10]);
  assert.deepEqual([byId.get('umone1').played, byId.get('umone1').draws, byId.get('umone1').points, byId.get('umone1').roundDiff], [5, 4, 4, -10]);
  assert.deepEqual([byId.get('daftzera').played, byId.get('daftzera').wins, byId.get('daftzera').draws, byId.get('daftzera').points, byId.get('daftzera').roundDiff], [5, 1, 2, 4, -6]);
  assert.deepEqual([byId.get('daftzera').positionLabel, byId.get('jubalecsttv').positionLabel, byId.get('imb4').positionLabel, byId.get('iagolas').positionLabel, byId.get('umone1').positionLabel, byId.get('lbasqueira').positionLabel],
    ['5º', '3º', '2º', '1º', '6º', '4º']);
  assert.equal(table.completedMatchCount, 15);
  assert.equal(table.pendingMatchCount, 0);
});

test('official closure applies to R1, R2, R3, R4, R5 and R6 (semifinals)', () => {
  const roundOne = standingsCalculator.roundProgress(hub.groupMatches, matchRegistry.matches, 1, matchRegistry.officiallyClosedRounds);
  const roundTwo = standingsCalculator.roundProgress(hub.groupMatches, matchRegistry.matches, 2, matchRegistry.officiallyClosedRounds);
  const roundThree = standingsCalculator.roundProgress(hub.groupMatches, matchRegistry.matches, 3, matchRegistry.officiallyClosedRounds);
  const roundFour = standingsCalculator.roundProgress(hub.groupMatches, matchRegistry.matches, 4, matchRegistry.officiallyClosedRounds);
  const roundFive = standingsCalculator.roundProgress(hub.groupMatches, matchRegistry.matches, 5, matchRegistry.officiallyClosedRounds);
  assert.deepEqual(roundOne, { round: 1, completed: 3, total: 3, state: 'closed' });
  assert.deepEqual(roundTwo, { round: 2, completed: 3, total: 3, state: 'closed' });
  assert.deepEqual(roundThree, { round: 3, completed: 3, total: 3, state: 'closed' });
  assert.deepEqual(roundFour, { round: 4, completed: 3, total: 3, state: 'closed' });
  assert.deepEqual(roundFive, { round: 5, completed: 3, total: 3, state: 'closed' });
  assert.deepEqual(matchRegistry.officiallyClosedRounds, [1, 2, 3, 4, 5, 6]);
  assert.equal(matchRegistry.resultForFixture({ id: 'r1-3', home: 'umone1', away: 'daftzera' }), third);

  const standings = standingsCalculator.buildStandings(hub.teams, hub.groupMatches, matchRegistry.matches);
  assert.equal(standings.completedMatchCount, 15);
  assert.equal(standings.pendingMatchCount, 0);
});

test('group schedule remains aligned with Pick’em IDs, teams, dates and locked deadline', () => {
  assert.equal(hub.groupMatches.length, CJ7_GROUP_MATCHES.length);
  assert.deepEqual(hub.groupMatches.map(({ id, home, away, scheduledAt }) => [id, home, away, scheduledAt.slice(0, 16), scheduledAt.slice(-6)]),
    CJ7_GROUP_MATCHES.map(({ id, home, away, scheduledAt }) => [id, home, away, scheduledAt.slice(0, 16), scheduledAt.slice(-6)]));
  assert.equal(CJ7_PICKEM_DEADLINE, '2026-10-18T19:00:00-03:00');
  assert.deepEqual(hub.teams.map(({ id }) => id).sort(), CJ7_TEAMS.map(({ id }) => id).sort());
});
