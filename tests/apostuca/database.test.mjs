import test from 'node:test';
import assert from 'node:assert/strict';
import {startDatabase,seed,userIds,matchId,originalTerms,asUser,commandSQL,jsonResult,quote} from './db-harness.mjs';

test('isolated PostgreSQL: authenticated transitions, immutable agreement, ownership, races and deadlines',async t=>{
 const db=startDatabase();t.after(db.cleanup);seed(db);
 const [a,b,c]=userIds;
 const call=(user,action,payload,key)=>jsonResult(db.sql(commandSQL(user,action,payload,key)));
 const state=user=>jsonResult(db.sql(asUser(user,'select public.apostuca_state()')));
 const fail=(user,action,payload,pattern,key)=>assert.throws(()=>call(user,action,payload,key),pattern);
 await t.test('disabled by default; no direct writes or exposed definer APIs',()=>{
  assert.equal(db.sql(`select column_default from information_schema.columns where table_schema='apostuca_private' and table_name='settings' and column_name='enabled'`),'false');
  assert.equal(db.sql(`select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='apostuca_private' and c.relkind='r' and not c.relrowsecurity`),'0');
  assert.equal(db.sql(`select has_function_privilege('anon','public.apostuca_command(text,jsonb,uuid)','execute')`),'f');
  assert.equal(db.sql(`select has_function_privilege('authenticated','apostuca_private.identity_snapshot(uuid)','execute')`),'f');
  for(const table of ['matches','proposals','terms','decisions','events','requests','settings'])for(const role of ['anon','authenticated'])assert.equal(db.sql(`select has_table_privilege('${role}','apostuca_private.${table}','insert,update,delete,select')`),'f');
  db.sql('update apostuca_private.settings set enabled=false');fail(a,'create',originalTerms,/ainda não/);assert.equal(state(null).enabled,false);db.sql('update apostuca_private.settings set enabled=true');
 });
 await t.test('JWT identity is authoritative; guests, anonymous accounts, user ID injection and bad terms fail',()=>{
  fail(null,'create',originalTerms,/permission denied/);
  assert.throws(()=>db.sql(asUser(a,`select public.apostuca_command('create',${quote(JSON.stringify(originalTerms))},gen_random_uuid())`,{is_anonymous:true})),/Entre/);
  for(const key of ['creator_id','user_id','taker_id','state','creator_due'])fail(a,'create',{...originalTerms,[key]:b},/Campo/);
  for(const odds of ['1.25','NaN','Infinity','1e2','0','10000000'])fail(a,'create',{...originalTerms,odds},/inteira|decimal/);
  fail(a,'create',{...originalTerms,creator_outcome:'Fantasma'},/resultados/);
  fail(a,'create',{...originalTerms,taker_outcome:originalTerms.creator_outcome},/distintos/);
 });
 const request=crypto.randomUUID();const first=call(a,'create',originalTerms,request);let pid=first.proposal_id;
 await t.test('idempotent request cannot be reused with different terms; no accepting own proposal',()=>{
  assert.deepEqual(call(a,'create',originalTerms,request),first);
  assert.equal(db.sql('select count(*) from apostuca_private.proposals'),'1');
  fail(a,'create',{...originalTerms,base:'4'},/Chave já usada/,request);
  fail(a,'accept',{proposal_id:pid,term_id:first.term_id},/própria/);
  fail(c,'cancel',{proposal_id:pid,reason:'Cancelamento sintético'},/criador/);
  fail(a,'counter',{proposal_id:pid,...Object.fromEntries(Object.entries(originalTerms).filter(([k])=>k!=='match_id'))},/própria/);
 });
 const counterPayload={proposal_id:pid,creator_outcome:'Equipe Alfa vence',taker_outcome:'Equipe Beta vence',base:'4',odds:'1.5'};
 const counter=call(b,'counter',counterPayload);
 await t.test('counterterms do not edit original; hidden from outsiders and only creator accepts',()=>{
  const p=state(a).proposals[0];assert.equal(p.terms.find(t=>t.id===first.term_id).base,'2');assert.equal(p.terms.find(t=>t.id===counter.term_id).creator_due,'6');
  assert.equal(state(c).proposals[0].terms.length,1);assert.equal(state(null).proposals[0].terms.length,1);
  fail(b,'accept',{proposal_id:pid,term_id:counter.term_id},/criador/);fail(c,'withdraw',{proposal_id:pid,term_id:counter.term_id},/autor/);
 });
 await t.test('acceptance freezes participant and creator identities and selected terms',()=>{
  db.sql(`update auth.users set raw_user_meta_data='{"username":"nome_novo"}' where id='${b}'`);
  call(a,'accept',{proposal_id:pid,term_id:counter.term_id});
  const p=state(a).proposals[0];assert.equal(p.state,'accepted');assert.equal(p.taker.username,'teste_beta');assert.equal(p.creator.username,'teste_alfa');assert.equal(p.agreed_term_id,counter.term_id);assert.equal(p.events.length,3);
  db.sql(`update apostuca_private.matches set title='Título alterado depois do acordo' where id='${matchId}'`);
  assert.equal(state(a).proposals[0].match.title,'Equipe Alfa × Equipe Beta · TESTE');
  fail(c,'accept',{proposal_id:pid,term_id:first.term_id},/encerrada/);fail(b,'withdraw',{proposal_id:pid,term_id:counter.term_id},/encerrada/);
  assert.equal(state(b).proposals[0].is_taker,true);assert.equal(state(c).proposals[0].events.length,0);
 });
 await t.test('refuse, withdraw and cancellation preserve immutable terms and history',()=>{
  const p=call(a,'create',originalTerms);const x=call(b,'counter',{...counterPayload,proposal_id:p.proposal_id});call(a,'reject',{proposal_id:p.proposal_id,term_id:x.term_id});fail(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/indisponíveis/);
  const y=call(b,'counter',{...counterPayload,proposal_id:p.proposal_id});call(b,'withdraw',{proposal_id:p.proposal_id,term_id:y.term_id});fail(a,'accept',{proposal_id:p.proposal_id,term_id:y.term_id},/indisponíveis/);
  call(a,'cancel',{proposal_id:p.proposal_id,reason:'Cancelamento sintético'});assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'cancelled');assert.equal(db.sql(`select count(*) from apostuca_private.terms where proposal_id='${p.proposal_id}'`),'3');
 });
 await t.test('MD2 1–1 and cancelled match are immutable no-winner/no-obligation terms, never winning selections',()=>{
  for(const outcome of ['Empate','Empate MD2 1–1','Partida cancelada'])for(const key of ['creator_outcome','taker_outcome'])fail(a,'create',{...originalTerms,[key]:outcome},/resultados/);
  const p=call(a,'create',originalTerms);
  for(const outcome of ['Empate MD2 1–1','Partida cancelada'])fail(b,'counter',{...counterPayload,proposal_id:p.proposal_id,taker_outcome:outcome},/resultados/);
  for(const key of ['void_policy','contract_version'])fail(b,'counter',{...counterPayload,proposal_id:p.proposal_id,[key]:'override'},/Campo/);
  call(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});
  const term=state(a).proposals.find(row=>row.id===p.proposal_id).terms.find(row=>row.id===p.term_id);
  assert.equal(term.void_policy,'draw-cancel-or-inconclusive-no-obligation-v1');assert.equal(term.contract_version,'pastries-no-deposit-v3');
  assert.equal(db.sql(`select to_regprocedure('public.apostuca_settle(uuid)') is null`),'t');
 });
 await t.test('RLS ownership still filters records when SELECT is temporarily granted in the test transaction',()=>{
  const count=db.sql(`begin;grant select on all tables in schema apostuca_private to authenticated;select set_config('request.jwt.claim.sub','${c}',true);set local role authenticated;select count(*) from apostuca_private.proposals;rollback;`).split('\n').at(-1);
  assert.equal(count,'0');
  const allowed=db.sql(`begin;grant select on all tables in schema apostuca_private to authenticated;select set_config('request.jwt.claim.sub','${a}',true);set local role authenticated;select bool_and(creator_id='${a}'::uuid or taker_id='${a}'::uuid) from apostuca_private.proposals;rollback;`).split('\n').at(-1);
  assert.equal(allowed,'t');assert.equal(db.sql(`select has_table_privilege('authenticated','apostuca_private.proposals','SELECT')`),'f');
 });
 await t.test('public state projects only username and allowed avatar, never private account fields',()=>{
  db.sql(`update auth.users set raw_user_meta_data='{"username":"public_test","email":"hidden@example.invalid","steam_id":"hidden","steam_avatar_url":"https://attacker.invalid/photo"}' where id='${a}'`);
  const p=call(a,'create',originalTerms),row=state(null).proposals.find(row=>row.id===p.proposal_id);
  assert.deepEqual(row.creator,{username:'public_test',avatar:null});assert.deepEqual(Object.keys(row.terms[0].author).sort(),['avatar','username']);
  const serialized=JSON.stringify(state(null));assert.ok(!serialized.includes('hidden@example.invalid'));for(const uid of userIds)assert.ok(!serialized.includes(uid));
 });
 await t.test('cancel versus accept serializes and preserves any agreement accepted before cancellation',async()=>{
  const p=call(a,'create',originalTerms),payload={proposal_id:p.proposal_id};
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'cancel',{...payload,reason:'Cancelamento sintético'})),db.asyncSQL(commandSQL(b,'accept',{...payload,term_id:p.term_id}))]);
  assert.equal(results[0].code,0);
  assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'cancelled');
  assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='cancel'`),'1');
 });
 await t.test('counter versus cancellation never writes a counter after the proposal closes',async()=>{
  const p=call(a,'create',originalTerms);
  const results=await Promise.all([db.asyncSQL(commandSQL(b,'counter',{...counterPayload,proposal_id:p.proposal_id})),db.asyncSQL(commandSQL(a,'cancel',{proposal_id:p.proposal_id,reason:'Cancelamento sintético'}))]);
  assert.equal(results[1].code,0);assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'cancelled');
  const events=db.sql(`select string_agg(kind,',' order by id) from apostuca_private.events where proposal_id='${p.proposal_id}'`);assert.ok(['create,cancel','create,counter,cancel'].includes(events));
 });
 await t.test('counter acceptance versus refusal cannot both commit',async()=>{
  const p=call(a,'create',originalTerms),x=call(b,'counter',{...counterPayload,proposal_id:p.proposal_id}),payload={proposal_id:p.proposal_id,term_id:x.term_id};
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',payload)),db.asyncSQL(commandSQL(a,'reject',payload))]);assert.equal(results.filter(r=>r.code===0).length,1);
  assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind in ('accept','reject')`),'1');
 });
 await t.test('accepting a counter versus another taker accepting original terms freezes one selected version',async()=>{
  const p=call(a,'create',originalTerms),x=call(b,'counter',{...counterPayload,proposal_id:p.proposal_id});
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id})),db.asyncSQL(commandSQL(c,'accept',{proposal_id:p.proposal_id,term_id:p.term_id}))]);assert.equal(results.filter(r=>r.code===0).length,1);
  const row=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(row.state,'accepted');assert.ok([p.term_id,x.term_id].includes(row.agreed_term_id));assert.equal(row.events.filter(e=>e.kind==='accept').length,1);
 });
 await t.test('two simultaneous takers: one transaction wins and one audit event is written',async()=>{
  const p=call(a,'create',originalTerms),payload={proposal_id:p.proposal_id,term_id:p.term_id};
  const results=await Promise.all([db.asyncSQL(commandSQL(b,'accept',payload)),db.asyncSQL(commandSQL(c,'accept',payload))]);
  assert.equal(results.filter(r=>r.code===0).length,1);assert.equal(results.filter(r=>r.code!==0&&/encerrada/.test(r.output)).length,1);
  assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
 });
 await t.test('concurrent duplicate idempotency key produces only one proposal',async()=>{
  const key=crypto.randomUUID(),before=Number(db.sql('select count(*) from apostuca_private.proposals'));
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'create',originalTerms,key)),db.asyncSQL(commandSQL(a,'create',originalTerms,key))]);
  assert.ok(results.every(r=>r.code===0));assert.deepEqual(jsonResult(results[0].output),jsonResult(results[1].output));assert.equal(Number(db.sql('select count(*) from apostuca_private.proposals')),before+1);
 });
 await t.test('free MVP proposal requires criterion and its own deadline, not a match ID',()=>{
  const free={kind:'free',statement:'Caiosergio será MVP da rodada 2',criterion:'Conferir o MVP publicado no resumo oficial da rodada 2, sem importação automática.',context_note:'Rodada 2 · CJ7',closes_at:new Date(Date.now()+3600000).toISOString(),base:'2',odds:'1.5'};
  for(const key of ['statement','criterion','closes_at']){const payload={...free};delete payload[key];fail(a,'create',payload,/enunciado|prazo/i);}
  fail(a,'create',{...free,closes_at:'infinity'},/futuro/);fail(a,'create',{...free,closes_at:'2000-01-01T00:00:00Z'},/futuro/);
  const key=crypto.randomUUID(),p=call(a,'create',free,key);assert.deepEqual(call(a,'create',free,key),p);
  const row=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(row.kind,'free');assert.equal(row.terms[0].statement,free.statement);assert.equal(row.match.starts_at,null);assert.equal(row.terms[0].void_policy,'draw-cancel-or-inconclusive-no-obligation-v1');
  assert.equal(db.sql(`select match_id is null from apostuca_private.proposals where id='${p.proposal_id}'`),'t');
  fail(a,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},/própria/);
  fail(b,'counter',{proposal_id:p.proposal_id,...Object.fromEntries(Object.entries(free).filter(([k])=>k!=='kind')),closes_at:new Date(Date.now()+7200000).toISOString()},/prorrogar/);
  const counter={proposal_id:p.proposal_id,statement:'Caiosergio terá o maior rating da rodada 2',criterion:'Comparar o rating dos jogadores no resumo oficial da rodada 2; empate é inconclusivo.',context_note:'Rodada 2',closes_at:new Date(Date.now()+1800000).toISOString(),base:'4',odds:'2'};
  const x=call(b,'counter',counter);const before=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(before.terms.find(t=>t.id===p.term_id).statement,free.statement);assert.equal(before.terms.find(t=>t.id===x.term_id).criterion,counter.criterion);
  call(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id});
  fail(b,'counter',counter,/encerrada/);fail(a,'edit',{proposal_id:p.proposal_id,statement:'Alterar texto depois de aceitar'},/inválida/);
  assert.throws(()=>db.sql(asUser(a,`update apostuca_private.terms set statement='alterado' where id='${x.term_id}'`)),/permission denied/);
  const accepted=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(accepted.terms.find(t=>t.id===x.term_id).statement,counter.statement);assert.equal(accepted.taker.username,'nome_novo');
 });
 await t.test('free terms expire even if another proposal or related match remains open',()=>{
  const free={kind:'free',match_id:matchId,statement:'Caiosergio será MVP da rodada 2',criterion:'Usar a publicação oficial de MVP da rodada 2.',closes_at:new Date(Date.now()+3600000).toISOString(),base:'2',odds:'1.5'};
  const p=call(a,'create',free);db.sql(`update apostuca_private.proposals set closes_at=clock_timestamp()-interval '1 second' where id='${p.proposal_id}'`);
  fail(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},/Prazo/);assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'expired');
 });
 await t.test('free text is preserved as data and never used as executable SQL or HTML',()=>{
  const statement='MVP <img src=x onerror="alert(1)"> da rodada 2';
  const p=call(a,'create',{kind:'free',statement,criterion:"Critério literal '); drop table auth.users; -- não executado",closes_at:new Date(Date.now()+3600000).toISOString(),base:'2',odds:'1.5'});
  assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).terms[0].statement,statement);assert.equal(db.sql('select count(*) from auth.users'),'3');
 });
 await t.test('deadline checked after waiting for row lock; expired proposal cannot change',async()=>{
  const p=call(a,'create',originalTerms);db.sql(`update apostuca_private.matches set closes_at=clock_timestamp()+interval '0.7 second' where id='${matchId}'`);
  const locker=db.asyncSQL(`begin;select id from apostuca_private.proposals where id='${p.proposal_id}' for update;select pg_sleep(1.2);commit;`);
  await new Promise(resolve=>setTimeout(resolve,150));const accept=db.asyncSQL(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id}));await locker;
  const result=await accept;assert.notEqual(result.code,0);assert.match(result.output,/Prazo encerrado/);assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'expired');fail(a,'create',originalTerms,/Prazo/);
 });
});
