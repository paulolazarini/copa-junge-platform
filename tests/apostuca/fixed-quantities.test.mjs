import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,originalTerms,asUser,commandSQL,jsonResult,matchId} from './db-harness.mjs';
import {fixedQuantityTerms,APOSTUCA_FIXED_VERSION} from '../../modules/apostuca-terms.mjs';

test('fixed terms validate each independent quantity without deriving odds or rounding',()=>{
 for(const [receives,delivers] of [['2','6'],['7','1'],['1','1000000'],['1000000','1']]){const t=fixedQuantityTerms(receives,delivers);assert.equal(t.taker_due,receives);assert.equal(t.creator_due,delivers);assert.equal(t.odds,null);}
 for(const invalid of ['',undefined,'0','-2','2.5','1e2','NaN','Infinity','1000001','  ']){assert.throws(()=>fixedQuantityTerms(invalid,'2'));assert.throws(()=>fixedQuantityTerms('2',invalid));}
});

test('fixed proposal contract and v3/v4 preservation',async t=>{
 const db=startDatabase();t.after(db.cleanup);seed(db);const [a,b,c]=userIds;
 const call=(actor,action,payload,key)=>jsonResult(db.sql(commandSQL(actor,action,payload,key)));
 const state=actor=>jsonResult(db.sql(asUser(actor,'select public.apostuca_state()')));
 const fail=(actor,action,payload,pattern)=>assert.throws(()=>call(actor,action,payload),pattern);
 const subject={kind:'free',statement:'Alfa terá maior rating na rodada sintética',criterion:'Consultar somente o resumo sintético; empate é inconclusivo.',closes_at:new Date(Date.now()+3600000).toISOString()};
 const {kind:ignoredKind,...counterSubject}=subject;
 const fixed=(extra={})=>({...subject,contract_version:APOSTUCA_FIXED_VERSION,taker_quantity:'2',creator_quantity:'6',...extra});
 const odds={...subject,contract_version:'pastries-open-odds-v4',odds:'3',multiplier_side:'taker'};
 const legacy=call(a,'create',originalTerms);call(b,'accept',{proposal_id:legacy.proposal_id,term_id:legacy.term_id});
 const openOdds=call(a,'create',odds),off=call(b,'offer',{proposal_id:openOdds.proposal_id,base:'10'});call(a,'accept',{proposal_id:openOdds.proposal_id,term_id:off.term_id});
 const before=db.sql("select jsonb_build_object('proposals',(select jsonb_agg(to_jsonb(p) order by id) from apostuca_private.proposals p),'terms',(select jsonb_agg(to_jsonb(t) order by id) from apostuca_private.terms t),'events',(select jsonb_agg(to_jsonb(e) order by id) from apostuca_private.events e),'requests',(select jsonb_agg(to_jsonb(r) order by actor_id,request_key) from apostuca_private.requests r))");
 db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-fixed-quantities.sql',import.meta.url),'utf8'));
 assert.equal(db.sql("select jsonb_build_object('proposals',(select jsonb_agg(to_jsonb(p) order by id) from apostuca_private.proposals p),'terms',(select jsonb_agg(to_jsonb(t) order by id) from apostuca_private.terms t),'events',(select jsonb_agg(to_jsonb(e) order by id) from apostuca_private.events e),'requests',(select jsonb_agg(to_jsonb(r) order by actor_id,request_key) from apostuca_private.requests r))"),before);
 assert.throws(()=>db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-fixed-quantities.sql',import.meta.url),'utf8')),/already installed/);
 assert.throws(()=>db.sql(`update apostuca_private.terms set odds=null where id='${legacy.term_id}'`),/terms_open_odds_shape/);
 const row=(p,actor=a)=>state(actor).proposals.find(x=>x.id===p.proposal_id);
 const term=(p,id=p.term_id,actor=a)=>row(p,actor).terms.find(x=>x.id===id);
 await t.test('2/6 and nonterminating ratio 7/1 stay explicit, original is directly reviewable',()=>{
  for(const [receives,delivers] of [['2','6'],['7','1']]){const p=call(a,'create',fixed({taker_quantity:receives,creator_quantity:delivers}));assert.equal(term(p).pricing_mode,'fixed');assert.equal(term(p).odds,null);assert.equal(term(p).base,null);assert.equal(term(p).taker_due,receives);assert.equal(term(p).creator_due,delivers);
   fail(a,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},/próprios/);call(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});assert.equal(row(p).taker.username,'teste_beta');assert.equal(row(p).agreed_term_id,p.term_id);assert.equal(term(p).creator_due,delivers);}
 });
 await t.test('authoritative independent amounts and no client identity or odds override',()=>{
  for(const bad of ['','0','-1','2.5','NaN','Infinity','1000001','1e2'])for(const key of ['taker_quantity','creator_quantity'])fail(a,'create',fixed({[key]:bad}),/quantidades/);
  for(const key of ['odds','base','multiplier_side','user_id','creator_id'])fail(a,'create',fixed({[key]:'3'}),/Campo/);
  assert.throws(()=>db.sql(commandSQL(null,'create',fixed())),/Entre|permission denied/);
  assert.throws(()=>db.sql(asUser(a,`select public.apostuca_command('create','${JSON.stringify(fixed())}'::jsonb,'${crypto.randomUUID()}')`,{is_anonymous:true})),/Entre/);
  const p=call(a,'create',fixed());fail(b,'offer',{proposal_id:p.proposal_id,base:'2'},/fixos/);fail(b,'reject',{proposal_id:p.proposal_id,term_id:p.term_id},/Revise/);
 });
 await t.test('counter on original is private and leaves public original unchanged; subsequent counter supersedes only its previous version',()=>{
  const p=call(a,'create',fixed());const initial=JSON.stringify(term(p));
  const x=call(b,'counter',{...counterSubject,proposal_id:p.proposal_id,term_id:p.term_id,taker_quantity:'4',creator_quantity:'9'});
  assert.equal(JSON.stringify(term(p)),initial);assert.equal(row(p,null).terms.length,1);assert.equal(row(p,c).terms.length,1);assert.equal(term(p,x.term_id,b).is_recipient,false);
  fail(b,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/destinatário/);fail(c,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/privada/);
  const y=call(a,'counter',{...counterSubject,proposal_id:p.proposal_id,term_id:x.term_id,taker_quantity:'5',creator_quantity:'8'});assert.equal(term(p,x.term_id).decision,'superseded');assert.equal(term(p).decision,null);assert.equal(term(p,x.term_id).taker_due,'4');
  call(b,'accept',{proposal_id:p.proposal_id,term_id:y.term_id});assert.equal(row(p).agreed_term_id,y.term_id);assert.equal(row(p).taker.username,'teste_beta');assert.equal(term(p,y.term_id).creator_due,'8');assert.equal(term(p).creator_due,'6');
 });
 await t.test('refusal and withdrawal close only a directed counter; open initial stays available',()=>{
  for(const action of ['reject','withdraw']){const p=call(a,'create',fixed());const x=call(b,'counter',{...counterSubject,proposal_id:p.proposal_id,term_id:p.term_id,taker_quantity:'3',creator_quantity:'4'});call(action==='reject'?a:b,action,{proposal_id:p.proposal_id,term_id:x.term_id});fail(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id},/substituída/);call(c,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});assert.equal(row(p).taker.username,'teste_gama');}
 });
 await t.test('two takers race for one fixed original; idempotency never doubles events',async()=>{
  const p=call(a,'create',fixed()),key=crypto.randomUUID();const results=await Promise.all([db.asyncSQL(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},key)),db.asyncSQL(commandSQL(c,'accept',{proposal_id:p.proposal_id,term_id:p.term_id}))]);assert.equal(results.filter(r=>r.code===0).length,1);assert.equal(db.sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
  const q=call(a,'create',fixed()),k=crypto.randomUUID();const response=call(b,'accept',{proposal_id:q.proposal_id,term_id:q.term_id},k);assert.deepEqual(call(b,'accept',{proposal_id:q.proposal_id,term_id:q.term_id},k),response);assert.throws(()=>call(b,'accept',{proposal_id:q.proposal_id,term_id:p.term_id},k),/Chave/);
 });
 await t.test('deadline, official match start, cancellation and unchanged fixed history',()=>{
  const p=call(a,'create',fixed());call(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});const quantities=[term(p).taker_due,term(p).creator_due];fail(c,'cancel',{proposal_id:p.proposal_id,reason:'Terceiro não pode cancelar'},/Somente/);call(b,'cancel',{proposal_id:p.proposal_id,reason:'Cancelamento sintético justificado'});assert.equal(row(p).state,'cancelled');assert.equal(row(p).taker.username,'teste_beta');assert.deepEqual([term(p).taker_due,term(p).creator_due],quantities);fail(c,'accept',{proposal_id:p.proposal_id,term_id:p.term_id},/encerrada/);
  const q=call(a,'create',fixed());db.sql(`update apostuca_private.proposals set closes_at=clock_timestamp()-interval '1 second' where id='${q.proposal_id}'`);fail(b,'accept',{proposal_id:q.proposal_id,term_id:q.term_id},/Prazo/);
  const match=call(a,'create',{contract_version:APOSTUCA_FIXED_VERSION,kind:'match',match_id:matchId,creator_outcome:'Equipe Alfa vence',taker_outcome:'Equipe Beta vence',taker_quantity:'2',creator_quantity:'6'});db.sql(`update apostuca_private.matches set closes_at=clock_timestamp()-interval '2 seconds',starts_at=clock_timestamp()-interval '1 second' where id='${matchId}'`);fail(b,'accept',{proposal_id:match.proposal_id,term_id:match.term_id},/Prazo/);
 });
 await t.test('v3/v4 remain usable and direct writes/RLS remain denied after upgrade',()=>{
  const p=call(a,'create',odds),x=call(b,'offer',{proposal_id:p.proposal_id,base:'10'});call(a,'accept',{proposal_id:p.proposal_id,term_id:x.term_id});assert.equal(term(p,x.term_id).creator_due,'30');assert.equal(term(p,x.term_id).taker_due,'10');
  const q=call(a,'create',{...subject,base:'2',odds:'1.5'});call(b,'accept',{proposal_id:q.proposal_id,term_id:q.term_id});assert.equal(term(q).creator_due,'3');
  assert.equal(db.sql("select has_table_privilege('authenticated','apostuca_private.terms','insert,update,delete')"),'f');assert.equal(db.sql("select has_function_privilege('anon','public.apostuca_command(text,jsonb,uuid)','execute')"),'f');
 });
});
