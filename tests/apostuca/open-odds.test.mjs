import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,originalTerms,asUser,commandSQL,jsonResult,matchId} from './db-harness.mjs';

test('open odds: migration compatibility, private negotiations, atomic agreement and exact quantities',async t=>{
 const db=startDatabase({upgrade:false});t.after(db.cleanup);seed(db);
 const [a,b,c]=userIds;
 const call=(user,action,payload,key)=>jsonResult(db.sql(commandSQL(user,action,payload,key)));
 const state=user=>jsonResult(db.sql(asUser(user,'select public.apostuca_state()')));
 const fail=(user,action,payload,pattern)=>assert.throws(()=>call(user,action,payload),pattern);
 const old=call(a,'create',originalTerms);call(b,'accept',{proposal_id:old.proposal_id,term_id:old.term_id});
 const oldTerms=db.sql(`select jsonb_strip_nulls(to_jsonb(t)) from apostuca_private.terms t where id='${old.term_id}'`);
 const oldProposal=db.sql(`select jsonb_strip_nulls(to_jsonb(p)) from apostuca_private.proposals p where id='${old.proposal_id}'`);
 db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-open-odds.sql',import.meta.url),'utf8'));
 await t.test('upgrading never rewrites accepted legacy terms, participants or agreement version',()=>{
  assert.equal(db.sql(`select jsonb_strip_nulls(to_jsonb(t)) from apostuca_private.terms t where id='${old.term_id}'`),oldTerms);
  assert.equal(db.sql(`select jsonb_strip_nulls(to_jsonb(p)) from apostuca_private.proposals p where id='${old.proposal_id}'`),oldProposal);
  const term=state(a).proposals.find(p=>p.id===old.proposal_id).terms[0];assert.equal(term.creator_due,'3');assert.equal(term.taker_due,'2');assert.equal(term.contract_version,'pastries-no-deposit-v3');
  assert.equal(db.sql("select has_function_privilege('authenticated','apostuca_private.legacy_command(text,jsonb,uuid)','execute')"),'f');
 });
 const free=(side='taker',extra={})=>({contract_version:'pastries-open-odds-v4',kind:'free',statement:'Alfa terá o maior rating da rodada',criterion:'Consultar a publicação oficial; empate ou ausência de confirmação é inconclusivo.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'3',multiplier_side:side,...extra});
 const proposal=(side,extra)=>call(a,'create',free(side,extra));
 const termFor=(id,tid,user=a)=>state(user).proposals.find(p=>p.id===id).terms.find(t=>t.id===tid);
 await t.test('open template has no quantity and cannot itself be accepted or offered by creator',()=>{
  const p=proposal('taker');const term=termFor(p.proposal_id,p.term_id);assert.equal(term.base,null);assert.equal(term.creator_due,null);assert.equal(term.taker_due,null);
  fail(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},/indisponível/);
  fail(a,'offer',{proposal_id:p.proposal_id,base:'10'},/própria/);
  fail(b,'offer',{proposal_id:p.proposal_id,base:'10',odds:'5'},/Campo/);
  fail(a,'create',free('taker',{base:'10'}),/Campo/);
 });
 await t.test('both multiplier directions freeze the intended 10/30 and 30/10 obligations',()=>{
  for(const side of ['taker','creator']){
   const p=proposal(side),offer=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});
   const term=termFor(p.proposal_id,offer.term_id);
   assert.equal(term.taker_due,side==='taker'?'10':'30');assert.equal(term.creator_due,side==='taker'?'30':'10');assert.equal(term.is_recipient,true);
   fail(b,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id},/destinatário/);
   call(a,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id});
   const row=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(row.state,'accepted');assert.equal(row.taker.username,'teste_beta');assert.equal(row.agreed_term_id,offer.term_id);
  }
 });
 await t.test('offers private to author and recipient, also under temporarily granted RLS reads',()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'}),y=call(c,'offer',{proposal_id:p.proposal_id,base:'20'});
  assert.equal(state(null).proposals.find(row=>row.id===p.proposal_id).terms.length,1);
  assert.equal(state(b).proposals.find(row=>row.id===p.proposal_id).terms.length,2);
  assert.equal(state(c).proposals.find(row=>row.id===p.proposal_id).terms.some(t=>t.id===x.term_id),false);
  fail(c,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/privada/);
  fail(c,'counter',{proposal_id:p.proposal_id,term_id:x.term_id,base:'5',odds:'2',multiplier_side:'taker'},/privada/);
  const own=db.sql(`begin;grant select on apostuca_private.terms to authenticated;select set_config('request.jwt.claim.sub','${c}',true);set local role authenticated;select count(*) from apostuca_private.terms where id='${x.term_id}';rollback;`).split('\n').at(-1);assert.equal(own,'0');
  assert.ok(termFor(p.proposal_id,y.term_id,c));
 });
 await t.test('counter replaces just that immutable version; only its recipient accepts; direction may change',()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});
  const before=termFor(p.proposal_id,x.term_id);
  const counter=call(a,'counter',{proposal_id:p.proposal_id,term_id:x.term_id,base:'7',odds:'2',multiplier_side:'creator',statement:'Alfa terá o maior rating da rodada',criterion:'Comparar o resumo oficial da rodada; empate é inconclusivo.',closes_at:new Date(Date.now()+1800000).toISOString()});
  assert.equal(termFor(p.proposal_id,x.term_id).base,before.base);assert.equal(termFor(p.proposal_id,x.term_id).decision,'superseded');
  fail(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/substituída/);
  fail(a,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id},/destinatário/);
  const term=termFor(p.proposal_id,counter.term_id,b);assert.equal(term.creator_due,'7');assert.equal(term.taker_due,'14');assert.equal(term.is_recipient,true);
  call(b,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id});
  assert.equal(state(a).proposals.find(p=>p.id===counter.proposal_id).taker.username,'teste_beta');
 });
 await t.test('withdraw/reject preserve terms and stop later acceptance',()=>{
  for(const action of ['withdraw','reject']){const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});call(action==='withdraw'?b:a,action,{proposal_id:p.proposal_id,term_id:x.term_id});fail(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/indisponível/);assert.equal(termFor(p.proposal_id,x.term_id).base,'10');}
 });
 await t.test('integer/odds limits, no silent rounding, invalid sides and actor injection rejected',()=>{
  for(const odds of ['0','Infinity','NaN','1e2','1000001','0.0000001'])fail(a,'create',free('taker',{odds}),/odd/);
  fail(a,'create',free('other'),/multiplicador/);fail(a,'create',free('taker',{user_id:b}),/Campo/);
  const p=proposal('taker',{odds:'1.5'});
  for(const base of ['0','1','2.5','1000001','Infinity','1e2'])fail(b,'offer',{proposal_id:p.proposal_id,base},/inteira/);
  const accepted=call(b,'offer',{proposal_id:p.proposal_id,base:'2'});assert.equal(termFor(p.proposal_id,accepted.term_id).creator_due,'3');
  const limit=proposal('creator',{odds:'0.000001'}),x=call(b,'offer',{proposal_id:limit.proposal_id,base:'1000000'});assert.equal(termFor(limit.proposal_id,x.term_id).taker_due,'1');assert.equal(termFor(limit.proposal_id,x.term_id).creator_due,'1000000');
 });
 await t.test('match deadline/outcomes and no-obligation policy stay authoritative',()=>{
  const p=call(a,'create',{contract_version:'pastries-open-odds-v4',kind:'match',match_id:matchId,creator_outcome:'Equipe Alfa vence',taker_outcome:'Equipe Beta vence',odds:'3',multiplier_side:'creator'});
  const x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});assert.equal(termFor(p.proposal_id,x.term_id).void_policy,'draw-cancel-or-inconclusive-no-obligation-v1');
  fail(a,'counter',{proposal_id:p.proposal_id,term_id:x.term_id,base:'10',odds:'3',multiplier_side:'creator',creator_outcome:'Empate MD2 1–1',taker_outcome:'Equipe Alfa vence'},/resultados/);
 });
 await t.test('idempotent offers write one version; multiple competing agreements serialize to one winner',async()=>{
  const p=proposal('taker'),key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,base:'10'};
  const duplicates=await Promise.all([db.asyncSQL(commandSQL(b,'offer',payload,key)),db.asyncSQL(commandSQL(b,'offer',payload,key))]);assert.ok(duplicates.every(r=>r.code===0));
  const x=call(b,'offer',payload,key),y=call(c,'offer',payload);assert.deepEqual(call(b,'offer',payload,key),x);
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id})),db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:y.term_id}))]);assert.equal(results.filter(r=>r.code===0).length,1);
  assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
  assert.equal(db.sql(`select count(*) from apostuca_private.terms where proposal_id='${p.proposal_id}'`),'3');
 });
 await t.test('counter and accept race cannot agree obsolete terms after a replacement',async()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});
  const counter={proposal_id:p.proposal_id,term_id:x.term_id,base:'5',odds:'2',multiplier_side:'taker',statement:'Alfa terá o maior rating da rodada',criterion:'Comparar resumo oficial; empate é inconclusivo.',closes_at:new Date(Date.now()+1200000).toISOString()};
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id})),db.asyncSQL(commandSQL(a,'counter',counter))]);assert.equal(results.filter(r=>r.code===0).length,1);
 });
 await t.test('offer withdrawal and acceptance are mutually exclusive',async()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'}),payload={proposal_id:p.proposal_id,term_id:x.term_id};
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',payload)),db.asyncSQL(commandSQL(b,'withdraw',payload))]);assert.equal(results.filter(r=>r.code===0).length,1);
 });
 await t.test('expiration is checked after waiting for the proposal lock',async()=>{
  const p=proposal('taker',{closes_at:new Date(Date.now()+1100).toISOString()}),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});
  const lock=db.asyncSQL(`begin;select id from apostuca_private.proposals where id='${p.proposal_id}' for update;select pg_sleep(1.3);commit;`);
  await new Promise(resolve=>setTimeout(resolve,150));const attempt=await db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id}));await lock;assert.notEqual(attempt.code,0);assert.match(attempt.output,/Prazo/);
 });
 await t.test('either accepted participant cancels with reason; terms and identities remain frozen',()=>{
  for(const actor of [a,b]){
   const p=proposal('creator'),offer=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});call(c,'offer',{proposal_id:p.proposal_id,base:'20'});call(a,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id});
   const before=termFor(p.proposal_id,offer.term_id),rowBefore=state(a).proposals.find(row=>row.id===p.proposal_id);
   fail(c,'cancel',{proposal_id:p.proposal_id,reason:'Terceiro não autorizado.'},/criador/);
   for(const reason of ['', '  \n\t ', 'x'.repeat(1001)])fail(actor,'cancel',{proposal_id:p.proposal_id,reason},/justificativa/);
   const key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,reason:'  Mudança de planos <img src=x onerror=alert(1)>  '};
   const first=call(actor,'cancel',payload,key);assert.deepEqual(call(actor,'cancel',payload,key),first);
   const cancelled=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(cancelled.state,'cancelled');assert.equal(cancelled.cancelled_reason,payload.reason.trim());assert.ok(cancelled.cancelled_at);assert.equal(cancelled.cancelled_by.username,actor===a?'teste_alfa':'teste_beta');assert.equal(cancelled.agreed_term_id,offer.term_id);assert.deepEqual(cancelled.creator,rowBefore.creator);assert.deepEqual(cancelled.taker,rowBefore.taker);assert.deepEqual(termFor(p.proposal_id,offer.term_id),before);
   for(const viewer of [null,c]){const hidden=state(viewer).proposals.find(row=>row.id===p.proposal_id);assert.equal(hidden.cancelled_reason,payload.reason.trim());if(viewer===null)assert.ok(!hidden.terms.some(t=>t.base==='20'));}
   assert.equal(state(b).proposals.find(row=>row.id===p.proposal_id).cancelled_reason,payload.reason.trim());
   assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='cancel'`),'1');
   fail(actor,'cancel',{proposal_id:p.proposal_id,reason:'Outra justificativa'},/cancelada/);
  }
 });
 await t.test('negotiating offer author cannot cancel the whole open proposal; creator may cancel expired proposal',()=>{
  const p=proposal('taker');call(b,'offer',{proposal_id:p.proposal_id,base:'10'});fail(b,'cancel',{proposal_id:p.proposal_id,reason:'Não sou participante aceito.'},/criador/);
  fail(a,'cancel',{proposal_id:p.proposal_id},/justificativa/);
  db.sql(`update apostuca_private.proposals set closes_at=clock_timestamp()-interval '1 second' where id='${p.proposal_id}'`);call(a,'cancel',{proposal_id:p.proposal_id,reason:'voltei atrás'});assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'cancelled');assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).cancelled_reason,'voltei atrás');assert.equal(state(b).proposals.find(row=>row.id===p.proposal_id).cancelled_reason,'voltei atrás');assert.equal(state(null).proposals.find(row=>row.id===p.proposal_id).cancelled_reason,'voltei atrás');
 });
 await t.test('cancellation of legacy accepted agreement preserves its v3 contract',()=>{
  call(b,'cancel',{proposal_id:old.proposal_id,reason:'Cancelamento sintético do acordo legado.'});const row=state(a).proposals.find(row=>row.id===old.proposal_id);assert.equal(row.state,'cancelled');assert.equal(row.terms[0].contract_version,'pastries-no-deposit-v3');assert.equal(row.terms[0].base,'2');assert.equal(row.terms[0].creator_due,'3');
 });
 await t.test('two participants cancelling simultaneously write one cancellation audit',async()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});call(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id});
  const payload={proposal_id:p.proposal_id,reason:'Justificativa sintética concorrente.'};const results=await Promise.all([db.asyncSQL(commandSQL(a,'cancel',payload)),db.asyncSQL(commandSQL(b,'cancel',payload))]);assert.equal(results.filter(r=>r.code===0).length,1);assert.equal(state(a).proposals.find(row=>row.id===p.proposal_id).state,'cancelled');
 });

 await t.test('v4 acceptance and cancellation serialize without losing any selected agreement',async()=>{
  const p=proposal('taker'),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id})),db.asyncSQL(commandSQL(a,'cancel',{proposal_id:p.proposal_id,reason:'Cancelamento concorrente sintético.'}))]);assert.equal(results[1].code,0);
  const row=state(a).proposals.find(row=>row.id===p.proposal_id);assert.equal(row.state,'cancelled');if(row.agreed_term_id){assert.equal(row.agreed_term_id,x.term_id);assert.equal(row.taker.username,'teste_beta');}else assert.equal(row.taker,null);
 });

});
