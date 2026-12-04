import {latestClosedRound} from './fantasy-public-model.mjs';
const nicknameOrder = new Intl.Collator('pt-BR',{usage:'sort',sensitivity:'variant',caseFirst:'lower'});
const stableKeyOrder = (a,b) => a<b?-1:a>b?1:0;
const unavailable = roundNumber => ({status:'unavailable',roundNumber,validLineups:0,rows:[]});
export function aggregateFantasyPopularity(data) {
  if (data?.schema_version!==1 || data.season!=='CJ7') return unavailable(null);
  const round=latestClosedRound(data), source=data.popularity;
  if (!round) return {status:'pending',roundNumber:null,validLineups:0,rows:[]};
  if (source?.round_number!==round.number || source.lock_version!==round.lock_version
    || Date.parse(source.locked_at)!==Date.parse(round.locked_at) || !Array.isArray(source.rows)
    || !Array.isArray(source.eligible_player_keys) || !Array.isArray(data.players)
    || !Number.isInteger(source.valid_lineups) || source.valid_lineups<0) return unavailable(round.number);
  const total=source.valid_lineups,seen=new Set(),rows=[];
  const catalog=new Map(data.players.map(p=>[p.player_key,p]));
  const eligible=new Set(source.eligible_player_keys);
  if(eligible.size!==source.eligible_player_keys.length || [...eligible].some(key=>!catalog.get(key)?.nickname)) return unavailable(round.number);
  let picks=0,captains=0;
  for (const row of source.rows) {
    if (!row.player_key || !row.nickname || seen.has(row.player_key) || !eligible.has(row.player_key)
      || !Number.isInteger(row.picked) || row.picked<0 || row.picked>total
      || !Number.isInteger(row.captains) || row.captains<0 || row.captains>row.picked) return unavailable(round.number);
    if (total ? !Number.isFinite(row.selected_percent) || !Number.isFinite(row.captain_percent)
      || Math.abs(row.selected_percent-Math.round(10000*row.picked/total)/100)>.0051
      || Math.abs(row.captain_percent-Math.round(10000*row.captains/total)/100)>.0051
      : ![null,0].includes(row.selected_percent) || ![null,0].includes(row.captain_percent)) return unavailable(round.number);
    seen.add(row.player_key);picks+=row.picked;captains+=row.captains;
    rows.push({playerKey:row.player_key,nickname:catalog.get(row.player_key).nickname,picked:row.picked,captains:row.captains,selectedPercent:total?row.selected_percent:null,captainPercent:total?row.captain_percent:null});
  }
  if(picks!==total*5 || captains!==total) return unavailable(round.number);
  for(const key of eligible)if(!seen.has(key))rows.push({playerKey:key,nickname:catalog.get(key).nickname,picked:0,captains:0,selectedPercent:total?0:null,captainPercent:total?0:null});
  rows.sort((a,b)=>b.picked-a.picked||nicknameOrder.compare(a.nickname,b.nickname)||stableKeyOrder(a.playerKey,b.playerKey));
  rows.forEach((row,i)=>{row.position=i+1;});
  return {status:total?'ready':'empty',roundNumber:round.number,lockedAt:round.locked_at,validLineups:total,rows};
}
