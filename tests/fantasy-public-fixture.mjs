// Synthetic contract fixtures, imported only by tests. Never a production fallback.
export function publicFixture(current=1) {
 const now='2026-10-26T12:00:00Z';
 const round=n=>({number:n,status:n<current?'FINALIZADA':'FECHADA',version:n<current?1:0,
  lock_version:n<=current?1:0,locked_at:n<=current?`2026-10-${n===1?'18':'25'}T21:30:15Z`:null,
  deadline:`2026-${n<=2?'10':'11'}-${n===1?'18':n===2?'25':'08'}T21:30:00Z`});
 const rounds=[round(1),round(2),round(3)];
 const players=Array.from({length:5},(_,i)=>({player_key:`p${i}`,nickname:['Álvaro','Beta','Caio','Duda','Érica'][i],real_team:i<3?'Time A':'Time B',pot:i+1,initial_price:10+i,current_price:10+i}));
 return {schema_version:1,season:'CJ7',server_now:now,current_round:rounds[current-1],rounds,players,
  history:rounds.filter(r=>r.number<=current).flatMap(r=>players.map((p,i)=>({player_key:p.player_key,round_number:r.number,version:r.version,status:r.status,
   price_before:10+i,price_after:r.status==='FINALIZADA'?11+i:null,variation:r.status==='FINALIZADA'?1:null,rating:r.status==='FINALIZADA'?i===0?0:1.1:null}))),
  popularity:{eligible_player_keys:players.map(p=>p.player_key),round_number:current,locked_at:rounds[current-1].locked_at,lock_version:1,valid_lineups:2,
   rows:players.map((p,i)=>({player_key:p.player_key,nickname:p.nickname,picked:2,captains:i<2?1:0,selected_percent:100,captain_percent:i<2?50:0}))}};
}
