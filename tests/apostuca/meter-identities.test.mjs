import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote}from'./db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('Pastucômetro current labels by UUID preserve snapshots, authorizations and all accounting',async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');for(const f of['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${f}.sql`));db.sql(source('supabase/apostuca-email-invites.template.sql'));db.sql(source('supabase/releases/migrate-apostuca-integrated.sql'));
 const[a,b,c]=userIds,cmd=(u,action,payload)=>jsonResult(db.sql(commandSQL(u,action,{...payload,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true}))),rpc=(u,q)=>jsonResult(db.sql(asUser(u,q))),meter=(u=null)=>rpc(u,'select public.apostuca_meter()');
 db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data-'username' where id in('${a}','${b}')`);
 const p=cmd(a,'create',{kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:'Confronto exclusivamente sintético de identidade',criterion:'Teste local com identidades inventadas e sem efeito real.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'3',creator_quantity:'2'});cmd(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});
 assert.ok(meter().items.every(x=>x.username==='Jogador CJ'));
 db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||'{"username":"Nome_escolhido"}'where id='${a}';update auth.users set raw_user_meta_data=raw_user_meta_data||'{"username":"Outro.nome"}'where id='${b}'`);
 const before=meter(),feedBefore=rpc(null,'select public.apostuca_state()'),lookupBefore=rpc(null,`select public.apostuca_public_proposal('${p.proposal_id}')`);
 const counts=()=>Object.fromEntries(['proposals','terms','events','requests','notifications','decisions','invitations','invite_limits','matches','settings','results','result_audit','result_requests','realized_entries'].map(n=>[n,db.sql(`select md5(coalesce(jsonb_agg(v order by v::text),'[]')::text)from(select to_jsonb(t)v from apostuca_private.${n} t)x`)]));
 const authFP=()=>db.sql('select md5(jsonb_agg(to_jsonb(u)order by id)::text)from auth.users u'),baseline=counts(),authBefore=authFP(),privileges=()=>db.sql("select md5(jsonb_agg(jsonb_build_object('fn',p.oid::regprocedure::text,'acl',p.proacl,'owner',p.proowner,'definer',p.prosecdef,'config',p.proconfig)order by p.oid::regprocedure::text)::text)from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('apostuca_private','public')"),aclBefore=privileges();
 const migration=source('supabase/migrations/20261020033642_apostuca_meter_current_username.sql');
 await t.test('full-definition preflight refuses unrelated business-rule changes without overwriting them',()=>{
  const original=db.sql("select pg_get_functiondef('apostuca_private.meter(text)'::regprocedure)");
  const changed=original.replace("p.edition=p_edition and p.state='accepted'","p.edition=p_edition and p.state='open'");assert.notEqual(changed,original);db.sql(changed);
  const changedFingerprint=db.sql("select md5(pg_get_functiondef('apostuca_private.meter(text)'::regprocedure))");assert.throws(()=>db.sql(migration),/changed or identity patch already installed/);assert.equal(db.sql("select md5(pg_get_functiondef('apostuca_private.meter(text)'::regprocedure))"),changedFingerprint);db.sql(original);
 });
 db.sql(migration);
 await t.test('generic historical labels use chosen current names; UUID keys, quantities and avatars unchanged',()=>{
  const after=meter();assert.deepEqual(after.items.map(x=>x.username).sort(),['Nome_escolhido','Outro.nome']);const strip=xs=>xs.map(({username,...x})=>x);assert.deepEqual(strip(after.items),strip(before.items));assert.deepEqual(counts(),baseline);assert.equal(authFP(),authBefore);assert.equal(privileges(),aclBefore);
  assert.deepEqual(rpc(null,'select public.apostuca_state()').proposals,feedBefore.proposals);assert.deepEqual(rpc(null,`select public.apostuca_public_proposal('${p.proposal_id}')`).proposal,lookupBefore.proposal);assert.ok(lookupBefore.proposal.creator.username==='Jogador CJ');
 });
 await t.test('guest and authenticated projection identical, no email, metadata or Auth IDs',()=>{
  assert.deepEqual(meter().items,meter(c).items);assert.doesNotMatch(JSON.stringify(meter()),/example.invalid|10000000-|email|raw_user|creator_id|participant_id/);assert.throws(()=>db.sql(asUser(null,'select raw_user_meta_data from auth.users')),/permission denied/);assert.throws(()=>db.sql(asUser(c,'select * from apostuca_private.proposals')),/permission denied/);assert.throws(()=>rpc(null,"select public.apostuca_meter('CJ_LEAGUE_SEASON_2')"),/Edição/);
 });
 await t.test('renaming needs no new agreement; duplicate labels never combine distinct account identities',()=>{
  const keys=meter().items.map(x=>x.public_id).sort();db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||'{"username":"Mesmo_nome"}'where id in('${a}','${b}')`);assert.ok(meter().items.every(x=>x.username==='Mesmo_nome'));assert.equal(meter().items.length,2);assert.deepEqual(meter().items.map(x=>x.public_id).sort(),keys);assert.deepEqual(counts(),baseline);
 });
 await t.test('same canonical2–24 NFC validation as account; no truncation of invalid values or email fallback',()=>{
  db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||${quote(JSON.stringify({username:'  Cafe\u0301  '}))}::jsonb where id='${a}'`);assert.ok(meter().items.some(x=>x.username==='Café'));
  for(const name of['x','x'.repeat(25),'hidden@example.invalid','<svg/onload=x>','A B','\t']){db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||${quote(JSON.stringify({username:name}))}::jsonb where id='${a}'`);assert.ok(meter().items.some(x=>x.username==='Jogador CJ'));assert.ok(!JSON.stringify(meter()).includes(name.trim())||!name.trim());}
  db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||'{"username":"ab"}'where id='${a}'`);assert.ok(meter().items.some(x=>x.username==='ab'));assert.deepEqual(counts(),baseline);
 });
 await t.test('valid historical choice survives missing/invalid current metadata and deleted account; no forged avatar',()=>{
  const other=cmd(c,'create',{kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:'Outro confronto somente sintético',criterion:'Conferência sintética sem produzir acordo de produção.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'4',creator_quantity:'5'});cmd(a,'accept',{proposal_id:other.proposal_id,term_id:other.term_id});const history=meter().items.find(x=>x.username==='teste_gama');assert.ok(history);
  db.sql(`update auth.users set raw_user_meta_data='{"username":"<script>","steam_avatar_url":"javascript:alert(1)"}'where id='${c}'`);assert.deepEqual(meter().items.find(x=>x.public_id===history.public_id),history);
  db.sql('alter table auth.users add column deleted_at timestamptz');db.sql(`update auth.users set deleted_at=clock_timestamp(),raw_user_meta_data='{"username":"Renamed_deleted"}'where id='${c}'`);assert.deepEqual(meter().items.find(x=>x.public_id===history.public_id),history);
 });
 await t.test('final realized quantities survive a later display rename without changing proof or ledger',()=>{
  const rc=(u,action,payload)=>rpc(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,gen_random_uuid())`);
  const r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Justificativa sintética sem resultado de produção.'});rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id});
  const prior=meter().items,fingerprint=counts();assert.deepEqual(prior.map(x=>x.realized).sort(),['-3','0','3']);
  db.sql(`update auth.users set raw_user_meta_data=raw_user_meta_data||'{"username":"Nome_final"}'where id='${a}'`);
  const strip=xs=>xs.map(({username,...x})=>x);assert.deepEqual(strip(meter().items),strip(prior));assert.ok(meter().items.some(x=>x.username==='Nome_final'&&x.realized==='3'));assert.deepEqual(counts(),fingerprint);
 });
 await t.test('invitation autosuggest and avatar policy unchanged; no new execute/table grants',()=>{
  const users=rpc(a,"select public.apostuca_invite_users('Mesmo')");assert.equal(users.items.length,1);assert.equal(users.items[0].id,b);assert.equal(users.items[0].username,'Mesmo_nome');assert.ok(users.items[0].avatar.endsWith('/synthetic.jpg'));
  assert.equal(db.sql("select has_function_privilege('anon','public.apostuca_invite_users(text)','EXECUTE')"),'f');assert.equal(db.sql("select has_function_privilege('anon','public.apostuca_result_command(text,jsonb,uuid)','EXECUTE')"),'f');assert.throws(()=>db.sql(migration),/changed or identity patch already installed/);
  db.sql('update apostuca_private.settings set enabled=false');assert.equal(meter().enabled,false);assert.deepEqual(meter().items,[]);
 });
});
