import {createHash} from 'node:crypto';
import {EDITION} from './cj7-stats.mjs';

export {EDITION};
export const CONFIRMED_HUB_ID = 'abb145db-cb2b-4e46-bb29-dbb250f3d770';
export const CONFIRMED_HUB_NAME = 'CJ7 - FASE DE GRUPOS';
export const DATA_API_SOURCE_KIND = 'faceit-data-api-v4';
export const SCOREBOARD_SOURCE_KIND = 'faceit-public-scoreboard';
export const ADAPTER_VERSION = 'cj7-faceit-adapter-v1';
export const POLICY_VERSION = 'cj-002-p2-v1';
export const IDENTITY_MAP_VERSION = 'cj7-roster30-v1';

export const ALERT_CODES = Object.freeze({
  A01: 'A01', // Completude (campo obrigatório ausente, mapa faltante, placar não final, erro de coleta)
  A02: 'A02', // Identidade (ID desconhecido/ambíguo, orientação A/B ou roster incompatível)
  A03: 'A03', // Discrepância (placares/mapas divergem entre Match e MatchStats ou winner conflita com 1-1)
  A04: 'A04', // Parser/golden (demo/extrator fora do golden ou não homologado)
  A05: 'A05', // Substituto ignorado (complete/substituto excluído de Stats e Pastola)
  A06: 'A06', // Exceção administrativa (W.O., cancelada, abortada ou mapa sem limite comprovado)
  A07: 'A07', // Duplicata/conflito retroativo (mesma chave com hash semântico diferente)
  A08: 'A08', // Fonte oficial necessária (captura manual revisada FACEIT Rating ausente/não revisada ou ato administrativo faltante)
});

const SENSITIVE_FIELD_PATTERNS = [
  /download_url/i,
  /signed_url/i,
  /authorization/i,
  /api[_-]?key/i,
  /secret/i,
  /token/i,
];

function canonicalizeValue(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) {
      sorted[key] = canonicalizeValue(value[key]);
    }
  }
  return sorted;
}

export function canonicalJson(value) {
  return JSON.stringify(canonicalizeValue(value));
}

export function sha256Hex(input) {
  const bytes = typeof input === 'string' ? input : canonicalJson(input);
  return createHash('sha256').update(bytes, 'utf8').digest('hex');
}

export function sanitizeProviderPayload(payload, pathPrefix = '') {
  const sanitizedFields = [];
  function walk(node, currentPath) {
    if (node === null || typeof node !== 'object') {
      if (typeof node === 'string' && /^https?:\/\/.*[?&](token|sig|signature|X-Amz-Signature)=/i.test(node)) {
        sanitizedFields.push(currentPath || '$');
        return node.split('?')[0];
      }
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((item, idx) => walk(item, `${currentPath}[${idx}]`));
    }
    const copy = {};
    for (const [key, val] of Object.entries(node)) {
      const nextPath = currentPath ? `${currentPath}.${key}` : key;
      if (SENSITIVE_FIELD_PATTERNS.some(rx => rx.test(key))) {
        sanitizedFields.push(nextPath);
        continue;
      }
      copy[key] = walk(val, nextPath);
    }
    return copy;
  }
  const sanitized = walk(payload, pathPrefix);
  return {sanitized, sanitizedFields};
}

export function createAlert(code, domain, field, cause, evidence = null) {
  if (!ALERT_CODES[code]) throw new Error(`Unknown alert code: ${code}`);
  return {
    code,
    domain,
    field,
    cause,
    evidence,
  };
}

export function validateOfficialRoster(roster) {
  if (!Array.isArray(roster) || roster.length !== 30) {
    throw new Error('Expected official CJ7 30-player original roster');
  }
  const ids = new Set();
  const byFaceitId = new Map();
  const byStableId = new Map();
  for (const player of roster) {
    if (!player?.id || typeof player.id !== 'string' || !player.team || !Array.isArray(player.faceitIds)) {
      throw new Error('Invalid official roster entry');
    }
    if (ids.has(player.id)) {
      throw new Error(`Duplicate stable player id in roster: ${player.id}`);
    }
    ids.add(player.id);
    byStableId.set(player.id, player);
    if (player.playerKey) byStableId.set(player.playerKey, player);
    for (const fid of player.faceitIds) {
      if (!fid || typeof fid !== 'string') throw new Error(`Invalid FACEIT ID for ${player.id}`);
      if (byFaceitId.has(fid) && byFaceitId.get(fid).id !== player.id) {
        throw new Error(`Ambiguous FACEIT ID ${fid} mapped to multiple official identities`);
      }
      byFaceitId.set(fid, player);
    }
  }
  return {byFaceitId, byStableId};
}

function parseMetricValue(rawValue, {integer = false, max = Infinity, required = false, field = 'metric'} = {}) {
  if (rawValue === undefined || rawValue === null) {
    if (required) {
      return {ok: false, value: null, error: `Missing required metric: ${field}`};
    }
    return {ok: true, value: null};
  }
  if (typeof rawValue === 'boolean' || typeof rawValue === 'object') {
    return {ok: false, value: null, error: `Invalid metric type for ${field}`};
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (trimmed === '' || !/^\d+(?:\.\d+)?$/.test(trimmed)) {
      return {ok: false, value: null, error: `Invalid string metric value for ${field}`};
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > max || (integer && !Number.isInteger(parsed))) {
      return {ok: false, value: null, error: `Out-of-range metric value for ${field}`};
    }
    return {ok: true, value: parsed};
  }
  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue < 0 || rawValue > max || (integer && !Number.isInteger(rawValue))) {
      return {ok: false, value: null, error: `Invalid numeric metric value for ${field}`};
    }
    return {ok: true, value: Object.is(rawValue, -0) ? 0 : rawValue};
  }
  return {ok: false, value: null, error: `Unsupported metric value for ${field}`};
}

function pickStatField(statsObj, keys) {
  if (!statsObj || typeof statsObj !== 'object') return undefined;
  for (const key of keys) {
    if (Object.hasOwn(statsObj, key)) return statsObj[key];
  }
  return undefined;
}

function normalizeTimestampToSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value > 1e11 ? Math.trunc(value / 1000) : Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return Math.trunc(parsed / 1000);
  }
  return null;
}

// Deterministic Next Price calculation matching fantasy_private.next_price / maintenance rules
export function computePastolaNextPrice(basePrice, observedRating) {
  if (typeof basePrice !== 'number' || !Number.isFinite(basePrice)) {
    throw new Error('Invalid basePrice');
  }
  if (observedRating === null || observedRating === undefined) {
    return Number(basePrice.toFixed(1));
  }
  if (typeof observedRating !== 'number' || !Number.isFinite(observedRating) || observedRating < 0) {
    throw new Error('Invalid observedRating for price calculation');
  }
  const maintenance = 0.65 + (basePrice - 5) * 0.035;
  const delta = Math.max(-2.5, Math.min(2.5, (observedRating - maintenance) * 2.2));
  const next = Math.max(4.0, Math.min(30.0, basePrice + delta));
  return Number(next.toFixed(1));
}

function resolveFactionOrientation(matchPayload, statsPayload, spec, byFaceitId, byStableId, alerts) {
  const expectedTeams = spec?.teams;
  if (!Array.isArray(expectedTeams) || expectedTeams.length !== 2 || expectedTeams[0] === expectedTeams[1]) {
    alerts.push(createAlert('A02', 'match-results', 'spec.teams', 'Fixture spec requires two distinct official teams'));
    return null;
  }

  // 1) Explicit reviewed factionMap in spec takes precedence if consistent
  if (spec.factionMap && typeof spec.factionMap === 'object') {
    const f1 = spec.factionMap.faction1;
    const f2 = spec.factionMap.faction2;
    if (
      (f1 === expectedTeams[0] && f2 === expectedTeams[1]) ||
      (f1 === expectedTeams[1] && f2 === expectedTeams[0])
    ) {
      return {
        faction1Team: f1,
        faction2Team: f2,
        inverted: f1 === expectedTeams[1],
        faction1Id: matchPayload?.teams?.faction1?.faction_id || null,
        faction2Id: matchPayload?.teams?.faction2?.faction_id || null,
      };
    }
    alerts.push(createAlert('A02', 'match-results', 'spec.factionMap', 'Reviewed factionMap does not match spec.teams', spec.factionMap));
    return null;
  }

  // 2) Infer strictly from confirmed official roster player IDs in matchPayload.teams.faction1 / faction2
  const inferTeamFromPlayers = players => {
    if (!Array.isArray(players)) return null;
    const foundTeams = new Set();
    for (const p of players) {
      const pid = p?.player_id ?? p?.playerId;
      const gpid = p?.game_player_id ?? p?.steamId64;
      const official = (pid && byFaceitId.get(pid)) || (gpid && byStableId.get(gpid));
      if (official) foundTeams.add(official.team);
    }
    if (foundTeams.size === 1) return [...foundTeams][0];
    if (foundTeams.size > 1) return 'CONFLICT';
    return null;
  };

  let f1Team = inferTeamFromPlayers(matchPayload?.teams?.faction1?.roster);
  let f2Team = inferTeamFromPlayers(matchPayload?.teams?.faction2?.roster);

  if ((!f1Team || !f2Team) && Array.isArray(statsPayload?.rounds) && statsPayload.rounds.length > 0) {
    const r0Teams = statsPayload.rounds[0]?.teams;
    if (Array.isArray(r0Teams) && r0Teams.length === 2) {
      f1Team = f1Team || inferTeamFromPlayers(r0Teams[0]?.players);
      f2Team = f2Team || inferTeamFromPlayers(r0Teams[1]?.players);
    }
  }

  if (f1Team === 'CONFLICT' || f2Team === 'CONFLICT') {
    alerts.push(createAlert('A02', 'match-results', 'teams.roster', 'Mixed official teams detected within a single FACEIT faction'));
    return null;
  }

  if (
    (f1Team === expectedTeams[0] && f2Team === expectedTeams[1]) ||
    (f1Team === expectedTeams[1] && f2Team === expectedTeams[0])
  ) {
    return {
      faction1Team: f1Team,
      faction2Team: f2Team,
      inverted: f1Team === expectedTeams[1],
      faction1Id: matchPayload?.teams?.faction1?.faction_id || null,
      faction2Id: matchPayload?.teams?.faction2?.faction_id || null,
    };
  }

  alerts.push(createAlert('A02', 'match-results', 'teams', 'Unable to confirm A/B orientation from verified roster IDs', {
    expectedTeams,
    inferred: [f1Team, f2Team],
  }));
  return null;
}

/**
 * Pure adapter for FACEIT Data API v4 (/matches/{id} + /matches/{id}/stats).
 * Never performs network I/O, never fabricates StatsCJ envelopes or official ratings.
 */
export function adaptFaceitMatch({
  matchPayload,
  statsPayload,
  spec,
  roster,
  officialRatingsCapture = null,
  collectedAt = '2026-10-21T00:00:00.000Z',
  rawMatchText = null,
  rawStatsText = null,
} = {}) {
  const {byFaceitId, byStableId} = validateOfficialRoster(roster);
  const alerts = [];

  if (!spec || spec.edition !== EDITION || !spec.matchId || !Number.isInteger(spec.round) || spec.round < 1) {
    throw new Error('Invalid or mismatched CJ7 match specification');
  }

  // Handle explicit collection error without turning it into absence or zero
  if (matchPayload?.collectionError || statsPayload?.collectionError) {
    const errInfo = matchPayload?.collectionError || statsPayload?.collectionError;
    alerts.push(createAlert('A01', 'stats', 'collection', 'Provider collection error; data remains pending and never converts to absence or zero', errInfo));
    const semanticPayload = {
      edition: EDITION,
      matchId: spec.matchId,
      round: spec.round,
      status: 'collection-error',
      teams: spec.teams,
      maps: [],
    };
    return {
      edition: EDITION,
      matchId: spec.matchId,
      fixtureId: spec.fixtureId || `r${spec.round}-1`,
      fantasyMatchKey: spec.fantasyMatchKey || `R${spec.round}-M1`,
      round: spec.round,
      teams: [...spec.teams],
      status: 'collection-error',
      isCompletedNormal: false,
      seriesScore: null,
      seriesResult: 'pending',
      maps: [],
      alerts,
      basicDomainsReady: false,
      dependentDomainsPending: ['match-results', 'stats', 'official-rating', 'pastola', 'standings'],
      provenance: {
        sourceKind: DATA_API_SOURCE_KIND,
        adapterVersion: ADAPTER_VERSION,
        policyVersion: POLICY_VERSION,
        identityMapVersion: IDENTITY_MAP_VERSION,
        collectedAt,
        endpoints: {
          match: `https://open.faceit.com/data/v4/matches/${spec.matchId}`,
          stats: `https://open.faceit.com/data/v4/matches/${spec.matchId}/stats`,
        },
        faceitUrl: `https://www.faceit.com/pt/cs2/room/${spec.matchId}`,
        rawSha256: sha256Hex({match: rawMatchText ?? matchPayload, stats: rawStatsText ?? statsPayload}),
        semanticSha256: sha256Hex(semanticPayload),
        sanitizedFields: [],
      },
      audit: {
        excludedParticipants: [],
        starterParticipationByPlayer: {},
      },
      standingsProjection: {
        status: 'PENDING',
        reason: 'Collection error on provider endpoint',
      },
    };
  }

  if (!matchPayload || typeof matchPayload !== 'object') {
    throw new Error('Missing FACEIT matchPayload');
  }

  // Prevent disguised StatsCJ or scoreboard payloads
  if (matchPayload.sourceKind === SCOREBOARD_SOURCE_KIND || matchPayload.success === true || statsPayload?.success === true) {
    throw new Error('Invalid payload envelope: expected native FACEIT Data API v4 payload, not StatsCJ or scoreboard capture');
  }

  const sanitizedMatch = sanitizeProviderPayload(matchPayload, 'match');
  const sanitizedStats = sanitizeProviderPayload(statsPayload ?? {}, 'stats');
  const allSanitizedFields = [...sanitizedMatch.sanitizedFields, ...sanitizedStats.sanitizedFields];

  if (matchPayload.match_id !== spec.matchId) {
    alerts.push(createAlert('A02', 'match-results', 'match_id', 'Match ID mismatch between provider payload and spec', {
      expected: spec.matchId,
      actual: matchPayload.match_id ?? null,
    }));
  }

  if (matchPayload.competition_id && matchPayload.competition_id !== CONFIRMED_HUB_ID) {
    alerts.push(createAlert('A02', 'match-results', 'competition_id', 'Match does not belong to confirmed CJ7 group-stage hub', {
      expected: CONFIRMED_HUB_ID,
      actual: matchPayload.competition_id,
    }));
  }

  const adminException = spec.adminException || null;
  const providerStatus = String(matchPayload.status || '').toUpperCase();
  const isException = Boolean(adminException) || ['WALKOVER', 'CANCELLED', 'ABORTED'].includes(providerStatus);

  const orientation = resolveFactionOrientation(matchPayload, statsPayload, spec, byFaceitId, byStableId, alerts);
  const rawRounds = Array.isArray(statsPayload?.rounds) ? statsPayload.rounds : [];
  const detailedResults = Array.isArray(matchPayload?.detailed_results) ? matchPayload.detailed_results : [];

  const excludedParticipants = [];
  const maps = [];
  const pendingBoundaryMaps = [];
  const seenMapIndices = new Set();
  const seenMapNames = new Set();

  for (let i = 0; i < rawRounds.length; i++) {
    const rawRound = rawRounds[i];
    if (rawRound?.unprovableBoundary === true || rawRound?.round_stats?.BoundaryProvable === false) {
      pendingBoundaryMaps.push({
        rawIndex: i + 1,
        map: rawRound?.round_stats?.Map || null,
        reason: 'Map boundary or competitive completion could not be proven',
      });
      alerts.push(createAlert('A06', 'stats', `rounds[${i}]`, 'Map without provable competitive boundary excluded and kept pending review', {
        rawIndex: i + 1,
      }));
      continue;
    }

    const indexParsed = parseMetricValue(rawRound?.match_round ?? (i + 1), {integer: true, max: 5, required: true, field: 'match_round'});
    const mapIndex = indexParsed.ok && indexParsed.value >= 1 ? indexParsed.value : i + 1;
    const mapName = String(rawRound?.round_stats?.Map ?? rawRound?.map ?? '').trim();

    if (!/^de_[a-z0-9_]+$/.test(mapName)) {
      alerts.push(createAlert('A01', 'match-results', `rounds[${i}].round_stats.Map`, 'Invalid or missing CS2 map name', {mapName}));
      continue;
    }
    if (seenMapIndices.has(mapIndex)) {
      alerts.push(createAlert('A01', 'match-results', `rounds[${i}].match_round`, 'Duplicate map index in series', {mapIndex}));
      continue;
    }
    if (seenMapNames.has(mapName)) {
      alerts.push(createAlert('A01', 'match-results', `rounds[${i}].round_stats.Map`, 'Duplicate map name in MD2 series', {mapName}));
      continue;
    }
    seenMapIndices.add(mapIndex);
    seenMapNames.add(mapName);

    // Resolve map teams & scores
    const roundTeams = Array.isArray(rawRound?.teams) ? rawRound.teams : [];
    if (roundTeams.length !== 2) {
      alerts.push(createAlert('A01', 'stats', `rounds[${i}].teams`, 'Expected two team entries in map stats'));
      continue;
    }

    const resolveSideTeam = teamEntry => {
      if (orientation) {
        if (teamEntry.team_id && orientation.faction1Id && teamEntry.team_id === orientation.faction1Id) {
          return orientation.faction1Team;
        }
        if (teamEntry.team_id && orientation.faction2Id && teamEntry.team_id === orientation.faction2Id) {
          return orientation.faction2Team;
        }
      }
      if (teamEntry.team_id === spec.teams[0] || teamEntry.team_stats?.Team === spec.teams[0]) return spec.teams[0];
      if (teamEntry.team_id === spec.teams[1] || teamEntry.team_stats?.Team === spec.teams[1]) return spec.teams[1];
      const rosterTeams = new Set();
      for (const p of teamEntry.players || []) {
        const pid = p?.player_id ?? p?.playerId;
        const gpid = p?.game_player_id ?? p?.steamId64;
        const off = (pid && byFaceitId.get(pid)) || (gpid && byStableId.get(gpid));
        if (off) rosterTeams.add(off.team);
      }
      if (rosterTeams.size === 1) return [...rosterTeams][0];
      return null;
    };

    const t0Name = resolveSideTeam(roundTeams[0]);
    const t1Name = resolveSideTeam(roundTeams[1]);
    let sideATeamEntry = roundTeams[0];
    let sideBTeamEntry = roundTeams[1];

    if (t0Name === spec.teams[1] && t1Name === spec.teams[0]) {
      sideATeamEntry = roundTeams[1];
      sideBTeamEntry = roundTeams[0];
    } else if (t0Name !== spec.teams[0] || t1Name !== spec.teams[1]) {
      if (orientation?.inverted) {
        sideATeamEntry = roundTeams[1];
        sideBTeamEntry = roundTeams[0];
      } else if (!orientation) {
        continue;
      }
    }

    const rawScoreA = pickStatField(sideATeamEntry.team_stats, ['Final Score', 'score', 'scoreA']);
    const rawScoreB = pickStatField(sideBTeamEntry.team_stats, ['Final Score', 'score', 'scoreB']);
    const parsedScoreA = parseMetricValue(rawScoreA, {integer: true, max: 200, required: true, field: 'scoreA'});
    const parsedScoreB = parseMetricValue(rawScoreB, {integer: true, max: 200, required: true, field: 'scoreB'});

    if (!parsedScoreA.ok || !parsedScoreB.ok || parsedScoreA.value === parsedScoreB.value || parsedScoreA.value + parsedScoreB.value < 1) {
      alerts.push(createAlert('A01', 'match-results', `rounds[${i}].score`, 'Incomplete, tied or invalid final map score', {
        scoreA: rawScoreA ?? null,
        scoreB: rawScoreB ?? null,
      }));
      continue;
    }

    const score = [parsedScoreA.value, parsedScoreB.value];
    const totalRounds = score[0] + score[1];

    // Cross-check with detailed_results if provided on matchPayload
    const detailed = detailedResults[i];
    if (detailed?.factions) {
      const df1Score = parseMetricValue(detailed.factions.faction1?.score, {integer: true, max: 200});
      const df2Score = parseMetricValue(detailed.factions.faction2?.score, {integer: true, max: 200});
      if (df1Score.ok && df2Score.ok && df1Score.value !== null && df2Score.value !== null && orientation) {
        const expectedDetailedScore = orientation.inverted
          ? [df2Score.value, df1Score.value]
          : [df1Score.value, df2Score.value];
        if (expectedDetailedScore[0] !== score[0] || expectedDetailedScore[1] !== score[1]) {
          alerts.push(createAlert('A03', 'match-results', `detailed_results[${i}].score`, 'Discrepancy between Match detailed_results and MatchStats map score', {
            detailedScore: expectedDetailedScore,
            statsScore: score,
          }));
        }
      }
      if (detailed.map && detailed.map !== mapName) {
        alerts.push(createAlert('A03', 'match-results', `detailed_results[${i}].map`, 'Conflicting map name between Match and MatchStats', {
          detailedMap: detailed.map,
          statsMap: mapName,
        }));
      }
    }

    const seenSourceIds = new Set();
    const seenOfficialIds = new Set();
    let excludedCount = 0;
    const mapPlayers = [];
    let mapHasMetricError = false;

    for (const [sideIndex, sideEntry] of [sideATeamEntry, sideBTeamEntry].entries()) {
      const expectedTeam = spec.teams[sideIndex];
      const rawPlayers = Array.isArray(sideEntry?.players) ? sideEntry.players : [];
      if (rawPlayers.length !== 5) {
        alerts.push(createAlert('A01', 'stats', `rounds[${i}].teams[${sideIndex}].players`, 'Expected exactly 5 source players per side', {
          count: rawPlayers.length,
        }));
        mapHasMetricError = true;
      }

      for (const rawPlayer of rawPlayers) {
        const faceitPlayerId = rawPlayer?.player_id ?? rawPlayer?.playerId;
        const explicitStableId = rawPlayer?.game_player_id ?? rawPlayer?.steamId64;
        if (!faceitPlayerId || typeof faceitPlayerId !== 'string') {
          alerts.push(createAlert('A02', 'stats', `rounds[${i}].player_id`, 'Missing source FACEIT player_id'));
          mapHasMetricError = true;
          continue;
        }
        if (seenSourceIds.has(faceitPlayerId)) {
          alerts.push(createAlert('A02', 'stats', `rounds[${i}].player_id`, 'Duplicate source player in map', {faceitPlayerId}));
          mapHasMetricError = true;
          continue;
        }
        seenSourceIds.add(faceitPlayerId);

        // Strict resolution by verified ID only (NEVER by nickname)
        const officialByFaceit = byFaceitId.get(faceitPlayerId);
        const officialBySteam = explicitStableId ? byStableId.get(explicitStableId) : null;

        if (officialByFaceit && officialBySteam && officialByFaceit.id !== officialBySteam.id) {
          alerts.push(createAlert('A02', 'stats', `rounds[${i}].player_id`, 'Conflicting FACEIT UUID and SteamID64 for player', {
            faceitPlayerId,
            explicitStableId,
            resolvedFaceit: officialByFaceit.id,
            resolvedSteam: officialBySteam.id,
          }));
          mapHasMetricError = true;
          continue;
        }

        const official = officialByFaceit || officialBySteam || null;
        if (!official) {
          excludedCount++;
          const exclusion = {
            mapIndex,
            mapName,
            faceitPlayerId,
            observedNickname: rawPlayer?.nickname ?? null,
            side: sideIndex === 0 ? 'teamA' : 'teamB',
            team: expectedTeam,
            reason: 'non-roster-substitute',
          };
          excludedParticipants.push(exclusion);
          alerts.push(createAlert('A05', 'stats', `rounds[${i}].players`, 'Non-roster substitute/complete excluded from public Stats and Pastola', exclusion));
          continue;
        }

        if (seenOfficialIds.has(official.id)) {
          alerts.push(createAlert('A02', 'stats', `rounds[${i}].players`, 'Duplicate official identity in map', {
            playerId: official.id,
            faceitPlayerId,
          }));
          mapHasMetricError = true;
          continue;
        }
        seenOfficialIds.add(official.id);

        if (official.team !== expectedTeam) {
          alerts.push(createAlert('A02', 'stats', `rounds[${i}].players`, 'Official player appeared on wrong team side', {
            playerId: official.id,
            expectedTeam,
            officialTeam: official.team,
          }));
          mapHasMetricError = true;
          continue;
        }

        const pStats = rawPlayer.player_stats ?? rawPlayer;
        const kills = parseMetricValue(pickStatField(pStats, ['Kills', 'kills']), {integer: true, required: true, field: 'kills'});
        const deaths = parseMetricValue(pickStatField(pStats, ['Deaths', 'deaths']), {integer: true, required: true, field: 'deaths'});
        const assists = parseMetricValue(pickStatField(pStats, ['Assists', 'assists']), {integer: true, required: true, field: 'assists'});
        const mvpRounds = parseMetricValue(pickStatField(pStats, ['MVPs', 'mvps', 'mvpRounds']), {integer: true, max: totalRounds, required: false, field: 'mvpRounds'});
        const firstKills = parseMetricValue(pickStatField(pStats, ['First Kills', 'Entry Wins', 'firstKills']), {integer: true, max: totalRounds, required: false, field: 'firstKills'});
        const firstDeaths = parseMetricValue(pickStatField(pStats, ['First Deaths', 'firstDeaths']), {integer: true, max: totalRounds, required: false, field: 'firstDeaths'});
        const enemiesFlashed = parseMetricValue(pickStatField(pStats, ['Enemies Flashed', 'enemiesFlashed']), {integer: true, required: false, field: 'enemiesFlashed'});
        const utilityDamage = parseMetricValue(pickStatField(pStats, ['Utility Damage', 'utilityDamage']), {integer: true, required: false, field: 'utilityDamage'});
        const adr = parseMetricValue(pickStatField(pStats, ['ADR', 'adr']), {integer: false, required: false, field: 'adr'});
        const hsPercent = parseMetricValue(pickStatField(pStats, ['Headshots %', 'hsPercent']), {integer: false, max: 100, required: false, field: 'hsPercent'});

        const checks = [kills, deaths, assists, mvpRounds, firstKills, firstDeaths, enemiesFlashed, utilityDamage, adr, hsPercent];
        const failedCheck = checks.find(c => !c.ok);
        if (failedCheck) {
          alerts.push(createAlert('A01', 'stats', `rounds[${i}].players.${official.id}`, failedCheck.error));
          mapHasMetricError = true;
          continue;
        }

        mapPlayers.push({
          playerId: official.id,
          kills: kills.value,
          deaths: deaths.value,
          assists: assists.value,
          enemiesFlashed: enemiesFlashed.value,
          utilityDamage: utilityDamage.value,
          mvpRounds: mvpRounds.value,
          firstKills: firstKills.value,
          firstDeaths: firstDeaths.value,
          adr: adr.value,
          hsPercent: hsPercent.value,
          statscjRating: null,
          rating: null,
        });
      }
    }

    if (mapHasMetricError) {
      continue;
    }

    maps.push({
      index: mapIndex,
      name: mapName,
      score,
      rounds: totalRounds,
      excludedCount,
      players: mapPlayers,
    });
  }

  maps.sort((a, b) => a.index - b.index);

  // Track starter participation across occurred valid maps
  const matchStarters = roster.filter(p => spec.teams.includes(p.team));
  const starterParticipationByPlayer = {};
  for (const starter of matchStarters) {
    const mapsPlayed = maps.filter(m => m.players.some(p => p.playerId === starter.id)).map(m => m.index);
    starterParticipationByPlayer[starter.id] = {
      playerId: starter.id,
      playerKey: starter.playerKey || starter.nickname,
      team: starter.team,
      mapsPlayed,
      mapsCount: mapsPlayed.length,
      seriesAggregateStatus:
        mapsPlayed.length === 2
          ? 'awaiting-official-series'
          : mapsPlayed.length === 1
            ? 'pending-partial-participation'
            : isException
              ? 'administrative-exception'
              : 'no-participation',
    };
  }

  // Evaluate administrative exceptions (W.O., cancelled, aborted) vs normal MD2
  let status = 'incomplete';
  let isCompletedNormal = false;
  let seriesScore = null;
  let seriesResult = 'pending';
  let administrativeOutcome = null;

  if (isException) {
    const rawType = (adminException?.type || providerStatus || 'cancelled').toLowerCase();
    status = rawType === 'walkover' || rawType === 'wo' ? 'walkover' : rawType === 'aborted' ? 'aborted' : 'cancelled';
    const impededTeam = adminException?.impededTeam || null;
    const reason = adminException?.reason || null;
    const officialActId = adminException?.officialActId || null;

    if (!impededTeam || !spec.teams.includes(impededTeam) || !reason || String(reason).trim().length < 5 || !officialActId) {
      alerts.push(createAlert('A08', 'match-results', 'adminException', 'Administrative exception requires confirmed act, reason and impeded team', {
        impededTeam,
        reason,
        officialActId,
      }));
    } else {
      const winningTeam = spec.teams[0] === impededTeam ? spec.teams[1] : spec.teams[0];
      administrativeOutcome = {
        exceptionType: status,
        impededTeam,
        winningTeam,
        defeatType: 'administrative',
        reason: String(reason).trim(),
        officialActId,
        occurredMapsCount: maps.length,
      };
    }

    alerts.push(createAlert('A06', 'match-results', 'status', `Administrative exception (${status}) requires manual review; occurred maps=${maps.length}`, {
      status,
      impededTeam,
      occurredMaps: maps.map(m => m.name),
      pendingBoundaryMaps,
    }));
  } else {
    // Normal MD2 requires 2 valid final maps with consecutive indices [1, 2]
    if (maps.length !== 2 || maps[0].index !== 1 || maps[1].index !== 2) {
      alerts.push(createAlert('A01', 'match-results', 'maps', 'Normal MD2 requires exactly two valid final maps with indices 1 and 2', {
        validMapsCount: maps.length,
        mapIndices: maps.map(m => m.index),
      }));
      status = 'incomplete';
    } else {
      const hasBlockingAlerts = alerts.some(a => ['A01', 'A02', 'A03'].includes(a.code));
      const aWins = maps.filter(m => m.score[0] > m.score[1]).length;
      const bWins = maps.filter(m => m.score[1] > m.score[0]).length;
      seriesScore = [aWins, bWins];
      seriesResult = aWins === bWins ? 'draw' : aWins > bWins ? spec.teams[0] : spec.teams[1];

      // Check provider results.score / results.winner discrepancy if present
      if (matchPayload.results?.score && orientation) {
        const pf1 = parseMetricValue(matchPayload.results.score.faction1, {integer: true});
        const pf2 = parseMetricValue(matchPayload.results.score.faction2, {integer: true});
        if (pf1.ok && pf2.ok && pf1.value !== null && pf2.value !== null) {
          const expectedSeries = orientation.inverted ? [pf2.value, pf1.value] : [pf1.value, pf2.value];
          if (expectedSeries[0] !== aWins || expectedSeries[1] !== bWins) {
            alerts.push(createAlert('A03', 'match-results', 'results.score', 'Provider results.score disagrees with map wins', {
              providerScore: expectedSeries,
              derivedSeriesScore: seriesScore,
            }));
          }
        }
      }
      if (
        aWins === 1 &&
        bWins === 1 &&
        matchPayload.results?.winner &&
        matchPayload.results.winner !== 'draw' &&
        spec.strictProviderWinnerOnDraw === true
      ) {
        alerts.push(createAlert('A03', 'match-results', 'results.winner', 'Provider declared a winner on a 1-1 MD2 draw', {
          providerWinner: matchPayload.results.winner,
          seriesScore,
        }));
      }

      if (!alerts.some(a => ['A01', 'A02', 'A03'].includes(a.code)) && !hasBlockingAlerts) {
        status = 'completed';
        isCompletedNormal = true;
      } else {
        status = 'incomplete';
      }
    }
  }

  const finishedAt = normalizeTimestampToSeconds(matchPayload.finished_at ?? matchPayload.finishedAt);
  if (isCompletedNormal && !finishedAt) {
    alerts.push(createAlert('A01', 'match-results', 'finished_at', 'Missing valid finished_at timestamp on completed match'));
    status = 'incomplete';
    isCompletedNormal = false;
  }

  // Standings / Classificatory projection (E1-08: BLOCKED for W.O. or partial/cancelled/aborted)
  const standingsProjection = isException
    ? {
        status: 'BLOCKED',
        blockedBy: ['Q07-R', 'Q08-R'],
        reason: 'Classificatory score and round differential for W.O./cancelled/aborted matches are BLOCKED pending Q07-R/Q08-R decision',
        administrativeOutcome,
      }
    : isCompletedNormal
      ? {
          status: 'READY',
          teamA: spec.teams[0],
          teamB: spec.teams[1],
          seriesScore,
          points: {
            [spec.teams[0]]: seriesScore[0],
            [spec.teams[1]]: seriesScore[1],
          },
          isDraw: seriesScore[0] === 1 && seriesScore[1] === 1,
        }
      : {
          status: 'PENDING',
          reason: 'Series is not a completed valid MD2',
        };

  // Evaluate official series rating integration (E1-03 / T07)
  let officialRatingsResult = {
    status: isException ? 'not-applicable-exception' : 'pending-official-rating',
    seriesRatings: [],
    ratingSource: null,
  };

  if (!isException) {
    if (!officialRatingsCapture) {
      alerts.push(createAlert('A08', 'official-rating', 'officialRatingsCapture', 'Manual reviewed FACEIT scoreboard rating capture not provided yet; Pastola domain remains pending without blocking basic Stats/results'));
    } else {
      officialRatingsResult = integrateReviewedOfficialRatings({
        capture: officialRatingsCapture,
        matchId: spec.matchId,
        maps,
        roster,
        starterParticipationByPlayer,
        alerts,
      });
    }
  }

  // Apply map-level official ratings if capture succeeded
  const finalMaps = maps.map(map => {
    const capMap = officialRatingsResult.maps?.find(m => m.index === map.index);
    if (!capMap) return map;
    return {
      ...map,
      players: map.players.map(p => ({
        ...p,
        rating: capMap.players.find(cp => cp.playerId === p.playerId)?.rating ?? null,
      })),
    };
  });

  const basicAlerts = alerts.filter(a => ['match-results', 'stats'].includes(a.domain));
  const basicDomainsReady = isCompletedNormal && basicAlerts.length === 0;
  const dependentDomainsPending = [];
  if (!basicDomainsReady) {
    dependentDomainsPending.push('match-results', 'stats');
  }
  if (!isException && officialRatingsResult.status !== 'validated') {
    dependentDomainsPending.push('official-rating', 'pastola');
  }
  if (standingsProjection.status !== 'READY') {
    dependentDomainsPending.push('standings');
  }

  const semanticPayload = {
    edition: EDITION,
    matchId: spec.matchId,
    round: spec.round,
    teams: [...spec.teams],
    status,
    seriesScore,
    seriesResult,
    finishedAt,
    maps: finalMaps,
    administrativeOutcome,
    seriesRatings: officialRatingsResult.seriesRatings,
  };

  const rawSha256 = sha256Hex({
    match: rawMatchText ?? sanitizedMatch.sanitized,
    stats: rawStatsText ?? sanitizedStats.sanitized,
  });
  const semanticSha256 = sha256Hex(semanticPayload);

  return {
    edition: EDITION,
    matchId: spec.matchId,
    fixtureId: spec.fixtureId || `r${spec.round}-1`,
    fantasyMatchKey: spec.fantasyMatchKey || `R${spec.round}-M1`,
    round: spec.round,
    teams: [...spec.teams],
    status,
    isCompletedNormal,
    seriesScore,
    seriesResult,
    finishedAt,
    source: `https://open.faceit.com/data/v4/matches/${spec.matchId}/stats`,
    faceitUrl: `https://www.faceit.com/pt/cs2/room/${spec.matchId}`,
    maps: finalMaps,
    seriesRatings: officialRatingsResult.seriesRatings,
    ratingSource: officialRatingsResult.ratingSource,
    administrativeOutcome,
    standingsProjection,
    alerts,
    basicDomainsReady,
    dependentDomainsPending,
    provenance: {
      sourceKind: DATA_API_SOURCE_KIND,
      adapterVersion: ADAPTER_VERSION,
      policyVersion: POLICY_VERSION,
      identityMapVersion: IDENTITY_MAP_VERSION,
      collectedAt,
      endpoints: {
        match: `https://open.faceit.com/data/v4/matches/${spec.matchId}`,
        stats: `https://open.faceit.com/data/v4/matches/${spec.matchId}/stats`,
      },
      faceitUrl: `https://www.faceit.com/pt/cs2/room/${spec.matchId}`,
      rawSha256,
      semanticSha256,
      sanitizedFields: allSanitizedFields,
    },
    audit: {
      excludedParticipants,
      pendingBoundaryMaps,
      starterParticipationByPlayer,
    },
  };
}

/**
 * Validates and integrates a manual reviewed FACEIT public scoreboard capture (E1-03 / T07).
 * Strictly rejects StatsCJ, map averages, faction.rating, Elo, Rating Léo, or unreviewed captures.
 */
export function integrateReviewedOfficialRatings({
  capture,
  matchId,
  maps,
  roster,
  starterParticipationByPlayer = {},
  alerts = [],
} = {}) {
  const reject = (field, cause, evidence = null) => {
    alerts.push(createAlert('A08', 'official-rating', field, cause, evidence));
    return {status: 'rejected', seriesRatings: [], maps: [], ratingSource: null};
  };

  if (!capture || typeof capture !== 'object') {
    return reject('capture', 'Missing official rating capture');
  }

  // Reject alternative or unreviewed sources (StatsCJ, map average, faction.rating, Elo, Rating Léo)
  if (capture.sourceKind !== SCOREBOARD_SOURCE_KIND || capture.metric !== 'FACEIT Rating') {
    return reject('sourceKind', 'Only faceit-public-scoreboard with metric FACEIT Rating is accepted for official rating', {
      sourceKind: capture.sourceKind ?? null,
      metric: capture.metric ?? null,
    });
  }
  if (capture.reviewed === false || capture.derivedFromMapAverage === true || capture.derivedFromFactionRating === true) {
    return reject('reviewed', 'Unreviewed capture or derived average/faction rating rejected');
  }
  if (capture.schemaVersion !== 1 || capture.edition !== EDITION) {
    return reject('edition', 'Invalid schemaVersion or edition on official rating capture');
  }
  if (!/^[a-f0-9]{64}$/.test(String(capture.referenceSha256 || ''))) {
    return reject('referenceSha256', 'Missing or invalid referenceSha256 on official rating capture');
  }

  const matchCapture = Array.isArray(capture.matches)
    ? capture.matches.find(m => m.matchId === matchId)
    : capture.matchId === matchId
      ? capture
      : null;

  if (!matchCapture) {
    return reject('matches', `No official rating capture found for match ${matchId}`);
  }

  const expectedUrl = `https://www.faceit.com/pt/cs2/room/${matchId}/scoreboard`;
  if (matchCapture.source !== expectedUrl) {
    return reject('source', 'Unreviewed or mismatched scoreboard URL', {
      expected: expectedUrl,
      actual: matchCapture.source ?? null,
    });
  }
  if (
    typeof matchCapture.observedAt !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(matchCapture.observedAt) ||
    !Number.isFinite(Date.parse(matchCapture.observedAt))
  ) {
    return reject('observedAt', 'Invalid observedAt timestamp on official rating capture');
  }
  const refHash = matchCapture.referenceSha256 ?? capture.referenceSha256;
  if (!/^[a-f0-9]{64}$/.test(String(refHash || ''))) {
    return reject('referenceSha256', 'Missing match referenceSha256');
  }

  const rosterIds = new Set(roster.map(p => p.id));
  const participantIds = [...new Set(maps.flatMap(m => m.players.map(p => p.playerId)))];

  if (!Array.isArray(matchCapture.seriesRatings)) {
    return reject('seriesRatings', 'Missing seriesRatings array');
  }

  const seenSeriesPlayers = new Set();
  const normalizedSeriesRatings = [];
  let hasPendingSeriesPlayer = false;

  for (const entry of matchCapture.seriesRatings) {
    if (!entry?.playerId || !rosterIds.has(entry.playerId)) {
      return reject('seriesRatings.playerId', 'Non-roster or unknown playerId in seriesRatings', {
        playerId: entry?.playerId ?? null,
      });
    }
    if (seenSeriesPlayers.has(entry.playerId)) {
      return reject('seriesRatings.playerId', 'Duplicate playerId in seriesRatings', {playerId: entry.playerId});
    }
    seenSeriesPlayers.add(entry.playerId);

    const starterParticipation = starterParticipationByPlayer[entry.playerId];
    // If starter played only 1 map of a 2-map series, aggregate must remain pending (never averaged or invented)
    if (starterParticipation && starterParticipation.mapsCount === 1 && maps.length === 2) {
      if (entry.rating !== null) {
        return reject(
          `seriesRatings.${entry.playerId}`,
          'Starter who played only 1 map of an MD2 cannot receive a manufactured all-maps series rating; keep null/awaiting-official-series',
          {playerId: entry.playerId, rating: entry.rating}
        );
      }
      hasPendingSeriesPlayer = true;
      normalizedSeriesRatings.push({
        playerId: entry.playerId,
        rating: null,
        status: 'awaiting-official-series',
      });
      continue;
    }

    if (entry.rating === null && entry.status === 'awaiting-official-series') {
      hasPendingSeriesPlayer = true;
      normalizedSeriesRatings.push({
        playerId: entry.playerId,
        rating: null,
        status: 'awaiting-official-series',
      });
      continue;
    }

    const parsedRating = parseMetricValue(entry.rating, {integer: false, max: 10, required: true, field: 'rating'});
    if (!parsedRating.ok || typeof entry.rating !== 'number') {
      return reject(`seriesRatings.${entry.playerId}`, 'Invalid official series rating value', {rating: entry.rating});
    }

    normalizedSeriesRatings.push({
      playerId: entry.playerId,
      rating: parsedRating.value,
      status: 'official-series',
    });
  }

  for (const pid of participantIds) {
    if (!seenSeriesPlayers.has(pid)) {
      return reject('seriesRatings', 'Missing series rating entry for match participant', {playerId: pid});
    }
  }

  const normalizedMaps = [];
  if (Array.isArray(matchCapture.maps) && matchCapture.maps.length === maps.length) {
    for (const map of maps) {
      const rawMap = matchCapture.maps.find(m => m.index === map.index && m.map === map.name);
      if (!rawMap || rawMap.source !== `${expectedUrl}?matchRound=${map.index}` || !Array.isArray(rawMap.players)) {
        return reject(`maps[${map.index}]`, 'Invalid map rating source or structure in scoreboard capture');
      }
      const mapPlayers = [];
      for (const mp of map.players) {
        const found = rawMap.players.find(p => p.playerId === mp.playerId);
        if (!found || typeof found.rating !== 'number' || !Number.isFinite(found.rating) || found.rating < 0) {
          return reject(`maps[${map.index}].players`, 'Missing or invalid map rating for participant', {playerId: mp.playerId});
        }
        mapPlayers.push({playerId: mp.playerId, rating: Object.is(found.rating, -0) ? 0 : found.rating});
      }
      normalizedMaps.push({
        index: map.index,
        map: map.name,
        source: rawMap.source,
        players: mapPlayers,
      });
    }
  }

  if (hasPendingSeriesPlayer) {
    alerts.push(createAlert(
      'A08',
      'pastola',
      'seriesRatings',
      'One or more participants are awaiting official series rating (e.g. partial 1-map participation); Pastola settlement remains pending review'
    ));
  }

  return {
    status: hasPendingSeriesPlayer ? 'pending-official-rating' : 'validated',
    seriesRatings: normalizedSeriesRatings.sort((a, b) => a.playerId.localeCompare(b.playerId)),
    maps: normalizedMaps,
    ratingSource: {
      kind: SCOREBOARD_SOURCE_KIND,
      label: 'FACEIT Rating',
      url: expectedUrl,
      observedAt: matchCapture.observedAt,
      referenceSha256: refHash,
      precision: 'displayed-2-decimal',
    },
  };
}

/**
 * Builds the Pastola (Fantasy CJ7) candidate & price/point projection for a match.
 * Enforces CJD-001 (W.O. = 0 pts + preservePrice), CJD-002 (cancelled/aborted = 0 pts + preservePrice),
 * CJD-003 (substitutes ignored, never transfer points to starters), and E1-04 (observed 0.00 rating != absence/W.O.).
 */
export function buildPastolaMatchCandidate({
  adaptedMatch,
  roster,
  basePricesByPlayerKey = {},
  confirmedAbsences = [],
} = {}) {
  if (!adaptedMatch || adaptedMatch.edition !== EDITION) {
    throw new Error('Valid adaptedMatch required to build Pastola candidate');
  }
  if (adaptedMatch.status === 'collection-error') {
    return {
      status: 'blocked-collection-error',
      readyForImport: false,
      matchKey: adaptedMatch.fantasyMatchKey,
      faceitId: adaptedMatch.matchId,
      playerProjections: [],
      alerts: adaptedMatch.alerts,
    };
  }

  const matchupRoster = roster.filter(p => adaptedMatch.teams.includes(p.team));
  const isException = ['walkover', 'cancelled', 'aborted'].includes(adaptedMatch.status);

  if (isException) {
    const reason = adaptedMatch.administrativeOutcome?.reason || `Administrative ${adaptedMatch.status}`;
    const playerProjections = matchupRoster.map(player => {
      const playerKey = player.playerKey || player.nickname;
      const basePrice = basePricesByPlayerKey[playerKey] ?? 10.0;
      return {
        playerId: player.id,
        playerKey,
        team: player.team,
        status: 'administrative-exception',
        exceptionType: adaptedMatch.status,
        observedRating: null,
        points: 0,
        preservePrice: true,
        basePrice,
        projectedPrice: basePrice,
        estimatedVariation: 0,
      };
    });

    return {
      status: 'needs-manual-review',
      readyForImport: Boolean(adaptedMatch.administrativeOutcome),
      matchKey: adaptedMatch.fantasyMatchKey,
      faceitId: adaptedMatch.matchId,
      matchStatus: 'cancelled',
      reason,
      records: [],
      absentPlayers: [],
      playerProjections,
      alerts: adaptedMatch.alerts,
    };
  }

  // Normal played match
  const absenceMap = new Map();
  for (const abs of confirmedAbsences) {
    if (abs?.playerKey && typeof abs.reason === 'string' && abs.reason.trim().length >= 5) {
      absenceMap.set(abs.playerKey, abs.reason.trim());
    }
  }

  const records = [];
  const absentPlayers = [];
  const playerProjections = [];
  const alerts = [...adaptedMatch.alerts];

  for (const player of matchupRoster) {
    const playerKey = player.playerKey || player.nickname;
    const basePrice = basePricesByPlayerKey[playerKey] ?? 10.0;
    const seriesEntry = adaptedMatch.seriesRatings?.find(r => r.playerId === player.id);
    const participation = adaptedMatch.audit?.starterParticipationByPlayer?.[player.id];

    if (absenceMap.has(playerKey)) {
      if (participation?.mapsCount > 0) {
        alerts.push(createAlert('A08', 'pastola', `absent_players.${playerKey}`, 'Starter who played a map cannot be marked as full absence'));
      }
      absentPlayers.push({player_key: playerKey, reason: absenceMap.get(playerKey)});
      playerProjections.push({
        playerId: player.id,
        playerKey,
        team: player.team,
        status: 'confirmed-absent',
        observedRating: null,
        points: 0,
        preservePrice: true,
        basePrice,
        projectedPrice: basePrice,
        estimatedVariation: 0,
      });
      continue;
    }

    if (seriesEntry && typeof seriesEntry.rating === 'number' && Number.isFinite(seriesEntry.rating)) {
      // Note: observedRating === 0 is a real measurement (preservePrice: false, normal price variation!)
      const nextPrice = computePastolaNextPrice(basePrice, seriesEntry.rating);
      records.push({
        player_key: playerKey,
        rating: seriesEntry.rating,
        granularity: 'serie',
        map: null,
      });
      playerProjections.push({
        playerId: player.id,
        playerKey,
        team: player.team,
        status: 'played-rated',
        observedRating: seriesEntry.rating,
        points: Number(seriesEntry.rating.toFixed(4)),
        preservePrice: false,
        basePrice,
        projectedPrice: nextPrice,
        estimatedVariation: Number((nextPrice - basePrice).toFixed(1)),
      });
    } else {
      alerts.push(createAlert('A08', 'pastola', `records.${playerKey}`, 'Missing official FACEIT series rating or confirmed administrative absence', {
        playerId: player.id,
        playerKey,
        mapsPlayed: participation?.mapsPlayed ?? [],
      }));
      playerProjections.push({
        playerId: player.id,
        playerKey,
        team: player.team,
        status: 'awaiting-official-series',
        observedRating: null,
        points: null,
        preservePrice: null,
        basePrice,
        projectedPrice: null,
        estimatedVariation: null,
      });
    }
  }

  const pastolaAlerts = alerts.filter(a => ['pastola', 'official-rating', 'match-results', 'stats'].includes(a.domain));
  return {
    status: pastolaAlerts.length === 0 ? 'validated-no-alerts' : 'needs-manual-review',
    readyForImport: pastolaAlerts.length === 0,
    matchKey: adaptedMatch.fantasyMatchKey,
    faceitId: adaptedMatch.matchId,
    matchStatus: 'played',
    sourceUrl: `https://www.faceit.com/pt/cs2/room/${adaptedMatch.matchId}/scoreboard`,
    ratingRule: 'faceit-series-v1',
    records,
    absentPlayers,
    playerProjections,
    alerts,
  };
}
