import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote} from './db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
// One disposable local cluster only. Parent must release the scarce macOS PostgreSQL slot.
test('resultado bilateral: autorização, atomicidade, contestação e proteção do histórico', {skip:process.env.APOSTUCA_RESULTS_DB!=='1'}, async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);
 db.sql('alter table auth.users add column email_confirmed_at timestamptz');
 for(const p of ['supabase/migrate-apostuca-notifications.sql','supabase/migrate-apostuca-exclusive-invites.sql','supabase/migrate-apostuca-email-preparation.sql','supabase/apostuca-email-invites.template.sql'])db.sql(source(p));
 const wrapperBefore=db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)");
 db.sql(source('supabase/migrate-apostuca-results.sql'));
 assert.equal(db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)"),wrapperBefore);
 const [a,b,c]=userIds,admin='10000000-0000-4000-8000-000000000099';
 // Synthetic DB only: existing global rule, no role creation or membership promotion.
 db.sql(`insert into auth.users(id,email) values('${admin}','admin@example.com')`);
 const call=(u,action,payload,key=crypto.randomUUID(),claims={})=>jsonResult(db.sql(asUser(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,${quote(key)}::uuid)`,claims)));
 const detail=(u,p)=>jsonResult(db.sql(asUser(u,`select public.apostuca_result_detail('${p.proposal_id}')`)));
 const fail=(u,action,payload,pattern)=>assert.throws(()=>call(u,action,payload),pattern);
 const make=({accept=true}={})=>{
  const p=jsonResult(db.sql(commandSQL(a,'create',{contract_version:'pastries-fixed-quantities-v5',kind:'free',statement:'Confronto exclusivamente sintético',criterion:'Conferir o resumo sintético sem importar dados oficiais.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'2',creator_quantity:'7',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));
  if(accept)db.sql(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true}));
  return p;
 };
 const propose=(p,u=a,outcome='creator')=>call(u,'propose',{proposal_id:p.proposal_id,outcome,reason:'Resumo sintético com evidência local.'});
 const target=(p,r)=>({proposal_id:p.proposal_id,result_id:r.result_id});
 const count=(p,kind)=>db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='${kind}'`);
 await t.test('participantes estáveis, campos estritos, sem autoconfirmação ou spoofing',()=>{
  const open=make({accept:false});fail(a,'propose',{proposal_id:open.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'},/aceitos/);
  const p=make();for(const u of [c,admin])fail(u,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'},/indisponível/);
  assert.throws(()=>call(null,'propose',{proposal_id:p.proposal_id}),/permission denied|Entre/);
  assert.throws(()=>call(a,'propose',{proposal_id:p.proposal_id},crypto.randomUUID(),{is_anonymous:true}),/Entre/);
  for(const key of ['actor_id','proposed_by','confirmed_by','winner_id'])fail(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.',[key]:b},/Campo/);
  for(const reason of ['\n'.repeat(10),'\t'.repeat(10),'\r\n'.repeat(5),'\u00a0'.repeat(10)])fail(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason},/justificativa/);
  const r=propose(p);assert.throws(()=>detail(admin,p),/indisponível/);fail(a,'confirm',target(p,r),/outro participante/);fail(a,'dispute',{...target(p,r),reason:'Dúvida sintética suficiente.'},/outro participante/);
  fail(c,'confirm',target(p,r),/indisponível/);fail(b,'confirm',{...target(p,r),result_id:crypto.randomUUID()},/desatualizado/);
  assert.throws(()=>detail(c,p),/indisponível/);assert.throws(()=>detail(null,p),/permission denied|Entre/);
  for(const table of ['results','result_audit','result_requests'])assert.throws(()=>db.sql(asUser(b,`select * from apostuca_private.${table}`)),/permission denied/);
  const dto=detail(b,p);assert.equal(dto.can_respond,true);assert.equal(dto.accounting_enabled,false);assert.doesNotMatch(JSON.stringify(dto),/example.invalid|gmail|actor_id|proposed_by/);
 });
 await t.test('confirmação bilateral é terminal e replay exato não duplica nada',()=>{
  const p=make(),key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'};
  const r=call(a,'propose',payload,key);assert.deepEqual(call(a,'propose',payload,key),r);fail(a,'propose',{...payload,outcome:'taker'},/já tem resultado/);
  assert.throws(()=>call(a,'propose',{...payload,outcome:'taker'},key),/Chave/);assert.equal(count(p,'result_proposed'),'1');
  const ck=crypto.randomUUID(),done=call(b,'confirm',target(p,r),ck);assert.equal(done.status,'final');assert.equal(done.outcome,'creator');assert.throws(()=>detail(admin,p),/indisponível/);assert.deepEqual(call(b,'confirm',target(p,r),ck),done);
  assert.equal(count(p,'result_confirmed'),'1');assert.equal(db.sql(`select count(*) from apostuca_private.result_audit where result_id='${r.result_id}'`),'2');
  fail(b,'dispute',{...target(p,r),reason:'Dúvida após finalização sintética.'},/já confirmado/);fail(admin,'adjudicate',{...target(p,r),outcome:'taker',reason:'Não reabre resultado já homologado.'},/contestados/);
  for(const u of [a,b])assert.throws(()=>db.sql(commandSQL(u,'cancel',{proposal_id:p.proposal_id,reason:'Tentativa sintética após homologação'})),/fluxo revisado/);
  assert.equal(detail(a,p).result.outcome,'creator');
 });
 await t.test('contestação mantém pendente; somente Admin global real decide com justificativa',()=>{
  const p=make(),r=propose(p,b,'taker');call(a,'dispute',{...target(p,r),reason:'Evidência sintética permanece em dúvida.'});
  assert.equal(detail(a,p).result.status,'disputed');assert.equal(detail(a,p).result.outcome,null);assert.equal(count(p,'result_disputed'),'1');
  for(const u of [a,b,c])fail(u,'adjudicate',{...target(p,r),outcome:'creator',reason:'Decisão não autorizada sintética.'},/Admin|indisponível/);
  db.sql(`update auth.users set raw_user_meta_data='{"role":"admin","email":"admin@example.com"}' where id='${c}'`);
  assert.throws(()=>call(c,'adjudicate',{...target(p,r),outcome:'creator',reason:'Spoof de claims não autoriza Admin.'},crypto.randomUUID(),{email:'admin@example.com',user_metadata:{role:'admin'}}),/indisponível/);
  for(const reason of ['', '\n'.repeat(10),'\t'.repeat(10),'\u00a0'.repeat(10)])fail(admin,'adjudicate',{...target(p,r),outcome:'creator',reason},/justificativa/);
  const key=crypto.randomUUID(),payload={...target(p,r),outcome:'creator',reason:'Decisão Admin baseada apenas em evidência sintética.'};
  const done=call(admin,'adjudicate',payload,key);assert.deepEqual(call(admin,'adjudicate',payload,key),done);assert.equal(done.outcome,'creator');assert.equal(count(p,'result_adjudicated'),'2');
  assert.equal(detail(a,p).result.admin_reason,payload.reason);
 });
 await t.test('empate, cancelado e inconclusivo ficam finais sem vencedor e sem contabilização',()=>{
  for(const outcome of ['draw','cancelled','inconclusive']){const p=make(),r=propose(p,a,outcome);const done=call(b,'confirm',target(p,r));assert.equal(done.outcome,outcome);assert.equal(done.accounting_enabled,false);}
 });
 await t.test('falha de notificação reverte resultado, evento, auditoria e request',()=>{
  const p=make(),key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,outcome:'taker',reason:'Evidência sintética suficiente.'};
  db.sql("alter table apostuca_private.notifications add constraint synthetic_result_failure check(kind<>'result_proposed') not valid");
  assert.throws(()=>call(a,'propose',payload,key),/synthetic_result_failure/);assert.equal(detail(a,p).result,null);
  assert.equal(db.sql(`select count(*) from apostuca_private.result_requests where request_key='${key}'`),'0');
  db.sql('alter table apostuca_private.notifications drop constraint synthetic_result_failure');call(a,'propose',payload,key);assert.equal(count(p,'result_proposed'),'1');
 });
 await t.test('corridas de proposta, confirmação/contestação e cancelamento são serializadas',async()=>{
  const asyncCall=(u,action,payload,key=crypto.randomUUID())=>db.asyncSQL(asUser(u,`select public.apostuca_result_command('${action}',${quote(JSON.stringify(payload))}::jsonb,'${key}')`));
  const p=make(),race=await Promise.all([asyncCall(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética concorrente A.'}),asyncCall(b,'propose',{proposal_id:p.proposal_id,outcome:'taker',reason:'Evidência sintética concorrente B.'})]);assert.equal(race.filter(r=>r.code===0).length,1);
  const d=detail(a,p),responder=d.result.is_proposer?b:a,r={result_id:d.result.id};
  const response=await Promise.all([asyncCall(responder,'confirm',target(p,r)),asyncCall(responder,'dispute',{...target(p,r),reason:'Dúvida sintética concorrente suficiente.'})]);assert.equal(response.filter(r=>r.code===0).length,1);
  const q=make(),cancelRace=await Promise.all([asyncCall(a,'propose',{proposal_id:q.proposal_id,outcome:'creator',reason:'Evidência sintética contra cancelamento.'}),db.asyncSQL(commandSQL(b,'cancel',{proposal_id:q.proposal_id,reason:'Cancelamento sintético concorrente'}))]);assert.equal(cancelRace.filter(r=>r.code===0).length,1);
  const state=db.sql(`select state from apostuca_private.proposals where id='${q.proposal_id}'`);assert.equal(detail(a,q).result===null,state==='cancelled');
  const s=make(),sr=propose(s),sameKey=crypto.randomUUID();const replayRace=await Promise.all([asyncCall(b,'confirm',target(s,sr),sameKey),asyncCall(b,'confirm',target(s,sr),sameKey)]);assert.equal(replayRace.filter(r=>r.code===0).length,2);assert.equal(count(s,'result_confirmed'),'1');
 });
 await t.test('termos aceitos e evidência final não podem ser reescritos pelas APIs',()=>{
  const p=make(),termBefore=db.sql(`select row_to_json(t) from apostuca_private.terms t where id='${p.term_id}'`),r=propose(p);
  for(const u of [a,b]){
   assert.throws(()=>db.sql(asUser(u,`update apostuca_private.terms set statement='Alteração não autorizada' where id='${p.term_id}'`)),/permission denied/);
   fail(u,'confirm',{...target(p,r),term_id:crypto.randomUUID()},/Campo/);
  }
  call(b,'confirm',target(p,r));
  assert.equal(db.sql(`select row_to_json(t) from apostuca_private.terms t where id='${p.term_id}'`),termBefore);
  assert.throws(()=>db.sql(`update apostuca_private.results set outcome='taker' where id='${r.result_id}'`),/homologada/);
  for(const table of ['results','result_audit','result_requests']){
   assert.throws(()=>db.sql(asUser(a,`delete from apostuca_private.${table}`)),/permission denied/);
   assert.throws(()=>db.sql(`delete from apostuca_private.${table}`),/imutável/);
  }
  const inbox=jsonResult(db.sql(asUser(b,'select public.apostuca_notifications()')));
  const notice=inbox.items.find(n=>n.proposal_id===p.proposal_id);assert.ok(notice);
  assert.deepEqual(Object.keys(notice).sort(),['created_at','id','kind','proposal_id','read_at']);
  assert.equal(db.sql(asUser(c,`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}'`)).split('\n').at(-1),'0');
 });
 await t.test('cadeia OFF, sem contabilidade e sem mudança de consentimento',()=>{
  assert.equal(db.sql('select delivery_enabled or content_approved from apostuca_mail_private.settings'),'f');assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'0');
  assert.equal(db.sql("select has_function_privilege('anon','public.apostuca_result_command(text,jsonb,uuid)','execute')"),'f');
  assert.throws(()=>db.sql(source('supabase/migrate-apostuca-results.sql')),/já instalados/);
 });
});
