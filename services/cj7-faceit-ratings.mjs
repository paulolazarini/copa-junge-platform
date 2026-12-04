const fail=message=>{throw new Error('FACEIT Rating: '+message);};
const rating=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:fail('Invalid rating');
const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)&&Number.isFinite(Date.parse(value))?value:fail('Invalid observation date');
const sameIds=(expected,actual)=>expected.length===actual.length&&expected.every(id=>actual.includes(id))&&new Set(actual).size===actual.length;

// Accept evidence already joined to stable identities; never infer IDs from a nickname.
// The external capture contains a complete; this public projection rejects it.
export function normalizeOfficialRatings(input,dataset){
 if(input?.schemaVersion!==1||input.edition!=='COPA_JUNGE_7'||dataset.edition!==input.edition||input.sourceKind!=='faceit-public-scoreboard'||input.metric!=='FACEIT Rating'||!Array.isArray(input.matches))fail('Unreviewed source/edition');
 if(!/^[a-f0-9]{64}$/.test(input.referenceSha256))fail('Missing source reference hash');
 if(dataset.roster.length!==30||new Set(dataset.roster.map(p=>p.id)).size!==30)fail('Expected official roster30');
 const seen=new Set();
 const matches=input.matches.map(raw=>{
  const match=dataset.matches.find(m=>m.matchId===raw.matchId);
  if(!match||seen.has(raw.matchId))fail('Unknown or duplicate match');seen.add(raw.matchId);
  const url=`https://www.faceit.com/pt/cs2/room/${match.matchId}/scoreboard`;
  if(raw.source!==url)fail('Unreviewed scoreboard URL');
  const observedAt=date(raw.observedAt);
  const referenceSha256=raw.referenceSha256??input.referenceSha256;
  if(!/^[a-f0-9]{64}$/.test(referenceSha256))fail('Missing match reference hash');
  const ids=[...new Set(match.maps.flatMap(m=>m.players.map(p=>p.playerId)))];
  if(ids.some(id=>!dataset.roster.some(p=>p.id===id)))fail('Nonofficial primary participant');
  if(!Array.isArray(raw.seriesRatings)||!sameIds(ids,raw.seriesRatings.map(p=>p.playerId)))fail('Series participant mismatch');
  const seriesRatings=raw.seriesRatings.map(p=>p.rating===null&&p.status==='awaiting-official-series'?{playerId:p.playerId,rating:null,status:p.status}:{playerId:p.playerId,rating:rating(p.rating)}).sort((a,b)=>a.playerId.localeCompare(b.playerId));
  if(!Array.isArray(raw.maps)||(raw.maps.length!==0&&raw.maps.length!==match.maps.length))fail('Incomplete map coverage');
  const mapSeen=new Set();
  const maps=raw.maps.map(map=>{
   const primary=match.maps.find(m=>m.index===map.index&&m.name===map.map);
   if(!primary||mapSeen.has(map.index))fail('Unknown or duplicate map');mapSeen.add(map.index);
   if(map.source!==`${url}?matchRound=${map.index}`||!Array.isArray(map.players)||!sameIds(primary.players.map(p=>p.playerId),map.players.map(p=>p.playerId)))fail('Map source/participant mismatch');
   return {index:map.index,map:map.map,source:map.source,players:map.players.map(p=>({playerId:p.playerId,rating:rating(p.rating)})).sort((a,b)=>a.playerId.localeCompare(b.playerId))};
  }).sort((a,b)=>a.index-b.index);
  return {matchId:match.matchId,source:url,observedAt,referenceSha256,seriesRatings,maps};
 }).sort((a,b)=>a.matchId.localeCompare(b.matchId));
 return {schemaVersion:1,edition:input.edition,sourceKind:input.sourceKind,metric:input.metric,referenceSha256:input.referenceSha256,matches};
}

export function applyOfficialRatings(dataset,input){
 const source=normalizeOfficialRatings(input,dataset),byMatch=new Map(source.matches.map(m=>[m.matchId,m]));
 return {...dataset,matches:dataset.matches.map(match=>{
  const official=byMatch.get(match.matchId);if(!official)return match;
  return {...match,ratingSource:{kind:source.sourceKind,label:source.metric,url:official.source,observedAt:official.observedAt,referenceSha256:official.referenceSha256,precision:'displayed-2-decimal'},seriesRatings:official.seriesRatings,
   maps:official.maps.length?match.maps.map(map=>({...map,players:map.players.map(p=>({...p,statscjRating:Object.hasOwn(p,'statscjRating')?p.statscjRating:p.rating,rating:official.maps.find(m=>m.index===map.index).players.find(v=>v.playerId===p.playerId).rating}))})):match.maps};
 })};
}

export function mergeOfficialRatings(previous,incoming,dataset){
 const next=normalizeOfficialRatings(incoming,dataset),old=normalizeOfficialRatings(previous,dataset),ids=new Set(next.matches.map(m=>m.matchId));
 return normalizeOfficialRatings({...next,matches:[...old.matches.filter(m=>!ids.has(m.matchId)),...next.matches]},dataset);
}

export function officialRatingAggregate(matchGroups){
 if(!matchGroups.length)return {rating:null,ratingBasis:'no-participation'};
 const units=matchGroups.map(({match,records})=>{
  if(match.ratingSource?.kind!=='faceit-public-scoreboard')return null;
  const id=records[0].playerId,all=match.maps.flatMap(m=>m.players.filter(p=>p.playerId===id));
  if(records.length===all.length){
   const value=match.seriesRatings?.find(p=>p.playerId===id)?.rating;
   return value==null?null:{rating:value,basis:'official-series'};
  }
  return records.length===1&&records[0].rating!=null?{rating:records[0].rating,basis:'official-map'}:null;
 });
 if(units.some(v=>v===null))return {rating:null,ratingBasis:'unverified-or-missing-official-rating'};
 if(units.length===1)return {rating:units[0].rating,ratingBasis:units[0].basis};
 return {rating:units.reduce((sum,unit)=>sum+unit.rating,0)/units.length,ratingBasis:'official-match-average'};
}
