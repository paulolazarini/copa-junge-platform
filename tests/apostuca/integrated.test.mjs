import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';import{startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote}from'./db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('instalação conjunta: public30d, resultados, ledgerCJ7, convites e emailOFF',async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');for(const f of['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${f}.sql`));db.sql(source('supabase/apostuca-email-invites.template.sql'));
 const[a,b,c]=userIds,admin='10000000-0000-4000-8000-000000000099';db.sql(`insert into auth.users(id,email)values('${admin}','admin@example.com')`);
 const cmd=(u,action,payload,key=crypto.randomUUID())=>jsonResult(db.sql(commandSQL(u,action,{...payload,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true},key)));
 const fixed={kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:'Confronto integrado inteiramente sintético',criterion:'Conferir evidência local sintética sem dados reais.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'3',creator_quantity:'2'};
 // Acordos existentes são criados ANTES dos três SQLs, sem resultados finais.
 const p=cmd(a,'create',fixed),counter=cmd(c,'counter',{...fixed,kind:undefined,contract_version:undefined,proposal_id:p.proposal_id,term_id:p.term_id,statement:'Privado jamais deve aparecer no compartilhamento',taker_quantity:'991',creator_quantity:'992'});cmd(a,'reject',{proposal_id:p.proposal_id,term_id:counter.term_id});cmd(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});
 const fp=()=>db.sql("select md5(string_agg((to_jsonb(p)-'edition')::text,','order by id))from apostuca_private.proposals p")+'|'+db.sql("select md5(string_agg(to_jsonb(t)::text,','order by id))from apostuca_private.terms t");const before=fp(),wrapper=db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)");
 await t.test('falha no fim do terceiro componente reverte todoDDL/grants sem tocar acordos',()=>{
  const release=source('supabase/releases/migrate-apostuca-integrated.sql');const failing=release.replace(/\ncommit;\n$/,"\ndo $$begin raise exception 'synthetic_release_failure';end$$;\ncommit;\n");
  assert.throws(()=>db.sql(failing),/synthetic_release_failure/);assert.equal(fp(),before);
  for(const table of ['results','result_audit','result_requests','realized_entries'])assert.equal(db.sql(`select to_regclass('apostuca_private.${table}')is null`),'t');
  for(const fn of ['public.apostuca_public_proposal(text)','public.apostuca_meter(text)','public.apostuca_result_command(text,jsonb,uuid)','public.apostuca_result_detail(uuid)'])assert.equal(db.sql(`select to_regprocedure('${fn}')is null`),'t');
  assert.equal(db.sql("select count(*)from pg_attribute where attrelid='apostuca_private.proposals'::regclass and attname='edition'and not attisdropped"),'0');
  assert.equal(db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)"),wrapper);
 });
 db.sql(source('supabase/releases/migrate-apostuca-integrated.sql'));assert.equal(fp(),before);assert.equal(db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)"),wrapper);
 const rpc=(u,sql)=>jsonResult(db.sql(asUser(u,sql))),lookup=(u,id)=>rpc(u,`select public.apostuca_public_proposal(${quote(id)})`),rc=(u,action,payload,key=crypto.randomUUID())=>rpc(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,'${key}')`);
 await t.test('projeção pública mínima não herda contrapartes privadas ou autorização de resultado',()=>{
  const pub=lookup(null,p.proposal_id).proposal;assert.equal(pub.terms.length,1);assert.ok(!JSON.stringify(pub).includes('Privado'));assert.ok(!JSON.stringify(pub).includes('991'));assert.ok(!JSON.stringify(pub).includes(a));assert.deepEqual(lookup(c,p.proposal_id).proposal,pub);
  assert.throws(()=>rpc(c,`select public.apostuca_result_detail('${p.proposal_id}')`),/indisponível/);assert.throws(()=>rpc(null,`select public.apostuca_result_detail('${p.proposal_id}')`),/permission denied/);assert.throws(()=>rpc(c,'select public.apostuca_result_queue()'),/Admin/);
 });
 await t.test('confirmação bilateral e replay contabilizam uma vez sem mudar permalink/agreed terms',async()=>{
  const r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:'creator',reason:'Justificativa sintética da integração local.'});assert.throws(()=>rc(a,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id}),/outro participante/);assert.throws(()=>cmd(b,'cancel',{proposal_id:p.proposal_id,reason:'Não pode apagar resultado informado'}),/fluxo revisado/);
  const key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,result_id:r.result_id},sql=asUser(b,`select public.apostuca_result_command('confirm',${quote(JSON.stringify(payload))}::jsonb,'${key}')`);const race=await Promise.all([db.asyncSQL(sql),db.asyncSQL(sql)]);assert.ok(race.every(x=>x.code===0));assert.equal(db.sql(`select count(*)from apostuca_private.realized_entries where result_id='${r.result_id}'`),'2');
  const meter=rpc(null,'select public.apostuca_meter()');assert.deepEqual(meter.items.map(x=>x.realized),['3','-3']);assert.deepEqual(meter.items.map(x=>x.total_risk),['2','3']);const pub=lookup(null,p.proposal_id).proposal;assert.equal(pub.agreed_term_id,p.term_id);assert.deepEqual(pub.events,[]);assert.ok(!JSON.stringify(pub).includes('Justificativa'));
 });
 await t.test('histórico antigo permanece próprio; agregado edição não amplia o permalink30d',()=>{
  db.sql(`update apostuca_private.proposals set closes_at=clock_timestamp()-interval '40 days'where id='${p.proposal_id}'`);for(const u of[null,a,b,c])assert.equal(lookup(u,p.proposal_id).proposal,null);assert.ok(rpc(a,'select public.apostuca_state()').proposals.some(x=>x.id===p.proposal_id));assert.equal(rpc(null,'select public.apostuca_meter()').items.length,2);assert.equal(lookup(null,'invalid').proposal,null);
 });
 await t.test('convite exclusivo e Admin não ganham permissões pelo compartilhamento',()=>{
  const invite=cmd(a,'create',{...fixed,invitee_id:b});assert.ok(lookup(null,invite.proposal_id).proposal.invitation);assert.throws(()=>cmd(c,'accept',{proposal_id:invite.proposal_id,term_id:invite.term_id}),/convidado|exclusivo/);assert.throws(()=>cmd(a,'accept',{proposal_id:invite.proposal_id,term_id:invite.term_id}),/criador|própri|convidado|exclusivo/);
  for(const fn of['public.apostuca_public_proposal(text)','public.apostuca_meter(text)','public.apostuca_state()']){assert.equal(db.sql(`select has_function_privilege('anon','${fn}','execute')`),'t');assert.equal(db.sql(`select prosecdef from pg_proc where oid='${fn}'::regprocedure`),'f');}
  for(const fn of['public.apostuca_result_command(text,jsonb,uuid)','public.apostuca_result_detail(uuid)','public.apostuca_results_overview()','public.apostuca_result_queue(timestamptz,uuid)'])assert.equal(db.sql(`select has_function_privilege('anon','${fn}','execute')`),'f');
  assert.equal(db.sql('select delivery_enabled or content_approved from apostuca_mail_private.settings'),'f');assert.equal(db.sql('select count(*)from apostuca_mail_private.outbox'),'0');
 });
});
