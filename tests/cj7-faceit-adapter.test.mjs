import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  EDITION,
  CONFIRMED_HUB_ID,
  DATA_API_SOURCE_KIND,
  SCOREBOARD_SOURCE_KIND,
  ADAPTER_VERSION,
  POLICY_VERSION,
  adaptFaceitMatch,
  buildPastolaMatchCandidate,
  computePastolaNextPrice,
  sha256Hex,
} from '../services/cj7-faceit-adapter.mjs';
import {statsRows, upsertMatch, displayMetric} from '../services/cj7-stats.mjs';

const statsSnapshot = JSON.parse(readFileSync(new URL('../data/cj7-stats.json', import.meta.url), 'utf8'));
const officialRatingsSnapshot = JSON.parse(readFileSync(new URL('../data/cj7-faceit-ratings.json', import.meta.url), 'utf8'));
const manifestSources = JSON.parse(readFileSync(new URL('../data/cj7-stats-sources.json', import.meta.url), 'utf8'));

// Build synthetic labeled FACEIT Data API v4 fixtures from the local R1 contract (never claiming unverified provider evidence)
function buildSyntheticFaceitDataApiFixtures({matchIndex = 0, invertFactions = false} = {}) {
  const localMatch = statsSnapshot.matches.filter(match => match.round === 1)[matchIndex];
  const sourceSpec = manifestSources.matches.find(m => m.matchId === localMatch.matchId);
  const teamA = localMatch.teams[0];
  const teamB = localMatch.teams[1];

  const rosterA = statsSnapshot.roster.filter(p => p.team === teamA);
  const rosterB = statsSnapshot.roster.filter(p => p.team === teamB);

  const faction1Team = invertFactions ? teamB : teamA;
  const faction2Team = invertFactions ? teamA : teamB;
  const faction1Roster = invertFactions ? rosterB : rosterA;
  const faction2Roster = invertFactions ? rosterA : rosterB;

  const matchPayload = {
    match_id: localMatch.matchId,
    version: 2,
    game: 'cs2',
    competition_id: CONFIRMED_HUB_ID,
    competition_name: 'CJ7 - FASE DE GRUPOS',
    competition_type: 'hub',
    status: 'FINISHED',
    finished_at: localMatch.finishedAt,
    faceit_url: `https://www.faceit.com/{lang}/cs2/room/${localMatch.matchId}`,
    teams: {
      faction1: {
        faction_id: `faction-${faction1Team.toLowerCase().replace(/\s+/g, '-')}`,
        name: faction1Team,
        leader: faction1Roster[0].faceitIds[0],
        roster: faction1Roster.map(p => ({
          player_id: p.faceitIds[0],
          game_player_id: p.id,
          nickname: p.nickname,
        })),
      },
      faction2: {
        faction_id: `faction-${faction2Team.toLowerCase().replace(/\s+/g, '-')}`,
        name: faction2Team,
        leader: faction2Roster[0].faceitIds[0],
        roster: faction2Roster.map(p => ({
          player_id: p.faceitIds[0],
          game_player_id: p.id,
          nickname: p.nickname,
        })),
      },
    },
    detailed_results: localMatch.maps.map(m => {
      const f1Score = invertFactions ? m.score[1] : m.score[0];
      const f2Score = invertFactions ? m.score[0] : m.score[1];
      return {
        map: m.name,
        winner: f1Score > f2Score ? 'faction1' : 'faction2',
        factions: {
          faction1: {score: f1Score},
          faction2: {score: f2Score},
        },
      };
    }),
    results: {
      score: {
        faction1: localMatch.maps.filter(m => (invertFactions ? m.score[1] > m.score[0] : m.score[0] > m.score[1])).length,
        faction2: localMatch.maps.filter(m => (invertFactions ? m.score[0] > m.score[1] : m.score[1] > m.score[0])).length,
      },
    },
  };

  const statsPayload = {
    rounds: localMatch.maps.map(map => {
      const makeSidePlayers = (teamName, extraSubCount = 0) => {
        const officialInMap = map.players.filter(p => {
          const r = statsSnapshot.roster.find(x => x.id === p.playerId);
          return r && r.team === teamName;
        });
        const players = officialInMap.map(p => {
          const r = statsSnapshot.roster.find(x => x.id === p.playerId);
          return {
            player_id: r.faceitIds[0],
            nickname: r.nickname,
            player_stats: {
              Kills: String(p.kills),
              Deaths: String(p.deaths),
              Assists: String(p.assists),
              MVPs: String(p.mvpRounds),
              ADR: String(p.adr),
              'Headshots %': String(p.hsPercent),
              ...(p.firstKills !== null ? {'First Kills': String(p.firstKills)} : {}),
              ...(p.firstDeaths !== null ? {'First Deaths': String(p.firstDeaths)} : {}),
              ...(p.enemiesFlashed !== null ? {'Enemies Flashed': String(p.enemiesFlashed)} : {}),
              ...(p.utilityDamage !== null ? {'Utility Damage': String(p.utilityDamage)} : {}),
            },
          };
        });
        for (let s = 0; s < extraSubCount; s++) {
          players.push({
            player_id: `sub-complete-uuid-${map.index}-${s}`,
            nickname: 'jungee-', // intentionally uses a starter's nickname to test anti-nickname matching
            player_stats: {
              Kills: '99',
              Deaths: '1',
              Assists: '15',
              MVPs: '5',
              ADR: '199.5',
              'Headshots %': '90',
            },
          });
        }
        return players;
      };

      const sideAEntry = {
        team_id: `faction-${teamA.toLowerCase().replace(/\s+/g, '-')}`,
        team_stats: {
          Team: teamA,
          'Final Score': String(map.score[0]),
        },
        players: makeSidePlayers(teamA, map.excludedCount || 0),
      };
      const sideBEntry = {
        team_id: `faction-${teamB.toLowerCase().replace(/\s+/g, '-')}`,
        team_stats: {
          Team: teamB,
          'Final Score': String(map.score[1]),
        },
        players: makeSidePlayers(teamB, 0),
      };

      return {
        match_id: localMatch.matchId,
        match_round: String(map.index),
        round_stats: {
          Map: map.name,
          Rounds: String(map.rounds),
        },
        teams: invertFactions ? [sideBEntry, sideAEntry] : [sideAEntry, sideBEntry],
      };
    }),
  };

  const spec = {
    edition: EDITION,
    matchId: sourceSpec.matchId,
    fixtureId: `r1-${matchIndex + 1}`,
    fantasyMatchKey: `R1-M${matchIndex + 1}`,
    round: sourceSpec.round,
    teams: [...sourceSpec.teams],
  };

  return {matchPayload, statsPayload, spec, localMatch};
}

test('E1-01 / T05: MD2 normal with 2 final maps, inverted faction1/faction2 orientation, OT without clamp, 1-1 draw, and rejection of duplicate/missing/conflicting maps', () => {
  // 1) Normal MD2 with inverted factions (faction1 = teamB, faction2 = teamA) and 1-1 draw
  const {matchPayload, statsPayload, spec, localMatch} = buildSyntheticFaceitDataApiFixtures({
    matchIndex: 1, // R1-2 is a 10-player clean match
    invertFactions: true,
  });

  // Set map 1 to OT (19-17 for teamA -> in inverted faction1=17, faction2=19) and map 2 to 10-13 (teamB wins) -> 1-1 draw!
  statsPayload.rounds[0].teams[0].team_stats['Final Score'] = '17';
  statsPayload.rounds[0].teams[1].team_stats['Final Score'] = '19';
  matchPayload.detailed_results[0].factions.faction1.score = 17;
  matchPayload.detailed_results[0].factions.faction2.score = 19;

  statsPayload.rounds[1].teams[0].team_stats['Final Score'] = '13';
  statsPayload.rounds[1].teams[1].team_stats['Final Score'] = '10';
  matchPayload.detailed_results[1].factions.faction1.score = 13;
  matchPayload.detailed_results[1].factions.faction2.score = 10;
  matchPayload.results.score = {faction1: 1, faction2: 1};

  const adapted = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: officialRatingsSnapshot,
  });

  assert.equal(adapted.status, 'completed');
  assert.equal(adapted.isCompletedNormal, true);
  assert.deepEqual(adapted.teams, localMatch.teams);
  assert.deepEqual(adapted.maps[0].score, [19, 17]);
  assert.equal(adapted.maps[0].rounds, 36); // OT rounds preserved without 24/30 clamp
  assert.deepEqual(adapted.maps[1].score, [10, 13]);
  assert.deepEqual(adapted.seriesScore, [1, 1]);
  assert.equal(adapted.seriesResult, 'draw');
  assert.equal(adapted.standingsProjection.status, 'READY');
  assert.equal(adapted.standingsProjection.isDraw, true);
  assert.deepEqual(adapted.standingsProjection.points, {
    [spec.teams[0]]: 1,
    [spec.teams[1]]: 1,
  });
  assert.equal(adapted.alerts.length, 0);

  // 2) Duplicate map name in MD2 is rejected and emits A01
  const dupMapStats = structuredClone(statsPayload);
  dupMapStats.rounds[1].round_stats.Map = dupMapStats.rounds[0].round_stats.Map;
  const dupResult = adaptFaceitMatch({
    matchPayload,
    statsPayload: dupMapStats,
    spec,
    roster: statsSnapshot.roster,
  });
  assert.equal(dupResult.status, 'incomplete');
  assert.equal(dupResult.isCompletedNormal, false);
  assert.ok(dupResult.alerts.some(a => a.code === 'A01' && a.field.includes('Map')));

  // 3) Missing second map in normal MD2 fails to complete and emits A01
  const singleMapStats = structuredClone(statsPayload);
  singleMapStats.rounds.pop();
  const missingMapResult = adaptFaceitMatch({
    matchPayload,
    statsPayload: singleMapStats,
    spec,
    roster: statsSnapshot.roster,
  });
  assert.equal(missingMapResult.status, 'incomplete');
  assert.equal(missingMapResult.isCompletedNormal, false);
  assert.ok(missingMapResult.alerts.some(a => a.code === 'A01' && a.field === 'maps'));

  // 4) Conflicting map name or score between Match.detailed_results and MatchStats.rounds emits A03
  const conflictingMatch = structuredClone(matchPayload);
  conflictingMatch.detailed_results[0].map = 'de_vertigo';
  conflictingMatch.detailed_results[0].factions.faction1.score = 9;
  const conflictResult = adaptFaceitMatch({
    matchPayload: conflictingMatch,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
  });
  assert.equal(conflictResult.status, 'incomplete');
  assert.ok(conflictResult.alerts.some(a => a.code === 'A03' && a.field.includes('map')));
  assert.ok(conflictResult.alerts.some(a => a.code === 'A03' && a.field.includes('score')));
});

test('E1-02 / T06 (CJD-003): strict resolution by stable ID of 30-player original roster; substitute/complete excluded with A05 and never transfers stats; 1-map starter preserves map 1 and stays pending on aggregate', () => {
  // Match 0 (R1-1) had a substitute/complete in place of starter 'jungee-' (76561198002148532)
  const {matchPayload, statsPayload, spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 0});

  // Also mutate a verified starter's nickname to another player's nickname to prove anti-nickname/anti-fuzzy matching
  const starterFaceitId = statsPayload.rounds[0].teams[0].players[0].player_id;
  const expectedOfficial = statsSnapshot.roster.find(r => r.faceitIds.includes(starterFaceitId));
  statsPayload.rounds[0].teams[0].players[0].nickname = 'LEON1D4S';

  const adapted = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: officialRatingsSnapshot,
  });

  // Starter resolved strictly by UUID despite nickname spoofing
  assert.ok(adapted.maps[0].players.some(p => p.playerId === expectedOfficial.id));

  // Complete/substitute ('sub-complete-uuid-*' using nickname 'jungee-') was excluded from both maps
  assert.equal(adapted.maps[0].players.length, 9);
  assert.equal(adapted.maps[1].players.length, 9);
  assert.equal(adapted.maps[0].excludedCount, 1);
  assert.equal(adapted.maps[1].excludedCount, 1);
  assert.equal(adapted.audit.excludedParticipants.length, 2);
  assert.ok(adapted.alerts.some(a => a.code === 'A05'));

  // Absent starter 'jungee-' (76561198002148532) received ZERO stats/maps from the complete
  const jungeeId = '76561198002148532';
  assert.equal(adapted.maps.flatMap(m => m.players).some(p => p.playerId === jungeeId), false);
  assert.equal(adapted.audit.starterParticipationByPlayer[jungeeId].mapsCount, 0);

  // Now test starter playing Map 1 and substitute/complete playing Map 2 in their place
  const partialSubStats = structuredClone(statsPayload);
  const jungeeRoster = statsSnapshot.roster.find(r => r.id === jungeeId);
  // Put jungee- in Map 1 instead of the complete
  partialSubStats.rounds[0].teams[0].players[4] = {
    player_id: jungeeRoster.faceitIds[0],
    nickname: jungeeRoster.nickname,
    player_stats: {
      Kills: '18',
      Deaths: '12',
      Assists: '4',
      MVPs: '3',
      ADR: '88.5',
      'Headshots %': '50',
    },
  };
  // Map 2 keeps the complete ('sub-complete-uuid-2-0')

  const partialAdapted = adaptFaceitMatch({
    matchPayload,
    statsPayload: partialSubStats,
    spec,
    roster: statsSnapshot.roster,
  });

  // Starter 'jungee-' has Map 1 participation preserved, Map 2 excluded, and series aggregate status pending!
  assert.equal(partialAdapted.maps[0].players.length, 10);
  assert.equal(partialAdapted.maps[1].players.length, 9);
  const jungeeMap1 = partialAdapted.maps[0].players.find(p => p.playerId === jungeeId);
  assert.ok(jungeeMap1);
  assert.equal(jungeeMap1.kills, 18);
  assert.equal(partialAdapted.maps[1].players.some(p => p.playerId === jungeeId), false);
  assert.equal(partialAdapted.audit.starterParticipationByPlayer[jungeeId].mapsCount, 1);
  assert.deepEqual(partialAdapted.audit.starterParticipationByPlayer[jungeeId].mapsPlayed, [1]);
  assert.equal(partialAdapted.audit.starterParticipationByPlayer[jungeeId].seriesAggregateStatus, 'pending-partial-participation');
});

test('E1-03 / T07: official series rating requires reviewed faceit-public-scoreboard capture; rejects StatsCJ, map average, faction.rating, Elo, Rating Léo, and unreviewed captures with A08 without blocking basic map results', () => {
  const {matchPayload, statsPayload, spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 1});

  // 1) Without official rating capture: basic domains (match-results & stats) are ready, while A08 is scoped to official-rating/pastola
  const withoutCapture = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: null,
  });
  assert.equal(withoutCapture.status, 'completed');
  assert.equal(withoutCapture.basicDomainsReady, true);
  assert.ok(withoutCapture.alerts.every(a => a.code === 'A08' && a.domain === 'official-rating'));
  assert.ok(withoutCapture.maps.every(m => m.players.every(p => p.rating === null && p.statscjRating === null)));

  // 2) With valid reviewed capture where series rating differs from arithmetic/round average of maps (e.g. Leo1800 in matchIndex 2: 0.72 and 1.32 -> official series 1.07)
  const {matchPayload: m2Match, statsPayload: m2Stats, spec: m2Spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 2});
  const withValidCapture = adaptFaceitMatch({
    matchPayload: m2Match,
    statsPayload: m2Stats,
    spec: m2Spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: officialRatingsSnapshot,
  });
  assert.equal(withValidCapture.alerts.length, 0);
  const leoRoster = statsSnapshot.roster.find(r => r.nickname === 'Leo1800');
  const leoSeries = withValidCapture.seriesRatings.find(r => r.playerId === leoRoster.id);
  assert.equal(leoSeries.rating, 1.07);
  assert.notEqual(leoSeries.rating, (0.72 + 1.32) / 2);

  // 3) Reject alternative/unreviewed sources: StatsCJ, map-average, faction.rating, Elo, Rating Léo, missing hash, unreviewed flag
  const invalidCaptures = [
    {...structuredClone(officialRatingsSnapshot), sourceKind: 'statscj'},
    {...structuredClone(officialRatingsSnapshot), metric: 'Rating Leo'},
    {...structuredClone(officialRatingsSnapshot), metric: 'FACEIT Elo'},
    {...structuredClone(officialRatingsSnapshot), derivedFromMapAverage: true},
    {...structuredClone(officialRatingsSnapshot), derivedFromFactionRating: true},
    {...structuredClone(officialRatingsSnapshot), reviewed: false},
    {...structuredClone(officialRatingsSnapshot), referenceSha256: 'invalid-hash'},
  ];

  for (const badCapture of invalidCaptures) {
    const res = adaptFaceitMatch({
      matchPayload,
      statsPayload,
      spec,
      roster: statsSnapshot.roster,
      officialRatingsCapture: badCapture,
    });
    assert.equal(res.basicDomainsReady, true); // basic map results are NOT blocked
    assert.equal(res.seriesRatings.length, 0);
    assert.ok(res.alerts.some(a => a.code === 'A08' && a.domain === 'official-rating'));
  }
});

test('E1-04 / T08 & E1-05 / T19 & E1-08 (CJD-001 / CJD-002): W.O., cancelled/aborted (0 maps, 1 valid map, unprovable boundary), observed 0.00 rating vs administrative 0 pts + preservePrice, and BLOCKED standings projection', () => {
  const {matchPayload, statsPayload, spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 1});
  const basePrices = Object.fromEntries(statsSnapshot.roster.map(p => [p.playerKey || p.nickname, 12.0]));

  // Case 1: W.O. with 0 maps played (T08 / T18 / T19a)
  const woMatch = adaptFaceitMatch({
    matchPayload: {...matchPayload, status: 'WALKOVER', detailed_results: []},
    statsPayload: {rounds: []},
    spec: {
      ...spec,
      adminException: {
        type: 'walkover',
        impededTeam: spec.teams[1],
        reason: 'Equipe B não compareceu no horário oficial com 5 titulares',
        officialActId: 'ATO-CJ7-R1-WO-01',
      },
    },
    roster: statsSnapshot.roster,
  });

  assert.equal(woMatch.status, 'walkover');
  assert.equal(woMatch.isCompletedNormal, false);
  assert.equal(woMatch.maps.length, 0);
  assert.equal(woMatch.administrativeOutcome.impededTeam, spec.teams[1]);
  assert.equal(woMatch.administrativeOutcome.winningTeam, spec.teams[0]);
  assert.equal(woMatch.administrativeOutcome.defeatType, 'administrative');
  assert.ok(woMatch.alerts.some(a => a.code === 'A06'));
  // E1-08: Standings projection is BLOCKED pending Q07-R/Q08-R
  assert.equal(woMatch.standingsProjection.status, 'BLOCKED');
  assert.deepEqual(woMatch.standingsProjection.blockedBy, ['Q07-R', 'Q08-R']);

  // Pastola candidate for W.O.: 0 points + preservePrice: true (price frozen at 12.0)
  const woPastola = buildPastolaMatchCandidate({
    adaptedMatch: woMatch,
    roster: statsSnapshot.roster,
    basePricesByPlayerKey: basePrices,
  });
  assert.equal(woPastola.matchStatus, 'cancelled');
  assert.equal(woPastola.records.length, 0);
  assert.equal(woPastola.playerProjections.length, 10);
  for (const proj of woPastola.playerProjections) {
    assert.equal(proj.points, 0);
    assert.equal(proj.preservePrice, true);
    assert.equal(proj.observedRating, null);
    assert.equal(proj.projectedPrice, 12.0);
    assert.equal(proj.estimatedVariation, 0);
  }

  // Case 2: Cancelled/Aborted after 1 valid map + 1 map with unprovable boundary (T19b / T19c)
  const partialStats = structuredClone(statsPayload);
  partialStats.rounds[1].unprovableBoundary = true;
  const abortedMatch = adaptFaceitMatch({
    matchPayload: {...matchPayload, status: 'ABORTED'},
    statsPayload: partialStats,
    spec: {
      ...spec,
      adminException: {
        type: 'aborted',
        impededTeam: spec.teams[0],
        reason: 'Queda de energia confirmada impedindo continuidade no mapa 2',
        officialActId: 'ATO-CJ7-R1-ABORT-02',
      },
    },
    roster: statsSnapshot.roster,
  });

  assert.equal(abortedMatch.status, 'aborted');
  assert.equal(abortedMatch.isCompletedNormal, false);
  // Only the 1 valid occurred map enters Stats; the unprovable second map is excluded and held in pendingBoundaryMaps
  assert.equal(abortedMatch.maps.length, 1);
  assert.equal(abortedMatch.maps[0].index, 1);
  assert.equal(abortedMatch.audit.pendingBoundaryMaps.length, 1);
  assert.equal(abortedMatch.standingsProjection.status, 'BLOCKED');

  const abortedPastola = buildPastolaMatchCandidate({
    adaptedMatch: abortedMatch,
    roster: statsSnapshot.roster,
    basePricesByPlayerKey: basePrices,
  });
  for (const proj of abortedPastola.playerProjections) {
    assert.equal(proj.points, 0);
    assert.equal(proj.preservePrice, true);
    assert.equal(proj.projectedPrice, 12.0);
    assert.equal(proj.estimatedVariation, 0);
  }

  // Case 3: Observed rating 0.00 in a normal played match vs W.O./Absence vs Collection Error (E1-04 / T08)
  const zeroCapture = structuredClone(officialRatingsSnapshot);
  const zeroMatchCapture = zeroCapture.matches.find(m => m.matchId === spec.matchId);
  const zeroPlayerId = zeroMatchCapture.seriesRatings[0].playerId;
  zeroMatchCapture.seriesRatings[0].rating = 0;

  const normalWithZeroRating = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: zeroCapture,
  });
  const normalPastola = buildPastolaMatchCandidate({
    adaptedMatch: normalWithZeroRating,
    roster: statsSnapshot.roster,
    basePricesByPlayerKey: basePrices,
  });
  const zeroPlayerProj = normalPastola.playerProjections.find(p => p.playerId === zeroPlayerId);
  assert.equal(zeroPlayerProj.status, 'played-rated');
  assert.equal(zeroPlayerProj.observedRating, 0);
  assert.equal(zeroPlayerProj.points, 0);
  assert.equal(zeroPlayerProj.preservePrice, false); // Real 0.00 observation suffers normal negative price variation!
  assert.ok(zeroPlayerProj.projectedPrice < 12.0);
  assert.ok(zeroPlayerProj.estimatedVariation < 0);
  assert.equal(zeroPlayerProj.projectedPrice, computePastolaNextPrice(12.0, 0));

  // Case 4: Collection error never converts to absence or zero
  const errMatch = adaptFaceitMatch({
    matchPayload: {collectionError: {httpStatus: 503, message: 'Service Unavailable'}},
    statsPayload: null,
    spec,
    roster: statsSnapshot.roster,
  });
  assert.equal(errMatch.status, 'collection-error');
  assert.equal(errMatch.maps.length, 0);
  assert.ok(errMatch.alerts.some(a => a.code === 'A01'));
  const errPastola = buildPastolaMatchCandidate({
    adaptedMatch: errMatch,
    roster: statsSnapshot.roster,
    basePricesByPlayerKey: basePrices,
  });
  assert.equal(errPastola.status, 'blocked-collection-error');
  assert.equal(errPastola.readyForImport, false);
});

test('E1-06: strict semantics of observed 0 vs null/omitted optional vs invalid/empty string', () => {
  const {matchPayload, statsPayload, spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 1});

  // Set player 0 on map 1 to have explicit 0 kills, 0 deaths, 0 assists, 0 mvpRounds, 0 adr, 0 hsPercent, and omitted optional firstKills (null)
  const p0 = statsPayload.rounds[0].teams[0].players[0];
  p0.player_stats = {
    Kills: 0,
    Deaths: 0,
    Assists: 0,
    MVPs: 0,
    ADR: 0,
    'Headshots %': 0,
    'First Kills': null,
  };

  const adapted = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    officialRatingsCapture: officialRatingsSnapshot,
  });

  assert.equal(adapted.status, 'completed');
  const officialId = statsSnapshot.roster.find(r => r.faceitIds.includes(p0.player_id)).id;
  const map1Player = adapted.maps[0].players.find(p => p.playerId === officialId);
  assert.equal(map1Player.kills, 0);
  assert.equal(map1Player.deaths, 0);
  assert.equal(map1Player.assists, 0);
  assert.equal(map1Player.mvpRounds, 0);
  assert.equal(map1Player.adr, 0);
  assert.equal(map1Player.hsPercent, 0);
  assert.equal(map1Player.firstKills, null); // Omitted/null stays null, never 0!

  // Aggregate in statsRows: kills/deaths/adr are valid numbers, while firstKills is null because Map 1 was null
  const updatedDataset = upsertMatch(statsSnapshot, adapted);
  const aggRow = statsRows(updatedDataset).find(r => r.id === officialId);
  assert.equal(aggRow.hasParticipation, true);
  assert.equal(aggRow.firstKills, null);
  assert.equal(displayMetric(aggRow, 'firstKills'), null);

  // Empty string or invalid string on a metric fails closed with A01 and never turns into 0
  for (const invalidVal of ['', '   ', '-5', 'NaN', '<script>']) {
    const badStats = structuredClone(statsPayload);
    badStats.rounds[0].teams[0].players[0].player_stats.Kills = invalidVal;
    const badRes = adaptFaceitMatch({
      matchPayload,
      statsPayload: badStats,
      spec,
      roster: statsSnapshot.roster,
    });
    assert.equal(badRes.status, 'incomplete');
    assert.ok(badRes.alerts.some(a => a.code === 'A01'));
  }
});

test('E1-07: provenance explicitly identifies faceit-data-api-v4, preserves raw/semantic hashes, strips signed URLs/tokens, and never labels Data API as scoreboard or StatsCJ', () => {
  const {matchPayload, statsPayload, spec} = buildSyntheticFaceitDataApiFixtures({matchIndex: 2});
  matchPayload.demo_url = ['https://demos.faceit.com/room-3/map1.dem.gz?token=super-secret-signed-token&sig=abc'];
  matchPayload.internal_api_key = 'should-never-persist';

  const adapted = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    collectedAt: '2026-10-21T11:00:00.000Z',
  });

  assert.equal(adapted.provenance.sourceKind, DATA_API_SOURCE_KIND);
  assert.notEqual(adapted.provenance.sourceKind, SCOREBOARD_SOURCE_KIND);
  assert.equal(adapted.provenance.adapterVersion, ADAPTER_VERSION);
  assert.equal(adapted.provenance.policyVersion, POLICY_VERSION);
  assert.equal(adapted.provenance.collectedAt, '2026-10-21T11:00:00.000Z');
  assert.match(adapted.provenance.rawSha256, /^[a-f0-9]{64}$/);
  assert.match(adapted.provenance.semanticSha256, /^[a-f0-9]{64}$/);
  assert.equal(adapted.source, `https://open.faceit.com/data/v4/matches/${spec.matchId}/stats`);
  assert.ok(!adapted.source.includes('statscj.com'));
  assert.ok(adapted.provenance.sanitizedFields.includes('match.internal_api_key'));
  assert.ok(adapted.provenance.sanitizedFields.includes('match.demo_url[0]'));

  // Different formatting whitespace produces different rawSha256 but identical semanticSha256
  const compactRaw = JSON.stringify(matchPayload);
  const prettyRaw = JSON.stringify(matchPayload, null, 4);
  const adaptedCompact = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    rawMatchText: compactRaw,
  });
  const adaptedPretty = adaptFaceitMatch({
    matchPayload,
    statsPayload,
    spec,
    roster: statsSnapshot.roster,
    rawMatchText: prettyRaw,
  });
  assert.notEqual(adaptedCompact.provenance.rawSha256, adaptedPretty.provenance.rawSha256);
  assert.equal(adaptedCompact.provenance.semanticSha256, adaptedPretty.provenance.semanticSha256);
});
