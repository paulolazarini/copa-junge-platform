import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from './fantasy-ranking-fixture.mjs';import {prepareRankingPreview} from '../scripts/prepare-fantasy-ranking-preview.mjs';import {quote,asUser,jsonResult} from './apostuca/db-harness.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const migration=read('supabase/migrations/20261019202921_fantasy_public_frozen_lineup.sql');
const user='91000000-0000-4000-8000-000000000001';
const lineup=(db,round=1,name='team_01',role='anon')=>jsonResult(db.sql(`set role ${role};select public.fantasy_public_lineup(${round},${quote(name)});reset role;`));
const confirm=db=>db.sql("select fantasy_private.confirm_lineup_start(1,1,'R1-1')");
function setup(){const db=setupRankingDatabase({market:true});db.sql("update public.fantasy_rounds set first_game_at='2026-10-18T22:00:00Z',deadline='2026-10-18T21:30:00Z',locked_at='2026-10-18T21:30:15Z' where id=1");db.sql(migration);return db;}
function stage(db){db.sql(prepareRankingPreview(json('data/fantasy-round-preview-cj7-r1.json'),json('data/fantasy-cj7-v3.json').players,json('data/player-identities.json')));}
const frozenHash=db=>db.sql("select md5(jsonb_build_object('rounds',(select jsonb_agg(r order by id) from public.fantasy_rounds r),'teams',(select jsonb_agg(t order by id) from public.fantasy_teams t),'snapshots',(select jsonb_agg(s order by id) from public.fantasy_snapshots s),'picks',(select jsonb_agg(p order by snapshot_id,player_key) from public.fantasy_snapshot_players p),'prices',(select jsonb_agg(p) from public.fantasy_player_prices p),'scores',(select jsonb_agg(s) from public.fantasy_user_round_scores s))::text)");
test('public lineup is server gated by reviewed play plus the current lock, not the scheduled time',()=>{
 const db=setup();try{
  db.sql(migration);let r=lineup(db);assert.equal(r.status,'unavailable');assert.equal(r.players,null);
  assert.equal(lineup(db,1,'team_01','authenticated').players,null);assert.throws(()=>confirm(db));
  stage(db);assert.equal(lineup(db).players,null);const before=frozenHash(db);
  assert.throws(()=>db.sql("begin;update fantasy_private.partial_snapshots set payload=jsonb_set(payload,'{matches,0,finishedAt}',to_jsonb(9999999999::bigint));update fantasy_private.partial_snapshots set content_hash=md5(payload::text);select fantasy_private.confirm_lineup_start(1,1,'R1-1');rollback"));
  assert.throws(()=>db.sql("set role anon;select fantasy_private.confirm_lineup_start(1,1,'R1-1')"));
  assert.throws(()=>db.sql("set role authenticated;select fantasy_private.confirm_lineup_start(1,1,'R1-1')"));
  assert.throws(()=>db.sql("select fantasy_private.confirm_lineup_start(1,1,'R1-3')"));
  confirm(db);confirm(db);assert.equal(frozenHash(db),before);
  r=lineup(db);assert.equal(r.status,'available');assert.equal(r.players.length,5);assert.equal(r.players.filter(p=>p.is_captain).length,1);
  assert.ok(r.players.every(p=>Object.keys(p).sort().join(',')==='is_captain,nickname,real_team'));
  assert.ok(!/player_key|snapshot_id|team_id|user_id|email|balance|price|lock_version|source_hash/.test(JSON.stringify(r)));
  assert.equal(lineup(db,1,'team_34').players,null);assert.equal(lineup(db,1,'unknown').players,null);assert.equal(lineup(db,2).players,null);
  db.sql("insert into public.fantasy_rosters(team_id,player_key,slot,is_captain) select id,'rhandreco',1,true from public.fantasy_teams where username='team_01'");
  assert.deepEqual(lineup(db).players,r.players);assert.ok(!r.players.some(p=>p.nickname==='rhandreco'));
  assert.match(db.sql("begin read only;set local role anon;select public.fantasy_public_lineup(1,'team_01');select current_setting('response.headers');rollback;"),/no-store/);
  for(const role of ['anon','authenticated'])for(const table of ['public.fantasy_snapshot_players','fantasy_private.lineup_start_confirmations','fantasy_private.partial_snapshots'])assert.equal(db.sql(`select has_table_privilege('${role}','${table}','select')`),'f');
  assert.equal(db.sql("select prosecdef from pg_proc where oid='public.fantasy_public_lineup(integer,text)'::regprocedure"),'f');
 }finally{db.cleanup();}
});
test('reopening, relocking, rescheduling, round changes and malformed snapshots revoke public picks',()=>{
 const db=setup();try{
  stage(db);confirm(db);assert.equal(lineup(db).status,'available');
  db.sql("update public.fantasy_rounds set status='ABERTA' where id=1");assert.equal(lineup(db).players,null);
  db.sql("update public.fantasy_rounds set status='FECHADA' where id=1");assert.equal(lineup(db).players,null);confirm(db);
  assert.equal(jsonResult(db.sql("begin;alter table public.fantasy_snapshot_players disable trigger user;delete from public.fantasy_snapshot_players where snapshot_id=(select min(id) from public.fantasy_snapshots) and is_captain;set local role anon;select public.fantasy_public_lineup(1,'team_01');rollback")).players,null);
  assert.equal(jsonResult(db.sql("begin;alter table public.fantasy_snapshot_players disable trigger user;update public.fantasy_snapshot_players set is_captain=false where snapshot_id=(select min(id) from public.fantasy_snapshots);set local role anon;select public.fantasy_public_lineup(1,'team_01');rollback")).players,null);
  db.sql("update public.fantasy_rounds set lock_version=2 where id=1");assert.equal(lineup(db).players,null);confirm(db);assert.equal(lineup(db).players,null);
  db.sql("update public.fantasy_rounds set lock_version=1 where id=1");assert.equal(lineup(db).players,null);confirm(db);
  db.sql("update public.fantasy_rounds set first_game_at=first_game_at+interval '1 minute',deadline=deadline+interval '1 minute' where id=1");assert.equal(lineup(db).players,null);assert.throws(()=>confirm(db));
  db.sql("update public.fantasy_rounds set first_game_at='2026-10-18T22:00:00Z',deadline='2026-10-18T21:30:00Z' where id=1");confirm(db);
  db.sql("update public.fantasy_rounds set status='FINALIZADA' where id=1");assert.equal(lineup(db).round_number,2);assert.equal(lineup(db).players,null);assert.equal(lineup(db,2).players,null);
 }finally{db.cleanup();}
});
test('legacy state also blocks other frozen lineups before confirmed play while preserving the owner snapshot',()=>{
 const db=setup();try{
  const state=id=>jsonResult(db.sql(asUser(id,'select public.fantasy_state()')));
  const original=read('supabase/migrate-fantasy-market.sql');const from=original.indexOf('create function fantasy_private.state()'),to=original.indexOf('create function ',from+15);
  db.sql(original.slice(from,to).replace('create function','create or replace function'));const baseline=state(user);db.sql(migration);
  assert.deepEqual(state(null).snapshots,[]);const own=state(user);
  const scrub=({server_now,snapshots,...rest})=>rest;assert.deepEqual(scrub(own),scrub(baseline));assert.equal(own.snapshots.length,1);assert.equal(own.snapshot.username,'team_01');assert.equal(own.snapshot.players.length,5);
  stage(db);confirm(db);assert.equal(state(null).snapshots.length,33);
  db.sql("update public.fantasy_rounds set status='ABERTA',first_game_at=statement_timestamp()+interval '1 day',deadline=statement_timestamp()+interval '1 day'-interval '30 minutes' where id=1");
  assert.equal(lineup(db).players,null);assert.deepEqual(state(null).snapshots,[]);
 }finally{db.cleanup();}
});
