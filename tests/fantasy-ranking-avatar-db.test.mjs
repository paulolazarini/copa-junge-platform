import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from './fantasy-ranking-fixture.mjs';import {quote} from './apostuca/db-harness.mjs';
const migration=readFileSync(new URL('../supabase/migrations/20261019195654_fantasy_ranking_public_avatar.sql',import.meta.url),'utf8');
const ownerMigration=readFileSync(new URL('../supabase/migrations/20261026064025_fantasy_ranking_owner_username.sql',import.meta.url),'utf8');
const emailPrefixMigration=readFileSync(new URL('../supabase/migrations/20261026140248_fantasy_ranking_owner_email_prefix.sql',import.meta.url),'utf8');
const user=n=>`91000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const read=db=>JSON.parse(db.sql('set role anon;select public.fantasy_public_ranking();reset role;').split('\n').find(s=>s.startsWith('{')));
const photo=(db,n,url,username='unrelated metadata name')=>db.sql(`update auth.users set raw_user_meta_data=jsonb_build_object('steam_avatar_url',${quote(url)},'username',${quote(username)},'private_field','never return') where id=${quote(user(n))}`);
test('avatar projection preserves ranking and joins each profile by stable team user ownership across nick swaps',()=>{
 const db=setupRankingDatabase();try{
  const before=read(db);db.sql(migration);db.sql(migration);
  const a='https://avatars.steamstatic.com/synthetic-a.jpg',b='https://avatars.fastly.steamstatic.com/synthetic-b.png';photo(db,1,a,'team_02');photo(db,2,b,'team_01');
  let r=read(db);assert.equal(r.rows.find(r=>r.username==='team_01').avatar_url,a);assert.equal(r.rows.find(r=>r.username==='team_02').avatar_url,b);
  assert.deepEqual({...r,server_now:before.server_now,rows:r.rows.map(({avatar_url,...row})=>row)},before);
  db.sql(`update public.fantasy_teams set username='renamed' where user_id=${quote(user(1))}`);r=read(db);assert.equal(r.rows.find(r=>r.username==='renamed').avatar_url,a);assert.ok(!r.rows.some(r=>r.username==='team_01'));
  db.sql(`update public.fantasy_teams set username='temporary' where user_id=${quote(user(1))};update public.fantasy_teams set username='renamed' where user_id=${quote(user(2))};update public.fantasy_teams set username='team_02' where user_id=${quote(user(1))}`);
  r=read(db);assert.equal(r.rows.find(r=>r.username==='team_02').avatar_url,a);assert.equal(r.rows.find(r=>r.username==='renamed').avatar_url,b);
  assert.ok(r.rows.filter(r=>!['team_02','renamed'].includes(r.username)).every(r=>r.avatar_url===null));
  const invalid=['http://avatars.steamstatic.com/a.jpg','https://avatars.steamstatic.com.evil.test/a.jpg','https://evilsteamstatic.com/a.jpg','https://private.invalid/a.jpg','https://u:p@avatars.steamstatic.com/a.jpg','https://avatars.steamstatic.com:8443/a.jpg','https://avatars.steamstatic.com/a.jpg?token=private','https://avatars.steamstatic.com/a.jpg#x','https://avatars.steamstatic.com/a.svg','javascript:alert(1)'];
  for(const url of invalid){photo(db,1,url);assert.equal(read(db).rows.find(r=>r.username==='team_02').avatar_url,null);}
  assert.ok(!/private_field|raw_user_meta_data|user_id|team_id|email|is_captain|snapshot_id/.test(JSON.stringify(read(db))));
  assert.equal(db.sql("select has_table_privilege('anon','auth.users','SELECT')"),'f');
  const contract=db.sql("select prosecdef,provolatile,proconfig from pg_proc where oid='fantasy_private.public_ranking_with_avatars()'::regprocedure");assert.match(contract,/t\|s\|.*search_path/);
  assert.equal(db.sql("select prosecdef from pg_proc where oid='public.fantasy_public_ranking()'::regprocedure"),'f');
  db.sql('begin read only;set local role anon;select public.fantasy_public_ranking();rollback;');
 }finally{db.cleanup();}
});

test('public ranking exposes the creator username through the stable team owner link only',()=>{
 const db=setupRankingDatabase();try{
  db.sql(migration);db.sql(ownerMigration);db.sql(ownerMigration);
  photo(db,1,'https://avatars.steamstatic.com/synthetic-a.jpg','Álvaro');
  let ranking=read(db);assert.equal(ranking.rows.find(row=>row.username==='team_01').owner_username,'Álvaro');
  assert.equal(ranking.rows.find(row=>row.username==='team_01').avatar_url,'https://avatars.steamstatic.com/synthetic-a.jpg');
  assert.equal(ranking.rows.find(row=>row.username==='team_02').owner_username,null);
  db.sql(`update public.fantasy_teams set username='renamed' where user_id=${quote(user(1))}`);
  ranking=read(db);assert.equal(ranking.rows.find(row=>row.username==='renamed').owner_username,'Álvaro');
  photo(db,1,'https://avatars.steamstatic.com/synthetic-a.jpg','line\nbreak');
  assert.equal(read(db).rows.find(row=>row.username==='renamed').owner_username,null);
  assert.ok(!/private_field|raw_user_meta_data|user_id|team_id|email/.test(JSON.stringify(read(db))));
 }finally{db.cleanup();}
});

test('ranking falls back to the email prefix without exposing the full address',()=>{
 const db=setupRankingDatabase();try{
  db.sql(migration);db.sql(ownerMigration);db.sql(emailPrefixMigration);db.sql(emailPrefixMigration);
  photo(db,1,'https://avatars.steamstatic.com/synthetic-a.jpg','Álvaro');
  let ranking=read(db);
  assert.equal(ranking.rows.find(row=>row.username==='team_01').owner_username,'Álvaro');
  assert.equal(ranking.rows.find(row=>row.username==='team_02').owner_username,'synthetic-2');
  db.sql(`update public.fantasy_teams set username='renamed' where user_id=${quote(user(2))}`);
  ranking=read(db);assert.equal(ranking.rows.find(row=>row.username==='renamed').owner_username,'synthetic-2');
  db.sql(`update auth.users set email=null where id=${quote(user(2))}`);
  assert.equal(read(db).rows.find(row=>row.username==='renamed').owner_username,null);
  assert.ok(!JSON.stringify(read(db)).includes('example.invalid'));
  assert.equal(db.sql("select has_table_privilege('anon','auth.users','SELECT')"),'f');
 }finally{db.cleanup();}
});
