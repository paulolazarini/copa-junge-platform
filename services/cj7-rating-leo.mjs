import {demoMapKey} from './cj7-demo-stats.mjs';

export const LEO_DEFINITION='rating-leo-cj7-v1';
export const KAST_DEFINITION='kast-cj7-v1-logical-live-5s';
export const LEO_METRICS=['leoRating','kast'];
export const LEO_ENABLED=false; // Stats-only release flag; false preserves FACEIT and hides the overlay.
const fail=message=>{throw new Error(message);};
const count=value=>value===null?null:Number.isSafeInteger(value)&&value>=0?value:fail('Invalid rating count');
const valid=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export const emptyLeo=()=>({schemaVersion:1,edition:'COPA_JUNGE_7',definitionId:LEO_DEFINITION,kastDefinitionId:KAST_DEFINITION,window:'logical-round-end',maps:[]});

// All numerators and the individual denominator refer to the same logical window.
// Do not round intermediate values, clamp the result, or substitute FACEIT metrics.
export function calculateLeo({rounds,kills,deaths,assists,damage,kastRounds}){
 if(!valid(rounds)||rounds===0)return {leoRating:null,kast:null,impact:null,adr:null};
 const kast=valid(kastRounds)&&kastRounds<=rounds?100*kastRounds/rounds:null,adr=valid(damage)?damage/rounds:null;
 if(![kills,deaths,assists].every(valid)||kast===null||adr===null)return {leoRating:null,kast,impact:null,adr};
 const kpr=kills/rounds,dpr=deaths/rounds,apr=assists/rounds;
 const impact=2.13*kpr+0.42*apr-0.41;
 return {leoRating:0.405022*kpr-0.6*dpr+0.524246*(kast/100)+0.3*impact+0.00490341*adr+0.11,kast,impact,adr};
}

export function normalizeLeo(raw,faceit,demos){
 const template=emptyLeo();
 if(!raw||raw.schemaVersion!==1||raw.edition!==template.edition||raw.definitionId!==LEO_DEFINITION||raw.kastDefinitionId!==KAST_DEFINITION||raw.window!==template.window||!Array.isArray(raw.maps))fail('Rating definition/edition mismatch');
 if(raw.maps.length&&(typeof raw.updatedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(raw.updatedAt)||!Number.isFinite(Date.parse(raw.updatedAt))))fail('Invalid rating timestamp');
 if(faceit.edition!==template.edition||demos.edition!==template.edition||faceit.roster.length!==30||new Set(faceit.roster.map(p=>p.id)).size!==30)fail('Official roster30 required');
 const official=new Set(faceit.roster.map(p=>p.id)),seen=new Set();
 const maps=raw.maps.map(map=>{
  const key=demoMapKey(map),demo=demos.maps.find(m=>demoMapKey(m)===key);
  if(!demo||seen.has(key))fail('Unknown or duplicate rating map');seen.add(key);
  if(map.provenance?.demoSha256!==demo.provenance.demoSha256||map.provenance?.parser!==demo.provenance.parser||map.provenance?.parserVersion!==demo.provenance.parserVersion)fail('Rating provenance mismatch');
  const primary=faceit.matches.find(m=>m.matchId===map.matchId)?.maps.find(m=>m.index===map.mapIndex&&m.name===map.map);
  if(!primary||!Array.isArray(map.players))fail('Rating map missing');
  const ids=new Set();
  const players=map.players.map(p=>{
   if(!official.has(p.steamId64)||!demo.players.some(d=>d.steamId64===p.steamId64)||ids.has(p.steamId64))fail('Nonofficial, nonparticipant or duplicate rating identity');ids.add(p.steamId64);
   const clean={steamId64:p.steamId64};
   for(const k of ['rounds','kills','deaths','assists','damage','kastRounds'])clean[k]=count(p[k]);
   if(clean.rounds===null||clean.rounds<=0||clean.rounds>primary.rounds||clean.kastRounds>clean.rounds)fail('Invalid individual rating denominator');
   if(p.roundsAudit!==undefined){
    if(!Array.isArray(p.roundsAudit)||p.roundsAudit.length!==clean.rounds)fail('Round audit denominator mismatch');
    const roundIds=new Set();
    clean.roundsAudit=p.roundsAudit.map(r=>{
     if(!Number.isSafeInteger(r.roundNumber)||r.roundNumber<1||r.roundNumber>primary.rounds||roundIds.has(r.roundNumber))fail('Invalid or duplicate audit round');roundIds.add(r.roundNumber);
     const result={roundNumber:r.roundNumber};
     for(const k of ['K','A','S','T']){if(![true,false,null].includes(r[k]))fail('Invalid KAST component');result[k]=r[k];}
     result.kastRound=Object.values(result).some(v=>v===true)?true:['K','A','S','T'].some(k=>result[k]===null)?null:false;
     if(r.kastRound!==result.kastRound)fail('KAST OR mismatch');
     return result;
    }).sort((a,b)=>a.roundNumber-b.roundNumber);
    const expected=clean.roundsAudit.some(r=>r.kastRound===null)?null:clean.roundsAudit.filter(r=>r.kastRound).length;
    if(clean.kastRounds!==expected)fail('KAST positive count mismatch');
   }
   return clean;
  }).sort((a,b)=>a.steamId64.localeCompare(b.steamId64));
  if(players.length!==demo.players.length)fail('Missing official rating participants');
  return {matchId:map.matchId,mapIndex:map.mapIndex,map:map.map,provenance:{demoSha256:demo.provenance.demoSha256,parser:demo.provenance.parser,parserVersion:demo.provenance.parserVersion},players};
 }).sort((a,b)=>demoMapKey(a).localeCompare(demoMapKey(b)));
 const sourceHashes={};
 if(raw.sourceHashes!==undefined)for(const k of ['kast','logical','kastRounds','inputRounds']){if(!/^[a-f0-9]{64}$/.test(raw.sourceHashes?.[k]))fail('Invalid source hash');sourceHashes[k]=raw.sourceHashes[k];}
 return {...template,updatedAt:raw.maps.length?raw.updatedAt:null,...(raw.sourceHashes?{sourceHashes}:{}),maps};
}

export function mergeLeo(previous,incoming,faceit,demos){
 const next=normalizeLeo(incoming,faceit,demos),old=normalizeLeo(previous,faceit,demos),keys=new Set(next.maps.map(demoMapKey));
 return normalizeLeo({...next,maps:[...old.maps.filter(m=>!keys.has(demoMapKey(m))),...next.maps]},faceit,demos);
}

export function leoPlayerDetails(dataset,player){
 const observations=player.records.flatMap(r=>{
  const key=demoMapKey(r),m=dataset.maps.find(m=>demoMapKey(m)===key),p=m?.players.find(p=>p.steamId64===player.id);
  return p?[{key,...p,...calculateLeo(p)}]:[];
 });
 const coveredMaps=observations.filter(p=>p.leoRating!==null).length;
 const complete=player.records.length>0&&observations.length===player.records.length;
 const sums=Object.fromEntries(['rounds','kills','deaths','assists','damage','kastRounds'].map(k=>[k,complete&&observations.every(p=>valid(p[k]))?observations.reduce((n,p)=>n+p[k],0):null]));
 return {...calculateLeo(sums),...sums,coveredMaps,kastCoveredMaps:observations.filter(p=>p.kast!==null).length,expectedMaps:player.records.length,observations};
}

export function withLeoRows(rows,dataset,filters={}){
 const enriched=rows.map(p=>{const leoDetails=leoPlayerDetails(dataset,p);return {...p,leoRating:leoDetails.leoRating,kast:leoDetails.kast,leoDetails};});
 if(!LEO_METRICS.includes(filters.sort))return enriched;
 const key=filters.sort,direction=filters.direction==='asc'?1:-1;
 const tie=(a,b)=>a.nickname.localeCompare(b.nickname)||a.id.localeCompare(b.id);
 return enriched.sort((a,b)=>a[key]===null?(b[key]===null?tie(a,b):1):b[key]===null?-1:(a[key]-b[key])*direction||tie(a,b));
}
