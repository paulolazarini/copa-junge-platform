import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pickemResultFeedback } from '../modules/pickem-results.mjs';

const require = createRequire(import.meta.url);
const hub = require('../modules/cj7-hub.js');
const matchRegistry = require('../modules/cj7-match-results.js');
const standingsCalculator = require('../modules/cj7-standings.js');

function makeGroupResult({ id, round = 1, teamA, teamB, maps, teamAKnifeZeus, teamBKnifeZeus }) {
  const room = `1-${String(round).padStart(8, '0')}-0000-4000-8000-${String(id).replace(/[^0-9a-f]/gi, '0').padEnd(12, '0').slice(0, 12)}`;
  return {
    id,
    edition: 'COPA_JUNGE_7',
    round,
    teamA,
    teamB,
    faceitRoomId: room,
    faceitUrl: `https://www.faceit.com/pt/cs2/room/${room}`,
    statsUrl: `https://www.statscj.com/api/faceit/match/${room}/stats`,
    status: 'completed',
    ...(teamAKnifeZeus != null ? { teamAKnifeZeus } : {}),
    ...(teamBKnifeZeus != null ? { teamBKnifeZeus } : {}),
    maps,
  };
}

function makePlayoffResult({ id, teamA = 'imb4', teamB = 'iagolas', maps }) {
  const room = '1-aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  return {
    id,
    edition: 'COPA_JUNGE_7',
    teamA,
    teamB,
    faceitRoomId: room,
    faceitUrl: `https://www.faceit.com/pt/cs2/room/${room}`,
    statsUrl: `https://www.statscj.com/api/faceit/match/${room}/stats`,
    status: 'completed',
    maps,
  };
}

test('CJ-005 Item 1: tiebreaker order is número de vitórias -> confronto direto -> saldo de rounds -> Facadas/Zews -> sorteio, skipping confronto direto when tied teams have not all faced each other', () => {
  // Case 0: Tied on points -> number of series wins breaks the tie before head-to-head or roundDiff
  const fixturesWinsTiebreak = [
    { id: "r1-1", round: 1, home: "imb4", away: "iagolas" },
    { id: "r1-2", round: 1, home: "lbasqueira", away: "iagolas" },
    { id: "r2-1", round: 2, home: "lbasqueira", away: "iagolas" },
  ];
  const resultsWinsTiebreak = [
    // imb4: 1 win 2-0 vs iagolas -> 2 pts, 1 win, RD +4
    makeGroupResult({
      id: "r1-1",
      round: 1,
      teamA: "imb4",
      teamB: "iagolas",
      maps: [
        { map: "de_anubis", name: "Anubis", teamAScore: 13, teamBScore: 11 },
        { map: "de_nuke", name: "Nuke", teamAScore: 13, teamBScore: 11 },
      ],
    }),
    // lbasqueira: draws 1-1 twice vs iagolas -> 2 pts, 0 wins, RD 0
    makeGroupResult({
      id: "r1-2",
      round: 1,
      teamA: "lbasqueira",
      teamB: "iagolas",
      maps: [
        { map: "de_ancient", name: "Ancient", teamAScore: 13, teamBScore: 0 },
        { map: "de_mirage", name: "Mirage", teamAScore: 0, teamBScore: 13 },
      ],
    }),
    makeGroupResult({
      id: "r2-1",
      round: 2,
      teamA: "lbasqueira",
      teamB: "iagolas",
      maps: [
        { map: "de_inferno", name: "Inferno", teamAScore: 13, teamBScore: 0 },
        { map: "de_nuke", name: "Nuke", teamAScore: 0, teamBScore: 13 },
      ],
    }),
  ];
  const tableWins = standingsCalculator.buildStandings(
    hub.teams.filter(team => ["imb4", "lbasqueira", "iagolas"].includes(team.id)),
    fixturesWinsTiebreak,
    resultsWinsTiebreak
  );
  assert.equal(tableWins.rows[0].id, "imb4");
  assert.equal(tableWins.rows[0].wins, 1);
  assert.equal(tableWins.rows[0].positionLabel, "1º");
  assert.equal(tableWins.rows[1].id, "lbasqueira");
  assert.equal(tableWins.rows[1].wins, 0);
  assert.equal(tableWins.rows[1].positionLabel, "2º");

  // Case A: Tied teams have NOT faced each other -> skip head-to-head and rank by roundDiff
  const fixturesUnplayedH2H = [
    { id: 'r1-1', round: 1, home: 'imb4', away: 'iagolas' },
    { id: 'r1-2', round: 1, home: 'lbasqueira', away: 'jubalecsttv' },
  ];
  const resultsUnplayedH2H = [
    makeGroupResult({
      id: 'r1-1',
      round: 1,
      teamA: 'imb4',
      teamB: 'iagolas',
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 10 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 10 },
      ],
    }),
    makeGroupResult({
      id: 'r1-2',
      round: 1,
      teamA: 'lbasqueira',
      teamB: 'jubalecsttv',
      maps: [
        { map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 5 },
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 5 },
      ],
    }),
  ];
  const tableSkippedH2H = standingsCalculator.buildStandings(
    hub.teams.filter(team => ['imb4', 'iagolas', 'lbasqueira', 'jubalecsttv'].includes(team.id)),
    fixturesUnplayedH2H,
    resultsUnplayedH2H
  );
  assert.equal(tableSkippedH2H.rows[0].id, 'lbasqueira');
  assert.equal(tableSkippedH2H.rows[0].headToHeadPoints, null);
  assert.equal(tableSkippedH2H.rows[0].positionLabel, '1º');
  assert.equal(tableSkippedH2H.rows[1].id, 'imb4');
  assert.equal(tableSkippedH2H.rows[1].headToHeadPoints, null);
  assert.equal(tableSkippedH2H.rows[1].positionLabel, '2º');

  // Case B: Tied teams HAVE faced each other -> head-to-head beats superior overall roundDiff
  const fixturesPlayedH2H = [
    { id: 'r1-1', round: 1, home: 'imb4', away: 'iagolas' },
    { id: 'r2-1', round: 2, home: 'iagolas', away: 'lbasqueira' },
  ];
  const resultsPlayedH2H = [
    // imb4 beats iagolas 2-0 (+4 RD)
    makeGroupResult({
      id: 'r1-1',
      round: 1,
      teamA: 'imb4',
      teamB: 'iagolas',
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 11 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 11 },
      ],
    }),
    // iagolas beats lbasqueira 2-0 (+20 RD, so iagolas has net +16 RD vs imb4 +4 RD, both 2 pts)
    makeGroupResult({
      id: 'r2-1',
      round: 2,
      teamA: 'iagolas',
      teamB: 'lbasqueira',
      maps: [
        { map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 3 },
        { map: 'de_mirage', name: 'Mirage', teamAScore: 13, teamBScore: 3 },
      ],
    }),
  ];
  const tableH2HWins = standingsCalculator.buildStandings(
    hub.teams.filter(team => ['imb4', 'iagolas', 'lbasqueira'].includes(team.id)),
    fixturesPlayedH2H,
    resultsPlayedH2H
  );
  assert.equal(tableH2HWins.rows[0].id, 'imb4');
  assert.equal(tableH2HWins.rows[0].headToHeadPoints, 2);
  assert.equal(tableH2HWins.rows[1].id, 'iagolas');
  assert.equal(tableH2HWins.rows[1].headToHeadPoints, 0);
  assert.equal(tableH2HWins.rows[0].positionLabel, '1º');
  assert.equal(tableH2HWins.rows[1].positionLabel, '2º');

  // Case C: Tied on points, H2H (1-1) and roundDiff (0) -> Facadas/Zews breaks tie before sorteio
  const fixturesEqualRD = [{ id: 'r1-1', round: 1, home: 'imb4', away: 'iagolas' }];
  const resultsKnifeTiebreak = [
    makeGroupResult({
      id: 'r1-1',
      round: 1,
      teamA: 'imb4',
      teamB: 'iagolas',
      teamAKnifeZeus: 1,
      teamBKnifeZeus: 3,
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 10 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 10, teamBScore: 13 },
      ],
    }),
  ];
  const tableKnifeWins = standingsCalculator.buildStandings(
    hub.teams.filter(team => ['imb4', 'iagolas'].includes(team.id)),
    fixturesEqualRD,
    resultsKnifeTiebreak
  );
  assert.equal(tableKnifeWins.rows[0].id, 'iagolas');
  assert.equal(tableKnifeWins.rows[0].knifeZeus, 3);
  assert.equal(tableKnifeWins.rows[0].positionLabel, '1º');
  assert.equal(tableKnifeWins.rows[1].id, 'imb4');
  assert.equal(tableKnifeWins.rows[1].knifeZeus, 1);
  assert.equal(tableKnifeWins.rows[1].positionLabel, '2º');

  // Case D: Tied on points, H2H, roundDiff AND Facadas/Zews -> sorteio (drawOrder) breaks tie
  const resultsEqualKnife = [
    makeGroupResult({
      id: 'r1-1',
      round: 1,
      teamA: 'imb4',
      teamB: 'iagolas',
      teamAKnifeZeus: 2,
      teamBKnifeZeus: 2,
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 10 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 10, teamBScore: 13 },
      ],
    }),
  ];
  const tableDrawWins = standingsCalculator.buildStandings(
    hub.teams.filter(team => ['imb4', 'iagolas'].includes(team.id)),
    fixturesEqualRD,
    resultsEqualKnife,
    { drawOrder: { iagolas: 1, imb4: 2 } }
  );
  assert.equal(tableDrawWins.rows[0].id, 'iagolas');
  assert.equal(tableDrawWins.rows[0].drawOrder, 1);
  assert.equal(tableDrawWins.rows[0].positionLabel, '1º');
  assert.equal(tableDrawWins.rows[1].id, 'imb4');
  assert.equal(tableDrawWins.rows[1].drawOrder, 2);
  assert.equal(tableDrawWins.rows[1].positionLabel, '2º');
});

test('CJ-005 Item 7: playoffs (semifinals and final) validate MD3 (2 or 3 maps), record results and evaluate feedback without mutating group standings', () => {
  matchRegistry.clearRecordedPlayoffResults();
  try {
    const semi2Maps = makePlayoffResult({
      id: 'semifinal1',
      teamA: 'iagolas',
      teamB: 'imb4',
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 9 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 11 },
      ],
    });
    const semi3Maps = makePlayoffResult({
      id: 'semifinal2',
      teamA: 'jubalecsttv',
      teamB: 'daftzera',
      maps: [
        { map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 8 },
        { map: 'de_mirage', name: 'Mirage', teamAScore: 9, teamBScore: 13 },
        { map: 'de_inferno', name: 'Inferno', teamAScore: 13, teamBScore: 10 },
      ],
    });
    const final3Maps = makePlayoffResult({
      id: 'final',
      teamA: 'iagolas',
      teamB: 'jubalecsttv',
      maps: [
        { map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 7 },
        { map: 'de_anubis', name: 'Anubis', teamAScore: 11, teamBScore: 13 },
        { map: 'de_ancient', name: 'Ancient', teamAScore: 10, teamBScore: 13 },
      ],
    });

    assert.equal(matchRegistry.isValidResult(semi2Maps), true);
    assert.equal(matchRegistry.isValidResult(semi3Maps), true);
    assert.equal(matchRegistry.isValidResult(final3Maps), true);

    // A 1-1 two-map draw or 3-0 three-map series is invalid in MD3 playoffs
    assert.equal(matchRegistry.isValidResult({
      ...semi2Maps,
      maps: [
        { map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 9 },
        { map: 'de_nuke', name: 'Nuke', teamAScore: 9, teamBScore: 13 },
      ],
    }), false);
    assert.equal(matchRegistry.isValidResult({
      ...semi3Maps,
      maps: [
        { map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 8 },
        { map: 'de_mirage', name: 'Mirage', teamAScore: 13, teamBScore: 9 },
        { map: 'de_inferno', name: 'Inferno', teamAScore: 13, teamBScore: 10 },
      ],
    }), false);

    // Group stage still rejects 3 maps
    assert.equal(matchRegistry.isValidResult({
      ...semi3Maps,
      id: 'r2-1',
    }), false);

    // Record playoff results and verify retrieval + seriesScore + Pick'em feedback
    const recordedSemi1 = matchRegistry.recordPlayoffResult(semi2Maps);
    const recordedSemi2 = matchRegistry.recordPlayoffResult(semi3Maps);
    const recordedFinal = matchRegistry.recordPlayoffResult(final3Maps);

    assert.ok(recordedSemi1 && recordedSemi2 && recordedFinal);
    assert.equal(matchRegistry.playoffMatches.length, 3);
    assert.equal(matchRegistry.matches.length, 13); // group results remain separate from playoff results
    assert.deepEqual(matchRegistry.seriesScore(recordedSemi1), { teamA: 2, teamB: 0 });
    assert.deepEqual(matchRegistry.seriesScore(recordedSemi2), { teamA: 2, teamB: 1 });
    assert.deepEqual(matchRegistry.seriesScore(recordedFinal), { teamA: 1, teamB: 2 });

    // Works with placeholder fixture from CJ7Hub as well as explicit teams
    assert.equal(matchRegistry.resultForFixture({ id: 'semifinal2', home: '1º colocado', away: '4º colocado' }), recordedSemi2);
    assert.equal(matchRegistry.resultForFixture({ id: 'final', home: 'iagolas', away: 'jubalecsttv' }), recordedFinal);

    const semiFeedback = pickemResultFeedback({
      type: 'playoff',
      fixture: { id: 'semifinal2', home: 'jubalecsttv', away: 'daftzera' },
      chosen: 'jubalecsttv',
      registry: matchRegistry,
    });
    assert.equal(semiFeedback.state, 'correct');

    const champFeedback = pickemResultFeedback({
      type: 'champion',
      fixture: { id: 'final', home: 'iagolas', away: 'jubalecsttv' },
      chosen: 'jubalecsttv',
      registry: matchRegistry,
    });
    assert.equal(champFeedback.state, 'correct');
  } finally {
    matchRegistry.clearRecordedPlayoffResults();
  }
});

test('CJ-005 Item 10: corrective Pick’em/account username migration is in supabase/migrations and enforces Profile username over email prefix', async () => {
  const migrationSql = readFileSync(
    new URL('../supabase/migrations/20261021120000_cj7_pickem_account_username.sql', import.meta.url),
    'utf8'
  );
  assert.match(migrationSql, /create or replace function cj7_private\.set_pickem_account_username\(\)/);
  assert.match(migrationSql, /create trigger cj7_pickem_set_account_username/);
  assert.match(migrationSql, /create trigger cj7_sync_pickem_account_username/);
  assert.match(migrationSql, /nullif\(btrim\(u\.raw_user_meta_data ->> 'username'\), ''\)/);
  assert.match(migrationSql, /nullif\(split_part\(coalesce\(u\.email, ''\), '@', 1\), ''\)/);

  const accountSource = readFileSync(new URL('../modules/account.js', import.meta.url), 'utf8');
  const apostucaSource = readFileSync(new URL('../modules/apostuca.js', import.meta.url), 'utf8');
  const pickemSource = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');
  const headerSource = readFileSync(new URL('../modules/portal-header.js', import.meta.url), 'utf8');

  assert.match(accountSource, /user\.email\?\.split\('@'\)\[0\]/);
  assert.match(apostucaSource, /u\?\.user_metadata\?\.username\|\|u\?\.email\?\.split\('@'\)\[0\]/);
  assert.match(pickemSource, /user\?\.user_metadata\?\.username \|\| user\?\.email\?\.split\('@'\)\[0\]/);
  assert.match(headerSource, /metadata\.username \|\| user\?\.email\?\.split\('@'\)\[0\]/);
});
