import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {startDatabase} from './apostuca/db-harness.mjs';
const migration='supabase/migrations/20261019162104_fantasy_public_stats.sql';
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('isolated SQL projection is read-only, hides open picks and switches aggregates only after a real lock',()=>{
 const db=startDatabase();
 try{
  db.sql(file('supabase/migrate-fantasy-schema.sql'));db.sql(file(migration));db.sql(file(migration));db.sql(file('supabase/migrations/20261019164020_fantasy_popularity_eligible_catalog.sql'));
  const read=()=>JSON.parse(db.sql('set role anon;select public.fantasy_public_stats();reset role;').split('\n').find(r=>r.startsWith('{')));
  let result=read();assert.equal(result.popularity.round_number,null);assert.equal(result.current_round.number,1);
  const user='90000000-0000-4000-8000-000000000001';
  db.sql(`insert into auth.users(id,email) values('${user}','private@example.invalid');
   insert into public.fantasy_teams(user_id,username,start_round) values('${user}','private_team',1);
   update public.fantasy_rounds set deadline=statement_timestamp()-interval '2 days',first_game_at=statement_timestamp()-interval '2 days'+interval '30 minutes',locked_at=statement_timestamp()-interval '1 day',lock_version=1 where number=1;
   begin;
   insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) select 1,id,80,1 from public.fantasy_teams;
   insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain)
    select s.id,p.player_key,p.initial_price,p.i=1 from public.fantasy_snapshots s cross join (select *,row_number() over(order by player_key) i from public.fantasy_players order by player_key limit 5) p;
   commit;`);
  db.sql(`begin;
   insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) select 1,id,80,0 from public.fantasy_teams;
   insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain)
    select s.id,p.player_key,p.initial_price,p.i=1 from public.fantasy_snapshots s cross join (select *,row_number() over(order by player_key) i from public.fantasy_players order by player_key limit 5) p where s.lock_version=0;
   commit;`);
  const fingerprint=()=>db.sql(`select jsonb_build_object('rounds',(select jsonb_agg(r order by number) from public.fantasy_rounds r),'snapshots',(select count(*) from public.fantasy_snapshots),'scores',(select count(*) from public.fantasy_user_round_scores),'prices',(select count(*) from public.fantasy_player_prices),'ledger',(select count(*) from fantasy_private.ledger))`);
  let before=fingerprint();result=read();assert.equal(fingerprint(),before);
  assert.equal(result.popularity.round_number,1);assert.equal(result.popularity.valid_lineups,1);assert.equal(result.popularity.eligible_player_keys.length,30);assert.equal(result.popularity.rows.reduce((s,r)=>s+r.picked,0),5);
  assert.ok(!/private_team|private@example|snapshot_id|is_captain|user_id/.test(JSON.stringify(result)));
  assert.throws(()=>db.sql('set role anon;select * from public.fantasy_snapshot_players;reset role;'));
  db.sql("insert into fantasy_private.eliminations(round_id,real_team) values(1,'LBasqueira');update public.fantasy_players set eligible=false where real_team='LBasqueira'");
  assert.equal(read().popularity.eligible_player_keys.length,30); // Historical R1 eligibility survives later elimination.
  db.sql("update public.fantasy_rounds set status='ABERTA' where number=1");assert.equal(read().popularity.round_number,null);
  db.sql("update public.fantasy_rounds set status='FINALIZADA',version=1 where number=1;update public.fantasy_rounds set status='ABERTA' where number=2");
  result=read();assert.equal(result.current_round.number,2);assert.equal(result.popularity.round_number,1);
  db.sql(`insert into public.fantasy_player_prices(round_id,player_key,version,price,variation,rating) select 1,player_key,1,initial_price+1,1,0 from public.fantasy_players where player_key='_hotz';
   insert into public.fantasy_player_prices(round_id,player_key,version,price,variation,rating) select 1,player_key,2,initial_price+2,2,2 from public.fantasy_players where player_key='_hotz';`);
  result=read();const h=result.history.find(h=>h.round_number===1&&h.player_key==='_hotz');assert.equal(h.rating,0);assert.equal(h.variation,1);
  assert.equal(result.players.find(p=>p.player_key==='_hotz').current_price,h.price_after);
  db.sql(`update public.fantasy_rounds set status='FECHADA',deadline=statement_timestamp()-interval '1 hour',first_game_at=statement_timestamp()-interval '30 minutes',locked_at=statement_timestamp(),lock_version=1 where number=2`);
  result=read();assert.equal(result.popularity.round_number,2);assert.equal(result.popularity.valid_lineups,0);assert.equal(result.popularity.eligible_player_keys.length,25);assert.ok(!result.popularity.eligible_player_keys.includes('_hotz'));
  db.sql(`update public.fantasy_rounds set locked_at=statement_timestamp()+interval '1 day' where number=2`);
  assert.equal(read().popularity.round_number,1);
  db.sql(`update public.fantasy_rounds set locked_at=(select locked_at from public.fantasy_rounds where number=1),deadline=(select deadline from public.fantasy_rounds where number=1),first_game_at=(select first_game_at from public.fantasy_rounds where number=1) where number=2`);
  assert.equal(read().popularity.round_number,2);
  before=fingerprint();read();read();assert.equal(fingerprint(),before);
 }finally{db.cleanup();}
});
