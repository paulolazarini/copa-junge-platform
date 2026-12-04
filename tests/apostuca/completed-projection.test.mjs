import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startWasmDatabase} from './completed-wasm-harness.mjs';
import {startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote} from './db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const candidate=process.env.APOSTUCA_COMPLETED_SQL||new URL('../../supabase/drafts/apostuca-completed-read.sql',import.meta.url);
const enabled=process.env.APOSTUCA_COMPLETED_DB==='1';
test('completed read projection: final only, unchanged visibility/identities/data/privileges',{skip:!enabled?'Opt in with APOSTUCA_COMPLETED_DB=1; synthetic local database only':false},async t=>{
 const db=process.env.APOSTUCA_PGLITE_MODULE?startWasmDatabase():startDatabase({fixed:true});t.after(db.cleanup);t.diagnostic(db.sql('select version()'));seed(db);
 db.sql('alter table auth.users add column email_confirmed_at timestamptz,add column is_anonymous boolean default false,add column deleted_at timestamptz');
 for(const f of ['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${f}.sql`));
 db.sql(source('supabase/apostuca-email-invites.template.sql'));
 db.sql(source('supabase/releases/migrate-apostuca-integrated.sql'));
 db.sql(source('supabase/migrations/20261020041322_apostuca_current_display.sql'));
 const [a,b,c]=userIds;
 const cmd=(u,action,payload)=>jsonResult(db.sql(commandSQL(u,action,{...payload,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));
 const rpc=(u,q)=>jsonResult(db.sql(asUser(u,q)));
 const rc=(u,action,payload)=>rpc(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,gen_random_uuid())`);
 const feed=(u=null)=>rpc(u,'select public.apostuca_state()');
 const lookup=(u,id)=>rpc(u,`select public.apostuca_public_proposal('${id}')`);
 const make=()=>{const p=cmd(a,'create',{kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:'Acordo exclusivamente sintético para testar conclusão',criterion:'Conferir somente a evidência sintética de QA.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'3',creator_quantity:'7'});cmd(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});return p;};
 const proposals=[];
 for(const outcome of ['creator','taker','draw','inconclusive','cancelled']){
  const p=make(),r=rc(a,'propose',{proposal_id:p.proposal_id,outcome,reason:'Justificativa PRIVADA exclusivamente sintética.'});rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id});proposals.push({...p,outcome});
 }
 const pending=make();rc(a,'propose',{proposal_id:pending.proposal_id,outcome:'creator',reason:'Justificativa PRIVADA exclusivamente sintética.'});
 const disputed=make(),r=rc(a,'propose',{proposal_id:disputed.proposal_id,outcome:'taker',reason:'Justificativa PRIVADA exclusivamente sintética.'});rc(b,'dispute',{proposal_id:disputed.proposal_id,result_id:r.result_id,reason:'Contestação PRIVADA exclusivamente sintética.'});
 const undecided=make();
 const admin='10000000-0000-4000-8000-000000000099',adminEmail=source('supabase/migrate-apostuca-results.sql').match(/lower\(btrim\(email\)\)='([^']+)'/)[1];db.sql(`insert into auth.users(id,email)values('${admin}',${quote(adminEmail)})`);
 const adjudicated=make(),ar=rc(a,'propose',{proposal_id:adjudicated.proposal_id,outcome:'creator',reason:'Justificativa PRIVADA exclusivamente sintética.'});rc(b,'dispute',{proposal_id:adjudicated.proposal_id,result_id:ar.result_id,reason:'Contestação PRIVADA exclusivamente sintética.'});rc(admin,'adjudicate',{proposal_id:adjudicated.proposal_id,result_id:ar.result_id,outcome:'taker',reason:'Decisão PRIVADA exclusivamente sintética.'});proposals.push({...adjudicated,outcome:'taker'});
 const before=feed(),fp=()=>db.sql("select md5(jsonb_agg(v order by v::text)::text)from(select to_jsonb(p)v from apostuca_private.proposals p union all select to_jsonb(t)from apostuca_private.terms t union all select to_jsonb(r)from apostuca_private.results r union all select to_jsonb(e)from apostuca_private.realized_entries e union all select to_jsonb(u)from auth.users u)x"),beforeFP=fp();
 const acl=()=>db.sql("select md5(jsonb_agg(jsonb_build_object('name',oid::regprocedure::text,'owner',proowner,'acl',proacl,'definer',prosecdef,'config',proconfig)order by oid::regprocedure::text)::text)from pg_proc where oid in('apostuca_private.state()'::regprocedure,'apostuca_private.public_proposal(text)'::regprocedure,'public.apostuca_state()'::regprocedure,'public.apostuca_public_proposal(text)'::regprocedure,'apostuca_private.result_command(text,jsonb,uuid)'::regprocedure)");const beforeACL=acl();
 const rls=()=>db.sql("select md5(jsonb_agg(jsonb_build_object('name',c.oid::regclass::text,'acl',c.relacl,'owner',c.relowner,'rls',c.relrowsecurity,'force',c.relforcerowsecurity)order by c.oid::regclass::text)::text)from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in('apostuca_private','public') and c.relkind in('r','p')");const beforeRLS=rls();
 const migration=readFileSync(candidate,'utf8');
 db.sql(migration);
 await t.test('final bilateral and Admin outcomes appear, pending/disputed/undecided never leak',()=>{
  const after=feed();const strip=d=>({...d,server_now:null,proposals:d.proposals.map(({result,...p})=>p)});assert.deepEqual(strip(after),strip(before));
  for(const p of proposals){const expected={status:'final',outcome:p.outcome};assert.deepEqual(after.proposals.find(x=>x.id===p.proposal_id).result,expected);assert.deepEqual(lookup(null,p.proposal_id).proposal.result,expected);}
  for(const p of [pending,disputed,undecided])assert.equal(after.proposals.find(x=>x.id===p.proposal_id).result,null);
  assert.doesNotMatch(JSON.stringify(after),/PRIVADA|proposal_reason|dispute_reason|admin_reason|proposed_outcome|proposed_by|@example.invalid/);
  assert.equal(fp(),beforeFP);assert.equal(acl(),beforeACL);assert.equal(rls(),beforeRLS);
 });
 await t.test('helper/table remain private, public projection has no new actor access',()=>{
  assert.equal(db.sql("select has_function_privilege('anon','apostuca_private.completed_result(uuid)','EXECUTE')"),'f');assert.equal(db.sql("select has_function_privilege('authenticated','apostuca_private.completed_result(uuid)','EXECUTE')"),'f');
  assert.throws(()=>db.sql(asUser(c,'select * from apostuca_private.results')),/permission denied/);
  assert.throws(()=>rpc(c,`select public.apostuca_result_detail('${proposals[0].proposal_id}')`),/participante|autorizado|acesso|indisponível/i);
 });
 await t.test('existing 30-day window and participant retention remain intact',()=>{
  const p=proposals[0];db.sql(`alter table apostuca_private.proposals disable trigger user;update apostuca_private.proposals set closes_at=clock_timestamp()-interval '31 days'where id='${p.proposal_id}';alter table apostuca_private.proposals enable trigger user`);
  assert.ok(!feed().proposals.some(x=>x.id===p.proposal_id));assert.equal(lookup(null,p.proposal_id).proposal,null);
  assert.ok(feed(a).proposals.some(x=>x.id===p.proposal_id&&x.result.outcome==='creator'));
 });
 await t.test('guarded rollback restores reads, preserves data/ACL and allows coordinated reapply',()=>{
  const currentFP=fp(),rollback=source('supabase/drafts/apostuca-completed-read-rollback.sql');db.sql(rollback);
  assert.equal(fp(),currentFP);assert.equal(acl(),beforeACL);assert.equal(rls(),beforeRLS);assert.equal(db.sql("select to_regprocedure('apostuca_private.completed_result(uuid)') is null"),'t');
  assert.ok(feed().proposals.every(p=>!Object.hasOwn(p,'result')));assert.throws(()=>db.sql(rollback),/differs from completed candidate/);
  const original=db.sql("select pg_get_functiondef('apostuca_private.state()'::regprocedure)");
  const changed=original.replace('limit 200','limit 199');assert.notEqual(changed,original);db.sql(changed);assert.throws(()=>db.sql(migration),/changed or completed projection already installed/);
  db.sql(original);db.sql(migration);assert.ok(feed().proposals.some(p=>p.result?.status==='final'));
 });
 await t.test('guards reject repeat; maintenance still hides data',()=>{
  assert.throws(()=>db.sql(migration),/changed or completed projection already installed/);
  db.sql('update apostuca_private.settings set enabled=false');assert.deepEqual(feed().proposals,[]);assert.equal(lookup(null,proposals[1].proposal_id).proposal,null);
 });
});
