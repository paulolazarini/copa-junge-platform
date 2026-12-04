import {officialRatingAggregate} from './cj7-faceit-ratings.mjs';
export const EDITION = 'COPA_JUNGE_7';
export const METRICS = ['matches', 'maps', 'rating', 'kills', 'deaths', 'assists', 'kd', 'adr', 'hsPercent', 'mvpRounds', 'firstKills', 'firstDeaths', 'enemiesFlashed', 'utilityDamage'];
const fail = message => { throw new Error(message); };
const number = (value, integer = false, max = Infinity) => value == null ? null
  : typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max && (!integer || Number.isInteger(value)) ? value : fail('Invalid metric');

export function normalizeMatch(response, spec, roster) {
  const data = response?.success === true && response.data;
  if (!data || spec.edition !== EDITION || data.matchId !== spec.matchId || !Number.isInteger(spec.round) || spec.round < 1) fail('Match/edition mismatch');
  if (!Array.isArray(data.maps) || !data.maps.length || !Number.isFinite(data.finishedAt)) fail('Incomplete match');
  const byFaceit = new Map(roster.flatMap(p => p.faceitIds.map(id => [id, p])));
  const rosterById = new Map(roster.map(p => [p.id, p]));
  const substitutes = new Map();
  if (spec.substitutes !== undefined) {
    if (!Array.isArray(spec.substitutes)) fail('Invalid substitutes');
    for (const substitute of spec.substitutes) {
      const playerId = substitute?.playerId;
      const team = substitute?.team;
      const player = rosterById.get(playerId);
      if (!player || !spec.teams.includes(team) || player.team === team || substitutes.has(playerId)) fail('Invalid substitute');
      substitutes.set(playerId, team);
    }
  }
  const seenSubstitutes = new Set();
  const maps = data.maps.map((map, index) => {
    if (!/^de_[a-z0-9_]+$/.test(map.map)) fail('Invalid map');
    const score = [number(map.scoreA, true), number(map.scoreB, true)];
    if (score.includes(null) || score[0] === score[1] || score[0] + score[1] < 1) fail('Incomplete score');
    const seen = new Set();
    const seenOfficial = new Set();
    let excludedCount = 0;
    const players = ['teamA', 'teamB'].flatMap((side, sideIndex) => {
      if (!Array.isArray(map[side]) || map[side].length !== 5) fail('Expected five source players');
      return map[side].flatMap(raw => {
        if (seen.has(raw.playerId)) fail('Duplicate player-map');
        seen.add(raw.playerId);
        const official = byFaceit.get(raw.playerId);
        if (!official) { excludedCount++; return []; }
        if (seenOfficial.has(official.id)) fail('Duplicate official identity in map');
        seenOfficial.add(official.id);
        if ((substitutes.get(official.id) ?? official.team) !== spec.teams[sideIndex]) fail('Roster team mismatch');
        if (substitutes.has(official.id)) seenSubstitutes.add(official.id);
        return [{playerId: official.id, kills:number(raw.kills,true), deaths:number(raw.deaths,true), assists:number(raw.assists,true), enemiesFlashed:number(raw.enemiesFlashed,true), utilityDamage:number(raw.utilityDamage,true), mvpRounds:number(raw.mvps,true,score[0]+score[1]), firstKills:number(raw.firstKills,true,score[0]+score[1]), firstDeaths:number(raw.firstDeaths,true,score[0]+score[1]), adr:number(raw.adr), hsPercent:number(raw.hsPercent,false,100), statscjRating:number(raw.rating), rating:null}];
      });
    });
    return {index:index + 1, name:map.map, score, rounds:score[0]+score[1], excludedCount, players};
  });
  if (seenSubstitutes.size !== substitutes.size) fail('Substitute not found in match');
  return {matchId:spec.matchId, round:spec.round, teams:spec.teams, finishedAt:data.finishedAt,
    source:`https://www.statscj.com/api/faceit/match/${spec.matchId}/stats`,
    faceitUrl:`https://www.faceit.com/pt/cs2/room/${spec.matchId}`, maps};
}

export function upsertMatch(dataset, match) {
  if (dataset.edition !== EDITION) fail('Edition mismatch');
  return {...dataset, matches:[...dataset.matches.filter(m => m.matchId !== match.matchId), match].sort((a,b)=>a.matchId.localeCompare(b.matchId))};
}

// A map counts for a player only when their roster club played that match.
// Completing another club stays on the match scoreboard and out of personal stats.
function playedForRosterTeam(player, match) {
  return typeof player.team !== 'string' || !player.team || !Array.isArray(match.teams) || match.teams.includes(player.team);
}

export function statsRows(dataset, filters = {}) {
  if (dataset.edition !== EDITION) fail('Edition mismatch');
  const selected = dataset.matches.filter(m => !filters.round || String(m.round) === String(filters.round));
  const total = (rows, key) => rows.every(r => r[key] != null) ? rows.reduce((n,r)=>n+r[key],0) : null;
  const weighted = (rows,key,weight) => rows.every(r=>r[key]!=null && r[weight]!=null) ? rows.reduce((n,r)=>n+r[key]*r[weight],0) / rows.reduce((n,r)=>n+r[weight],0) : null;
  let rows = dataset.roster.map(player => {
    const records = selected.flatMap(match => playedForRosterTeam(player, match) ? match.maps.filter(map=>!filters.map || map.name===filters.map).flatMap(map => map.players.filter(p=>p.playerId===player.id).map(p=>({...p,matchId:match.matchId,round:match.round,map:map.name,mapIndex:map.index,rounds:map.rounds,score:map.score,teams:match.teams,faceitUrl:match.faceitUrl}))) : []);
    const hasParticipation = records.length > 0;
    const kills = hasParticipation ? total(records,'kills') : null;
    const deaths = hasParticipation ? total(records,'deaths') : null;
    return {...player,hasParticipation,records,matches:new Set(records.map(r=>r.matchId)).size,maps:records.length,
      kills,deaths,assists:hasParticipation ? total(records,'assists') : null,
      mvpRounds:hasParticipation ? total(records,'mvpRounds') : null,
      firstKills:hasParticipation ? total(records,'firstKills') : null,
      firstDeaths:hasParticipation ? total(records,'firstDeaths') : null,
      enemiesFlashed:hasParticipation ? total(records,'enemiesFlashed') : null,
      utilityDamage:hasParticipation ? total(records,'utilityDamage') : null,
      kd:hasParticipation && kills!=null && deaths>0 ? kills/deaths : null,
      adr:hasParticipation ? weighted(records,'adr','rounds') : null,
      ...officialRatingAggregate(selected.map(match=>({match,records:records.filter(r=>r.matchId===match.matchId)})).filter(g=>g.records.length)),
      hsPercent:hasParticipation && kills>0 ? weighted(records,'hsPercent','kills') : null};
  });
  const query = String(filters.query || '').trim().toLocaleLowerCase('pt-BR');
  rows = rows.filter(p=>(!filters.team || p.team===filters.team) && (!filters.played || p.hasParticipation) && (!query || [p.nickname,...p.aliases].some(n=>n.toLocaleLowerCase('pt-BR').includes(query))));
  const key = METRICS.includes(filters.sort) ? filters.sort : 'rating';
  const direction = filters.direction === 'asc' ? 1 : -1;
  return rows.sort((a,b)=>{
    const av=displayMetric(a,key), bv=displayMetric(b,key);
    if(av==null || bv==null) return av==null && bv==null ? a.nickname.localeCompare(b.nickname) : av==null ? 1 : -1;
    return (av-bv)*direction || a.nickname.localeCompare(b.nickname);
  });
}

// A display rule only. No synthetic records or measurements are persisted.
export function displayMetric(row, key) { return !row.hasParticipation ? 0 : row[key]; }
