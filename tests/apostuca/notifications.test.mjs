import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,asUser,commandSQL,jsonResult,quote} from './db-harness.mjs';
const migration=readFileSync(new URL('../../supabase/migrate-apostuca-notifications.sql',import.meta.url),'utf8');
test('persistent transactional private notifications (disposable PostgreSQL)',async t=>{
 const db=startDatabase();t.after(()=>db.cleanup());seed(db);db.sql(migration);
 const [a,b,c]=userIds;
 const call=(u,action,payload,key)=>jsonResult(db.sql(commandSQL(u,action,payload,key)));
 const inbox=(u,before=null,id=null)=>jsonResult(db.sql(asUser(u,`select public.apostuca_notifications(${before?quote(before)+'::timestamptz':'null'},${id?quote(id)+'::uuid':'null'})`)));
 const create=()=>call(a,'create',{contract_version:'pastries-open-odds-v4',kind:'free',statement:'Alfa será MVP da rodada sintética',criterion:'Comparar relatório exclusivamente sintético.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'2',multiplier_side:'taker'});
 const mark=(u,id,read)=>db.sql(asUser(u,`select public.apostuca_notification_read('${id}',${read})`));
 let p,x;
 await t.test('offer retries/concurrent requests persist one notification, no self or third-party notice',async()=>{
  p=create();const payload={proposal_id:p.proposal_id,base:'10'},key=crypto.randomUUID();
  const results=await Promise.all([db.asyncSQL(commandSQL(b,'offer',payload,key)),db.asyncSQL(commandSQL(b,'offer',payload,key))]);assert.ok(results.every(r=>r.code===0));
  x=call(b,'offer',payload,key);const notices=inbox(a);assert.equal(notices.unread_count,1);assert.equal(notices.items.length,1);assert.equal(notices.items[0].kind,'offer');assert.equal(inbox(b).items.length,0);assert.equal(inbox(c).items.length,0);
  assert.deepEqual(Object.keys(notices.items[0]).sort(),['created_at','id','kind','proposal_id','read_at']);assert.doesNotMatch(JSON.stringify(notices),/example.invalid|teste_beta|recipient_id|author_id|base|odds|term_id/);
 });
 await t.test('RLS and grants deny forging recipients, foreign reads and content writes',()=>{
  const own=inbox(a).items[0];assert.match(mark(c,own.id,true),/f/);assert.equal(inbox(a).unread_count,1);
  assert.equal(db.sql(asUser(c,'select count(*) from apostuca_private.notifications')).split('\n').at(-1),'0');
  for(const role of ['anon','authenticated'])for(const operation of ['insert','delete'])assert.equal(db.sql(`select has_table_privilege('${role}','apostuca_private.notifications','${operation}')`),'f');
  for(const field of ['recipient_id','kind','proposal_id','event_id','created_at'])assert.equal(db.sql(`select has_column_privilege('authenticated','apostuca_private.notifications','${field}','update')`),'f');
  assert.throws(()=>db.sql(asUser(null,'select public.apostuca_notifications()')),/permission denied/);
  assert.match(db.sql(asUser(a,'select public.apostuca_notifications() is null', {is_anonymous:true})),/t/);
  assert.match(mark(a,own.id,true),/t/);const first=inbox(a).items[0].read_at;mark(a,own.id,true);assert.equal(inbox(a).items[0].read_at,first);mark(a,own.id,false);assert.equal(inbox(a).unread_count,1);
 });
 await t.test('directed counter recipient, competing accepts serialize and only winner receives notice',async()=>{
  const counter=call(a,'counter',{proposal_id:p.proposal_id,term_id:x.term_id,base:'5',odds:'2',multiplier_side:'creator',statement:'Alfa será MVP da rodada sintética',criterion:'Comparar relatório exclusivamente sintético.',closes_at:new Date(Date.now()+1800000).toISOString()});
  assert.equal(inbox(b).items[0].kind,'counter');assert.equal(inbox(c).items.length,0);
  const y=call(c,'offer',{proposal_id:p.proposal_id,base:'12'});
  const results=await Promise.all([db.asyncSQL(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id})),db.asyncSQL(commandSQL(a,'accept',{proposal_id:p.proposal_id,term_id:y.term_id}))]);assert.equal(results.filter(r=>r.code===0).length,1);
  assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
 });
 await t.test('cancellation notifies distinct participants, preserves private payload shape',()=>{
  const key=crypto.randomUUID(),payload={proposal_id:p.proposal_id,reason:'Encerramento sintético.'};call(a,'cancel',payload,key);call(a,'cancel',payload,key);
  assert.equal(inbox(b).items[0].kind,'cancel');assert.equal(inbox(c).items[0].kind,'cancel');
  assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${p.proposal_id}' and kind='cancel'`),'2');
 });
 await t.test('invalid transitions and transaction rollback create no notifications',()=>{
  const q=create(),before=inbox(a).unread_count;
  assert.throws(()=>call(b,'offer',{proposal_id:q.proposal_id,base:'0'}));assert.equal(inbox(a).unread_count,before);
  db.sql(`begin;select set_config('request.jwt.claim.sub','${b}',true);set local role authenticated;select public.apostuca_command('offer','${JSON.stringify({proposal_id:q.proposal_id,base:'2'})}'::jsonb,'${crypto.randomUUID()}'::uuid);rollback;`);
  assert.equal(inbox(a).unread_count,before);
  db.sql(`create function apostuca_private.synthetic_fail() returns trigger language plpgsql as $$begin raise exception 'synthetic notification failure'; end$$;create trigger synthetic_fail before insert on apostuca_private.notifications for each row execute function apostuca_private.synthetic_fail();`);
  assert.throws(()=>call(b,'offer',{proposal_id:q.proposal_id,base:'2'}),/synthetic notification failure/);
  assert.equal(db.sql(`select count(*) from apostuca_private.terms where proposal_id='${q.proposal_id}'`),'1');
  db.sql('drop trigger synthetic_fail on apostuca_private.notifications;drop function apostuca_private.synthetic_fail()');
 });
 await t.test('legacy offers retain directed privacy after V2 upgrade',()=>{
  const legacy=call(a,'create',{kind:'free',statement:'Palpite sintético da versão anterior',criterion:'Comparar relatório apenas de teste.',closes_at:new Date(Date.now()+3600000).toISOString(),base:'2',odds:'2'});
  const counter=call(b,'counter',{proposal_id:legacy.proposal_id,statement:'Palpite sintético da versão anterior',criterion:'Comparar relatório apenas de teste.',closes_at:new Date(Date.now()+1800000).toISOString(),base:'3',odds:'2'});
  assert.equal(inbox(a).items[0].kind,'counter');call(a,'accept',{proposal_id:legacy.proposal_id,term_id:counter.term_id});assert.equal(inbox(b).items[0].kind,'accept');
 });
 await t.test('pagination and exact unread count survive more than one page and timestamp ties',()=>{
  const q=create();for(let i=0;i<35;i++)call(b,'offer',{proposal_id:q.proposal_id,base:'2'});
  db.sql(`update apostuca_private.notifications set created_at='2026-10-19T12:00:00Z' where proposal_id='${q.proposal_id}'`);
  const first=inbox(a),last=first.items.at(-1),next=inbox(a,last.created_at,last.id);assert.equal(first.items.length,30);assert.ok(next.items.length>0);assert.equal(new Set([...first.items,...next.items].map(n=>n.id)).size,first.items.length+next.items.length);assert.equal(next.unread_count,first.unread_count);
  assert.equal(db.sql(`select count(*) from apostuca_private.notifications where recipient_id='${a}' and read_at is null`),String(first.unread_count));
 });
});
test('notification migration fails atomically before V2 is installed',t=>{
 const db=startDatabase({upgrade:false});t.after(()=>db.cleanup());
 assert.throws(()=>db.sql(migration),/V2\/open-odds must be installed/);
 assert.equal(db.sql("select to_regclass('apostuca_private.notifications') is null"),'t');
});
