import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync}from'node:fs';
import{startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote}from'./db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('Pastucômetro CJ7: edição, identidade, risco próprio e saldo homologado sem dupla contagem',async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');
 for(const f of['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${f}.sql`));db.sql(source('supabase/apostuca-email-invites.template.sql'));db.sql(source('supabase/migrate-apostuca-results.sql'));db.sql(source('supabase/migrate-apostuca-meter.sql'));
 const[a,b,c]=userIds,admin='10000000-0000-4000-8000-000000000099';db.sql(`insert into auth.users(id,email)values('${admin}','admin@example.com')`);
 const cmd=(u,action,payload)=>{if(payload.contract_version==='pastries-no-deposit-v3'){payload={...payload};delete payload.contract_version;}return jsonResult(db.sql(commandSQL(u,action,{...payload,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));};
 const rc=(u,action,payload,key=crypto.randomUUID())=>jsonResult(db.sql(asUser(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,'${key}')`)));
 const meter=(u=null)=>jsonResult(db.sql(asUser(u,'select public.apostuca_meter()')));
 const make=(v='v5')=>{const p=cmd(a,'create',{kind:'free',contract_version:v==='v5'?'pastries-fixed-quantities-v5':v==='v4'?'pastries-open-odds-v4':'pastries-no-deposit-v3',statement:'Proposta sintética sem efeito real',criterion:'Conferir somente a evidência sintética local.',closes_at:new Date(Date.now()+86400000).toISOString(),...(v==='v5'?{taker_quantity:'2',creator_quantity:'7'}:v==='v4'?{odds:'3',multiplier_side:'creator'}:{base:'2',odds:'1.5'})});
 if(v==='v4'){const o=cmd(b,'offer',{proposal_id:p.proposal_id,base:'2'});cmd(a,'accept',{proposal_id:p.proposal_id,term_id:o.term_id});return{...p,term_id:o.term_id};}
 cmd(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});return p;};
 const propose=(p,outcome='creator')=>rc(a,'propose',{proposal_id:p.proposal_id,outcome,reason:'Evidência somente sintética para conferência.'});
 const confirm=(p,r)=>rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id});
 let fixed,legacy,odds;
 await t.test('v3/v4/v5 preservam valores assimétricos e nenhuma proposta aberta conta',()=>{
  fixed=make();legacy=make('v3');odds=make('v4');const m=meter();assert.equal(m.items.length,2);assert.deepEqual(m.items.map(x=>x.agreements),['3','3']);assert.deepEqual(m.items.map(x=>x.total_risk),['12','10']);assert.deepEqual(m.items.map(x=>x.realized),['0','0']);
  assert.ok(m.items.every(x=>/^[a-f0-9]{32}$/.test(x.public_id)));assert.doesNotMatch(JSON.stringify(m),/10000000-|example.invalid|criterion|term_id|proposal_id/);
  assert.deepEqual(m.items,meter(c).items);assert.throws(()=>db.sql(asUser(c,"select public.apostuca_meter('CJ_LEAGUE_SEASON_2')")),/Edição/);
 });
 await t.test('saldo apenas bilateral/Admin, risco próprio e contagem por identidade estável',()=>{
  const r=propose(fixed);assert.ok(meter().items.every(x=>x.realized==='0'));const key=crypto.randomUUID(),payload={proposal_id:fixed.proposal_id,result_id:r.result_id};rc(b,'confirm',payload,key);rc(b,'confirm',payload,key);
  confirm(legacy,propose(legacy,'taker'));confirm(odds,propose(odds,'draw'));
  const m=meter();assert.deepEqual(m.items.map(x=>x.realized),['1','-1']);assert.deepEqual(m.items.map(x=>x.total_risk),['10','12']);assert.equal(db.sql('select count(*)from apostuca_private.realized_entries'),'6');assert.equal(db.sql('select sum(delta)from apostuca_private.realized_entries'),'0');
  const before=m.items.map(x=>x.public_id).sort();db.sql(`update auth.users set raw_user_meta_data='{"username":"mesmo_nome"}' where id in('${a}','${b}')`);make();const renamed=meter();assert.equal(renamed.items.length,2);assert.deepEqual(renamed.items.map(x=>x.public_id).sort(),before);assert.ok(renamed.items.every(x=>x.username==='mesmo_nome'));
 });
 await t.test('cancelados excluídos, inconclusivo zero, contestação permanece sem saldo até Admin',()=>{
  const cancelled=make();cmd(b,'cancel',{proposal_id:cancelled.proposal_id,reason:'Cancelamento de teste sem resultado'});const base=meter().items.map(x=>x.agreements);const voided=make();confirm(voided,propose(voided,'cancelled'));assert.deepEqual(meter().items.map(x=>x.agreements),base);
  const inconclusive=make();confirm(inconclusive,propose(inconclusive,'inconclusive'));assert.equal(db.sql(`select sum(abs(delta))from apostuca_private.realized_entries where proposal_id='${inconclusive.proposal_id}'`),'0');
  const p=make(),r=propose(p);rc(b,'dispute',{proposal_id:p.proposal_id,result_id:r.result_id,reason:'Contestação exclusivamente sintética local.'});assert.equal(db.sql(`select count(*)from apostuca_private.realized_entries where proposal_id='${p.proposal_id}'`),'0');
  assert.throws(()=>cmd(b,'cancel',{proposal_id:p.proposal_id,reason:'Não pode evitar a contestação'}),/fluxo revisado/);
  assert.throws(()=>rc(c,'adjudicate',{proposal_id:p.proposal_id,result_id:r.result_id,outcome:'taker',reason:'Sem autorização de Admin canônico.'}),/indisponível/);
  const q=jsonResult(db.sql(asUser(admin,'select public.apostuca_result_queue()')));assert.ok(q.items.some(x=>x.proposal_id===p.proposal_id));assert.throws(()=>db.sql(asUser(c,'select public.apostuca_result_queue()')),/Admin/);
  rc(admin,'adjudicate',{proposal_id:p.proposal_id,result_id:r.result_id,outcome:'taker',reason:'Decisão Admin sobre evidência sintética.'});assert.equal(db.sql(`select delta from apostuca_private.realized_entries where proposal_id='${p.proposal_id}'and participant_id='${a}'`),'-7');
  const d=jsonResult(db.sql(asUser(a,`select public.apostuca_result_detail('${p.proposal_id}')`)));assert.equal(d.accounting_enabled,true);assert.equal(d.realized.length,2);assert.doesNotMatch(JSON.stringify(d),/gmail|example.invalid|participant_id/);
 });
 await t.test('agregados usam toda edição sem janela30dias/LIMIT200 e não expõem versões privadas',()=>{
  const countBefore=Number(meter().items[0].agreements);db.sql(`update apostuca_private.proposals set closes_at=clock_timestamp()-interval '100 days' where state='accepted'`);
  const cols=db.sql("select string_agg(quote_ident(attname),',' order by attnum)from pg_attribute where attrelid='apostuca_private.terms'::regclass and attnum>0 and not attisdropped and attgenerated=''");
  db.sql(`do $$declare pid uuid;tid uuid;begin for i in 1..201 loop pid:=gen_random_uuid();tid:=gen_random_uuid();set constraints all deferred;
  insert into apostuca_private.proposals select (jsonb_populate_record(null::apostuca_private.proposals,to_jsonb(p)||jsonb_build_object('id',pid,'original_term_id',tid,'agreed_term_id',tid))).*from apostuca_private.proposals p where id='${fixed.proposal_id}';
  insert into apostuca_private.terms(${cols})select ${cols} from jsonb_populate_record(null::apostuca_private.terms,(select to_jsonb(t)||jsonb_build_object('id',tid,'proposal_id',pid)from apostuca_private.terms t where id='${fixed.term_id}'));
  end loop;end$$;`);
  assert.ok(meter().items.every(x=>Number(x.agreements)===countBefore+201));assert.doesNotMatch(JSON.stringify(meter()),/statement|criterion|reason|counter|term/);
 });
 await t.test('falha de lançamento reverte homologação, request, evento e notificação',()=>{
  const p=make(),r=propose(p),key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,result_id:r.result_id};
  db.sql("alter table apostuca_private.realized_entries add constraint synthetic_fail check(delta<>2)not valid");
  assert.throws(()=>rc(b,'confirm',payload,key),/synthetic_fail/);
  assert.equal(db.sql(`select status from apostuca_private.results where id='${r.result_id}'`),'pending');
  assert.equal(db.sql(`select count(*)from apostuca_private.realized_entries where result_id='${r.result_id}'`),'0');
  assert.equal(db.sql(`select count(*)from apostuca_private.result_requests where request_key='${key}'`),'0');
  db.sql('alter table apostuca_private.realized_entries drop constraint synthetic_fail');rc(b,'confirm',payload,key);
  assert.equal(db.sql(`select count(*)from apostuca_private.realized_entries where result_id='${r.result_id}'`),'2');
 });
 await t.test('ledger etermos imutáveis, permissões, corridas e replay não duplicam saldo',async()=>{
  assert.throws(()=>db.sql(`update apostuca_private.terms set creator_quantity=8 where id='${fixed.term_id}'`),/imutáveis/);
  assert.throws(()=>db.sql('delete from apostuca_private.realized_entries'),/imutável/);assert.throws(()=>db.sql(asUser(a,'select *from apostuca_private.realized_entries')),/permission denied/);
  assert.throws(()=>db.sql(`update apostuca_private.proposals set edition='CJ6'where id='${fixed.proposal_id}'`),/Edição|check/);
  const p=make(),r=propose(p),key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,result_id:r.result_id};const sql=asUser(b,`select public.apostuca_result_command('confirm',${quote(JSON.stringify(payload))}::jsonb,'${key}')`);
  const race=await Promise.all([db.asyncSQL(sql),db.asyncSQL(sql)]);assert.ok(race.every(x=>x.code===0));assert.equal(db.sql(`select count(*)from apostuca_private.realized_entries where result_id='${r.result_id}'`),'2');
  const z=make(),zr=propose(z),zp={proposal_id:z.proposal_id,result_id:zr.result_id};const response=await Promise.all([db.asyncSQL(asUser(b,`select public.apostuca_result_command('confirm',${quote(JSON.stringify(zp))}::jsonb,'${crypto.randomUUID()}')`)),db.asyncSQL(asUser(b,`select public.apostuca_result_command('dispute',${quote(JSON.stringify({...zp,reason:'Contestação sintética em corrida.'}))}::jsonb,'${crypto.randomUUID()}')`))]);assert.equal(response.filter(x=>x.code===0).length,1);
  assert.ok([0,2].includes(Number(db.sql(`select count(*)from apostuca_private.realized_entries where result_id='${zr.result_id}'`))));
  assert.equal(db.sql('select delivery_enabled or content_approved from apostuca_mail_private.settings'),'f');assert.equal(db.sql('select count(*)from apostuca_mail_private.outbox'),'0');
 });
});
