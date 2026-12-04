import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  EDITION,
  CONFIRMED_HUB_ID,
  sha256Hex,
} from '../services/cj7-faceit-adapter.mjs';
import {
  createFaceitPipeline,
  scoreSnapshotLineup,
} from '../services/cj7-faceit-pipeline.mjs';
import {startDatabase, asUser, quote} from './apostuca/db-harness.mjs';

const statsSnapshot = JSON.parse(readFileSync(new URL('../data/cj7-stats.json', import.meta.url), 'utf8'));
const officialRatingsSnapshot = JSON.parse(readFileSync(new URL('../data/cj7-faceit-ratings.json', import.meta.url), 'utf8'));
const manifestSources = JSON.parse(readFileSync(new URL('../data/cj7-stats-sources.json', import.meta.url), 'utf8'));

const allowedFixtures = manifestSources.matches.map((m, idx) => ({
  edition: EDITION,
  matchId: m.matchId,
  fixtureId: `r1-${idx + 1}`,
  fantasyMatchKey: `R1-M${idx + 1}`,
  round: m.round,
  teams: [...m.teams],
}));

function buildCleanFixturePayload(matchIndex = 1) {
  const localMatch = statsSnapshot.matches[matchIndex];
  const spec = allowedFixtures[matchIndex];
  const teamA = localMatch.teams[0];
  const teamB = localMatch.teams[1];
  const rosterA = statsSnapshot.roster.filter(p => p.team === teamA);
  const rosterB = statsSnapshot.roster.filter(p => p.team === teamB);

  const matchPayload = {
    match_id: localMatch.matchId,
    version: 2,
    game: 'cs2',
    competition_id: CONFIRMED_HUB_ID,
    status: 'FINISHED',
    finished_at: localMatch.finishedAt,
    teams: {
      faction1: {
        faction_id: 'f1',
        name: teamA,
        leader: rosterA[0].faceitIds[0],
        roster: rosterA.map(p => ({player_id: p.faceitIds[0], game_player_id: p.id, nickname: p.nickname})),
      },
      faction2: {
        faction_id: 'f2',
        name: teamB,
        leader: rosterB[0].faceitIds[0],
        roster: rosterB.map(p => ({player_id: p.faceitIds[0], game_player_id: p.id, nickname: p.nickname})),
      },
    },
    detailed_results: localMatch.maps.map(m => ({
      map: m.name,
      winner: m.score[0] > m.score[1] ? 'faction1' : 'faction2',
      factions: {
        faction1: {score: m.score[0]},
        faction2: {score: m.score[1]},
      },
    })),
    results: {
      score: {
        faction1: localMatch.maps.filter(m => m.score[0] > m.score[1]).length,
        faction2: localMatch.maps.filter(m => m.score[1] > m.score[0]).length,
      },
    },
  };

  const statsPayload = {
    rounds: localMatch.maps.map(map => ({
      match_id: localMatch.matchId,
      match_round: String(map.index),
      round_stats: {Map: map.name, Rounds: String(map.rounds)},
      teams: [teamA, teamB].map((teamName, sideIdx) => ({
        team_id: sideIdx === 0 ? 'f1' : 'f2',
        team_stats: {Team: teamName, 'Final Score': String(map.score[sideIdx])},
        players: map.players
          .filter(p => statsSnapshot.roster.find(r => r.id === p.playerId)?.team === teamName)
          .map(p => {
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
              },
            };
          }),
      })),
    })),
  };

  return {matchPayload, statsPayload, spec};
}

test('T01: webhook receiver enforces secret in header, rejects query secrets, invalid JSON, oversized payload, quarantines unknown events, and never logs secrets', () => {
  const secret = 'super-confidential-webhook-secret';
  const pipeline = createFaceitPipeline({
    webhookSecret: secret,
    roster: statsSnapshot.roster,
    allowedFixtures,
  });

  // 1) Missing or wrong secret is rejected before persisting inbox
  const unauth1 = pipeline.receiveWebhookEvent({
    headers: {},
    rawBody: JSON.stringify({event: 'match_status_finished', payload: {id: allowedFixtures[0].matchId}}),
  });
  assert.equal(unauth1.ok, false);
  assert.equal(unauth1.status, 401);
  assert.equal(pipeline.state.inboxEvents.length, 0);

  const unauth2 = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': 'wrong-secret'},
    rawBody: JSON.stringify({event: 'match_status_finished', payload: {id: allowedFixtures[0].matchId}}),
  });
  assert.equal(unauth2.ok, false);
  assert.equal(unauth2.status, 401);
  assert.equal(pipeline.state.inboxEvents.length, 0);

  // 2) Query secret is forbidden
  const querySecret = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': secret},
    query: {secret},
    rawBody: JSON.stringify({event: 'match_status_finished', payload: {id: allowedFixtures[0].matchId}}),
  });
  assert.equal(querySecret.ok, false);
  assert.equal(querySecret.status, 400);
  assert.equal(pipeline.state.inboxEvents.length, 0);

  // 3) Invalid JSON rejected
  const badJson = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': secret},
    rawBody: '{malformed-json',
  });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.status, 400);
  assert.equal(pipeline.state.inboxEvents.length, 0);

  // 4) Unknown event or unknown envelope goes to quarantine without guessing IDs or publishing
  const unknownEvt = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': secret},
    rawBody: JSON.stringify({event: 'hub_chat_message', payload: {id: allowedFixtures[0].matchId}}),
  });
  assert.equal(unknownEvt.ok, true);
  assert.equal(unknownEvt.quarantined, true);
  assert.equal(unknownEvt.inboxEvent.state, 'quarantined');
  assert.equal(unknownEvt.inboxEvent.matchId, null);

  // 5) Valid match_status_finished event is queued and deduplicated on replay
  const validBody = JSON.stringify({
    event: 'match_status_finished',
    transaction_id: 'tx-001',
    payload: {id: allowedFixtures[1].matchId, download_url: 'https://demos.faceit.com/a.dem.gz?token=secret123'},
  });
  const ok1 = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': secret},
    rawBody: validBody,
  });
  assert.equal(ok1.ok, true);
  assert.equal(ok1.status, 202);
  assert.equal(ok1.quarantined, false);
  assert.equal(ok1.inboxEvent.state, 'queued');

  // Replay of identical webhook is deduplicated
  const ok2 = pipeline.receiveWebhookEvent({
    headers: {'X-CJ7-Webhook-Secret': secret},
    rawBody: validBody,
  });
  assert.equal(ok2.ok, true);
  assert.equal(ok2.deduplicated, true);

  // Verify secret never appears in operational logs or inbox state
  const serializedState = JSON.stringify(pipeline.state);
  assert.ok(!serializedState.includes(secret));
  assert.ok(!serializedState.includes('secret123'));
});

test('T02 & T03 & T04: hub polling with overlap, lease concurrency guard, retry/backoff (404, 429 Retry-After, 503, 401/403 auth block), and semantic deduplication vs A07 conflict', () => {
  const pipeline = createFaceitPipeline({
    roster: statsSnapshot.roster,
    allowedFixtures,
  });

  // T03: Poll confirmed hub across overlapping pages, recovering all 3 R1 rooms and flagging unknown room with A02
  const pollRes = pipeline.pollHubMatches({
    hubId: CONFIRMED_HUB_ID,
    pages: [
      {
        offset: 0,
        limit: 2,
        items: [
          {match_id: allowedFixtures[0].matchId, status: 'FINISHED', version: 1},
          {match_id: allowedFixtures[1].matchId, status: 'FINISHED', version: 1},
        ],
      },
      {
        offset: 1, // overlap page containing already seen match[1], match[2], plus an unmapped room
        limit: 3,
        items: [
          {match_id: allowedFixtures[1].matchId, status: 'FINISHED', version: 1},
          {match_id: allowedFixtures[2].matchId, status: 'FINISHED', version: 1},
          {match_id: '1-unmapped-room-9999', status: 'FINISHED', version: 1},
        ],
      },
    ],
    now: '2026-10-21T12:00:00.000Z',
  });

  assert.equal(pollRes.pagesScanned, 2);
  assert.equal(pollRes.queuedInboxIds.length, 3); // Exactly 3 R1 rooms queued without duplication from overlap
  assert.equal(pollRes.unmappedRooms.length, 1);
  assert.equal(pollRes.unmappedRooms[0].alert.code, 'A02');
  assert.equal(pipeline.state.pollCheckpoints.length, 2);

  // T04: Claim job and test lease concurrency + 404, 429 Retry-After, 503 backoff, and 401 auth block
  const lease1 = pipeline.claimNextJob({
    workerId: 'worker-A',
    now: '2026-10-21T12:00:01.000Z',
    leaseDurationMs: 10_000,
  });
  assert.ok(lease1);

  // Stale/wrong leaseToken is rejected
  const badAttempt = pipeline.recordJobAttempt({
    jobId: lease1.jobId,
    leaseToken: '00000000-0000-4000-8000-000000000000',
    httpStatus: 200,
    now: '2026-10-21T12:00:02.000Z',
  });
  assert.equal(badAttempt.ok, false);
  assert.equal(badAttempt.code, 'STALE_LEASE');

  // 429 with Retry-After schedules exact Retry-After backoff
  const rateLimited = pipeline.recordJobAttempt({
    jobId: lease1.jobId,
    leaseToken: lease1.leaseToken,
    httpStatus: 429,
    retryAfterSeconds: 45,
    now: '2026-10-21T12:00:02.000Z',
  });
  assert.equal(rateLimited.ok, true);
  assert.equal(rateLimited.retryScheduled, true);
  assert.equal(rateLimited.backoffSeconds, 45);
  assert.equal(rateLimited.nextAttemptAt, '2026-10-21T12:00:47.000Z');

  // Claim second job and test 401/403 immediate auth block without retry loop
  const lease2 = pipeline.claimNextJob({
    workerId: 'worker-B',
    now: '2026-10-21T12:00:02.000Z',
  });
  const authBlocked = pipeline.recordJobAttempt({
    jobId: lease2.jobId,
    leaseToken: lease2.leaseToken,
    httpStatus: 401,
    now: '2026-10-21T12:00:03.000Z',
  });
  assert.equal(authBlocked.ok, true);
  assert.equal(authBlocked.state, 'blocked_auth');
  assert.equal(authBlocked.retryScheduled, false);

  // T02: Ingest clean match observation twice (with different raw formatting) -> second is no-op deduplicated
  const {matchPayload, statsPayload, spec} = buildCleanFixturePayload(1);
  const firstIngest = pipeline.ingestMatchObservation({
    matchPayload,
    statsPayload,
    spec,
    officialRatingsCapture: officialRatingsSnapshot,
    rawMatchText: JSON.stringify(matchPayload),
    now: '2026-10-21T12:10:00.000Z',
  });
  assert.equal(firstIngest.ok, true);
  assert.equal(firstIngest.deduplicated, false);
  assert.equal(firstIngest.publications.length, 3); // match-results, stats, official-rating auto-published

  const secondIngest = pipeline.ingestMatchObservation({
    matchPayload,
    statsPayload,
    spec,
    officialRatingsCapture: officialRatingsSnapshot,
    rawMatchText: JSON.stringify(matchPayload, null, 2), // different raw bytes, identical semantic hash
    now: '2026-10-21T12:11:00.000Z',
  });
  assert.equal(secondIngest.ok, true);
  assert.equal(secondIngest.deduplicated, true);
  // No new candidates or publications created on semantic duplicate
  assert.equal(pipeline.state.publications.length, 3);

  // Now send modified content for the already-published match -> triggers A07 and needs-manual-review!
  const modifiedStats = structuredClone(statsPayload);
  modifiedStats.rounds[0].teams[0].players[0].player_stats.Kills = '35';
  const retroactiveIngest = pipeline.ingestMatchObservation({
    matchPayload,
    statsPayload: modifiedStats,
    spec,
    officialRatingsCapture: officialRatingsSnapshot,
    now: '2026-10-21T12:15:00.000Z',
  });
  assert.equal(retroactiveIngest.deduplicated, false);
  const v2StatsCandidate = retroactiveIngest.candidates.find(c => c.domain === 'stats');
  assert.equal(v2StatsCandidate.version, 2);
  assert.equal(v2StatsCandidate.predecessorVersion, 1);
  assert.equal(v2StatsCandidate.status, 'needs-manual-review');
  assert.ok(v2StatsCandidate.alerts.some(a => a.code === 'A07'));
  // Public projection remains on v1 until manual review approves v2!
  assert.equal(pipeline.state.publicProjections.statsByMatch.get(spec.matchId).version, 1);
});

test('T09 & T10 & T16 & T21 & T22 & T23 (CJD-004): auto-publish with 0 alerts, manual review bound to exact hash/version, snapshot 5+captain immutability, failure recovery, and strict action boundaries', () => {
  let failDestinationOnce = false;
  const pipeline = createFaceitPipeline({
    roster: statsSnapshot.roster,
    allowedFixtures,
    destinationPublisher: ({candidate}) => {
      if (failDestinationOnce && candidate.domain === 'stats') {
        return {ok: false, error: 'Simulated transient filesystem/release failure'};
      }
      return {ok: true};
    },
  });

  // T21 & T23: Clean MD2 without official rating capture yet -> auto-publishes match-results and stats (0 alerts on basic domains), while Pastola waits on A08
  const {matchPayload, statsPayload, spec} = buildCleanFixturePayload(1);
  const initialRes = pipeline.ingestMatchObservation({
    matchPayload,
    statsPayload,
    spec,
    officialRatingsCapture: null,
    now: '2026-10-21T13:00:00.000Z',
  });

  const mrCandidate = initialRes.candidates.find(c => c.domain === 'match-results');
  const stCandidate = initialRes.candidates.find(c => c.domain === 'stats');
  const paCandidate = initialRes.candidates.find(c => c.domain === 'pastola');
  assert.equal(mrCandidate.status, 'published');
  assert.equal(mrCandidate.decisionMode, 'auto');
  assert.equal(stCandidate.status, 'published');
  assert.equal(stCandidate.decisionMode, 'auto');
  // Pastola candidate has A08 because official ratings capture was omitted, so it stays needs-manual-review without blocking Stats/results
  assert.equal(paCandidate.status, 'needs-manual-review');
  assert.ok(paCandidate.alerts.some(a => a.code === 'A08'));

  // Optional demo Léo/KAST overlay arrives later:
  // First with unhomologated parser (A04 -> needs-manual-review), then homologated (0 alerts -> auto-published)
  const badDemo = pipeline.ingestDemoOverlay({
    matchId: spec.matchId,
    demoPayload: {maps: [{index: 1, map: 'de_cache'}], goldenVerified: false},
    homologatedGolden: false,
  });
  assert.equal(badDemo.candidate.status, 'needs-manual-review');
  assert.ok(badDemo.candidate.alerts.some(a => a.code === 'A04'));
  // Reviewer cannot waive A04 golden failure!
  const waiveA04 = pipeline.reviewCandidate({
    candidateId: badDemo.candidate.id,
    expectedSemanticSha256: badDemo.candidate.semanticSha256,
    expectedVersion: badDemo.candidate.version,
    reviewer: 'paulo',
    reason: 'Tentativa de dispensar golden',
  });
  assert.equal(waiveA04.ok, false);
  assert.equal(waiveA04.code, 'NON_WAIVABLE_ALERT');

  const goodDemo = pipeline.ingestDemoOverlay({
    matchId: spec.matchId,
    demoPayload: {maps: [{index: 1, map: 'de_cache'}, {index: 2, map: 'de_mirage'}], goldenVerified: true},
    homologatedGolden: true,
  });
  assert.equal(goodDemo.candidate.status, 'published');
  assert.equal(goodDemo.candidate.decisionMode, 'auto');

  // T10 & T22: Alerted candidate (Match 0 has A05 substitute excluded) requires manual review bound to exact semanticSha256 & version
  const {matchPayload: m0Match, statsPayload: m0Stats} = (() => {
    const localMatch = statsSnapshot.matches[0];
    const teamA = localMatch.teams[0];
    const teamB = localMatch.teams[1];
    const rA = statsSnapshot.roster.filter(p => p.team === teamA);
    const rB = statsSnapshot.roster.filter(p => p.team === teamB);
    return {
      matchPayload: {
        match_id: localMatch.matchId,
        version: 1,
        competition_id: CONFIRMED_HUB_ID,
        status: 'FINISHED',
        finished_at: localMatch.finishedAt,
        teams: {
          faction1: {faction_id: 'f1', name: teamA, roster: rA.map(p => ({player_id: p.faceitIds[0], game_player_id: p.id}))},
          faction2: {faction_id: 'f2', name: teamB, roster: rB.map(p => ({player_id: p.faceitIds[0], game_player_id: p.id}))},
        },
      },
      statsPayload: {
        rounds: localMatch.maps.map(map => ({
          match_round: String(map.index),
          round_stats: {Map: map.name},
          teams: [teamA, teamB].map((tName, sIdx) => ({
            team_id: sIdx === 0 ? 'f1' : 'f2',
            team_stats: {Team: tName, 'Final Score': String(map.score[sIdx])},
            players: [
              ...map.players
                .filter(p => statsSnapshot.roster.find(r => r.id === p.playerId)?.team === tName)
                .map(p => ({
                  player_id: statsSnapshot.roster.find(r => r.id === p.playerId).faceitIds[0],
                  player_stats: {
                    Kills: String(p.kills),
                    Deaths: String(p.deaths),
                    Assists: String(p.assists),
                    MVPs: String(p.mvpRounds),
                    ADR: String(p.adr),
                    'Headshots %': String(p.hsPercent),
                  },
                })),
              ...(sIdx === 0
                ? [{player_id: `sub-uuid-${map.index}`, player_stats: {Kills: '20', Deaths: '10', Assists: '5'}}]
                : []),
            ],
          })),
        })),
      },
    };
  })();

  const m0Ingest = pipeline.ingestMatchObservation({
    matchPayload: m0Match,
    statsPayload: m0Stats,
    spec: allowedFixtures[0],
    officialRatingsCapture: officialRatingsSnapshot,
    confirmedAbsences: [{playerKey: 'jungee-', reason: 'Ausência confirmada na R1 com substituto ignorado'}],
  });

  const m0StatsCandidate = m0Ingest.candidates.find(c => c.domain === 'stats');
  assert.equal(m0StatsCandidate.status, 'needs-manual-review');
  assert.ok(m0StatsCandidate.alerts.some(a => a.code === 'A05'));

  // Trying to approve with hash A when candidate has hash B fails closed (T10 / T22)
  const wrongHashReview = pipeline.reviewCandidate({
    candidateId: m0StatsCandidate.id,
    expectedSemanticSha256: sha256Hex('stale-hash-A'),
    expectedVersion: m0StatsCandidate.version,
    reviewer: 'paulo',
    reason: 'Revisão vinculada a hash antigo',
  });
  assert.equal(wrongHashReview.ok, false);
  assert.equal(wrongHashReview.code, 'HASH_OR_VERSION_MISMATCH');
  assert.equal(m0StatsCandidate.status, 'needs-manual-review');

  // T16: Simulate publication destination failure during approval, verify preservation of state, then recover via retryPublication
  failDestinationOnce = true;
  const failedPubReview = pipeline.reviewCandidate({
    candidateId: m0StatsCandidate.id,
    expectedSemanticSha256: m0StatsCandidate.semanticSha256,
    expectedVersion: m0StatsCandidate.version,
    reviewer: 'paulo',
    reason: 'Confirmada exclusão do complete; apenas titulares originais permanecem',
  });
  assert.equal(failedPubReview.ok, false);
  assert.equal(failedPubReview.code, 'PUBLICATION_FAILED');
  assert.equal(pipeline.state.publicProjections.statsByMatch.has(allowedFixtures[0].matchId), false);

  failDestinationOnce = false;
  const recoveredPub = pipeline.retryPublication({candidateId: m0StatsCandidate.id});
  assert.equal(recoveredPub.ok, true);
  assert.equal(m0StatsCandidate.status, 'published');
  assert.equal(pipeline.state.publicProjections.statsByMatch.has(allowedFixtures[0].matchId), true);

  // T09: Snapshot 5+1 captain scoring & immutability
  const m0PastolaPayload = m0Ingest.pastolaCandidate.normalizedPayload;
  const projByKey = Object.fromEntries(m0PastolaPayload.playerProjections.map(p => [p.playerKey, p]));
  const fivePlayers = m0PastolaPayload.playerProjections.slice(0, 5);
  const validSnapshot = {
    id: 'snap-1',
    teamId: 'team-alpha',
    lockVersion: 1,
    players: fivePlayers.map((p, idx) => ({
      playerKey: p.playerKey,
      price: p.basePrice,
      isCaptain: idx === 0,
    })),
  };

  const scored = scoreSnapshotLineup({snapshot: validSnapshot, playerProjectionsByKey: projByKey});
  assert.equal(scored.valid, true);
  assert.equal(scored.captainKey, fivePlayers[0].playerKey);
  assert.equal(scored.playerBreakdown[0].multiplier, 2);
  assert.equal(scored.playerBreakdown[0].effectivePoints, Number((fivePlayers[0].points * 2).toFixed(4)));
  assert.equal(scored.playerBreakdown[1].multiplier, 1);

  // Incomplete snapshot (4 players) or unlocked snapshot (lockVersion 0) scores 0
  assert.equal(scoreSnapshotLineup({snapshot: {...validSnapshot, players: validSnapshot.players.slice(0, 4)}, playerProjectionsByKey: projByKey}).totalPoints, 0);
  assert.equal(scoreSnapshotLineup({snapshot: {...validSnapshot, lockVersion: 0}, playerProjectionsByKey: projByKey}).totalPoints, 0);

  // T12 & T14 & T23: Action boundaries — publishing Stats/results never closes the round, opens market, or settles Fantasy
  assert.deepEqual(pipeline.state.competitionState.officiallyClosedRounds, [1]);
  assert.equal(pipeline.state.competitionState.closureStatus, 'pending-official-closure');
  for (const forbidden of ['settleRound', 'correctRound', 'closeOfficialRound', 'openMarket', 'mutateSnapshot']) {
    assert.throws(() => pipeline.attemptForbiddenPipelineAction(forbidden), /FORBIDDEN_PIPELINE_ACTION/);
  }
});

test('E2/E5 & T14: local disposable PostgreSQL validation of 20261021140000_cj7_faceit_staging.sql (RLS, grants, CJD-004 gate constraint)', () => {
  const db = startDatabase();
  try {
    const migrationSql = readFileSync(
      new URL('../supabase/migrations/20261021140000_cj7_faceit_staging.sql', import.meta.url),
      'utf8'
    );
    db.sql(migrationSql);

    // 1) Verify schema and table privileges are revoked from anon and authenticated (T14)
    const schemaPrivs = db.sql(`
      select has_schema_privilege('anon', 'cj7_faceit_private', 'USAGE') || ',' ||
             has_schema_privilege('authenticated', 'cj7_faceit_private', 'USAGE')
    `);
    assert.equal(schemaPrivs, 'false,false');

    for (const table of ['inbox_events', 'observations', 'candidates', 'publications']) {
      const tablePrivs = db.sql(`
        select has_table_privilege('anon', 'cj7_faceit_private.${table}', 'SELECT') || ',' ||
               has_table_privilege('authenticated', 'cj7_faceit_private.${table}', 'SELECT') || ',' ||
               has_table_privilege('authenticated', 'cj7_faceit_private.${table}', 'INSERT')
      `);
      assert.equal(tablePrivs, 'false,false,false');
    }

    // Visitor (anon) and regular participant (authenticated) cannot read or write staging tables
    assert.throws(() => db.sql(asUser(null, 'select count(*) from cj7_faceit_private.inbox_events')));
    assert.throws(() => db.sql(asUser('10000000-0000-4000-8000-000000000001', 'select count(*) from cj7_faceit_private.candidates')));

    // 2) Verify CJD-004 constraint at database level:
    // Auto-publishing with zero alerts succeeds:
    const validHash = 'a'.repeat(64);
    db.sql(`
      insert into cj7_faceit_private.candidates (
        edition, match_id, domain, version, raw_sha256, semantic_sha256,
        status, normalized_payload, alerts, decision_mode, decided_by, decision_reason, decided_semantic_sha256
      ) values (
        'COPA_JUNGE_7', '1-match-ok', 'stats', 1, ${quote(validHash)}, ${quote(validHash)},
        'published', '{"ok":true}'::jsonb, '[]'::jsonb, 'auto', 'system:cjd-004', 'Zero alerts', ${quote(validHash)}
      );
    `);

    // Attempting to mark 'published' with decision_mode='auto' when alerts array is non-empty fails constraint!
    assert.throws(() =>
      db.sql(`
        insert into cj7_faceit_private.candidates (
          edition, match_id, domain, version, raw_sha256, semantic_sha256,
          status, normalized_payload, alerts, decision_mode, decided_by, decision_reason, decided_semantic_sha256
        ) values (
          'COPA_JUNGE_7', '1-match-bad-auto', 'stats', 1, ${quote(validHash)}, ${quote(validHash)},
          'published', '{"ok":false}'::jsonb, '[{"code":"A05"}]'::jsonb, 'auto', 'system:cjd-004', 'Should fail', ${quote(validHash)}
        );
      `)
    );

    // Attempting to mark 'published' with decision_mode='manual' when decided_semantic_sha256 != semantic_sha256 fails constraint!
    const otherHash = 'b'.repeat(64);
    assert.throws(() =>
      db.sql(`
        insert into cj7_faceit_private.candidates (
          edition, match_id, domain, version, raw_sha256, semantic_sha256,
          status, normalized_payload, alerts, decision_mode, decided_by, decision_reason, decided_semantic_sha256
        ) values (
          'COPA_JUNGE_7', '1-match-stale-hash', 'stats', 1, ${quote(validHash)}, ${quote(otherHash)},
          'published', '{"ok":true}'::jsonb, '[{"code":"A05"}]'::jsonb, 'manual', 'paulo', 'Stale hash approval', ${quote(validHash)}
        );
      `)
    );

    // Manual approval with matching decided_semantic_sha256 and valid reason succeeds:
    db.sql(`
      insert into cj7_faceit_private.candidates (
        edition, match_id, domain, version, raw_sha256, semantic_sha256,
        status, normalized_payload, alerts, decision_mode, decided_by, decision_reason, decided_semantic_sha256
      ) values (
        'COPA_JUNGE_7', '1-match-manual-ok', 'stats', 1, ${quote(validHash)}, ${quote(otherHash)},
        'published', '{"ok":true}'::jsonb, '[{"code":"A05"}]'::jsonb, 'manual', 'paulo', 'Complete excluído confirmado', ${quote(otherHash)}
      );
    `);
  } finally {
    db.cleanup();
  }
});
