import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateFantasyPopularity} from '../modules/fantasy-popularity.mjs';
import {latestClosedRound} from '../modules/fantasy-public-model.mjs';
import {publicFixture} from './fantasy-public-fixture.mjs';

test('R1 remains the basis while R2 is open; actual R2 lock replaces it',()=>{
 const s=publicFixture();s.rounds[1].status='ABERTA';assert.equal(aggregateFantasyPopularity(s).roundNumber,1);
 const next=publicFixture(2);next.current_round.status='ABERTA';next.rounds[1].lock_version=0;next.rounds[1].locked_at=null;next.popularity=s.popularity;
 assert.equal(aggregateFantasyPopularity(next).roundNumber,1);
 next.current_round.status='FECHADA';next.rounds[1].lock_version=1;next.rounds[1].locked_at='2026-10-25T21:30:15Z';next.popularity=publicFixture(2).popularity;
 assert.equal(aggregateFantasyPopularity(next).roundNumber,2);
});
test('precreated FECHADA rounds, future timestamps, and open markets never disclose aggregates',()=>{
 const s=publicFixture();assert.equal(latestClosedRound(s).number,1);
 s.rounds[0].lock_version=0;s.rounds[0].locked_at=null;assert.equal(aggregateFantasyPopularity(s).status,'pending');
 s.rounds[0].lock_version=1;s.rounds[0].locked_at='2027-01-01T00:00:00Z';assert.equal(latestClosedRound(s),null);
 s.rounds[0].locked_at='2026-10-18T21:30:15Z';s.rounds[0].status='ABERTA';assert.equal(latestClosedRound(s),null);
});
test('temporal ties resolve deterministically by round number and cannot exceed current round',()=>{
 const s=publicFixture(2);s.rounds[0].locked_at=s.rounds[1].locked_at;assert.equal(latestClosedRound(s).number,2);
 s.current_round=s.rounds[0];assert.equal(latestClosedRound(s).number,1);
});
test('aggregates reconcile five picks and one captain per valid lineup; no private records needed',()=>{
 const s=publicFixture();s.snapshots=[{username:'private',players:['private-choice']}];
 const r=aggregateFantasyPopularity(s);assert.equal(r.status,'ready');assert.equal(r.validLineups,2);
 assert.equal(r.rows.reduce((s,r)=>s+r.picked,0),10);assert.equal(r.rows.reduce((s,r)=>s+r.captains,0),2);
 assert.deepEqual(r.rows.map(r=>r.position),[1,2,3,4,5]);assert.ok(!JSON.stringify(r).includes('private'));
 s.popularity.rows[0].picked=1;assert.equal(aggregateFantasyPopularity(s).status,'unavailable');
});
test('missing, stale-version, inconsistent percentage and duplicate aggregates fail closed',()=>{
 for(const change of [s=>s.popularity=null,s=>s.popularity.lock_version=2,s=>s.popularity.rows.pop(),s=>s.popularity.rows.push(s.popularity.rows[0]),s=>s.popularity.rows[0].selected_percent=0]){
  const s=publicFixture();change(s);assert.equal(aggregateFantasyPopularity(s).status,'unavailable');
 }
 const s=publicFixture();s.popularity.rows=[];s.popularity.valid_lineups=0;assert.equal(aggregateFantasyPopularity(s).status,'empty');
});

test('some eligible athletes have zero picks and zero percent while totals reconcile unchanged',()=>{
 const s=publicFixture();s.players.push({player_key:'zero',nickname:'Zero',real_team:'Time B'});s.popularity.eligible_player_keys.push('zero');
 const r=aggregateFantasyPopularity(s);assert.equal(r.status,'ready');assert.equal(r.rows.length,6);assert.equal(r.rows.at(-1).picked,0);assert.equal(r.rows.at(-1).selectedPercent,0);assert.equal(r.rows.at(-1).captainPercent,0);assert.equal(r.rows.reduce((n,r)=>n+r.picked,0),10);
});
test('zero valid lineups still lists every eligible athlete without dividing by zero',()=>{
 const s=publicFixture();s.popularity.valid_lineups=0;s.popularity.rows=[];const r=aggregateFantasyPopularity(s);
 assert.equal(r.status,'empty');assert.equal(r.rows.length,5);assert.ok(r.rows.every(r=>r.picked===0&&r.selectedPercent===null));
});
test('eligibility comes from the displayed round, never every historical or current catalog player',()=>{
 const s=publicFixture();s.players.push({player_key:'not-in-round',nickname:'Historical athlete'});
 assert.equal(aggregateFantasyPopularity(s).rows.length,5);
 s.popularity.eligible_player_keys.push('unknown');assert.equal(aggregateFantasyPopularity(s).status,'unavailable');
});
test('open round never publishes zero-filled choices and zero ordering is stable',()=>{
 const s=publicFixture();s.popularity.valid_lineups=0;s.popularity.rows=[];
 const a=aggregateFantasyPopularity(s).rows.map(r=>r.playerKey);s.popularity.eligible_player_keys.reverse();assert.deepEqual(aggregateFantasyPopularity(s).rows.map(r=>r.playerKey),a);
 s.rounds[0].status='ABERTA';assert.equal(aggregateFantasyPopularity(s).status,'pending');assert.deepEqual(aggregateFantasyPopularity(s).rows,[]);
});


test('popularity positions are global ordinals across thirty athletes, with pt-BR tie breaks and stable identity fallback',()=>{
 const s=publicFixture();
 const names=['Zulu','Álvaro','ÁGUA','agua','A\u0301GUA','beta','Beta','Caio','Zé','Ze\u0301',...Array.from({length:20},(_,i)=>`Zero ${String(i).padStart(2,'0')}`)];
 s.players=names.map((nickname,i)=>({player_key:`id-${String(i).padStart(2,'0')}`,nickname}));
 s.popularity.eligible_player_keys=s.players.map(p=>p.player_key);s.popularity.valid_lineups=4;
 s.popularity.rows=s.players.slice(0,8).map((p,i)=>({player_key:p.player_key,nickname:p.nickname,picked:i<2?4:2,captains:i<4?1:0,selected_percent:i<2?100:50,captain_percent:i<4?25:0}));
 const r=aggregateFantasyPopularity(s);assert.equal(r.status,'ready');assert.equal(r.rows.length,30);
 assert.deepEqual(r.rows.map(p=>p.position),Array.from({length:30},(_,i)=>i+1));
 assert.deepEqual(r.rows.map(p=>p.picked),[4,4,...Array(6).fill(2),...Array(22).fill(0)]);
 assert.deepEqual(r.rows.slice(0,2).map(p=>p.nickname),['Álvaro','Zulu']);
 assert.deepEqual(r.rows.slice(2,8).map(p=>p.playerKey),['id-03','id-02','id-04','id-05','id-06','id-07']);
 assert.ok(r.rows.findIndex(p=>p.playerKey==='id-08')<r.rows.findIndex(p=>p.playerKey==='id-09'));
 assert.equal(r.rows.reduce((n,p)=>n+p.picked,0),20);assert.equal(r.rows.reduce((n,p)=>n+p.captains,0),4);
 s.players.reverse();s.popularity.rows.reverse();s.popularity.eligible_player_keys.reverse();
 assert.deepEqual(aggregateFantasyPopularity(s).rows,r.rows);
});
