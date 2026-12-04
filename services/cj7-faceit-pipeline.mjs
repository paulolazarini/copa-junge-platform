import {randomUUID, timingSafeEqual} from 'node:crypto';
import {
  EDITION,
  CONFIRMED_HUB_ID,
  ADAPTER_VERSION,
  POLICY_VERSION,
  IDENTITY_MAP_VERSION,
  ALERT_CODES,
  adaptFaceitMatch,
  buildPastolaMatchCandidate,
  computePastolaNextPrice,
  createAlert,
  sanitizeProviderPayload,
  sha256Hex,
} from './cj7-faceit-adapter.mjs';

export const ALLOWED_WEBHOOK_EVENTS = Object.freeze(['match_status_finished', 'match_demo_ready']);
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;
export const NON_WAIVABLE_ALERT_CODES = Object.freeze(['A01', 'A02', 'A03', 'A04']);

function constantTimeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Scores an immutable Pastola 5+1 captain snapshot against a Pastola match/round candidate (T09).
 * - Requires lockVersion > 0, exactly 5 unique players, and 1 captain among those 5;
 * - Incomplete or invalid snapshot scores 0;
 * - Captain doubles points only (never doubles price variation);
 * - FACEIT room leader has zero effect on snapshot captain.
 */
export function scoreSnapshotLineup({snapshot, playerProjectionsByKey = {}} = {}) {
  if (!snapshot || typeof snapshot !== 'object' || !(snapshot.lockVersion > 0)) {
    return {valid: false, reason: 'unconfirmed-or-unlocked-snapshot', totalPoints: 0, playerBreakdown: []};
  }
  const players = Array.isArray(snapshot.players) ? snapshot.players : [];
  if (players.length !== 5) {
    return {valid: false, reason: 'incomplete-lineup', totalPoints: 0, playerBreakdown: []};
  }
  const uniqueKeys = new Set(players.map(p => p?.playerKey).filter(Boolean));
  const captains = players.filter(p => p?.isCaptain === true);
  if (uniqueKeys.size !== 5 || captains.length !== 1) {
    return {valid: false, reason: 'invalid-captain-or-duplicate-player', totalPoints: 0, playerBreakdown: []};
  }

  let totalPoints = 0;
  const playerBreakdown = [];
  for (const slot of players) {
    const proj = playerProjectionsByKey[slot.playerKey];
    const basePoints = proj && typeof proj.points === 'number' && Number.isFinite(proj.points) ? proj.points : 0;
    const multiplier = slot.isCaptain ? 2 : 1;
    const effectivePoints = Number((basePoints * multiplier).toFixed(4));
    totalPoints = Number((totalPoints + effectivePoints).toFixed(4));
    playerBreakdown.push({
      playerKey: slot.playerKey,
      isCaptain: Boolean(slot.isCaptain),
      basePoints,
      multiplier,
      effectivePoints,
      projectedPrice: proj?.projectedPrice ?? slot.price ?? null,
      preservePrice: proj?.preservePrice ?? null,
    });
  }

  return {
    valid: true,
    snapshotId: snapshot.id || null,
    teamId: snapshot.teamId || null,
    lockVersion: snapshot.lockVersion,
    captainKey: captains[0].playerKey,
    totalPoints,
    playerBreakdown,
  };
}

/**
 * Creates a deterministic, in-memory injectable FACEIT integration pipeline (E2/E3/E5/E6).
 * Never performs remote network or remote Supabase calls.
 */
export function createFaceitPipeline({
  webhookSecret = 'test-cj7-webhook-secret-key',
  roster = [],
  allowedFixtures = [],
  destinationPublisher = null,
} = {}) {
  const fixtureByMatchId = new Map();
  const fixtureById = new Map();
  for (const fx of allowedFixtures) {
    if (fx?.matchId) fixtureByMatchId.set(fx.matchId, fx);
    if (fx?.fixtureId) fixtureById.set(fx.fixtureId, fx);
  }

  const state = {
    inboxEvents: [],
    observations: [],
    candidates: [],
    publications: [],
    pollCheckpoints: [],
    operationalLogs: [],
    publicProjections: {
      matchResults: new Map(),
      statsByMatch: new Map(),
      officialRatingsByMatch: new Map(),
      demoLeoByMatch: new Map(),
      pastolaCandidatesByMatch: new Map(),
    },
    competitionState: {
      officiallyClosedRounds: [1],
      marketStatus: 'FECHADA',
      closureStatus: 'pending-official-closure',
      snapshots: [],
    },
  };

  function logEvent(entry) {
    const {sanitized} = sanitizeProviderPayload(entry);
    state.operationalLogs.push({
      at: entry.at || new Date().toISOString(),
      ...sanitized,
    });
  }

  /**
   * E2 / T01: Authenticated webhook receiver with constant-time secret check,
   * query-secret rejection, size limit, quarantine for unknown envelopes, and deduplication.
   */
  function receiveWebhookEvent({
    headers = {},
    query = {},
    rawBody = '',
    now = '2026-10-21T12:00:00.000Z',
    correlationId = randomUUID(),
  } = {}) {
    // Never allow secrets in query params
    if (query && Object.keys(query).some(k => /secret|token|key|sig/i.test(k))) {
      logEvent({at: now, correlationId, action: 'webhook_rejected', reason: 'secret_in_query_forbidden', status: 400});
      return {ok: false, status: 400, code: 'SECRET_IN_QUERY_FORBIDDEN'};
    }

    const headerSecret =
      headers['x-cj7-webhook-secret'] ??
      headers['X-CJ7-Webhook-Secret'] ??
      headers['x-webhook-secret'] ??
      null;

    if (!constantTimeEquals(headerSecret, webhookSecret)) {
      logEvent({at: now, correlationId, action: 'webhook_rejected', reason: 'invalid_webhook_secret', status: 401});
      return {ok: false, status: 401, code: 'UNAUTHORIZED'};
    }

    const rawString = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody ?? '');
    if (Buffer.byteLength(rawString, 'utf8') > MAX_WEBHOOK_BODY_BYTES) {
      logEvent({at: now, correlationId, action: 'webhook_rejected', reason: 'payload_too_large', status: 413});
      return {ok: false, status: 413, code: 'PAYLOAD_TOO_LARGE'};
    }

    let parsed;
    try {
      parsed = typeof rawBody === 'string' ? JSON.parse(rawBody) : structuredClone(rawBody);
    } catch {
      logEvent({at: now, correlationId, action: 'webhook_rejected', reason: 'invalid_json', status: 400});
      return {ok: false, status: 400, code: 'INVALID_JSON'};
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      logEvent({at: now, correlationId, action: 'webhook_rejected', reason: 'invalid_envelope', status: 400});
      return {ok: false, status: 400, code: 'INVALID_ENVELOPE'};
    }

    const {sanitized, sanitizedFields} = sanitizeProviderPayload(parsed);
    const payloadSha256 = sha256Hex(sanitized);
    const eventType = String(parsed.event ?? parsed.event_type ?? 'unknown');
    const providerEventId = typeof parsed.transaction_id === 'string' ? parsed.transaction_id : (parsed.event_id ?? null);

    // Check deduplication in inbox
    const existing = state.inboxEvents.find(
      e => e.source === 'webhook' && e.eventType === eventType && e.payloadSha256 === payloadSha256
    );
    if (existing) {
      logEvent({at: now, correlationId, action: 'webhook_deduplicated', inboxId: existing.id, payloadSha256});
      return {ok: true, status: 200, deduplicated: true, inboxEvent: existing};
    }

    // Controlled quarantine for unknown event types or missing canonical payload.id
    const matchId = typeof parsed.payload?.id === 'string' ? parsed.payload.id : null;
    const isAllowedEvent = ALLOWED_WEBHOOK_EVENTS.includes(eventType) && Boolean(matchId);

    const inboxEvent = {
      id: randomUUID(),
      edition: EDITION,
      source: 'webhook',
      eventType,
      providerEventId,
      matchId: isAllowedEvent ? matchId : null,
      payloadSha256,
      sanitizedPayload: sanitized,
      sanitizedFields,
      state: isAllowedEvent ? 'queued' : 'quarantined',
      attempts: 0,
      maxAttempts: 5,
      nextAttemptAt: now,
      leaseOwner: null,
      leaseToken: null,
      leaseExpiresAt: null,
      correlationId,
      lastError: isAllowedEvent ? null : 'Unknown event type or unverified webhook envelope structure',
      receivedAt: now,
      updatedAt: now,
    };

    state.inboxEvents.push(inboxEvent);
    logEvent({
      at: now,
      correlationId,
      action: isAllowedEvent ? 'webhook_queued' : 'webhook_quarantined',
      inboxId: inboxEvent.id,
      eventType,
      matchId: inboxEvent.matchId,
      payloadSha256,
    });

    return {
      ok: true,
      status: 202,
      deduplicated: false,
      quarantined: !isAllowedEvent,
      inboxEvent,
    };
  }

  /**
   * E3 / T03: Poll confirmed CJ7 group-stage hub with overlap pagination and durable checkpointing.
   * Does not stop early when encountering a known room ID; flags unknown rooms with A02 instead of guessing.
   */
  function pollHubMatches({
    hubId = CONFIRMED_HUB_ID,
    pages = [],
    now = '2026-10-21T12:05:00.000Z',
    correlationId = randomUUID(),
  } = {}) {
    if (hubId !== CONFIRMED_HUB_ID) {
      throw new Error(`Unconfirmed hub ID: expected ${CONFIRMED_HUB_ID}`);
    }

    const discoveredRoomIds = [];
    const queuedInboxIds = [];
    const unmappedRooms = [];
    let pagesScanned = 0;

    for (const page of pages) {
      const items = Array.isArray(page?.items) ? page.items : [];
      pagesScanned++;

      for (const item of items) {
        const matchId = item?.match_id ?? item?.matchId;
        if (!matchId || typeof matchId !== 'string') continue;
        if (!discoveredRoomIds.includes(matchId)) {
          discoveredRoomIds.push(matchId);
        }

        const mappedFixture = fixtureByMatchId.get(matchId);
        if (!mappedFixture) {
          unmappedRooms.push({
            matchId,
            status: 'pending-fixture-link',
            alert: createAlert(
              'A02',
              'match-results',
              'match_id',
              'Hub room is not linked to an approved CJ7 fixture; never auto-link by time proximity or nickname',
              {matchId}
            ),
          });
          continue;
        }

        const sanitizedItem = sanitizeProviderPayload(item);
        const payloadSha256 = sha256Hex({matchId, status: item.status ?? 'FINISHED', version: item.version ?? 1});
        const existing = state.inboxEvents.find(
          e => e.matchId === matchId && e.payloadSha256 === payloadSha256 && e.state !== 'quarantined'
        );
        if (existing) continue;

        const inboxEvent = {
          id: randomUUID(),
          edition: EDITION,
          source: 'poll',
          eventType: 'match_status_finished',
          providerEventId: null,
          matchId,
          payloadSha256,
          sanitizedPayload: sanitizedItem.sanitized,
          sanitizedFields: sanitizedItem.sanitizedFields,
          state: 'queued',
          attempts: 0,
          maxAttempts: 5,
          nextAttemptAt: now,
          leaseOwner: null,
          leaseToken: null,
          leaseExpiresAt: null,
          correlationId,
          lastError: null,
          receivedAt: now,
          updatedAt: now,
        };
        state.inboxEvents.push(inboxEvent);
        queuedInboxIds.push(inboxEvent.id);
      }

      // Persist checkpoint only after durable ingestion of the page batch
      state.pollCheckpoints.push({
        hubId,
        pageIndex: pagesScanned - 1,
        offset: page?.offset ?? (pagesScanned - 1) * 20,
        limit: page?.limit ?? 20,
        ingestedCount: items.length,
        persistedAt: now,
        correlationId,
      });
    }

    return {
      hubId,
      pagesScanned,
      discoveredRoomIds,
      queuedInboxIds,
      unmappedRooms,
      checkpoint: state.pollCheckpoints.at(-1) || null,
    };
  }

  /**
   * E2/E3 / T04: Short transactional lease claim with generation token and expiration.
   */
  function claimNextJob({
    workerId = 'worker-1',
    now = '2026-10-21T12:00:00.000Z',
    leaseDurationMs = 30_000,
  } = {}) {
    const nowMs = Date.parse(now);
    const job = state.inboxEvents.find(e => {
      if (e.state === 'queued' && Date.parse(e.nextAttemptAt) <= nowMs) return true;
      if (e.state === 'leased' && e.leaseExpiresAt && Date.parse(e.leaseExpiresAt) <= nowMs) return true;
      return false;
    });

    if (!job) return null;

    job.state = 'leased';
    job.leaseOwner = workerId;
    job.leaseToken = randomUUID();
    job.leaseExpiresAt = new Date(nowMs + leaseDurationMs).toISOString();
    job.updatedAt = now;

    return {
      jobId: job.id,
      matchId: job.matchId,
      eventType: job.eventType,
      leaseOwner: job.leaseOwner,
      leaseToken: job.leaseToken,
      leaseExpiresAt: job.leaseExpiresAt,
      attempts: job.attempts,
    };
  }

  /**
   * E3 / T04: Handles retry/backoff/quarantine/auth-block for provider HTTP outcomes.
   */
  function recordJobAttempt({
    jobId,
    leaseToken,
    httpStatus = 200,
    retryAfterSeconds = null,
    error = null,
    now = '2026-10-21T12:00:05.000Z',
  } = {}) {
    const job = state.inboxEvents.find(e => e.id === jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);
    if (job.state !== 'leased' || job.leaseToken !== leaseToken || Date.parse(job.leaseExpiresAt) < Date.parse(now)) {
      return {ok: false, code: 'STALE_LEASE', reason: 'Lease token expired or superseded by another worker'};
    }

    job.attempts += 1;
    job.updatedAt = now;

    // 401 / 403 blocks immediately without looping or hunting for secrets
    if (httpStatus === 401 || httpStatus === 403) {
      job.state = 'blocked_auth';
      job.leaseOwner = null;
      job.leaseToken = null;
      job.leaseExpiresAt = null;
      job.lastError = `Provider authentication/scope blocked (HTTP ${httpStatus}); retry loop halted`;
      return {ok: true, state: job.state, retryScheduled: false};
    }

    // Retryable statuses: 404 (delayed stats after finished), 429 (rate limit), 503/5xx, or timeout
    if ([404, 408, 429, 500, 502, 503, 504].includes(httpStatus) || error) {
      if (job.attempts >= job.maxAttempts) {
        job.state = 'quarantined';
        job.leaseOwner = null;
        job.leaseToken = null;
        job.leaseExpiresAt = null;
        job.lastError = error || `Exhausted ${job.maxAttempts} attempts (last HTTP ${httpStatus})`;
        return {ok: true, state: job.state, retryScheduled: false};
      }

      const backoffSeconds =
        httpStatus === 429 && typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0
          ? retryAfterSeconds
          : Math.min(300, Math.pow(2, job.attempts) * 5);

      job.state = 'queued';
      job.leaseOwner = null;
      job.leaseToken = null;
      job.leaseExpiresAt = null;
      job.nextAttemptAt = new Date(Date.parse(now) + backoffSeconds * 1000).toISOString();
      job.lastError = error || `Retryable HTTP ${httpStatus}`;
      return {
        ok: true,
        state: job.state,
        retryScheduled: true,
        backoffSeconds,
        nextAttemptAt: job.nextAttemptAt,
      };
    }

    job.state = 'processed';
    job.leaseOwner = null;
    job.leaseToken = null;
    job.leaseExpiresAt = null;
    job.lastError = null;
    return {ok: true, state: job.state, retryScheduled: false};
  }

  function publishCandidateToDestinations(candidate, now, officialRatingSha256 = null) {
    const manifest = {
      edition: EDITION,
      matchId: candidate.matchId,
      fixtureId: candidate.fixtureId,
      domain: candidate.domain,
      candidateId: candidate.id,
      candidateVersion: candidate.version,
      semanticSha256: candidate.semanticSha256,
      rawSha256: candidate.rawSha256,
      policyVersion: candidate.policyVersion,
      adapterVersion: ADAPTER_VERSION,
      decisionMode: candidate.decisionMode,
      decidedBy: candidate.decidedBy,
      officialRatingSha256,
      publishedAt: now,
    };

    const receipts = {};
    if (typeof destinationPublisher === 'function') {
      const customResult = destinationPublisher({candidate, manifest, state});
      if (customResult?.ok === false) {
        receipts.destination = {
          status: 'failed_preserved_previous',
          error: customResult.error || 'Destination write failed',
          at: now,
        };
        return {ok: false, manifest, receipts};
      }
    }

    // Apply only to permitted static projection domains (never settles Fantasy or closes round)
    if (candidate.domain === 'match-results') {
      state.publicProjections.matchResults.set(candidate.matchId, {
        matchId: candidate.matchId,
        fixtureId: candidate.fixtureId,
        round: candidate.normalizedPayload.round,
        teams: candidate.normalizedPayload.teams,
        status: candidate.normalizedPayload.status,
        seriesScore: candidate.normalizedPayload.seriesScore,
        seriesResult: candidate.normalizedPayload.seriesResult,
        maps: candidate.normalizedPayload.maps.map(m => ({
          index: m.index,
          map: m.name,
          score: m.score,
        })),
        semanticSha256: candidate.semanticSha256,
        version: candidate.version,
      });
      receipts['data/cj7-match-results'] = {status: 'applied', version: candidate.version, semanticSha256: candidate.semanticSha256, at: now};
    } else if (candidate.domain === 'stats') {
      state.publicProjections.statsByMatch.set(candidate.matchId, {
        matchId: candidate.matchId,
        round: candidate.normalizedPayload.round,
        teams: candidate.normalizedPayload.teams,
        finishedAt: candidate.normalizedPayload.finishedAt,
        source: candidate.normalizedPayload.source,
        faceitUrl: candidate.normalizedPayload.faceitUrl,
        maps: candidate.normalizedPayload.maps,
        semanticSha256: candidate.semanticSha256,
        version: candidate.version,
      });
      receipts['data/cj7-stats.json'] = {status: 'applied', version: candidate.version, semanticSha256: candidate.semanticSha256, at: now};
    } else if (candidate.domain === 'official-rating') {
      state.publicProjections.officialRatingsByMatch.set(candidate.matchId, {
        matchId: candidate.matchId,
        seriesRatings: candidate.normalizedPayload.seriesRatings,
        ratingSource: candidate.normalizedPayload.ratingSource,
        semanticSha256: candidate.semanticSha256,
        version: candidate.version,
      });
      receipts['data/cj7-faceit-ratings.json'] = {status: 'applied', version: candidate.version, semanticSha256: candidate.semanticSha256, at: now};
    } else if (candidate.domain === 'demo-leo') {
      state.publicProjections.demoLeoByMatch.set(candidate.matchId, {
        matchId: candidate.matchId,
        overlay: candidate.normalizedPayload,
        semanticSha256: candidate.semanticSha256,
        version: candidate.version,
      });
      receipts['data/cj7-rating-leo.json'] = {status: 'applied', version: candidate.version, semanticSha256: candidate.semanticSha256, at: now};
    }

    const publication = {
      id: randomUUID(),
      edition: EDITION,
      matchId: candidate.matchId,
      domain: candidate.domain,
      candidateId: candidate.id,
      candidateVersion: candidate.version,
      semanticSha256: candidate.semanticSha256,
      decisionMode: candidate.decisionMode,
      policyVersion: candidate.policyVersion,
      validatorVersion: ADAPTER_VERSION,
      officialRatingSha256,
      manifest,
      receipts,
      publishedAt: now,
    };
    state.publications.push(publication);
    return {ok: true, publication, manifest, receipts};
  }

  /**
   * E2/E5/E6: Ingests provider payload, deduplicates by semantic hash, creates monotonic candidates,
   * and enforces CJD-004 gate (0 alerts -> auto-publish; >=1 alert -> needs-manual-review).
   */
  function ingestMatchObservation({
    matchPayload,
    statsPayload,
    spec: explicitSpec = null,
    officialRatingsCapture = null,
    basePricesByPlayerKey = {},
    confirmedAbsences = [],
    rawMatchText = null,
    rawStatsText = null,
    leaseToken = null,
    jobId = null,
    now = '2026-10-21T12:10:00.000Z',
  } = {}) {
    if (jobId) {
      const job = state.inboxEvents.find(e => e.id === jobId);
      if (!job || job.state !== 'leased' || job.leaseToken !== leaseToken || Date.parse(job.leaseExpiresAt) < Date.parse(now)) {
        return {ok: false, code: 'STALE_LEASE', reason: 'Worker lease expired or superseded before candidate projection'};
      }
    }

    const matchId = explicitSpec?.matchId ?? matchPayload?.match_id;
    const spec = explicitSpec || fixtureByMatchId.get(matchId);
    if (!spec) {
      throw new Error(`No approved fixture specification for matchId: ${matchId}`);
    }

    // Check if another matchId was already bound to this fixtureId (conflict A07)
    const conflictingRoomCandidate = state.candidates.find(
      c => c.fixtureId === spec.fixtureId && c.matchId !== spec.matchId && c.status !== 'rejected'
    );

    const adapted = adaptFaceitMatch({
      matchPayload,
      statsPayload,
      spec,
      roster,
      officialRatingsCapture,
      collectedAt: now,
      rawMatchText,
      rawStatsText,
    });

    if (conflictingRoomCandidate) {
      adapted.alerts.push(createAlert(
        'A07',
        'match-results',
        'fixtureId',
        'Conflicting FACEIT room claimed for an already bound fixture',
        {fixtureId: spec.fixtureId, existingMatchId: conflictingRoomCandidate.matchId, incomingMatchId: spec.matchId}
      ));
    }

    // Check semantic deduplication for the 'stats' domain
    const existingObservation = state.observations.find(
      o => o.edition === EDITION && o.matchId === spec.matchId && o.semanticSha256 === adapted.provenance.semanticSha256
    );
    if (existingObservation) {
      const existingCandidates = state.candidates.filter(c => c.observationId === existingObservation.id);
      const existingPublications = state.publications.filter(
        p => p.matchId === spec.matchId && p.semanticSha256 === adapted.provenance.semanticSha256
      );
      if (jobId) {
        recordJobAttempt({jobId, leaseToken, httpStatus: 200, now});
      }
      return {
        ok: true,
        deduplicated: true,
        observation: existingObservation,
        candidates: existingCandidates,
        publications: existingPublications,
        adapted,
      };
    }

    const sanitizedRaw = sanitizeProviderPayload({match: matchPayload, stats: statsPayload});
    const observation = {
      id: randomUUID(),
      edition: EDITION,
      matchId: spec.matchId,
      endpoint: adapted.provenance.endpoints.stats,
      sourceKind: adapted.provenance.sourceKind,
      providerVersion: matchPayload?.version ?? 1,
      providerFinishedAt: adapted.finishedAt ? new Date(adapted.finishedAt * 1000).toISOString() : null,
      collectedAt: now,
      rawSha256: adapted.provenance.rawSha256,
      semanticSha256: adapted.provenance.semanticSha256,
      adapterVersion: ADAPTER_VERSION,
      identityMapVersion: IDENTITY_MAP_VERSION,
      rulesVersion: POLICY_VERSION,
      sanitizedRaw: sanitizedRaw.sanitized,
      sanitizedFields: sanitizedRaw.sanitizedFields,
    };
    state.observations.push(observation);

    // Check if there is an already published candidate for this matchId with a DIFFERENT semantic hash -> retroactive change A07!
    const previousPublishedStats = state.candidates
      .filter(c => c.matchId === spec.matchId && c.domain === 'stats' && c.status === 'published')
      .at(-1);

    if (previousPublishedStats && previousPublishedStats.semanticSha256 !== adapted.provenance.semanticSha256) {
      adapted.alerts.push(createAlert(
        'A07',
        'stats',
        'semanticSha256',
        'Retroactive modification of already-published match data requires manual review',
        {
          previousVersion: previousPublishedStats.version,
          previousSemanticSha256: previousPublishedStats.semanticSha256,
          incomingSemanticSha256: adapted.provenance.semanticSha256,
        }
      ));
      adapted.alerts.push(createAlert(
        'A07',
        'match-results',
        'semanticSha256',
        'Retroactive modification of already-published match results requires manual review',
        {
          previousVersion: previousPublishedStats.version,
          previousSemanticSha256: previousPublishedStats.semanticSha256,
          incomingSemanticSha256: adapted.provenance.semanticSha256,
        }
      ));
    }

    const createdCandidates = [];
    const createdPublications = [];

    // Helper to create domain candidate and apply CJD-004 gate
    const createDomainCandidate = (domain, domainPayload, domainAlerts, forceStatus = null) => {
      const priorForDomain = state.candidates.filter(c => c.matchId === spec.matchId && c.domain === domain);
      const nextVersion = priorForDomain.length ? Math.max(...priorForDomain.map(c => c.version)) + 1 : 1;
      const predecessorVersion = priorForDomain.length ? priorForDomain.at(-1).version : null;
      const domainSemanticSha256 = sha256Hex({domain, matchId: spec.matchId, payload: domainPayload});

      let status = forceStatus;
      let decisionMode = null;
      let decidedBy = null;
      let decidedSemanticSha256 = null;
      let decidedAt = null;

      if (!status) {
        if (domainAlerts.length === 0) {
          // CJD-004: 0 alerts -> validated-no-alerts & auto-publish (except 'pastola' which prepares candidate for admin import/settle)
          status = domain === 'pastola' ? 'validated-no-alerts' : 'published';
          decisionMode = 'auto';
          decidedBy = 'system:cjd-004';
          decidedSemanticSha256 = domainSemanticSha256;
          decidedAt = now;
        } else {
          status = 'needs-manual-review';
        }
      }

      const candidate = {
        id: randomUUID(),
        edition: EDITION,
        matchId: spec.matchId,
        fixtureId: adapted.fixtureId,
        fantasyMatchKey: adapted.fantasyMatchKey,
        domain,
        version: nextVersion,
        predecessorVersion,
        observationId: observation.id,
        rawSha256: adapted.provenance.rawSha256,
        semanticSha256: domainSemanticSha256,
        status,
        normalizedPayload: domainPayload,
        coverage: {
          mapsCount: adapted.maps.length,
          isCompletedNormal: adapted.isCompletedNormal,
        },
        alerts: domainAlerts,
        policyVersion: POLICY_VERSION,
        decisionMode,
        decidedBy,
        decisionReason: decisionMode === 'auto' ? 'Zero deterministic alerts (CJD-004 auto-gate)' : null,
        resolvedAlerts: [],
        decidedSemanticSha256,
        decidedAt,
        createdAt: now,
        updatedAt: now,
      };

      state.candidates.push(candidate);
      createdCandidates.push(candidate);

      if (status === 'published') {
        const pubResult = publishCandidateToDestinations(
          candidate,
          now,
          adapted.ratingSource?.referenceSha256 ?? null
        );
        if (!pubResult.ok) {
          // Preserve last valid projection and revert candidate to validated-no-alerts pending retry
          candidate.status = 'validated-no-alerts';
        } else {
          createdPublications.push(pubResult.publication);
        }
      }

      return candidate;
    };

    const basicAlerts = adapted.alerts.filter(a => ['match-results', 'stats'].includes(a.domain));
    createDomainCandidate('match-results', adapted, basicAlerts);
    createDomainCandidate('stats', adapted, basicAlerts);

    // Official rating domain candidate (only when capture was provided)
    if (officialRatingsCapture) {
      const ratingAlerts = adapted.alerts.filter(a => ['official-rating', 'match-results', 'stats'].includes(a.domain));
      createDomainCandidate('official-rating', {
        matchId: spec.matchId,
        seriesRatings: adapted.seriesRatings,
        ratingSource: adapted.ratingSource,
      }, ratingAlerts);
    }

    // Standings domain candidate (BLOCKED for W.O./cancelled/aborted per E1-08)
    if (adapted.standingsProjection.status === 'BLOCKED') {
      createDomainCandidate(
        'standings',
        adapted.standingsProjection,
        adapted.alerts.filter(a => a.code === 'A06' || a.code === 'A08'),
        'blocked'
      );
    }

    // Pastola candidate (never auto-settles; prepares candidate in staging)
    const pastolaCandidatePayload = buildPastolaMatchCandidate({
      adaptedMatch: adapted,
      roster,
      basePricesByPlayerKey,
      confirmedAbsences,
    });
    const pastolaCandidate = createDomainCandidate(
      'pastola',
      pastolaCandidatePayload,
      pastolaCandidatePayload.alerts,
      pastolaCandidatePayload.alerts.length === 0 ? 'validated-no-alerts' : 'needs-manual-review'
    );
    state.publicProjections.pastolaCandidatesByMatch.set(spec.matchId, pastolaCandidate);

    if (jobId) {
      recordJobAttempt({jobId, leaseToken, httpStatus: 200, now});
    }

    return {
      ok: true,
      deduplicated: false,
      observation,
      candidates: createdCandidates,
      publications: createdPublications,
      adapted,
      pastolaCandidate,
    };
  }

  /**
   * E4/E5 / T21 / T22: Ingests optional demo Léo/KAST overlay.
   * When golden/validator is homologated and 0 alerts occur, auto-publishes without manual per-map review.
   * When parser is not homologated or golden check fails, emits A04 and requires manual review / blocks.
   */
  function ingestDemoOverlay({
    matchId,
    demoPayload,
    homologatedGolden = true,
    now = '2026-10-21T12:20:00.000Z',
  } = {}) {
    const spec = fixtureByMatchId.get(matchId);
    if (!spec) throw new Error(`Unknown matchId for demo overlay: ${matchId}`);

    const alerts = [];
    if (!homologatedGolden || demoPayload?.goldenVerified === false) {
      alerts.push(createAlert(
        'A04',
        'demo-leo',
        'parserVersion',
        'Demo parser/extractor is not golden-homologated or failed tri-state KAST/damage audit'
      ));
    }
    if (!Array.isArray(demoPayload?.maps) || demoPayload.maps.length === 0) {
      alerts.push(createAlert('A01', 'demo-leo', 'maps', 'Demo overlay contains no valid map extractions'));
    }

    const sanitizedDemo = sanitizeProviderPayload(demoPayload ?? {});
    const semanticSha256 = sha256Hex({domain: 'demo-leo', matchId, payload: sanitizedDemo.sanitized});

    // Deduplicate identical demo overlay so match_demo_ready never duplicates ratings or publications
    const existingCandidate = state.candidates.find(
      c => c.matchId === matchId && c.domain === 'demo-leo' && c.semanticSha256 === semanticSha256
    );
    if (existingCandidate) {
      return {ok: true, deduplicated: true, candidate: existingCandidate};
    }

    const prior = state.candidates.filter(c => c.matchId === matchId && c.domain === 'demo-leo');
    const version = prior.length ? Math.max(...prior.map(c => c.version)) + 1 : 1;
    const status = alerts.length === 0 ? 'published' : 'needs-manual-review';

    const candidate = {
      id: randomUUID(),
      edition: EDITION,
      matchId,
      fixtureId: spec.fixtureId,
      fantasyMatchKey: spec.fantasyMatchKey,
      domain: 'demo-leo',
      version,
      predecessorVersion: prior.length ? prior.at(-1).version : null,
      observationId: null,
      rawSha256: sha256Hex(sanitizedDemo.sanitized),
      semanticSha256,
      status,
      normalizedPayload: sanitizedDemo.sanitized,
      coverage: {mapsCount: demoPayload?.maps?.length ?? 0},
      alerts,
      policyVersion: POLICY_VERSION,
      decisionMode: alerts.length === 0 ? 'auto' : null,
      decidedBy: alerts.length === 0 ? 'system:cjd-004' : null,
      decisionReason: alerts.length === 0 ? 'Golden-homologated demo overlay without alerts' : null,
      resolvedAlerts: [],
      decidedSemanticSha256: alerts.length === 0 ? semanticSha256 : null,
      decidedAt: alerts.length === 0 ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    state.candidates.push(candidate);
    let publication = null;
    if (status === 'published') {
      const pubRes = publishCandidateToDestinations(candidate, now);
      publication = pubRes.publication || null;
    }

    return {ok: true, deduplicated: false, candidate, publication};
  }

  /**
   * E5 / T10 / T22: Manual review of an alerted candidate.
   * Strictly bound to expectedSemanticSha256 and expectedVersion:
   * a decision for hash A NEVER promotes or settles hash B.
   * Hard contract blocks (A01, A02, A03, A04, or BLOCKED standings Q07-R/Q08-R) cannot be waived.
   */
  function reviewCandidate({
    candidateId,
    expectedSemanticSha256,
    expectedVersion,
    reviewer,
    reason,
    action = 'approve',
    now = '2026-10-21T12:30:00.000Z',
  } = {}) {
    const candidate = state.candidates.find(c => c.id === candidateId);
    if (!candidate) {
      return {ok: false, code: 'CANDIDATE_NOT_FOUND'};
    }
    if (!reviewer || String(reviewer).trim().length < 2 || !reason || String(reason).trim().length < 5) {
      return {ok: false, code: 'INVALID_REVIEW_METADATA', reason: 'Reviewer identity and justification (>=5 chars) required'};
    }
    if (candidate.semanticSha256 !== expectedSemanticSha256 || candidate.version !== expectedVersion) {
      return {
        ok: false,
        code: 'HASH_OR_VERSION_MISMATCH',
        reason: 'Candidate content or version changed since review started; decision for hash A cannot promote hash B',
        expectedSemanticSha256,
        actualSemanticSha256: candidate.semanticSha256,
        expectedVersion,
        actualVersion: candidate.version,
      };
    }

    if (action === 'reject') {
      candidate.status = 'rejected';
      candidate.decisionMode = 'manual';
      candidate.decidedBy = String(reviewer).trim();
      candidate.decisionReason = String(reason).trim();
      candidate.decidedSemanticSha256 = candidate.semanticSha256;
      candidate.decidedAt = now;
      candidate.updatedAt = now;
      return {ok: true, candidate};
    }

    if (candidate.status === 'blocked' || candidate.domain === 'standings') {
      return {
        ok: false,
        code: 'CONTRACT_BLOCKED',
        reason: 'Candidate is BLOCKED by unresolved contract (e.g. Q07-R/Q08-R classificatory representation) and cannot be promoted even by manual reviewer',
      };
    }

    // Check non-waivable alert codes
    const nonWaivable = candidate.alerts.filter(a => NON_WAIVABLE_ALERT_CODES.includes(a.code));
    if (nonWaivable.length > 0) {
      return {
        ok: false,
        code: 'NON_WAIVABLE_ALERT',
        reason: `Alerts ${nonWaivable.map(a => a.code).join(', ')} (completeness/identity/discrepancy/golden) require fixing data rather than manual waiver`,
        alerts: nonWaivable,
      };
    }

    // A08 cannot be waived if required official rating capture or administrative act is missing
    const a08Alerts = candidate.alerts.filter(a => a.code === ALERT_CODES.A08);
    if (a08Alerts.length > 0) {
      return {
        ok: false,
        code: 'MISSING_OFFICIAL_SOURCE',
        reason: 'Alert A08 (missing reviewed official rating source or missing administrative act) cannot be waived without providing the required source',
        alerts: a08Alerts,
      };
    }

    // Valid manual approval for A05 (substitute excluded), A06 (confirmed administrative exception), or A07 (retroactive revision)
    candidate.decisionMode = 'manual';
    candidate.decidedBy = String(reviewer).trim();
    candidate.decisionReason = String(reason).trim();
    candidate.resolvedAlerts = candidate.alerts.map(a => ({
      ...a,
      resolvedBy: candidate.decidedBy,
      resolvedAt: now,
      resolutionHash: candidate.semanticSha256,
    }));
    candidate.decidedSemanticSha256 = candidate.semanticSha256;
    candidate.decidedAt = now;
    candidate.updatedAt = now;

    if (candidate.domain === 'pastola') {
      candidate.status = 'validated-no-alerts';
      return {ok: true, candidate, publication: null};
    }

    candidate.status = 'published';
    const pubResult = publishCandidateToDestinations(candidate, now);
    if (!pubResult.ok) {
      candidate.status = 'needs-manual-review';
      return {ok: false, code: 'PUBLICATION_FAILED', candidate, receipts: pubResult.receipts};
    }

    return {ok: true, candidate, publication: pubResult.publication};
  }

  /**
   * E5 / T16: Retry publication for a candidate whose destination write previously failed.
   */
  function retryPublication({candidateId, now = '2026-10-21T12:35:00.000Z'} = {}) {
    const candidate = state.candidates.find(c => c.id === candidateId);
    if (!candidate) return {ok: false, code: 'CANDIDATE_NOT_FOUND'};
    if (candidate.decidedSemanticSha256 !== candidate.semanticSha256) {
      return {ok: false, code: 'UNDECIDED_CANDIDATE'};
    }
    const existingPub = state.publications.find(
      p => p.candidateId === candidate.id && p.semanticSha256 === candidate.semanticSha256
    );
    if (existingPub) {
      return {ok: true, deduplicated: true, publication: existingPub};
    }
    candidate.status = 'published';
    const pubResult = publishCandidateToDestinations(candidate, now);
    if (!pubResult.ok) {
      candidate.status = 'validated-no-alerts';
      return {ok: false, code: 'PUBLICATION_FAILED', receipts: pubResult.receipts};
    }
    return {ok: true, deduplicated: false, publication: pubResult.publication};
  }

  /**
   * E6 / T14 / T23: Explicit boundary guard — worker/pipeline can NEVER perform administrative settlement,
   * round closure, market opening, snapshot mutation, or Pick'em/Apostuca writes.
   */
  function attemptForbiddenPipelineAction(actionName) {
    throw new Error(
      `FORBIDDEN_PIPELINE_ACTION: Pipeline worker is strictly prohibited from executing '${actionName}' (reserved for separate administrative flow)`
    );
  }

  return {
    state,
    receiveWebhookEvent,
    pollHubMatches,
    claimNextJob,
    recordJobAttempt,
    ingestMatchObservation,
    ingestDemoOverlay,
    reviewCandidate,
    retryPublication,
    scoreSnapshotLineup,
    computePastolaNextPrice,
    attemptForbiddenPipelineAction,
  };
}
