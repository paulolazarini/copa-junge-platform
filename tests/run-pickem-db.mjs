import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {CJ7_GROUP_MATCHES,CJ7_TEAMS,emptyPickem,getGroupTieBlocks,normalizePickem,projectedSemifinals,setGroupTieOrder} from '../modules/pickem-core.mjs';

const bin = process.env.PICKEM_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin';
const dir = mkdtempSync(path.join(os.tmpdir(),'pickem-cj7-db-'));
const port = 20000 + process.pid % 40000;
let started = false;
function run(command,args,input) {
  const result = spawnSync(command,args,{input,encoding:'utf8',maxBuffer:2*1024*1024});
  if (result.status !== 0) throw new Error(`${path.basename(command)} failed:\n${result.stderr || result.stdout}`);
  return result.stdout;
}
const psql = sql => run(path.join(bin,'psql'),['-X','-q','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-At','-c',sql]);
const psqlInput = sql => run(path.join(bin,'psql'),['-X','-q','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-f','-'],sql);
function cleanup() {
  if (started) { started=false; run(path.join(bin,'pg_ctl'),['-D',path.join(dir,'data'),'-m','fast','-w','stop']); }
  rmSync(dir,{recursive:true,force:true});
}
function assertFails(sql,pattern) {
  const result = spawnSync(path.join(bin,'psql'),['-X','-q','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-c',sql],{encoding:'utf8'});
  if (result.status === 0 || !`${result.stderr}${result.stdout}`.includes(pattern)) throw new Error(`Expected SQL failure containing: ${pattern}`);
}
function replaceOnce(source,search,replacement) {
  if (!source.includes(search)) throw new Error(`Could not find expected migration fragment: ${search}`);
  return source.replace(search,replacement);
}

try {
  run(path.join(bin,'initdb'),['-D',path.join(dir,'data'),'-A','trust','--no-instructions']);
  run(path.join(bin,'pg_ctl'),['-D',path.join(dir,'data'),'-l',path.join(dir,'postgres.log'),'-o',`-k ${dir} -p ${port} -c listen_addresses=''`,'-w','start']);
  started = true;
  psql(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text not null,raw_user_meta_data jsonb not null default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
    grant usage on schema auth to anon,authenticated;
    grant execute on function auth.uid() to anon,authenticated;
    grant execute on function auth.jwt() to authenticated;`);

  const sourceMigration = readFileSync('supabase/migrate-pickem-cj7.sql','utf8');
  const privateSaveMigration = readFileSync('supabase/migrate-pickem-cj7-private-save.sql','utf8');
  let usernameMigration = readFileSync('supabase/migrations/20261021120000_cj7_pickem_account_username.sql','utf8');
  let stageMigration = readFileSync('supabase/migrations/20261013045601_cj7_pickem_two_stages.sql','utf8');
  let tieOrderMigration = readFileSync('supabase/migrations/20261016170000_cj7_pickem_group_tie_order.sql','utf8');
  const releaseDate = "2026-11-23T21:00:00-03:00";
  stageMigration = replaceOnce(stageMigration,
    "where settings.id is true\n    and statement_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00';",
    "where settings.id is true\n    and statement_timestamp() >= timestamptz '2000-10-18T18:30:00-03:00';");
  stageMigration = replaceOnce(stageMigration,
    "if clock_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00' then raise exception 'Group picks are locked';",
    "if clock_timestamp() >= timestamptz '2999-10-18T18:30:00-03:00' then raise exception 'Group picks are locked';");
  stageMigration = replaceOnce(stageMigration,
    "if clock_timestamp() < timestamptz '2026-10-18T18:30:00-03:00' then",
    "if clock_timestamp() < timestamptz '2000-10-18T18:30:00-03:00' then");
  stageMigration = replaceOnce(stageMigration,`default timestamptz '2026-11-29T18:30:00-03:00'`,`default timestamptz '2999-11-29T18:30:00-03:00'`);
  stageMigration = replaceOnce(stageMigration,`if clock_timestamp() < timestamptz '${releaseDate}' then`,`if clock_timestamp() < timestamptz '2000-11-23T21:00:00-03:00' then`);
  psqlInput(sourceMigration.replaceAll('2026-10-18T18:30:00-03:00','2999-10-18T18:30:00-03:00'));
  psqlInput(privateSaveMigration);
  psqlInput(usernameMigration);
  psqlInput(stageMigration);

  if (psql(`select to_regprocedure('public.cj7_pickem_save(jsonb)') is null`).trim() !== 't') throw new Error('Legacy all-in-one Pick’em RPC still exists.');
  if (psql(`select has_function_privilege('anon','public.cj7_pickem_save_stage(text,jsonb)','EXECUTE') || ',' || has_function_privilege('authenticated','public.cj7_pickem_save_stage(text,jsonb)','EXECUTE')`).trim() !== 'false,true') throw new Error('Stage save RPC grants are incorrect.');
  if (psql(`select has_schema_privilege('anon','cj7_private','USAGE') || ',' || has_schema_privilege('authenticated','cj7_private','USAGE')`).trim() !== 'false,true') throw new Error('Private Pick’em schema access is not limited to authenticated users.');
  if (psql(`select has_function_privilege('anon','cj7_private.cj7_pickem_save_stage_core(text,jsonb)','EXECUTE') || ',' || has_function_privilege('authenticated','cj7_private.cj7_pickem_save_stage_core(text,jsonb)','EXECUTE')`).trim() !== 'false,true') throw new Error('Private stage save core grants are incorrect.');

  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  const groupPayload = JSON.stringify({group:picks.group}).replaceAll("'","''");
  const userId = '10000000-0000-4000-8000-000000000001';
  const userClaims = JSON.stringify({sub:userId,email:'pickem@example.com'}).replaceAll("'","''");
  psql(`insert into auth.users(id,email,raw_user_meta_data) values ('${userId}','pickem@example.com','{"username":"captain-cj7"}');
    select set_config('request.jwt.claim.sub','${userId}',false);
    select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${groupPayload}'::jsonb); reset role;`);
  if (psql(`select username from public.cj7_pickem_entries where user_id='${userId}'`).trim() !== 'captain-cj7') throw new Error('Pick’em did not use the account username metadata.');
  if (psql(`select concat((select count(*) from jsonb_object_keys(picks->'group')),',',(picks->'playoffs'->>'semifinal1' is null)) from public.cj7_pickem_entries where user_id='${userId}'`).trim() !== '15,t') throw new Error('Group-stage save was not stored independently.');
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','{"group":{},"playoffs":{}}'::jsonb);`,'Save only the group stage');
  assertFails(`set role anon; select public.cj7_pickem_save_stage('group','${groupPayload}'::jsonb);`,'permission denied');
  if (psql(`select has_table_privilege('authenticated','public.cj7_pickem_entries','INSERT')`).trim() !== 'f') throw new Error('Authenticated role received direct table write access.');
  if (psql(`select has_column_privilege('anon','public.cj7_pickem_entries','user_id','SELECT') || ',' || has_column_privilege('authenticated','public.cj7_pickem_entries','user_id','SELECT')`).trim() !== 'false,false') throw new Error('API roles can read account UUIDs.');

  const adminEmail = /const ADMIN_EMAIL = '([^']+)'/.exec(readFileSync('modules/admin-access.js','utf8'))?.[1];
  if (!adminEmail) throw new Error('Admin identity is not configured in modules/admin-access.js.');
  const nonAdminClaims = JSON.stringify({sub:userId,email:'pickem@example.com'}).replaceAll("'","''");
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${nonAdminClaims}',false); set role authenticated;
    select public.cj7_pickem_publish_seeds('["jubalecsttv","iagolas","imb4","daftzera"]'::jsonb);`,'Only the authorized site admin');
  const adminId = '20000000-0000-4000-8000-000000000002';
  const adminClaims = JSON.stringify({sub:adminId,email:adminEmail}).replaceAll("'","''");
  const seeds = ['jubalecsttv','iagolas','imb4','daftzera'];
  const seedJson = JSON.stringify(seeds).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${adminId}',false); select set_config('request.jwt.claims','${adminClaims}',false); set role authenticated;
    select public.cj7_pickem_publish_seeds('${seedJson}'::jsonb); reset role;`);
  const playoffPicks = JSON.stringify({playoffs:{semifinal1:'imb4',semifinal2:'jubalecsttv',champion:'imb4'}}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('playoffs','${playoffPicks}'::jsonb); reset role;`);
  assertFails(`select set_config('request.jwt.claim.sub','${adminId}',false); select set_config('request.jwt.claims','${adminClaims}',false); set role authenticated;
    select public.cj7_pickem_publish_seeds('["jubalecsttv","imb4","iagolas","daftzera"]'::jsonb);`,'cannot change after playoff picks');

  const oldPicks = psql(`select row_to_json(e)::text from public.cj7_pickem_entries e where user_id='${userId}'`).trim();
  psqlInput(readFileSync('supabase/migrations/20261013165224_cj7_pickem_group_draws.sql','utf8')
    .replace("if clock_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00'", "if clock_timestamp() >= timestamptz '2999-10-18T18:30:00-03:00'")
    .replace("if clock_timestamp() < timestamptz '2026-10-18T18:30:00-03:00'", "if clock_timestamp() < timestamptz '2000-10-18T18:30:00-03:00'"));
  // The draw migration must preserve every saved field before users choose to edit.
  if (psql(`select row_to_json(e)::text from public.cj7_pickem_entries e where user_id='${userId}'`).trim() !== oldPicks) throw new Error('Draw migration changed existing picks.');
  const draws = JSON.stringify({group:Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,'draw']))}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${draws}'::jsonb); reset role;`);
  if (psql(`select count(*) from public.cj7_pickem_entries`).trim() !== '1') throw new Error('Editing draws created a duplicate entry.');
  if (psql(`select count(*) from public.cj7_pickem_entries,jsonb_each_text(picks->'group') where value='draw'`).trim() !== '15') throw new Error('Draw picks did not persist.');
  if (psql(`select picks->'playoffs'->>'champion' from public.cj7_pickem_entries where user_id='${userId}'`).trim() !== 'imb4') throw new Error('Editing group draws changed playoff picks.');
  const invalidGroup = {...picks.group,'r1-1':'jubalecsttv'};
  for (const invalid of [invalidGroup,{...picks.group,'r1-1':null}]) {
    assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
      select public.cj7_pickem_save_stage('group','${JSON.stringify({group:invalid})}'::jsonb);`,'A group pick must select a team');
  }
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','{"group":{}}'::jsonb);`,'All group matches are required');
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('playoffs','{"playoffs":{"semifinal1":"draw","semifinal2":"jubalecsttv","champion":"draw"}}'::jsonb);`,'Semifinal 1 must select');

  const existingEntryBeforeTieMigration = psql(`select row_to_json(e)::text from public.cj7_pickem_entries e where user_id='${userId}'`).trim();
  tieOrderMigration = replaceOnce(tieOrderMigration,
    "if clock_timestamp() >= timestamptz '2026-10-18T19:00:00-03:00' then raise exception 'Group picks are locked';",
    "if clock_timestamp() >= timestamptz '2999-10-18T19:00:00-03:00' then raise exception 'Group picks are locked';");
  tieOrderMigration = replaceOnce(tieOrderMigration,
    "and statement_timestamp() >= timestamptz '2026-10-18T19:00:00-03:00';",
    "and statement_timestamp() >= timestamptz '2000-10-18T19:00:00-03:00';");
  psqlInput(tieOrderMigration);
  usernameMigration = replaceOnce(usernameMigration,
    "if clock_timestamp() >= timestamptz '2026-10-18T19:00:00-03:00' then raise exception 'Group picks are locked';",
    "if clock_timestamp() >= timestamptz '2999-10-18T19:00:00-03:00' then raise exception 'Group picks are locked';");
  psqlInput(usernameMigration);
  if (psql(`select row_to_json(e)::text from public.cj7_pickem_entries e where user_id='${userId}'`).trim() !== existingEntryBeforeTieMigration) throw new Error('Tie-order migration changed existing Pick’em rows.');
  if (psql(`select has_function_privilege('anon','cj7_private.cj7_pickem_group_tie_order_valid(jsonb,jsonb)','EXECUTE') || ',' || has_function_privilege('authenticated','cj7_private.cj7_pickem_group_tie_order_valid(jsonb,jsonb)','EXECUTE')`).trim() !== 'false,false') throw new Error('Tie-order validator is exposed to API roles.');
  if (psql(`select has_function_privilege('anon','cj7_private.cj7_pickem_group_tie_order_reconcile(jsonb,jsonb)','EXECUTE') || ',' || has_function_privilege('authenticated','cj7_private.cj7_pickem_group_tie_order_reconcile(jsonb,jsonb)','EXECUTE')`).trim() !== 'false,false') throw new Error('Tie-order reconciler is exposed to API roles.');
  if (psql(`select has_function_privilege('authenticated','public.cj7_pickem_publish_seeds(jsonb)','EXECUTE')`).trim() !== 't') throw new Error('Tie-order migration removed the authenticated admin seed publisher grant.');

  const allDrawGroup = Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,'draw']));
  const legacyDrawPayload = JSON.stringify({group:allDrawGroup}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${legacyDrawPayload}'::jsonb); reset role;`);
  const legacyPicks = JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim());
  if (legacyPicks.groupTieOrder?.length) throw new Error('An old client without tie order should save while keeping the existing order empty.');

  const tieOrder = CJ7_TEAMS.map(team => team.id).reverse();
  const groupWithTieOrder = JSON.stringify({group:allDrawGroup,groupTieOrder:[{points:5,teams:tieOrder}]}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${groupWithTieOrder}'::jsonb); reset role;`);
  const reloadedPicks = normalizePickem(JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim()));
  if (JSON.stringify(reloadedPicks.groupTieOrder) !== JSON.stringify([{points:5,teams:tieOrder}])) throw new Error('Manual tie order did not persist through a database read/reload.');
  if (projectedSemifinals(reloadedPicks).length !== 2) throw new Error('Reloaded tie order did not drive the projected semifinal bracket.');
  if (psql(`select picks->'playoffs'->>'champion' from public.cj7_pickem_entries where user_id='${userId}'`).trim() !== 'imb4') throw new Error('Saving tie order changed existing playoff picks.');

  // An old client that changes nothing in this tied block keeps the user's valid manual order.
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${legacyDrawPayload}'::jsonb); reset role;`);
  const preservedPicks = normalizePickem(JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim()));
  if (JSON.stringify(preservedPicks.groupTieOrder) !== JSON.stringify([{points:5,teams:tieOrder}])) throw new Error('Legacy save did not preserve a still-valid manual tie order.');

  // Changing a result invalidates the old 5-point/six-team block; an old-client save clears it.
  const transitionedGroup = {...allDrawGroup,'r1-1':'imb4'};
  const legacyTransitionPayload = JSON.stringify({group:transitionedGroup}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${legacyTransitionPayload}'::jsonb); reset role;`);
  const afterTransition = normalizePickem(JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim()));
  if (afterTransition.groupTieOrder.length) throw new Error('Legacy save retained a stale order after its equal-points block changed.');

  // The updated client can order the new four-team tie, clear it explicitly, and restore it.
  const transitionProjection = normalizePickem({group:transitionedGroup});
  for (const block of getGroupTieBlocks(transitionProjection)) setGroupTieOrder(transitionProjection,block.points,block.order.slice().reverse());
  const transitionTieOrder = transitionProjection.groupTieOrder;
  const newClientTransitionPayload = JSON.stringify({group:transitionedGroup,groupTieOrder:transitionTieOrder}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${newClientTransitionPayload}'::jsonb); reset role;`);
  const orderedTransition = normalizePickem(JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim()));
  if (JSON.stringify(orderedTransition.groupTieOrder) !== JSON.stringify(transitionTieOrder)) throw new Error('Updated client tie order did not persist for the transitioned block.');
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${legacyTransitionPayload}'::jsonb); reset role;`);
  const preservedTransition = normalizePickem(JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim()));
  if (JSON.stringify(preservedTransition.groupTieOrder) !== JSON.stringify(transitionTieOrder)) throw new Error('Legacy save did not preserve the still-valid transitioned tie order.');

  const explicitClearPayload = JSON.stringify({group:transitionedGroup,groupTieOrder:[]}).replaceAll("'","''");
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${explicitClearPayload}'::jsonb); reset role;`);
  const explicitlyCleared = JSON.parse(psql(`select picks::text from public.cj7_pickem_entries where user_id='${userId}'`).trim());
  if (explicitlyCleared.groupTieOrder?.length) throw new Error('An explicit empty tie-order payload should clear the saved override.');
  psql(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${newClientTransitionPayload}'::jsonb); reset role;`);
  if (psql(`select picks->'playoffs'->>'champion' from public.cj7_pickem_entries where user_id='${userId}'`).trim() !== 'imb4') throw new Error('Legacy or new group saves changed existing playoff picks.');

  const invalidTieOrder = JSON.stringify({group:transitionedGroup,groupTieOrder:[{points:4,teams:tieOrder}]}).replaceAll("'","''");
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${invalidTieOrder}'::jsonb);`,'Choose an order for every exact equal-points block');
  const partialTieOrder = JSON.stringify({group:transitionedGroup,groupTieOrder:[{points:transitionTieOrder[0].points,teams:transitionTieOrder[0].teams.slice(1)}]}).replaceAll("'","''");
  assertFails(`select set_config('request.jwt.claim.sub','${userId}',false); select set_config('request.jwt.claims','${userClaims}',false); set role authenticated;
    select public.cj7_pickem_save_stage('group','${partialTieOrder}'::jsonb);`,'Choose an order for every exact equal-points block');

  const publicBeforePlayoffDeadline = JSON.parse(psql(`set role anon;
    select coalesce(json_agg(json_build_object('username',username,'picks',picks)),'[]'::json)::text from public.cj7_pickem_public_entries; reset role;`).trim().split('\n').at(-1));
  if (publicBeforePlayoffDeadline.length !== 1 || Object.keys(publicBeforePlayoffDeadline[0].picks.group).length !== 15 || publicBeforePlayoffDeadline[0].picks.playoffs.semifinal1 !== null) throw new Error('Public view exposed playoff picks before the playoff deadline or hid group picks.');
  const publicGroupTieOrder = publicBeforePlayoffDeadline[0].picks.groupTieOrder;
  if (publicGroupTieOrder?.length !== transitionTieOrder.length || publicGroupTieOrder.some((item,index) => item.points !== transitionTieOrder[index].points || JSON.stringify(item.teams) !== JSON.stringify(transitionTieOrder[index].teams))) throw new Error('Public Pick’em view did not preserve the submitted group tie order.');
  if (psql(`set role anon; select count(username) from public.cj7_pickem_entries; reset role;`).trim().split('\n').at(-1) !== '0') throw new Error('Anonymous role bypassed the public Pick’em view and read private rows.');
  psql(`update public.cj7_pickem_settings set playoff_pick_deadline=timestamptz '2000-11-29T18:30:00-03:00' where id is true;`);
  const publicAfterPlayoffDeadline = JSON.parse(psql(`set role anon;
    select coalesce(json_agg(json_build_object('username',username,'picks',picks)),'[]'::json)::text from public.cj7_pickem_public_entries; reset role;`).trim().split('\n').at(-1));
  if (publicAfterPlayoffDeadline[0]?.picks.playoffs.champion !== 'imb4') throw new Error('Public view did not reveal playoff picks after the deadline.');
  const publicFinalTieOrder = publicAfterPlayoffDeadline[0]?.picks.groupTieOrder;
  if (publicFinalTieOrder?.length !== transitionTieOrder.length || publicFinalTieOrder.some((item,index) => item.points !== transitionTieOrder[index].points || JSON.stringify(item.teams) !== JSON.stringify(transitionTieOrder[index].teams))) throw new Error('Public view lost the group tie order after the playoff deadline.');
  console.log('PASS Pick’em stages: old/new client payloads, preserved and stale tie orders, explicit clears, persisted reload, playoff preservation, admin-only seeds, and staged public visibility.');
} finally {
  cleanup();
}
