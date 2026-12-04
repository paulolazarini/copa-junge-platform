const fail = message => { throw new Error('FACEIT stats: ' + message); };
export const FACEIT_TOTALS = ['headshots','tradeKills','deathsTraded','clutchWins','clutchAttempts','multiKills','doubleKills','tripleKills','quadraKills','aces','shots','hits','roundsSurvived','utilityThrown'];
const counts = ['kills','deaths','assists','firstKills','firstDeaths','utilityDamage',...FACEIT_TOTALS];
const fields = [...counts,'faceitKast','faceitRws'];
const sameIds = (a,b) => a.length===b.length && new Set(b).size===b.length && a.every(id=>b.includes(id));
const hash = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);

// Public projection only: identities are reviewed offline; response headers never enter this file.
export function normalizeFaceitStats(input,dataset) {
 if(input?.schemaVersion!==1 || input.edition!=='COPA_JUNGE_7' || dataset.edition!==input.edition || input.sourceKind!=='faceit-scoreboard-extended' || !Array.isArray(input.matches)) fail('Unreviewed source');
 const seen=new Set();
 const matches=input.matches.map(raw=>{
  const match=dataset.matches.find(m=>m.matchId===raw.matchId);
  if(!match || seen.has(raw.matchId)) fail('Unknown or duplicate match'); seen.add(raw.matchId);
  const source=`https://www.faceit.com/pt/cs2/room/${match.matchId}/scoreboard`;
  if(raw.source!==source || typeof raw.observedAt!=='string' || !Number.isFinite(Date.parse(raw.observedAt)) || !hash(raw.metadataSha256)) fail('Invalid provenance');
  if(!Array.isArray(raw.maps) || !sameIds(match.maps.map(m=>m.index),raw.maps.map(m=>m.index))) fail('Incomplete map coverage');
  const maps=raw.maps.map(map=>{
   const primary=match.maps.find(m=>m.index===map.index);
   if(map.name!==primary.name || JSON.stringify(map.score)!==JSON.stringify(primary.score) || !hash(map.summarySha256) || !hash(map.utilitySha256)) fail('Map/provenance mismatch');
   if(!Array.isArray(map.players) || !sameIds(primary.players.map(p=>p.playerId),map.players.map(p=>p.playerId))) fail('Participant mismatch');
   const players=map.players.map(rawPlayer=>{
    const base=primary.players.find(p=>p.playerId===rawPlayer.playerId),p={playerId:base.playerId};
    for(const key of fields) {
     const v=rawPlayer[key];
     if(v!==null && (typeof v!=='number' || !Number.isFinite(v) || v<0 || (counts.includes(key) && !Number.isInteger(v)))) fail('Invalid '+key);
     p[key]=v;
    }
    for(const key of ['kills','deaths','assists']) if(p[key]!==base[key]) fail('K/D/A conflict');
    if(p.headshots>p.kills || p.firstKills>primary.rounds || p.firstDeaths>primary.rounds || p.roundsSurvived>primary.rounds || p.faceitKast>100 || p.faceitRws>100 || p.clutchWins>p.clutchAttempts || p.hits>p.shots) fail('Invalid bounds');
    return p;
   });
   return {index:primary.index,name:primary.name,score:primary.score,summarySha256:map.summarySha256,utilitySha256:map.utilitySha256,players};
  });
  return {matchId:match.matchId,source,observedAt:raw.observedAt,metadataSha256:raw.metadataSha256,maps};
 });
 return {schemaVersion:1,edition:input.edition,sourceKind:input.sourceKind,matches};
}

export function applyFaceitStats(dataset,input) {
 const source=normalizeFaceitStats(input,dataset);
 return {...dataset,matches:dataset.matches.map(match=>{
  const official=source.matches.find(m=>m.matchId===match.matchId); if(!official)return match;
  return {...match,extendedSource:{kind:source.sourceKind,url:official.source,observedAt:official.observedAt,metadataSha256:official.metadataSha256},maps:match.maps.map(map=>{
   const measured=official.maps.find(m=>m.index===map.index);
   return {...map,summarySha256:measured.summarySha256,utilitySha256:measured.utilitySha256,players:map.players.map(p=>({...p,...measured.players.find(v=>v.playerId===p.playerId)}))};
  })};
 })};
}
