import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from './fantasy-ranking-fixture.mjs';import {prepareRankingPreview} from '../scripts/prepare-fantasy-ranking-preview.mjs';
import {buildRoundPreview} from '../modules/fantasy-round-preview.mjs';import {scoreLineup,nextPrice} from '../modules/fantasy-engine.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(file(p));
const source=json('data/fantasy-round-preview-cj7-r1.json'),catalog=json('data/fantasy-cj7-v3.json').players,registry=json('data/player-identities.json');
const read=db=>JSON.parse(db.sql('set role anon;select public.fantasy_public_ranking();reset role;').split('\n').find(r=>r.startsWith('{')));
test('backend projects exactly frozen lineups, doubles captain and matches official price/score engine',()=>{
 const db=setupRankingDatabase();
 try{
  let r=read(db);assert.equal(r.partial,null);assert.equal(r.rows.length,34);assert.ok(r.rows.every(r=>r.partial_points===null));
  const before=db.sql("select md5((select jsonb_agg(r order by id)::text from public.fantasy_rounds r)),(select count(*) from public.fantasy_player_prices),(select count(*) from public.fantasy_user_round_scores),(select count(*) from fantasy_private.ledger),(select md5(jsonb_agg(t order by id)::text) from public.fantasy_teams t),(select md5(jsonb_agg(sn order by id)::text) from public.fantasy_snapshots sn)");
  const imported=db.sql(prepareRankingPreview(source,catalog,registry));db.sql(prepareRankingPreview(source,catalog,registry));
  assert.equal(db.sql('select count(*) from fantasy_private.partial_snapshots'),'1');
  r=read(db);assert.equal(r.partial.matches,2);assert.equal(r.partial.maps,4);assert.equal(r.rows.filter(r=>r.partial_points!==null).length,33);assert.equal(r.rows.at(-1).partial_points,null);
  const athletes=JSON.parse(db.sql('set role anon;select public.fantasy_public_athlete_projection();reset role;').split('\n').find(r=>r.startsWith('{')));
  assert.equal(athletes.rows.length,30);assert.equal(athletes.rows.filter(p=>p.projected_price!==null).length,20);
  assert.equal(athletes.rows.filter(p=>p.status==='awaiting-game').length,10);
  for(const p of athletes.rows)if(p.round_rating!==null){assert.equal(p.projected_price,nextPrice(p.base_price,p.round_rating));assert.ok(Math.abs(p.estimated_variation-(p.projected_price-p.base_price))<1e-9);}
  assert.ok(athletes.rows.some(p=>p.estimated_variation>0));assert.ok(athletes.rows.some(p=>p.estimated_variation<0));
  const initialAthleteEstimates=athletes.rows.map(p=>[p.player_key,p.base_price,p.projected_price]);
  db.sql('update public.fantasy_players set rating=2.7');
  const afterHistorical=JSON.parse(db.sql('select public.fantasy_public_athlete_projection()'));
  assert.deepEqual(afterHistorical.rows.map(p=>[p.player_key,p.base_price,p.projected_price]),initialAthleteEstimates);
  const cases=[[6,0],[50,3],[12,.8],[14.4,0],[20,1.5]];
  for(const [price,rating] of cases)assert.equal(Number(db.sql(`select fantasy_private.next_price(${price},${rating})`)),nextPrice(price,rating));
  const partial=buildRoundPreview(source,catalog,registry);const ratings=Object.fromEntries(partial.rows.filter(r=>r.rating!==null).map(r=>[r.playerKey,r.rating]));
  const sp=JSON.parse(db.sql("select jsonb_agg(jsonb_build_object('key',sp.player_key,'price',sp.price,'captain',sp.is_captain)) from public.fantasy_snapshot_players sp where snapshot_id=(select min(id) from public.fantasy_snapshots)"));
  const expectedScore=scoreLineup(sp.map(p=>p.key),sp.find(p=>p.captain).key,ratings);
  const frozenBalance=Number(db.sql('select balance from public.fantasy_snapshots order by id limit 1'));
  const expectedPatrimony=frozenBalance+sp.reduce((n,p)=>n+nextPrice(p.price,ratings[p.key]??null),0);
  assert.equal(r.rows[0].round_points,expectedScore);assert.ok(Math.abs(r.rows[0].estimated_patrimony-expectedPatrimony)<1e-9);
  assert.ok(r.rows.slice(0,33).every(row=>row.partial_position===1));
  assert.ok(!/player_key|is_captain|snapshot_id|team_id|user_id|email/.test(JSON.stringify(r)));
  assert.equal(before,db.sql("select md5((select jsonb_agg(r order by id)::text from public.fantasy_rounds r)),(select count(*) from public.fantasy_player_prices),(select count(*) from public.fantasy_user_round_scores),(select count(*) from fantasy_private.ledger),(select md5(jsonb_agg(t order by id)::text) from public.fantasy_teams t),(select md5(jsonb_agg(sn order by id)::text) from public.fantasy_snapshots sn)"));
  db.sql(prepareRankingPreview(source,catalog,registry,2));assert.deepEqual(read(db).rows,r.rows);assert.equal(read(db).partial.revision,2);
  const conflict=structuredClone(source);conflict.matches[0].maps[0].players[0].rating=2;assert.throws(()=>db.sql(prepareRankingPreview(conflict,catalog,registry,2)));
  assert.throws(()=>db.sql('set role anon;select * from fantasy_private.partial_snapshots;'));
  assert.throws(()=>db.sql('set role authenticated;select fantasy_private.stage_partial_snapshot(1,1,\'{}\');'));
  const nullable=structuredClone(source);nullable.matches[0].maps[0].players.find(p=>p.playerKey==='imb4').rating=null;
  db.sql(prepareRankingPreview(nullable,catalog,registry,3));
  const nullResult=read(db);assert.ok(Math.abs(nullResult.rows[0].round_points-(expectedScore-2*ratings.imb4))<1e-9);
  const zeroAthletes=JSON.parse(db.sql('select public.fantasy_public_athlete_projection()'));
  assert.equal(zeroAthletes.rows.find(p=>p.player_key==='imb4').projected_price,null);
  assert.equal(zeroAthletes.rows.find(p=>p.player_key==='jungee-').round_rating,0);
  const fresher=structuredClone(source);fresher.collectedAt=new Date(Date.parse(source.collectedAt)+1000).toISOString();fresher.updatedAt=fresher.collectedAt;
  db.sql(prepareRankingPreview(fresher,catalog,registry,4));
  db.sql(prepareRankingPreview(source,catalog,registry,1));
  assert.equal(db.sql('select count(*) from fantasy_private.partial_snapshots'),'4');assert.equal(read(db).partial.revision,4);
  assert.throws(()=>db.sql(prepareRankingPreview(source,catalog,registry,5)));
  const unsupported=structuredClone(source);unsupported.edition='SEASON_2';
  assert.throws(()=>prepareRankingPreview(unsupported,catalog,registry));
  assert.throws(()=>db.sql(`select fantasy_private.stage_partial_snapshot(2,1,'${JSON.stringify(source).replaceAll("'","''")}'::jsonb)`));
  db.sql("update public.fantasy_rounds set status='FINALIZADA',version=1 where number=1");
  assert.equal(read(db).round_number,2);assert.equal(read(db).partial,null);assert.ok(read(db).rows.every(r=>r.partial_points===null));
  db.sql("update public.fantasy_rounds set status='FECHADA',version=0 where number=1");
  db.sql("update public.fantasy_rounds set status='ABERTA' where number=1");assert.equal(read(db).partial,null);assert.ok(read(db).rows.every(r=>r.partial_points===null));
 }finally{db.cleanup();}
});

test('real PostgreSQL grants, read-only API, frozen isolation and official version contracts',()=>{
 const db=setupRankingDatabase();
 try{
  db.sql(prepareRankingPreview(source,catalog,registry));
  assert.equal(db.sql("select relrowsecurity from pg_class where oid='fantasy_private.partial_snapshots'::regclass"),'t');
  for(const role of ['anon','authenticated']){
   assert.equal(db.sql(`select has_table_privilege('${role}','fantasy_private.partial_snapshots','SELECT,INSERT,UPDATE,DELETE')`),'f');
   assert.equal(db.sql(`select has_function_privilege('${role}','fantasy_private.stage_partial_snapshot(integer,integer,jsonb)','EXECUTE')`),'f');
   assert.equal(db.sql(`select has_function_privilege('${role}','fantasy_private.active_partial_snapshot()','EXECUTE')`),'f');
   for(const fn of ['fantasy_public_ranking','fantasy_public_athlete_projection']){
    assert.equal(db.sql(`select has_function_privilege('${role}','public.${fn}()','EXECUTE')`),'t');
    db.sql(`begin read only;set local role ${role};select public.${fn}();rollback;`);
   }
  }
  const contracts=JSON.parse(db.sql("select jsonb_agg(jsonb_build_object('name',p.proname,'definer',p.prosecdef,'stable',p.provolatile,'config',p.proconfig)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='fantasy_private' and p.proname in('stage_partial_snapshot','active_partial_snapshot','partial_ratings','partial_metadata','partial_ranking','athlete_projection')) or (n.nspname='public' and p.proname in('fantasy_public_ranking','fantasy_public_athlete_projection'))"));
  assert.equal(contracts.length,8);
  for(const c of contracts){assert.equal(c.definer,['partial_ranking','athlete_projection'].includes(c.name));assert.ok(c.config.includes('search_path=""'));if(c.name!=='stage_partial_snapshot')assert.equal(c.stable,'s');}
  const frozen=read(db).rows;
  db.sql("insert into public.fantasy_rosters(team_id,player_key,slot,is_captain) select id,'jungee-',1,true from public.fantasy_teams");
  db.sql(`begin;
   insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) select 1,id,999,2 from public.fantasy_teams order by id limit 1;
   insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain) select sn.id,p.player_key,50,p.i=1 from public.fantasy_snapshots sn cross join (select player_key,row_number() over(order by player_key) i from public.fantasy_players order by player_key limit 5) p where sn.lock_version=2;
   commit;`);
  assert.deepEqual(read(db).rows,frozen);
  db.sql("insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony) select 1,1,id,7.1234,91 from public.fantasy_teams; insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony) select 1,2,id,999,999 from public.fantasy_teams;");
  assert.ok(read(db).rows.every(r=>r.official_points===0));
  db.sql("update public.fantasy_rounds set status='FINALIZADA',version=1 where number=1");
  const official=read(db);assert.equal(official.partial,null);assert.ok(official.rows.every(r=>r.official_points===7.1234&&r.official_patrimony===91&&r.partial_points===null));
 }finally{db.cleanup();}
});
