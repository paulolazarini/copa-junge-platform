import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from './fantasy-ranking-fixture.mjs';
import {asUser,jsonResult} from './apostuca/db-harness.mjs';
import {prepareRankingPreview} from '../scripts/prepare-fantasy-ranking-preview.mjs';
import {renderFantasyScoreSummary} from '../modules/fantasy-score-summary.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=JSON.parse(file('data/fantasy-round-preview-cj7-r1.json'));
const catalog=JSON.parse(file('data/fantasy-cj7-v3.json')).players,registry=JSON.parse(file('data/player-identities.json'));
const migration=file('supabase/migrations/20261019192934_fantasy_my_score_summary.sql');
const user='91000000-0000-4000-8000-000000000001',missing='91000000-0000-4000-8000-000000000034';
const read=(db,id=user,round='null')=>jsonResult(db.sql(asUser(id,`select public.fantasy_my_score_summary(${round})`)));
test('authenticated summary uses Ranking frozen captain/ratings; pending stays null; grants and writes protected',()=>{
 const db=setupRankingDatabase();try{
  db.sql(migration);let s=read(db);assert.equal(s.official_points,0);assert.equal(s.total_with_partial,null);assert.equal(s.round_points,null);
  assert.throws(()=>db.sql(asUser(null,'select public.fantasy_my_score_summary()')),/permission denied/);
  assert.throws(()=>db.sql('set role authenticated;select public.fantasy_my_score_summary()'),/Authentication required/);
  db.sql(prepareRankingPreview(source,catalog,registry));
  const before=db.sql("select md5(jsonb_agg(r order by id)::text) from public.fantasy_rounds r");
  s=read(db);const ranking=JSON.parse(db.sql('select public.fantasy_public_ranking()'));
  assert.equal(s.round_points,ranking.rows.find(r=>r.username==='team_01').round_points);
  assert.equal(s.total_with_partial,s.round_points);assert.equal(s.score_status,'partial');
  const future=read(db,user,2);assert.equal(future.selected_round,2);assert.equal(future.round_points,null);assert.equal(future.score_status,'pending');assert.equal(future.total_with_partial,s.total_with_partial);
  assert.ok(!/player_key|captain|username|team_id|user_id|snapshot_id/.test(JSON.stringify(s)));
  const absent=read(db,missing);assert.equal(absent.round_points,null);assert.equal(absent.total_with_partial,null);
  assert.throws(()=>read(db,user,99),/Unknown CJ7 round/);
  const contract=db.sql("select provolatile,prosecdef,proconfig from pg_proc where oid='fantasy_private.my_score_summary(integer)'::regprocedure");
  assert.match(contract,/s\|t\|.*search_path/);
  db.sql(asUser(user,'set transaction read only;select public.fantasy_my_score_summary()'));
  assert.equal(before,db.sql("select md5(jsonb_agg(r order by id)::text) from public.fantasy_rounds r"));
  // Null captain rating is excluded by the same server helper; Junge's explicit zero remains valid.
  const nullable=structuredClone(source);nullable.matches[0].maps[0].players.find(p=>p.playerKey==='imb4').rating=null;
  db.sql(prepareRankingPreview(nullable,catalog,registry,2));const changed=read(db);
  const rows=JSON.parse(db.sql('select public.fantasy_public_ranking()')).rows;
  assert.equal(changed.round_points,rows.find(r=>r.username==='team_01').round_points);
  assert.ok(changed.round_points<s.round_points);
 }finally{db.cleanup();}
});
test('R1 official plus R2 preview never duplicates; homologation, reopening and round changes invalidate partial',()=>{
 const db=setupRankingDatabase();try{
  db.sql(migration);db.sql(prepareRankingPreview(source,catalog,registry));
  db.sql(`update public.fantasy_rounds set status='FINALIZADA',version=1 where number=1;
   insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony) select 1,1,id,7.25,90 from public.fantasy_teams;
   insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony) select 1,0,id,999,90 from public.fantasy_teams;
   update public.fantasy_rounds set status='FECHADA',deadline=statement_timestamp()-interval '1 day',first_game_at=statement_timestamp()-interval '1 day'+interval '30 minutes',locked_at=statement_timestamp()-interval '1 hour',lock_version=1 where number=2;
   begin;
   insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) select 2,team_id,balance,1 from public.fantasy_snapshots where round_id=1;
   insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain) select b.id,p.player_key,p.price,p.is_captain from public.fantasy_snapshots a join public.fantasy_snapshot_players p on p.snapshot_id=a.id join public.fantasy_snapshots b on b.team_id=a.team_id and b.round_id=2 where a.round_id=1;
   commit;`);
  // Synthetic round-2 source is inserted ONLY into this disposable DB; production staging remains R1-reviewed only.
  db.sql("insert into fantasy_private.partial_snapshots(season,round_id,revision,collected_at,content_hash,payload) select season,2,revision,collected_at,content_hash,payload from fantasy_private.partial_snapshots where round_id=1");
  let s=read(db);assert.equal(s.official_points,7.25);assert.ok(Math.abs(s.total_with_partial-(7.25+s.round_points))<0.00001);assert.equal(s.selected_round,2);assert.equal(s.score_status,'partial');
  const historical=read(db,user,1);assert.equal(historical.round_points,7.25);assert.equal(historical.score_status,'official');assert.equal(historical.total_with_partial,s.total_with_partial);
  db.sql("update public.fantasy_rounds set status='ABERTA' where number=2");s=read(db);assert.equal(s.total_with_partial,null);assert.equal(s.round_points,null);
  db.sql("update public.fantasy_rounds set status='FECHADA',lock_version=2 where number=2");s=read(db);assert.equal(s.round_points,null);
  db.sql(`update public.fantasy_rounds set status='FINALIZADA',version=1 where number=2;
   insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony) select 2,1,id,6.5,90 from public.fantasy_teams;`);
  s=read(db,user,2);assert.equal(s.official_points,13.75);assert.equal(s.total_with_partial,null);assert.equal(s.round_points,6.5);assert.equal(s.score_status,'official');assert.equal(s.current_round,3);
  // Final round: no future partial can persist after every round is homologated.
  db.sql("update public.fantasy_rounds set status='FINALIZADA' where season='CJ7'");s=read(db,user,2);assert.equal(s.total_with_partial,13.75);assert.equal(s.partial,null);
  const finalHtml=renderFantasyScoreSummary(s,2);assert.match(finalHtml,/Sem parcial ativa · total homologado/);assert.doesNotMatch(finalHtml,/Oficial \+ prévia/);
 }finally{db.cleanup();}
});
test('summary separates points from currency and guards pending/round mismatch',()=>{
 const s={schema_version:1,season:'CJ7',selected_round:2,official_points:7.25,total_with_partial:13.75,round_points:6.5,score_status:'partial'};
 const html=renderFantasyScoreSummary(s,2);assert.match(html,/Pontuação oficial acumulada/);assert.match(html,/7,25/);assert.match(html,/13,75/);assert.match(html,/6,50/);assert.match(html,/Parcial · somente esta rodada/);assert.doesNotMatch(html,/pastuca|currency/);
 assert.equal((renderFantasyScoreSummary(s,3).match(/<dd>Pendente<small>/g)||[]).length,3);
 assert.equal((renderFantasyScoreSummary(null,2).match(/<dd>Pendente<small>/g)||[]).length,3);
 assert.match(renderFantasyScoreSummary({...s,round_points:0},2),/0,00/);
 assert.doesNotMatch(renderFantasyScoreSummary(s,'<img>'),/<img>/);
});

test('homologated competition shows no active partial, including a real zero total',()=>{
 const summary={schema_version:1,season:'CJ7',selected_round:8,official_points:0,total_with_partial:0,round_points:0,score_status:'official',partial:null};
 const html=renderFantasyScoreSummary(summary,8);assert.match(html,/Sem parcial ativa · total homologado/);assert.doesNotMatch(html,/Oficial \+ prévia/);assert.match(html,/Oficial · somente esta rodada/);
 assert.doesNotMatch(renderFantasyScoreSummary({...summary,total_with_partial:null},8),/total homologado/);
});

test('definition list groups only dt and dd, with unit inline and description inside value',()=>{
 const summary={schema_version:1,season:'CJ7',selected_round:1,official_points:0,total_with_partial:5.28,round_points:5.28,score_status:'partial'};
 for(const value of [summary,null]){
  const html=renderFantasyScoreSummary(value,1);
  assert.doesNotMatch(html,/<\/dd>\s*<small>/);
  assert.equal((html.match(/<small>[^<]*<\/small><\/dd><\/div>/g)||[]).length,3);
  assert.equal((html.match(/<div><dt>[^<]*<\/dt><dd>/g)||[]).length,3);
 }
 assert.match(renderFantasyScoreSummary(summary,1),/<span class="fantasy-score-unit">pts<\/span>/);
 assert.match(renderFantasyScoreSummary(null,1),/<dd>Pendente<small>Somente rodadas homologadas<\/small><\/dd>/);
});
