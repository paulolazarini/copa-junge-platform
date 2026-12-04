import {EDITION} from './cj7-stats.mjs';
import {demoMapKey} from './cj7-demo-stats.mjs';

export const ENGINE_FLASH_LABEL = 'Inimigos cegados — contador do jogo';
export const ENGINE_FLASH_EXPLANATION = 'Contador acumulado m_iEnemiesFlashed no fim do mapa competitivo, com baseline zero e histórico monotônico verificados na extração. O limiar de duração e a regra interna de repetições são desconhecidos. Não equivale a eventos de cegamento, vítimas únicas ou assistências de flash.';
export const emptyEngineFlashes = () => ({schemaVersion:1,edition:EDITION,source:'demo',definitionId:'cs2-engine-m_iEnemiesFlashed',property:'m_iEnemiesFlashed',parserField:'enemies_flashed_total',durationThresholdSeconds:null,maps:[]});
const fail = message => {throw new Error(`Demo engine flashes: ${message}`);};
const count = value => value == null ? null : Number.isSafeInteger(value) && value >= 0 ? value : fail('Invalid counter');

export function normalizeEngineFlashes(input, faceit, demos) {
  const template=emptyEngineFlashes();
  if (faceit.edition !== EDITION || demos.edition !== EDITION || faceit.roster.length !== 30) fail('Expected CJ7 roster30');
  if (!input || Object.keys(template).filter(k=>k !== 'maps').some(k=>input[k] !== template[k]) || !Array.isArray(input.maps)) fail('Unreviewed counter definition/edition');
  const roster=new Set(faceit.roster.map(p=>p.id));
  if(roster.size !== 30 || faceit.roster.some(p=>p.id !== p.steamId64)) fail('Roster identity mismatch');
  const seenMaps=new Set();
  const maps=input.maps.map(raw=>{
    const key=demoMapKey(raw), demo=demos.maps.find(m=>demoMapKey(m) === key);
    if (!demo || raw.round !== demo.round || demo.validation !== 'validated') fail('Unknown validated demo map');
    if (seenMaps.has(key)) fail('Duplicate engine map');
    seenMaps.add(key);
    const provenance=raw.provenance;
    for(const k of ['demoSha256','parser','parserVersion','extractedAt']) if(provenance?.[k] !== demo.provenance[k]) fail('Provenance differs from demo');
    if (typeof provenance.validatedAt !== 'string' || !Number.isFinite(Date.parse(provenance.validatedAt))) fail('Missing validation timestamp');
    if (!Array.isArray(raw.players)) fail('Missing counter observations');
    const seenPlayers=new Set();
    const sourcePlayers=raw.players.map(p=>{
      if (typeof p.steamId64 !== 'string' || !/^7656119\d{10}$/.test(p.steamId64)) fail('Expected SteamID64 string');
      if (seenPlayers.has(p.steamId64)) fail('Duplicate player-map');
      seenPlayers.add(p.steamId64);
      return p;
    });
    const players=sourcePlayers.filter(p=>roster.has(p.steamId64)).map(p=>{
      if (!demo.players.some(d=>d.steamId64 === p.steamId64)) fail('Official did not participate in demo');
      if (Object.hasOwn(p,'value') && Object.hasOwn(p,'engineEnemiesFlashed') && p.value !== p.engineEnemiesFlashed) fail('Conflicting counter fields');
      return {steamId64:p.steamId64,engineEnemiesFlashed:count(Object.hasOwn(p,'engineEnemiesFlashed')?p.engineEnemiesFlashed:p.value)};
    }).sort((a,b)=>a.steamId64.localeCompare(b.steamId64));
    if(players.length !== demo.players.length) fail('Missing official participants: use null for unavailable values');
    const excluded=count(raw.excludedPlayers);
    return {matchId:demo.matchId,mapIndex:demo.mapIndex,map:demo.map,round:demo.round,
      provenance:{...demo.provenance,validatedAt:provenance.validatedAt},excludedPlayers:sourcePlayers.length-players.length || excluded || 0,players};
  }).sort((a,b)=>demoMapKey(a).localeCompare(demoMapKey(b)));
  return {...template,maps};
}

export function mergeEngineFlashes(previous, incoming, faceit, demos) {
  const next=normalizeEngineFlashes(incoming,faceit,demos);
  const keys=new Set(next.maps.map(demoMapKey));
  const retained=normalizeEngineFlashes({...previous,maps:previous.maps.filter(m=>!keys.has(demoMapKey(m)))},faceit,demos);
  return normalizeEngineFlashes({...emptyEngineFlashes(),maps:[...retained.maps,...next.maps]},faceit,demos);
}

export function engineFlashPlayerDetails(dataset, player) {
  const observations=player.records.flatMap(record=>{
    const key=demoMapKey({matchId:record.matchId,mapIndex:record.mapIndex,map:record.map});
    const map=dataset.maps.find(m=>demoMapKey(m) === key);
    const p=map?.players.find(p=>p.steamId64 === player.id);
    return p ? [{key,...p}] : [];
  });
  const coveredMaps=observations.filter(p=>p.engineEnemiesFlashed != null).length;
  return {expectedMaps:player.records.length,coveredMaps,
    total:player.records.length > 0 && coveredMaps === player.records.length ? observations.reduce((n,p)=>n+p.engineEnemiesFlashed,0) : null,
    observations};
}
