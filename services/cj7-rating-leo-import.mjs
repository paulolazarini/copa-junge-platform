import {emptyLeo,normalizeLeo,KAST_DEFINITION} from './cj7-rating-leo.mjs';
import {demoMapKey} from './cj7-demo-stats.mjs';
const fail=message=>{throw new Error(message);};
const roundKey=r=>JSON.stringify([demoMapKey(r),r.steamId64,r.roundNumber]);
const unique=rows=>{const out=new Map();for(const row of rows){const key=roundKey(row);if(out.has(key))fail('Duplicate source round');out.set(key,row);}return out;};

// This adapter consumes audited JSON only. It never parses demos or writes FACEIT.
export function buildLeoSnapshot({kast,logical,kastRounds,inputRounds,sourceHashes},faceit,demos){
 if(kast?.edition!=='COPA_JUNGE_7'||kast?.definitionId!==KAST_DEFINITION||kast?.tradeWindowSeconds!==5||logical?.edition!=='COPA_JUNGE_7'||logical?.definitionId!=='cj7-logical-live-kad-effective-enemy-hp-v1'||logical?.window!=='logical-live-round-inclusive-end')fail('Unapproved input definition/window');
 if(logical.provenance?.KASTDefinitionId!==KAST_DEFINITION||logical.provenance?.KASTSourceSha256!==sourceHashes.kast)fail('KAST source mismatch');
 if(!Array.isArray(kastRounds)||!Array.isArray(inputRounds)||!Array.isArray(kast.maps)||!Array.isArray(logical.maps))fail('Missing audited inputs');
 const kr=unique(kastRounds),ir=unique(inputRounds),official=new Set(faceit.roster.map(p=>p.id));
 if(kr.size!==ir.size)fail('Round scope mismatch');
 for(const [key,r] of kr){const input=ir.get(key);if(!official.has(r.steamId64)||!input||r.eligible!==true||r.official!==true||input.official!==true||r.startTick!==input.startTick||r.logicalEndTick!==input.logicalEndTick||r.kastRound!==input.kastRoundReference)fail('Unreconciled official round');}
 const maps=logical.maps.map(map=>{
  const km=kast.maps.find(m=>demoMapKey(m)===demoMapKey(map));
  if(!km||map.provenance?.KASTWindowMatched!==true||km.provenance.demoSha256!==map.provenance.demoSha256)fail('KAST map provenance/window mismatch');
  const players=map.players.map(p=>{
   const kp=km.players.find(k=>k.steamId64===p.steamId64);
   if(!kp||!official.has(p.steamId64)||kp.eligibleRounds!==p.roundsPlayed)fail('KAST individual denominator mismatch');
   const rounds=kastRounds.filter(r=>r.steamId64===p.steamId64&&demoMapKey(r)===demoMapKey(map));
   if(rounds.length!==p.roundsPlayed||rounds.filter(r=>r.kastRound===true).length!==kp.knownKastRounds||rounds.filter(r=>r.kastRound===null).length!==kp.unresolvedRounds)fail('KAST audit count mismatch');
   for(const key of ['kills','deaths','assists','damage']){
    const values=rounds.map(r=>ir.get(roundKey(r)).live?.[key]);
    if(values.some(v=>!Number.isSafeInteger(v)||v<0)||p[key]!==values.reduce((n,v)=>n+v,0))fail('Unknown or mismatched numerator audit');
   }
   return {steamId64:p.steamId64,rounds:p.roundsPlayed,kills:p.kills,deaths:p.deaths,assists:p.assists,damage:p.damage,kastRounds:kp.kastRounds,roundsAudit:rounds.map(r=>({roundNumber:r.roundNumber,K:r.K,A:r.A,S:r.S,T:r.T,kastRound:r.kastRound}))};
  });
  return {matchId:map.matchId,mapIndex:map.mapIndex,map:map.map,provenance:map.provenance,players};
 });
 if(maps.length!==kast.maps.length||maps.reduce((n,m)=>n+m.players.reduce((s,p)=>s+p.rounds,0),0)!==kr.size)fail('Incomplete audited scope');
 return normalizeLeo({...emptyLeo(),updatedAt:logical.createdAt,maps,sourceHashes},faceit,demos);
}
