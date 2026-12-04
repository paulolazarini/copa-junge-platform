import {EDITION} from './cj7-stats.mjs';

export const DEMO_DEFINITIONS = Object.freeze({
  enemiesFlashed:'enemy-flash-victim-events',
  utilityDamage:'enemy-health-damage-he-molotov-incendiary',
  headToHead:'enemy-kills-no-teamkills-no-suicides',
});
export const emptyDemoStats = () => ({schemaVersion:1, edition:EDITION, source:'demo', updatedAt:null, maps:[]});
const fail = message => { throw new Error(`Demo Stats: ${message}`); };
const count = value => value == null ? null : Number.isSafeInteger(value) && value >= 0 ? value : fail('Invalid count');
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : fail('Invalid timestamp');
const steam = value => typeof value === 'string' && /^7656119\d{10}$/.test(value) ? value : fail('Expected SteamID64 string');
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 120 ? value : fail('Invalid provenance');
export const demoMapKey = map => JSON.stringify([EDITION, map.matchId, map.mapIndex, map.map]);

// Accept normalized, externally validated extraction only. This module never parses .dem files.
// Whitelisting rebuilds the public payload and excludes non-roster players/duel identities.
export function normalizeDemoStats(input, faceit) {
  if (faceit.edition !== EDITION || faceit.roster.length !== 30 || new Set(faceit.roster.map(p=>p.id)).size !== 30) fail('Expected official CJ7 roster30');
  const roster = new Map(faceit.roster.map(p=>[steam(p.steamId64), p]));
  if (roster.size !== 30 || [...roster].some(([id,p])=>id !== p.id)) fail('Roster identity mismatch');
  if (input?.edition !== EDITION || input.schemaVersion !== 1 || input.source !== 'demo' || !Array.isArray(input.maps)) fail('Invalid edition/schema/source');
  if (!input.maps.length) return emptyDemoStats();
  const updatedAt = date(input.updatedAt);
  const keys = new Set();
  const maps = input.maps.map(raw => {
    const match = faceit.matches.find(m=>m.matchId === raw.matchId);
    const primary = match?.maps.find(m=>m.index === raw.mapIndex && m.name === raw.map);
    if (!primary || raw.round !== match.round) fail('Unknown FACEIT match/map/round');
    const key = demoMapKey(raw);
    if (keys.has(key)) fail('Duplicate demo map');
    keys.add(key);
    if (raw.validation !== 'validated') fail('Extraction awaits validation');
    const provenance = raw.provenance;
    if (!/^[a-f0-9]{64}$/.test(provenance?.demoSha256)) fail('Expected demo SHA256');
    const definitions = raw.definitions;
    if (Object.entries(DEMO_DEFINITIONS).some(([k,v])=>definitions?.[k] !== v) ||
      !Number.isFinite(definitions.blindThresholdSeconds) || definitions.blindThresholdSeconds < 0) fail('Unreviewed metric definitions');
    if (!Array.isArray(raw.players)) fail('Missing participants');
    const seen = new Set();
    const sourcePlayers = raw.players.map(p=>{
      const id = steam(p.steamId64);
      if (seen.has(id)) fail('Duplicate Steam player-map');
      seen.add(id);
      return {...p, steamId64:id};
    });
    const official = sourcePlayers.filter(p=>roster.has(p.steamId64));
    const primaryIds = new Set(primary.players.map(p=>p.playerId));
    if (official.length !== primaryIds.size || official.some(p=>!primaryIds.has(p.steamId64))) fail('Official participation differs from FACEIT');
    let matchTeams;
    if (raw.matchTeams !== undefined) {
      if (!Array.isArray(raw.matchTeams) || raw.matchTeams.length !== match.teams.length) fail('Invalid match teams');
      const assigned = new Map(), names = new Set();
      matchTeams = raw.matchTeams.map(side=>{
        if (!match.teams.includes(side?.team) || names.has(side.team) || !Array.isArray(side.playerIds) || !side.playerIds.length) fail('Invalid match team assignment');
        names.add(side.team);
        const playerIds = side.playerIds.map(steamId64=>{
          const id = steam(steamId64);
          if (!official.some(p=>p.steamId64 === id) || assigned.has(id)) fail('Invalid match team participant');
          assigned.set(id, side.team);
          return id;
        }).sort();
        return {team:side.team,playerIds};
      }).sort((a,b)=>a.team.localeCompare(b.team));
      if (names.size !== match.teams.length || assigned.size !== official.length) fail('Incomplete match team assignments');
    }
    const players = official.map(p=>{
      const team = matchTeams?.find(side=>side.playerIds.includes(p.steamId64))?.team;
      const opponentIds = matchTeams
        ? matchTeams.find(side=>side.team !== team)?.playerIds
        : primary.players.filter(other=>roster.get(other.playerId)?.team !== roster.get(p.steamId64).team).map(other=>other.playerId);
      const opponents = opponentIds || [];
      let headToHead = null;
      if (p.headToHead != null) {
        if (!Array.isArray(p.headToHead)) fail('Invalid duels');
        const duelIds = new Set();
        const duels = p.headToHead.map(d=>{
          const id = steam(d.opponentSteamId64);
          if (duelIds.has(id)) fail('Duplicate opponent');
          duelIds.add(id);
          if (!roster.has(id)) return null;
          if (!opponents.includes(id)) fail('Duel opponent is not an official adversary');
          return {opponentSteamId64:id, kills:count(d.kills), deaths:count(d.deaths)};
        }).filter(Boolean);
        if (duels.length !== opponents.length) fail('Missing official opponents: use null for unavailable values');
        headToHead = duels.sort((a,b)=>a.opponentSteamId64.localeCompare(b.opponentSteamId64));
      }
      const reference = Object.fromEntries(['kills','deaths','assists'].map(k=>[k,count(p.reference?.[k])]));
      const conflicts = ['kills','deaths','assists'].flatMap(metric=>{
        const value = primary.players.find(other=>other.playerId === p.steamId64)[metric];
        return reference[metric] != null && value != null && reference[metric] !== value ? [{metric, faceit:value, demo:reference[metric]}] : [];
      });
      return {steamId64:p.steamId64, enemiesFlashed:count(p.enemiesFlashed), utilityDamage:count(p.utilityDamage), headToHead, reference, conflicts};
    }).sort((a,b)=>a.steamId64.localeCompare(b.steamId64));
    // Reciprocal duel totals must agree whenever both sides report the observation.
    for (const p of players) for (const duel of p.headToHead || []) {
      const reverse = players.find(other=>other.steamId64 === duel.opponentSteamId64)?.headToHead?.find(d=>d.opponentSteamId64 === p.steamId64);
      if (reverse && ((duel.kills != null && reverse.deaths != null && duel.kills !== reverse.deaths) ||
        (duel.deaths != null && reverse.kills != null && duel.deaths !== reverse.kills))) fail('Asymmetric head-to-head');
    }
    return {matchId:match.matchId, mapIndex:primary.index, map:primary.name, round:match.round,
      validation:'validated', definitions:{...DEMO_DEFINITIONS, blindThresholdSeconds:definitions.blindThresholdSeconds},
      provenance:{demoSha256:provenance.demoSha256, parser:text(provenance.parser), parserVersion:text(provenance.parserVersion),
        extractedAt:date(provenance.extractedAt), validatedAt:date(provenance.validatedAt)},
      excludedPlayers:sourcePlayers.length-official.length || count(raw.excludedPlayers) || 0, ...(matchTeams?{matchTeams}:{}), players};
  }).sort((a,b)=>demoMapKey(a).localeCompare(demoMapKey(b)));
  // Different flash thresholds describe different measurements; never sum them together.
  if (new Set(maps.map(m=>m.definitions.blindThresholdSeconds)).size > 1) fail('Mixed blind thresholds');
  return {schemaVersion:1, edition:EDITION, source:'demo', updatedAt, maps};
}

export function upsertDemoMap(dataset, map, faceit, updatedAt) {
  const next = {...dataset, updatedAt, maps:[...dataset.maps.filter(m=>demoMapKey(m) !== demoMapKey(map)), map]};
  return normalizeDemoStats(next, faceit);
}

// The caller supplies an existing statsRows row; its records already respect round/map filters.
// Demo metrics never mutate that row or feed FACEIT ranking/fantasy calculations.
export function demoPlayerDetails(dataset, player) {
  const index = new Map(dataset.maps.map(map=>[demoMapKey(map), map]));
  const records = player.records.flatMap(record=>{
    const map = index.get(demoMapKey({matchId:record.matchId, mapIndex:record.mapIndex, map:record.map}));
    const observation = map?.players.find(p=>p.steamId64 === player.id);
    return observation ? [{...map, players:undefined, ...observation}] : [];
  });
  const expectedMaps = player.records.length;
  const coverage = Object.fromEntries(['enemiesFlashed','utilityDamage'].map(key=>[key,records.filter(r=>r[key] != null).length]));
  const total = key => expectedMaps > 0 && coverage[key] === expectedMaps ? records.reduce((n,r)=>n+r[key],0) : null;
  return {expectedMaps, coveredMaps:records.length, coverage, enemiesFlashed:total('enemiesFlashed'), utilityDamage:total('utilityDamage'), records};
}
