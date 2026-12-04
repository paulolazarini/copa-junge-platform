/**
 * Reviewed public CJ7 match results.
 *
 * Keep match identity, team orientation, room URL and both map scores together.
 * Agenda, standings and team pages consume this registry. Raw player statistics
 * remain in their dedicated, reviewed snapshots and are not copied here.
 */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CJ7MatchResults = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const MATCHES = Object.freeze([
    Object.freeze({
      id: 'r1-1',
      edition: 'COPA_JUNGE_7',
      round: 1,
      teamA: 'imb4',
      teamB: 'iagolas',
      faceitRoomId: '1-53532e21-cdad-42ab-9d65-acabe3c08549',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-53532e21-cdad-42ab-9d65-acabe3c08549',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-53532e21-cdad-42ab-9d65-acabe3c08549/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 8, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=b7o08t8Kjzc' }),
        Object.freeze({ map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 7, highlightsUrl: 'https://www.youtube.com/watch?v=s1H4zTuNoAU' }),
      ]),
    }),
    Object.freeze({
      id: 'r1-2',
      edition: 'COPA_JUNGE_7',
      round: 1,
      teamA: 'lbasqueira',
      teamB: 'jubalecsttv',
      faceitRoomId: '1-60e17d36-0e3a-40d2-af02-0cfee29302d5',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-60e17d36-0e3a-40d2-af02-0cfee29302d5',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-60e17d36-0e3a-40d2-af02-0cfee29302d5/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_ancient', name: 'Ancient', teamAScore: 10, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=vUMAo4E9ox8' }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 10, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=8pB8rNqQbZk' }),
      ]),
    }),
    Object.freeze({
      id: 'r1-3',
      edition: 'COPA_JUNGE_7',
      round: 1,
      teamA: 'umone1',
      teamB: 'daftzera',
      faceitRoomId: '1-7629a8de-427a-45fa-a883-d12cfcd9fd65',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-7629a8de-427a-45fa-a883-d12cfcd9fd65',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-7629a8de-427a-45fa-a883-d12cfcd9fd65/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_cache', name: 'Cache', teamAScore: 7, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=Hw6ri2ELDfk' }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 16, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=OoFKiTwUGjI' }),
      ]),
    }),
    Object.freeze({
      id: 'r2-1',
      edition: 'COPA_JUNGE_7',
      round: 2,
      teamA: 'jubalecsttv',
      teamB: 'daftzera',
      faceitRoomId: '1-8f78f554-9ccb-4355-8047-de13dfea8364',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-8f78f554-9ccb-4355-8047-de13dfea8364',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-8f78f554-9ccb-4355-8047-de13dfea8364/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_cache', name: 'Cache', teamAScore: 10, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=0YyQfjvnp90' }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 6, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=0QmQCONfsH4' }),
      ]),
    }),
    Object.freeze({
      id: 'r2-2',
      edition: 'COPA_JUNGE_7',
      round: 2,
      teamA: 'iagolas',
      teamB: 'umone1',
      faceitRoomId: '1-63325c77-038d-4523-9bed-fa8913b6ba0a',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-63325c77-038d-4523-9bed-fa8913b6ba0a',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-63325c77-038d-4523-9bed-fa8913b6ba0a/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 10, teamBScore: 13, highlightsUrl: 'https://www.youtube.com/watch?v=8--8-T2TJwk' }),
        Object.freeze({ map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 7, highlightsUrl: 'https://www.youtube.com/watch?v=EVLudhT85Hs' }),
      ]),
    }),
    Object.freeze({
      id: 'r2-3',
      edition: 'COPA_JUNGE_7',
      round: 2,
      teamA: 'imb4',
      teamB: 'lbasqueira',
      faceitRoomId: '1-e159c56d-af29-4e8b-bace-7a8ab0249c01',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-e159c56d-af29-4e8b-bace-7a8ab0249c01',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-e159c56d-af29-4e8b-bace-7a8ab0249c01/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 11, highlightsUrl: 'https://drive.google.com/file/d/12wHv6TdlDYXKmw9odP5OFarp8pUnnUzl/preview' }),
        Object.freeze({ map: 'de_nuke', name: 'Nuke', teamAScore: 0, teamBScore: 13, highlightsUrl: 'https://drive.google.com/file/d/1Q1jyehj_1OtUBS_Zte4VDYi37cyKJAMD/preview' }),
      ]),
    }),
    Object.freeze({
      id: 'r3-1',
      edition: 'COPA_JUNGE_7',
      round: 3,
      teamA: 'lbasqueira',
      teamB: 'umone1',
      faceitRoomId: '1-daf13184-ed64-41c5-848d-44d9b008515a',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-daf13184-ed64-41c5-848d-44d9b008515a',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-daf13184-ed64-41c5-848d-44d9b008515a/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_ancient', name: 'Ancient', teamAScore: 6, teamBScore: 13 }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 7 }),
      ]),
    }),
    Object.freeze({
      id: 'r3-2',
      edition: 'COPA_JUNGE_7',
      round: 3,
      teamA: 'iagolas',
      teamB: 'daftzera',
      faceitRoomId: '1-d77157b1-7d59-42b5-9d16-29957c7a5bed',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-d77157b1-7d59-42b5-9d16-29957c7a5bed',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-d77157b1-7d59-42b5-9d16-29957c7a5bed/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_ancient', name: 'Ancient', teamAScore: 13, teamBScore: 7 }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 7 }),
      ]),
    }),
    Object.freeze({
      id: 'r3-3',
      edition: 'COPA_JUNGE_7',
      round: 3,
      teamA: 'imb4',
      teamB: 'jubalecsttv',
      faceitRoomId: '1-6e2591f3-3389-4ff8-8390-1e426e81ae91',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-6e2591f3-3389-4ff8-8390-1e426e81ae91',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-6e2591f3-3389-4ff8-8390-1e426e81ae91/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 11 }),
        Object.freeze({ map: 'de_mirage', name: 'Mirage', teamAScore: 13, teamBScore: 7 }),
      ]),
    }),
    Object.freeze({
      id: 'r4-1',
      edition: 'COPA_JUNGE_7',
      round: 4,
      teamA: 'lbasqueira',
      teamB: 'daftzera',
      faceitRoomId: '1-e94efdd7-9e0d-4bd1-a25f-1e82c5949f66',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-e94efdd7-9e0d-4bd1-a25f-1e82c5949f66',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-e94efdd7-9e0d-4bd1-a25f-1e82c5949f66/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_dust2', name: 'Dust II', teamAScore: 13, teamBScore: 11 }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 13, teamBScore: 7 }),
      ]),
    }),
    Object.freeze({
      id: 'r4-2',
      edition: 'COPA_JUNGE_7',
      round: 4,
      teamA: 'imb4',
      teamB: 'umone1',
      faceitRoomId: '1-1f2c0a95-c6a2-443a-a31d-f0aabccdc5ae',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-1f2c0a95-c6a2-443a-a31d-f0aabccdc5ae',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-1f2c0a95-c6a2-443a-a31d-f0aabccdc5ae/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 5, teamBScore: 13 }),
        Object.freeze({ map: 'de_mirage', name: 'Mirage', teamAScore: 13, teamBScore: 10 }),
      ]),
    }),
    Object.freeze({
      id: 'r4-3',
      edition: 'COPA_JUNGE_7',
      round: 4,
      teamA: 'iagolas',
      teamB: 'jubalecsttv',
      faceitRoomId: '1-4fbb9c20-a3a5-4a32-ab53-122bf20f32d3',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-4fbb9c20-a3a5-4a32-ab53-122bf20f32d3',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-4fbb9c20-a3a5-4a32-ab53-122bf20f32d3/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_nuke', name: 'Nuke', teamAScore: 13, teamBScore: 11 }),
        Object.freeze({ map: 'de_inferno', name: 'Inferno', teamAScore: 8, teamBScore: 13 }),
      ]),
    }),
    Object.freeze({
      id: "r5-1",
      edition: "COPA_JUNGE_7",
      round: 5,
      teamA: "jubalecsttv",
      teamB: "umone1",
      faceitRoomId: "1-777f2a37-f3ba-4e27-b6ff-af6420d47bf2",
      faceitUrl: "https://www.faceit.com/pt/cs2/room/1-777f2a37-f3ba-4e27-b6ff-af6420d47bf2",
      statsUrl: "https://www.statscj.com/api/faceit/match/1-777f2a37-f3ba-4e27-b6ff-af6420d47bf2/stats",
      status: "completed",
      maps: Object.freeze([
        Object.freeze({ map: "de_mirage", name: "Mirage", teamAScore: 13, teamBScore: 8 }),
        Object.freeze({ map: "de_ancient", name: "Ancient", teamAScore: 13, teamBScore: 8 }),
      ]),
    }),
    Object.freeze({
      id: "r5-2",
      edition: "COPA_JUNGE_7",
      round: 5,
      teamA: "imb4",
      teamB: "daftzera",
      faceitRoomId: "1-09bbe0be-bf52-4202-9027-a3b2672e388a",
      faceitUrl: "https://www.faceit.com/pt/cs2/room/1-09bbe0be-bf52-4202-9027-a3b2672e388a",
      statsUrl: "https://www.statscj.com/api/faceit/match/1-09bbe0be-bf52-4202-9027-a3b2672e388a/stats",
      status: "completed",
      maps: Object.freeze([
        Object.freeze({ map: "de_anubis", name: "Anubis", teamAScore: 10, teamBScore: 13 }),
        Object.freeze({ map: "de_ancient", name: "Ancient", teamAScore: 13, teamBScore: 11 }),
      ]),
    }),
    Object.freeze({
      id: "r5-3",
      edition: "COPA_JUNGE_7",
      round: 5,
      teamA: "iagolas",
      teamB: "lbasqueira",
      faceitRoomId: "1-85f52785-8ee7-4d5c-a79b-7777f9fda77f",
      faceitUrl: "https://www.faceit.com/pt/cs2/room/1-85f52785-8ee7-4d5c-a79b-7777f9fda77f",
      statsUrl: "https://www.statscj.com/api/faceit/match/1-85f52785-8ee7-4d5c-a79b-7777f9fda77f/stats",
      status: "completed",
      maps: Object.freeze([
        Object.freeze({ map: "de_nuke", name: "Nuke", teamAScore: 13, teamBScore: 9 }),
        Object.freeze({ map: "de_inferno", name: "Inferno", teamAScore: 26, teamBScore: 28 }),
      ]),
    }),
    Object.freeze({
      id: 'semifinal1',
      edition: 'COPA_JUNGE_7',
      round: 6,
      stage: 'playoff',
      format: 'MD3',
      teamA: 'imb4',
      teamB: 'jubalecsttv',
      faceitRoomId: '1-ba8e24ea-8d91-48b4-871b-00a59d3c478a',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-ba8e24ea-8d91-48b4-871b-00a59d3c478a',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-ba8e24ea-8d91-48b4-871b-00a59d3c478a/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_inferno', name: 'Inferno', teamAScore: 4, teamBScore: 13 }),
        Object.freeze({ map: 'de_mirage', name: 'Mirage', teamAScore: 10, teamBScore: 13 }),
      ]),
    }),
    Object.freeze({
      id: 'semifinal2',
      edition: 'COPA_JUNGE_7',
      round: 6,
      stage: 'playoff',
      format: 'MD3',
      teamA: 'iagolas',
      teamB: 'lbasqueira',
      faceitRoomId: '1-7baab68b-ff5c-465f-af22-a7f326781429',
      faceitUrl: 'https://www.faceit.com/pt/cs2/room/1-7baab68b-ff5c-465f-af22-a7f326781429',
      statsUrl: 'https://www.statscj.com/api/faceit/match/1-7baab68b-ff5c-465f-af22-a7f326781429/stats',
      status: 'completed',
      maps: Object.freeze([
        Object.freeze({ map: 'de_cache', name: 'Cache', teamAScore: 14, teamBScore: 16 }),
        Object.freeze({ map: 'de_anubis', name: 'Anubis', teamAScore: 5, teamBScore: 13 }),
      ]),
    }),
  ]);

  const PLAYOFF_IDS = new Set(['semifinal1', 'semifinal2', 'final', 'r6-1', 'r6-2', 'r7-1']);
  const PLAYOFF_ID_ALIASES = Object.freeze({
    'r6-1': 'semifinal1',
    'r6-2': 'semifinal2',
    'r7-1': 'final',
    semifinal1: 'r6-1',
    semifinal2: 'r6-2',
    final: 'r7-1',
  });

  const byId = new Map(MATCHES.map(match => [match.id, match]));
  const playoffById = new Map();
  MATCHES.forEach(match => {
    if (isPlayoffMatchId(match.id)) {
      playoffById.set(match.id, match);
      const alias = PLAYOFF_ID_ALIASES[match.id];
      if (alias) byId.set(alias, match);
    }
  });
  // Populate only after an explicit organization notice; completed scores alone do not close a round.
  const OFFICIALLY_CLOSED_ROUNDS = Object.freeze([1, 2, 3, 4, 5, 6]);

  function isGroupMatchId(id) {
    return /^r[1-5]-[1-3]$/.test(String(id || ''));
  }

  function isPlayoffMatchId(id) {
    return PLAYOFF_IDS.has(String(id || ''));
  }

  function isValidResult(result) {
    const id = String(result?.id || '');
    const isGroup = isGroupMatchId(id);
    const isPlayoff = isPlayoffMatchId(id);
    if (!result || result.edition !== 'COPA_JUNGE_7' || result.status !== 'completed' || (!isGroup && !isPlayoff)
      || !result.teamA || !result.teamB || result.teamA === result.teamB
      || !/^1-[0-9a-f-]{36}$/i.test(result.faceitRoomId || '')
      || result.faceitUrl !== `https://www.faceit.com/pt/cs2/room/${result.faceitRoomId}`
      || result.statsUrl !== `https://www.statscj.com/api/faceit/match/${result.faceitRoomId}/stats`
      || !Array.isArray(result.maps)) return false;

    if (isGroup && result.maps.length !== 2) return false;
    if (isPlayoff && (result.maps.length < 2 || result.maps.length > 3)) return false;

    const names = new Set();
    const ids = new Set();
    let winsA = 0;
    let winsB = 0;
    for (const map of result.maps) {
      if (!map || typeof map.name !== 'string' || !map.name.trim()
        || typeof map.map !== 'string' || !map.map.trim()
        || names.has(map.name.toLowerCase()) || ids.has(map.map)
        || !Number.isInteger(map.teamAScore) || map.teamAScore < 0
        || !Number.isInteger(map.teamBScore) || map.teamBScore < 0
        || map.teamAScore === map.teamBScore) return false;
      names.add(map.name.toLowerCase());
      ids.add(map.map);
      if (map.teamAScore > map.teamBScore) winsA++;
      else winsB++;
    }
    if (isPlayoff && (Math.max(winsA, winsB) !== 2 || winsA === winsB)) return false;
    return true;
  }

  function freezeResult(result) {
    if (!isValidResult(result)) return null;
    const maps = Object.freeze(result.maps.map(map => Object.freeze({ ...map })));
    return Object.freeze({
      ...result,
      stage: isPlayoffMatchId(result.id) ? 'playoff' : (result.stage || 'group'),
      format: isPlayoffMatchId(result.id) ? 'MD3' : (result.format || 'MD2'),
      maps,
    });
  }

  function recordResult(result) {
    const frozen = freezeResult(result);
    if (!frozen) return null;
    byId.set(frozen.id, frozen);
    if (isPlayoffMatchId(frozen.id)) {
      playoffById.set(frozen.id, frozen);
      const alias = PLAYOFF_ID_ALIASES[frozen.id];
      if (alias) byId.set(alias, frozen);
    }
    return frozen;
  }

  function recordPlayoffResult(result) {
    if (!isPlayoffMatchId(result?.id)) return null;
    return recordResult(result);
  }

  function clearRecordedPlayoffResults() {
    for (const id of playoffById.keys()) {
      byId.delete(id);
      const alias = PLAYOFF_ID_ALIASES[id];
      if (alias) byId.delete(alias);
    }
    playoffById.clear();
  }

  function isPlaceholderTeam(teamId) {
    const text = String(teamId || '');
    return !text || text.includes('colocado') || text.includes('Vencedor');
  }

  function resultForFixture(fixture) {
    if (!fixture) return null;
    const id = String(fixture.id || fixture.matchId || '');
    const result = byId.get(id) || (PLAYOFF_ID_ALIASES[id] ? byId.get(PLAYOFF_ID_ALIASES[id]) : null);
    if (!result || !isValidResult(result)) return null;
    const home = fixture.home || fixture.teamA;
    const away = fixture.away || fixture.teamB;
    if (isPlayoffMatchId(id) && (isPlaceholderTeam(home) || isPlaceholderTeam(away))) {
      return result;
    }
    return result.teamA === home && result.teamB === away
      ? result
      : null;
  }

  function seriesScore(result) {
    if (!isValidResult(result)) return null;
    return result.maps.reduce((score, map) => {
      if (map.teamAScore > map.teamBScore) score.teamA++;
      else score.teamB++;
      return score;
    }, { teamA: 0, teamB: 0 });
  }

  const api = {
    matches: MATCHES,
    officiallyClosedRounds: OFFICIALLY_CLOSED_ROUNDS,
    isGroupMatchId,
    isPlayoffMatchId,
    isValidResult,
    recordResult,
    recordPlayoffResult,
    clearRecordedPlayoffResults,
    resultForFixture,
    seriesScore,
  };
  Object.defineProperty(api, 'playoffMatches', {
    enumerable: true,
    get() { return Object.freeze([...playoffById.values()]); },
  });
  Object.defineProperty(api, 'allMatches', {
    enumerable: true,
    get() {
      const all = new Map(MATCHES.map(m => [m.id, m]));
      for (const m of playoffById.values()) all.set(m.id, m);
      return Object.freeze([...all.values()]);
    },
  });

  return Object.freeze(api);
}));
