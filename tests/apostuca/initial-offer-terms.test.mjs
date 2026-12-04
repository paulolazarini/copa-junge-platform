import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,commandSQL,jsonResult,asUser} from './db-harness.mjs';

test('initial odds offer: optional overrides, explicit consent boundary and existing notification transaction',async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-notifications.sql',import.meta.url),'utf8'));
 const [a,b,c]=userIds,call=(actor,action,payload,key)=>jsonResult(db.sql(commandSQL(actor,action,payload,key)));
 const state=actor=>jsonResult(db.sql(asUser(actor,'select public.apostuca_state()'))),fail=(actor,action,payload,pattern)=>assert.throws(()=>call(actor,action,payload),pattern);
 const subject={statement:'Alfa vence o confronto sintético de teste',criterion:'Consultar somente o resumo sintético; empate é inconclusivo.',closes_at:new Date(Date.now()+3600000).toISOString()};
 const make=()=>call(a,'create',{...subject,kind:'free',contract_version:'pastries-open-odds-v4',odds:'3',multiplier_side:'taker'});
 const row=(p,actor)=>state(actor).proposals.find(r=>r.id===p.proposal_id),term=(p,id,actor=a)=>row(p,actor).terms.find(r=>r.id===id);
 await t.test('omitted knobs default independently; original never changes and owner must explicitly accept each offer',()=>{
  const cases=[{payload:{base:'10'},odds:'3',side:'taker',receives:'10',delivers:'30'},
   {payload:{base:'1',odds:'4'},odds:'4',side:'taker',receives:'1',delivers:'4'},
   {payload:{base:'2',multiplier_side:'creator'},odds:'3',side:'creator',receives:'6',delivers:'2'},
   {payload:{base:'1',odds:'6',multiplier_side:'taker'},odds:'6',side:'taker',receives:'1',delivers:'6'},
   {payload:{base:'2',odds:'5',multiplier_side:'creator'},odds:'5',side:'creator',receives:'10',delivers:'2'}];
  for(const expected of cases){const p=make(),original=JSON.stringify(term(p,p.term_id));const offer=call(b,'offer',{proposal_id:p.proposal_id,...expected.payload});const offered=term(p,offer.term_id);
   assert.equal(row(p,a).state,'open');assert.equal(JSON.stringify(term(p,p.term_id)),original);assert.equal(offered.odds,expected.odds);assert.equal(offered.multiplier_side,expected.side);assert.equal(offered.taker_due,expected.receives);assert.equal(offered.creator_due,expected.delivers);assert.equal(offered.parent_term_id,p.term_id);assert.equal(offered.is_recipient,true);
   assert.equal(row(p,null).terms.length,1);assert.equal(row(p,c).terms.length,1);assert.equal(row(p,b).terms.length,2);fail(b,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id},/destinatário/);fail(c,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id},/privada/);
   call(a,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id});assert.equal(row(p,a).taker.username,'teste_beta');assert.equal(row(p,a).agreed_term_id,offer.term_id);assert.equal(term(p,offer.term_id).creator_due,expected.delivers);assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='offer' and recipient_id='${a}'`),'1');assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='accept' and recipient_id='${b}'`),'1');
  }
 });
 await t.test('explicit invalid/null overrides never fall back; fractional final quantities and identity injection rejected',()=>{
  const p=make();for(const odds of ['',null,'0','-1','NaN','Infinity','1e2','1000001','0.0000001'])fail(b,'offer',{proposal_id:p.proposal_id,base:'2',odds},/odd/);
  for(const side of ['',null,'other'])fail(b,'offer',{proposal_id:p.proposal_id,base:'2',multiplier_side:side},/multiplicador/);
  fail(b,'offer',{proposal_id:p.proposal_id,base:'1',odds:'1.5'},/inteiras/);
  for(const key of ['recipient_id','creator_id','taker_quantity','creator_quantity','statement','closes_at'])fail(b,'offer',{proposal_id:p.proposal_id,base:'1',odds:'6',[key]:a},/Campo/);
  fail(a,'offer',{proposal_id:p.proposal_id,base:'1',odds:'6'},/própria/);assert.equal(row(p,a).terms.length,1);
 });
 await t.test('owner may counter the edited initial offer; author cannot accept their own or superseded terms',()=>{
  const p=make(),offer=call(b,'offer',{proposal_id:p.proposal_id,base:'1',odds:'6',multiplier_side:'taker'});
  const counter=call(a,'counter',{...subject,closes_at:new Date(Date.now()+1800000).toISOString(),proposal_id:p.proposal_id,term_id:offer.term_id,base:'2',odds:'4',multiplier_side:'creator'});
  fail(a,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id},/substituída/);fail(a,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id},/destinatário/);call(b,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id});assert.equal(term(p,counter.term_id).taker_due,'8');assert.equal(term(p,counter.term_id).creator_due,'2');assert.equal(term(p,offer.term_id).creator_due,'6');assert.equal(term(p,p.term_id).odds,'3');
 });
 await t.test('replay deduplicates edited terms and recipient notices; producer failure rolls back and same request can retry',()=>{
  const p=make(),payload={proposal_id:p.proposal_id,base:'1',odds:'6',multiplier_side:'taker'},key=crypto.randomUUID();
  db.sql("alter table apostuca_private.notifications add constraint synthetic_offer_failure check(kind<>'offer') not valid");const before=db.sql(`select jsonb_build_array((select count(*) from apostuca_private.terms),(select count(*) from apostuca_private.events),(select count(*) from apostuca_private.requests),(select count(*) from apostuca_private.notifications))`);assert.throws(()=>call(b,'offer',payload,key),/synthetic_offer_failure/);assert.equal(db.sql(`select jsonb_build_array((select count(*) from apostuca_private.terms),(select count(*) from apostuca_private.events),(select count(*) from apostuca_private.requests),(select count(*) from apostuca_private.notifications))`),before);
  db.sql('alter table apostuca_private.notifications drop constraint synthetic_offer_failure');const offer=call(b,'offer',payload,key);assert.deepEqual(call(b,'offer',payload,key),offer);assert.equal(row(p,a).terms.length,2);assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}'`),'1');assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and recipient_id='${c}'`),'0');
 });
 await t.test('competing edited offers still serialize to exactly one agreement and one acceptance notice',async()=>{
  const p=make(),first=call(b,'offer',{proposal_id:p.proposal_id,base:'1',odds:'4'}),second=call(c,'offer',{proposal_id:p.proposal_id,base:'1',odds:'5'});
  const results=await Promise.all([db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:first.term_id})),db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:second.term_id}))]);assert.equal(results.filter(r=>r.code===0).length,1);const agreed=row(p,a);assert.ok([first.term_id,second.term_id].includes(agreed.agreed_term_id));assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='accept'`),'1');assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
 });
});
