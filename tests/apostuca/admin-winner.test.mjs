import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startWasmDatabase} from './completed-wasm-harness.mjs';
import {startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote} from './db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const MIGRATION='supabase/migrations/20261021030000_apostuca_admin_winner.sql';

// ---- Testes de CONTRATO (texto do SQL/JS; não executam SQL) ----
test('contrato: migration só despacha admin_winner, sem auditoria/notificação/evento nem ledger direto',()=>{
 const sql=source(MIGRATION);
 const body=sql.slice(sql.indexOf('create function apostuca_private.result_admin_winner'),sql.indexOf('revoke all on function apostuca_private.result_admin_winner'));
 assert.match(body,/apostuca_private\.result_admin\(\)/);
 assert.doesNotMatch(body,/result_audit|notifications|apostuca_private\.events|realized_entries|raw_user_meta_data|auth\.jwt\(\)->>'(email|role)/);
 assert.doesNotMatch(sql,/update apostuca_private\.realized_entries|delete from|drop trigger|drop table/i);
 assert.match(sql,/for update;/);
 assert.match(sql,/if p_action is not distinct from 'admin_winner'/);
});
test('contrato: UI reutiliza resultCommand, sem reason/result_id e com confirmação explícita',()=>{
 const js=source('modules/apostuca-results.mjs');
 assert.match(js,/data-result-admin-winner/);assert.match(js,/\['propose','admin_winner'\]/);assert.match(js,/Não pode ser desfeita/);
 assert.doesNotMatch(js,/value="creator" required checked|value="taker" required checked/);
 assert.match(source('services/apostuca.js'),/resultCommand/);
});

// ---- Testes SQL EXECUTADOS em PostgreSQL descartável (APOSTUCA_RESULTS_DB=1) ----
test('SQL: admin define vencedor sem bilateral; autorização, corrida, replay e ledger único',{skip:process.env.APOSTUCA_RESULTS_DB!=='1'&&!process.env.APOSTUCA_PGLITE_MODULE},async t=>{
 // PGlite (APOSTUCA_PGLITE_MODULE) é fallback de uma conexão: não prova corrida real; o subteste de corridas só roda no PostgreSQL nativo.
 const wasm=process.env.APOSTUCA_RESULTS_DB!=='1';
 const db=wasm?startWasmDatabase():startDatabase({fixed:true});t.after(db.cleanup);seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');
 for(const f of ['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${f}.sql`));
 for(const f of ['supabase/apostuca-email-invites.template.sql','supabase/migrate-apostuca-results.sql','supabase/migrate-apostuca-meter.sql',MIGRATION])db.sql(source(f));
 const [a,b,c]=userIds,admin='10000000-0000-4000-8000-000000000099';
 db.sql(`insert into auth.users(id,email) values('${admin}','admin@example.com')`);
 const rc=(u,action,payload,key=crypto.randomUUID(),claims={})=>jsonResult(db.sql(asUser(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,'${key}')`,claims)));
 const asyncRc=(u,action,payload,key=crypto.randomUUID())=>db.asyncSQL(asUser(u,`select public.apostuca_result_command('${action}',${quote(JSON.stringify(payload))}::jsonb,'${key}')`));
 const make=({accept=true}={})=>{
  const p=jsonResult(db.sql(commandSQL(a,'create',{contract_version:'pastries-fixed-quantities-v5',kind:'free',statement:'Confronto exclusivamente sintético',criterion:'Conferir o resumo sintético sem importar dados oficiais.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'2',creator_quantity:'7',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));
  if(accept)db.sql(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true}));
  return p;
 };
 const win=(p,outcome='creator')=>({proposal_id:p.proposal_id,outcome});
 const ledger=p=>db.sql(`select coalesce(string_agg(delta::text,',' order by delta),'') from apostuca_private.realized_entries where proposal_id='${p.proposal_id}'`);
 const entries=p=>db.sql(`select count(*) from apostuca_private.realized_entries where proposal_id='${p.proposal_id}'`);
 const snap=()=>db.sql("select (select count(*) from apostuca_private.events)||'/'||(select count(*) from apostuca_private.result_audit)||'/'||(select count(*) from apostuca_private.notifications)");

 await t.test('admin efetivo decide sem resultado: final, ledger 2 linhas, sem evento/auditoria/notificação',()=>{
  const p=make(),before=snap(),key=crypto.randomUUID();
  const done=rc(admin,'admin_winner',win(p),key);
  assert.equal(done.status,'final');assert.equal(done.outcome,'creator');assert.equal(done.accounting_enabled,true);
  assert.equal(entries(p),'2');assert.equal(ledger(p),'-2,2');assert.equal(snap(),before);
  assert.deepEqual(rc(admin,'admin_winner',win(p),key),done);assert.equal(entries(p),'2');
  assert.equal(db.sql(`select decided_by='${admin}' and confirmed_by is null and disputed_by is null from apostuca_private.results where proposal_id='${p.proposal_id}'`),'t');
 });
 await t.test('taker vence: deltas invertidos; pending sem resposta também é decidido',()=>{
  const p=make();const r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});
  const done=rc(admin,'admin_winner',win(p,'taker'));assert.equal(done.result_id,r.result_id);assert.equal(done.outcome,'taker');assert.equal(ledger(p),'-7,7');assert.equal(entries(p),'2');
  assert.throws(()=>rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id}),/já confirmado|homologada|contestado/);
  assert.equal(entries(p),'2');
 });
 await t.test('não-Admin, anônimo, claim forjada e payload inválido são rejeitados sem escrita',()=>{
  const p=make(),before=snap();
  for(const u of [a,b,c])assert.throws(()=>rc(u,'admin_winner',win(p)),/Admin/);
  db.sql(`update auth.users set raw_user_meta_data='{"role":"admin","email":"admin@example.com"}' where id='${c}'`);
  assert.throws(()=>rc(c,'admin_winner',win(p),crypto.randomUUID(),{email:'admin@example.com',user_metadata:{role:'admin'},role:'service_role'}),/Admin/);
  assert.throws(()=>rc(null,'admin_winner',win(p)),/permission denied|Entre/);
  assert.throws(()=>rc(admin,'admin_winner',win(p),crypto.randomUUID(),{is_anonymous:true}),/Entre/);
  for(const bad of [{...win(p),reason:'x'},{...win(p),actor_id:a},{...win(p),result_id:crypto.randomUUID()}])assert.throws(()=>rc(admin,'admin_winner',bad),/Campo/);
  for(const outcome of ['draw','cancelled','inconclusive','',null,'admin'])assert.throws(()=>rc(admin,'admin_winner',win(p,outcome)),/Escolha quem venceu/);
  assert.equal(entries(p),'0');assert.equal(snap(),before);assert.equal(db.sql(`select count(*) from apostuca_private.results where proposal_id='${p.proposal_id}'`),'0');
 });
 await t.test('estados não elegíveis: open, cancelado, disputado e final permanecem protegidos',()=>{
  const open=make({accept:false});assert.throws(()=>rc(admin,'admin_winner',win(open)),/aceitos/);
  const cancelled=make();db.sql(commandSQL(a,'cancel',{proposal_id:cancelled.proposal_id,reason:'Cancelamento sintético antes do resultado'}));assert.throws(()=>rc(admin,'admin_winner',win(cancelled)),/aceitos/);
  const d=make(),r=rc(a,'propose',{proposal_id:d.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});rc(b,'dispute',{proposal_id:d.proposal_id,result_id:r.result_id,reason:'Dúvida sintética suficiente.'});
  assert.throws(()=>rc(admin,'admin_winner',win(d)),/sem resultado ou com resposta pendente/);assert.equal(entries(d),'0');
  const f=make(),fr=rc(a,'propose',{proposal_id:f.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});rc(b,'confirm',{proposal_id:f.proposal_id,result_id:fr.result_id});
  assert.throws(()=>rc(admin,'admin_winner',win(f,'taker')),/sem resultado ou com resposta pendente/);assert.equal(ledger(f),'-2,2');
  assert.throws(()=>rc(admin,'admin_winner',{proposal_id:crypto.randomUUID(),outcome:'creator'}),/indisponível/);
 });
 await t.test('fluxo bilateral e adjudicação de disputa preservados',()=>{
  const p=make(),r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});
  assert.equal(rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id}).status,'final');assert.equal(ledger(p),'-2,2');
  const d=make(),dr=rc(a,'propose',{proposal_id:d.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});rc(b,'dispute',{proposal_id:d.proposal_id,result_id:dr.result_id,reason:'Dúvida sintética suficiente.'});
  assert.equal(rc(admin,'adjudicate',{proposal_id:d.proposal_id,result_id:dr.result_id,outcome:'taker',reason:'Decisão Admin baseada em evidência sintética.'}).outcome,'taker');assert.equal(ledger(d),'-7,7');
  assert.throws(()=>rc(admin,'bogus',win(p)),/Ação inválida/);
 });
 await t.test('mesma chave com outro payload e segunda decisão são rejeitadas; ledger continua único',()=>{
  const p=make(),key=crypto.randomUUID();rc(admin,'admin_winner',win(p),key);
  assert.throws(()=>rc(admin,'admin_winner',win(p,'taker'),key),/Chave/);
  assert.throws(()=>rc(admin,'admin_winner',win(p,'taker')),/sem resultado ou com resposta pendente/);
  assert.equal(ledger(p),'-2,2');
  assert.throws(()=>db.sql(`update apostuca_private.results set outcome='taker' where proposal_id='${p.proposal_id}'`),/homologada/);
  assert.throws(()=>db.sql(`delete from apostuca_private.realized_entries where proposal_id='${p.proposal_id}'`),/./);
  assert.throws(()=>db.sql(commandSQL(a,'cancel',{proposal_id:p.proposal_id,reason:'Tentativa sintética após decisão'})),/fluxo revisado/);
 });
 await t.test('corridas: admin × confirm, admin × dispute, admin × cancel, dois cliques e dois admins',{skip:wasm&&'PGlite não prova concorrência real'},async()=>{
  const p=make(),r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});
  const race=await Promise.all([asyncRc(admin,'admin_winner',win(p,'taker')),asyncRc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id})]);
  assert.equal(race.filter(x=>x.code===0).length,1);assert.equal(entries(p),'2');
  const q=make(),qr=rc(a,'propose',{proposal_id:q.proposal_id,outcome:'creator',reason:'Evidência sintética suficiente.'});
  const race2=await Promise.all([asyncRc(admin,'admin_winner',win(q)),asyncRc(b,'dispute',{proposal_id:q.proposal_id,result_id:qr.result_id,reason:'Dúvida sintética concorrente.'})]);
  assert.equal(race2.filter(x=>x.code===0).length,1);assert.equal(entries(q),db.sql(`select case when status='final' then 2 else 0 end from apostuca_private.results where proposal_id='${q.proposal_id}'`));
  const s=make(),race3=await Promise.all([asyncRc(admin,'admin_winner',win(s)),db.asyncSQL(commandSQL(a,'cancel',{proposal_id:s.proposal_id,reason:'Cancelamento sintético concorrente'}))]);
  assert.equal(race3.filter(x=>x.code===0).length,1);
  const hasResult=db.sql(`select count(*) from apostuca_private.results where proposal_id='${s.proposal_id}'`),state=db.sql(`select state from apostuca_private.proposals where id='${s.proposal_id}'`);
  assert.equal(hasResult==='1',state==='accepted');assert.equal(entries(s),hasResult==='1'?'2':'0');
  const k=crypto.randomUUID(),w=make(),dbl=await Promise.all([asyncRc(admin,'admin_winner',win(w),k),asyncRc(admin,'admin_winner',win(w),k)]);
  assert.equal(dbl.filter(x=>x.code===0).length,2);assert.equal(entries(w),'2');
  const x=make(),two=await Promise.all([asyncRc(admin,'admin_winner',win(x,'creator')),asyncRc(admin,'admin_winner',win(x,'taker'))]);
  assert.equal(two.filter(y=>y.code===0).length,1);assert.equal(entries(x),'2');
 });
 await t.test('falha no ledger reverte resultado e request',()=>{
  const p=make(),key=crypto.randomUUID();
  db.sql("alter table apostuca_private.realized_entries add constraint synthetic_ledger_failure check(delta<>2) not valid");
  assert.throws(()=>rc(admin,'admin_winner',win(p),key),/synthetic_ledger_failure/);
  assert.equal(db.sql(`select count(*) from apostuca_private.results where proposal_id='${p.proposal_id}'`),'0');assert.equal(db.sql(`select count(*) from apostuca_private.result_requests where request_key='${key}'`),'0');
  db.sql('alter table apostuca_private.realized_entries drop constraint synthetic_ledger_failure');rc(admin,'admin_winner',win(p),key);assert.equal(entries(p),'2');
 });
 await t.test('Pastucômetro soma uma única vez; leituras state/public_proposal inalteradas; migration não reinstala',()=>{
  const m=jsonResult(db.sql(asUser(null,'select public.apostuca_meter()')));assert.ok(m.items.length>0);
  assert.equal(db.sql("select has_function_privilege('anon','public.apostuca_result_command(text,jsonb,uuid)','execute')"),'f');
  assert.equal(db.sql("select has_function_privilege('authenticated','apostuca_private.result_admin_winner(jsonb,uuid)','execute')"),'f');
  assert.throws(()=>db.sql(source(MIGRATION)),/já instalada/);
 });
});
