// Standalone offline recovery/SELECT dry-run; PGlite module is supplied from /tmp.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]);
const {PGlite}=await import(pathToFileURL(process.argv[3]).href);
const read=n=>JSON.parse(readFileSync(path.join(root,n),'utf8'));
const write=(n,x)=>writeFileSync(path.join(root,n),JSON.stringify(x,null,2)+'\n',{mode:0o600});
const b=read('pastola-r1-baseline.json'), cs=read('pastola-schema-columns.json');
const meta=read('recovery-schema-metadata.json'),extra=read('recovery-schema-extra.json');
const ref=read('ratings_reference.json'),proof=read('identity-proof.json');
const canonical=x=>JSON.stringify(Array.isArray(x)?x.map(x=>JSON.parse(canonical(x))):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,JSON.parse(canonical(x[k]))])):x);
const lit=x=>`'${JSON.stringify(x).replaceAll("'","''")}'::jsonb`;
const original=b.tables['fantasy_private.imports'][0].payload;
const candidate={rating_rule:'faceit-series-v1',collectedAt:ref.observed_at_utc,matches:[]};
for(const old of original.matches){
  const source=ref.matches.find(m=>m.match_id===old.faceit_id);assert(source);
  const records=source.players.filter(p=>p.nickname!=='QGZERA').map(p=>{
    const id=proof.find(i=>i.match_id===source.match_id&&i.nickname===p.nickname);assert(id);
    assert(/^\d+\.\d{2}$/.test(p.series_rating_display));
    return{player_key:id.player_key,granularity:'serie',rating:Number(p.series_rating_display)};
  });
  const absent=old.records.some(r=>r.player_key==='jungee-')?[{player_key:'jungee-',reason:'Ausência confirmada; zero ponto e preço congelado. Complete QGZERA excluído.'}]:[];
  candidate.matches.push({match_key:old.match_key,faceit_id:old.faceit_id,status:'played',source_url:source.source_url,reason:absent.length?'Ausência confirmada de Junge: zero ponto e preço congelado; complete excluído.':'Série oficial FACEIT conferida no scoreboard público.',records,absent_players:absent,
    map_details:source.maps.map(m=>({map:`de_${m.name.toLowerCase()}`,players:source.players.map(p=>({nickname:p.nickname,rating:p.map_ratings.find(x=>x.map===m.name).rating_display}))}))});
}
assert.equal(candidate.matches.reduce((n,m)=>n+m.records.length,0),29);
assert.equal(candidate.matches.flatMap(m=>m.absent_players).length,1);
write('official-series-payload.json',candidate);
const db=new PGlite();
const query=async q=>(await db.query(q)).rows;
const dataFingerprint=async()=>{
  const result={};
  for(const table of Object.keys(b.tables))result[table]=(await query(`select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]')::text) hash from ${table} t`))[0].hash;
  return result;
};
try{
  await db.exec("create schema fantasy_private; set check_function_bodies=off; set timezone='UTC';");
  for(const [table,rows]of Object.entries(b.tables)){
    assert(/^(public\.fantasy_[a-z_]+|fantasy_private\.[a-z_]+)$/.test(table));
    const columns=cs.filter(c=>`${c.table_schema}.${c.table_name}`===table);assert(columns.length);
    await db.exec(`create table ${table} (${columns.map(c=>`"${c.column_name}" ${c.data_type}`).join(',')});`);
    await db.query(`insert into ${table} select * from jsonb_populate_recordset(null::${table},$1::jsonb)`,[JSON.stringify(rows)]);
    const restored=(await query(`select coalesce(jsonb_agg(to_jsonb(t)),'[]') rows from ${table} t`))[0].rows;
    assert.deepEqual(restored.map(canonical).sort(),rows.map(canonical).sort(),table);
  }
  const skippedConstraints=[];
  for(const co of [...meta.constraints].sort((a,b)=>Number(a.type==='f')-Number(b.type==='f'))){
    if(co.type==='t')continue;
    if(co.definition.includes('auth.users')){skippedConstraints.push(co.name);continue;}
    await db.exec(`alter table ${co.table} add constraint "${co.name}" ${co.definition}`);
  }
  for(const c of extra.not_null)await db.exec(`alter table ${c.table} alter column "${c.column}" set not null`);
  for(const idx of extra.indexes)if(!meta.constraints.some(c=>c.name===idx.name))await db.exec(idx.definition);
  for(const def of Object.values(b.functions))await db.exec(def+';');
  const skippedTriggers=[];
  for(const t of meta.triggers){
    if(t.definition.includes('portal_private.')){skippedTriggers.push(t.name);continue;}
    await db.exec(t.definition);
  }
  const fingerprints=await dataFingerprint();
  const before=(await query(`select fantasy_private.preview(1,${lit(original)}) preview`))[0].preview;
  const saved=read('canonical-select-results.json');
  for(const key of ['players','scores','ranking'])assert.deepEqual(before[key].map(canonical).sort(),saved.before[key].map(canonical).sort(),`Recovered ${key} must match production independent of database collation`);
  const migration=readdirSync(new URL('../supabase/migrations/',import.meta.url)).find(n=>n.includes('_fantasy_official_series_rating'));
  const migrationSql=readFileSync(new URL(`../supabase/migrations/${migration}`,import.meta.url),'utf8');
  const localMigration=migrationSql.replace(/^revoke all on function fantasy_private.validate_series_payload\(integer,jsonb,boolean\) from public,anon,authenticated;$/m,'');
  await db.exec(localMigration);
  await db.exec('begin read only');
  await query(`select fantasy_private.validate_import(1,${lit(candidate)})`);
  const after=(await query(`select fantasy_private.preview(1,${lit(candidate)}) preview`))[0].preview;
  await db.exec('commit');
  const junge=after.players.find(p=>p.player_key==='jungee-');assert.equal(junge.rating,null);assert.equal(junge.price,14.4);
  const negatives=[];
  for(const [name,change]of [
    ['cancelled absence injection',p=>{p.matches[0].status='cancelled';p.matches[0].records=[];}],
    ['missing aggregate',p=>p.matches[0].records.pop()],
    ['map fallback',p=>{p.matches[0].records[0].granularity='mapa';p.matches[0].records[0].map='de_anubis';}],
    ['null aggregate',p=>p.matches[0].records[0].rating=null],
    ['rated absence',p=>p.matches[0].records.push({player_key:'jungee-',granularity:'serie',rating:0})],
    ['wrong rule',p=>delete p.rating_rule],
    ['duplicate series',p=>p.matches[1].records.push(p.matches[1].records[0])]
  ]){
    const p=structuredClone(candidate);change(p);
    await assert.rejects(query(`select fantasy_private.validate_import(1,${lit(p)})`));negatives.push(name);
  }
  const auditOnly=structuredClone(candidate);auditOnly.matches[0].map_details[0].players[0].rating='2.99';
  assert.deepEqual((await query(`select fantasy_private.preview(1,${lit(auditOnly)}) preview`))[0].preview,after,'Map details must never affect points/prices');
  const playedZero=structuredClone(candidate);playedZero.matches[0].records[0].rating=0;
  await query(`select fantasy_private.validate_import(1,${lit(playedZero)})`);
  const zeroPreview=(await query(`select fantasy_private.preview(1,${lit(playedZero)}) preview`))[0].preview;
  const played=zeroPreview.players.find(p=>p.player_key===playedZero.matches[0].records[0].player_key);
  assert.equal(played.rating,0);assert(played.price<played.old_price,'A genuine played zero must not be treated as an absence');
  await db.exec('create temp table recovery_probe(value integer);');
  await db.exec('begin; insert into recovery_probe values(1); rollback;');
  assert.equal((await query('select count(*)::integer n from recovery_probe'))[0].n,0);
  assert.deepEqual(await dataFingerprint(),fingerprints,'No restored real-team row may change during SELECT dry-run');
  const teamDiffs=after.scores.map(s=>{
    const old=before.scores.find(x=>x.username===s.username);
    const team=b.tables['public.fantasy_teams'].find(t=>t.username===s.username);
    const roster=b.tables['public.fantasy_rosters'].filter(r=>r.team_id===team.id);
    const value=players=>roster.reduce((n,r)=>n+players.find(p=>p.player_key===r.player_key).price,0);
    const balance=team.initial_balance+b.tables['fantasy_private.ledger'].filter(l=>l.team_id===team.id).reduce((n,l)=>n+l.delta,0);
    assert(Math.abs(balance-team.balance)<1e-8);assert(team.balance>=0);
    return{username:s.username,points_before:old.points,points_after:s.points,historical_patrimony_before:old.patrimony,historical_patrimony_after:s.patrimony,balance:team.balance,current_patrimony_before:Number((team.balance+value(before.players)).toFixed(1)),current_patrimony_after:Number((team.balance+value(after.players)).toFixed(1))};
  });
  assert.equal(b.tables['fantasy_private.eliminations'].length,0,'Refresh budget analysis if eliminations exist');
  assert.equal(b.tables['public.fantasy_rounds'].filter(r=>r.status==='FINALIZADA').length,1,'Review chained correction if later rounds are finalized');
  for(const t of b.tables['public.fantasy_teams']) { const balance=t.initial_balance+b.tables['fantasy_private.ledger'].filter(l=>l.team_id===t.id).reduce((n,l)=>n+l.delta,0);assert(t.balance>=0 && balance>=-1e-8 && Math.abs(balance-t.balance)<1e-8); }
  const summary={rule:'faceit-series-v1',official_series:29,administrative_absences:1,players_rating_changed:after.players.filter(p=>p.rating!==before.players.find(x=>x.player_key===p.player_key).rating).length,prices_changed:after.players.filter(p=>p.price!==before.players.find(x=>x.player_key===p.player_key).price).length,scores_changed:teamDiffs.filter(t=>t.points_before!==t.points_after).length,historical_patrimony_changed:teamDiffs.filter(t=>t.historical_patrimony_before!==t.historical_patrimony_after).length,current_patrimony_changed:teamDiffs.filter(t=>t.current_patrimony_before!==t.current_patrimony_after).length,budget_invalid:0,resets_required:0,snapshots_preserved:b.tables['public.fantasy_snapshots'].length,historical_choices_preserved:b.tables['public.fantasy_snapshot_players'].length,current_roster_preserved:b.tables['public.fantasy_rosters'].length,junge_price:14.4,junge_points:0};
  const synthetic=new PGlite();
  try {
    await synthetic.exec('create schema fantasy_private; set check_function_bodies=off;');
    for(const table of Object.keys(b.tables)){
      const columns=cs.filter(c=>`${c.table_schema}.${c.table_name}`===table);
      await synthetic.exec(`create table ${table} (${columns.map(c=>`"${c.column_name}" ${c.data_type}`).join(',')})`);
    }
    await synthetic.exec('alter table fantasy_private.lineup_start_confirmations add primary key(round_id); alter table fantasy_private.lineup_start_confirmations alter column confirmed_at set default statement_timestamp(); alter table fantasy_private.partial_snapshots add primary key(season,round_id,revision);');
    for(const def of Object.values(b.functions))await synthetic.exec(def+';');
    await synthetic.exec(localMigration);
    await synthetic.exec(`insert into public.fantasy_seasons(id,parameters) values('CJ7','{"rating_min":0,"rating_max":3}');
      insert into public.fantasy_rounds(id,number,season,status,lock_version,locked_at,deadline,first_game_at,version)
      values(1,1,'CJ7','EM_APURACAO',1,'2020-01-01T01:00:01Z','2020-01-01T01:00:00Z','2020-01-01T01:30:00Z',0);
      insert into public.fantasy_players(player_key,nickname,real_team) select 'fixture-'||g,'fixture-'||g,case when g<5 then 'fixture-A' else 'fixture-B' end from generate_series(0,9) g;
      insert into public.fantasy_matches(match_key,round_id,team_a,team_b) values('R1-M1',1,'fixture-A','fixture-B'),('R1-M2',1,'fixture-C','fixture-D'),('R1-M3',1,'fixture-E','fixture-F');`);
    const partial={rating_rule:'faceit-series-v1',collectedAt:'2020-01-01T03:00:00Z',matches:[{match_key:'R1-M1',faceit_id:'fixture-series',status:'played',source_url:'https://www.faceit.com/pt/cs2/room/fixture-series/scoreboard',records:Array.from({length:10},(_,i)=>({player_key:`fixture-${i}`,granularity:'serie',rating:1.2})),absent_players:[],map_details:[{map:'de_cache'},{map:'de_anubis'}],finished_at:'2020-01-01T02:00:00Z',evidence_sha256:'a'.repeat(64)}]};
    await assert.rejects(synthetic.query(`select fantasy_private.validate_import(1,${lit(partial)})`));
    const first=await synthetic.query(`select fantasy_private.stage_partial_snapshot(1,1,${lit(partial)}) result`);
    assert.deepEqual(await synthetic.query(`select fantasy_private.stage_partial_snapshot(1,1,${lit(partial)}) result`),first);
    await synthetic.query("select fantasy_private.confirm_lineup_start(1,1,'R1-M1')");
    assert.equal((await synthetic.query('select fantasy_private.lineup_round_released(1) released')).rows[0].released,true);
    const frozen=structuredClone(partial);frozen.matches[0].records.pop();frozen.matches[0].absent_players=[{player_key:'fixture-9',reason:'Synthetic confirmed nonparticipant'}];
    await synthetic.query(`select fantasy_private.validate_series_payload(1,${lit(frozen)},false)`);
  } finally {await synthetic.close();}
  const recovery={engine:(await query('select version() version'))[0].version,pglite:'0.5.10',restored_tables:18,restored_rows:Object.values(b.tables).reduce((n,r)=>n+r.length,0),exact_row_comparison:true,validated_constraints:meta.constraints.filter(c=>c.type!=='t').length-skippedConstraints.length,validated_not_null:extra.not_null.length,created_indexes:extra.indexes.length,created_triggers:meta.triggers.length-skippedTriggers.length,skippedConstraints,skippedTriggers,baseline_matches_production:true,rollback_probe_passed:true,real_team_rows_unchanged:true,negative_cases:negatives,synthetic_partial_subset_passed:true,synthetic_final_incomplete_rejected:true,synthetic_start_confirmation_passed:true,payload_sha256:createHash('sha256').update(readFileSync(path.join(root,'official-series-payload.json'))).digest('hex'),limits:'Auth foreign keys, external portal notification trigger, role/RLS grants and multi-connection concurrency were intentionally not reproduced. No accounts, tokens or permissions created. No correction/trade executed on any restored real team.'};
  write('official-series-dry-run.json',{summary,recovery,before,after,teamDiffs});
  console.log(JSON.stringify({summary,recovery},null,2));
}finally{await db.close();}
