import test from 'node:test';import assert from 'node:assert/strict';
import {startDatabase,seed,userIds,asUser,commandSQL,jsonResult,quote} from '../apostuca/db-harness.mjs';
import {installSources,installCentral} from './source-fixture.mjs';
test('global notification feed observes actual public transitions and preserves private recipients',async t=>{
 const db=startDatabase();t.after(()=>db.cleanup());seed(db);const{adminEmail}=installSources(db);installCentral(db);const[a,b,c]=userIds;
 const inbox=u=>jsonResult(db.sql(asUser(u,'select public.portal_notifications()')));
 const call=(u,action,payload)=>jsonResult(db.sql(commandSQL(u,action,payload)));
 const mark=(u,key,read)=>db.sql(asUser(u,`select public.portal_notification_read(${quote(key)},${read})`));
 const count=()=>db.sql('select count(*) from portal_private.notification_events');
 const adminOpen=(key='notification-open-1')=>asUser(a,`select public.fantasy_admin('open',1,'{}',${quote(key)},'Synthetic opening test')`);
 const seeds=['jubalecsttv','iagolas','imb4','daftzera'];
 await t.test('install and read have no backfill or side effects; unprivileged clients cannot publish',()=>{
  assert.equal(count(),'0');assert.equal(inbox(a).unread_count,0);inbox(a);inbox(b);assert.equal(count(),'0');
  assert.throws(()=>db.sql(adminOpen()),/administrator/);assert.equal(count(),'0');
  assert.throws(()=>db.sql(asUser(b,`select public.cj7_pickem_publish_seeds('${JSON.stringify(seeds)}')`)),/authorized site admin/);assert.equal(count(),'0');
  for(const table of ['portal_private.notification_events','public.fantasy_rounds','public.cj7_pickem_settings'])for(const privilege of ['insert','update','delete'])assert.equal(db.sql(`select has_table_privilege('authenticated','${table}','${privilege}')`),'f');
 });
 await t.test('real Pastola admin open emits once under concurrent retries, not observer reads or reschedule',async()=>{
  db.sql(`insert into fantasy_private.admins values('${a}')`);
  const results=await Promise.all([db.asyncSQL(adminOpen()),db.asyncSQL(adminOpen())]);assert.ok(results.every(r=>r.code===0));assert.equal(count(),'1');
  for(const u of userIds){const n=inbox(u).items[0];assert.equal(n.kind,'fantasy_market_open');assert.equal(n.season,'CJ7');assert.equal(n.round_number,1);assert.equal(n.phase,'market');}
  const before=db.sql('select row_to_json(r) from public.fantasy_rounds r where id=1');inbox(a);inbox(a);assert.equal(db.sql('select row_to_json(r) from public.fantasy_rounds r where id=1'),before);
  db.sql("update public.fantasy_rounds set deadline=deadline+interval '1 day',first_game_at=first_game_at+interval '1 day' where id=1");assert.equal(count(),'1');
 });
 await t.test('public read state is independent per account, idempotent and cannot forge ownership',()=>{
  const key=inbox(a).items[0].key;assert.match(mark(a,key,true),/t/);const at=inbox(a).items[0].read_at;mark(a,key,true);assert.equal(inbox(a).items[0].read_at,at);assert.equal(inbox(b).unread_count,1);mark(a,key,false);assert.equal(inbox(a).unread_count,1);
  assert.match(mark(a,'portal:00000000-0000-4000-8000-000000000000',true),/f/);assert.match(mark(a,'javascript:bad',true),/f/);
  assert.equal(db.sql(asUser(b,'select count(*) from portal_private.notification_reads')).split('\n').at(-1),'0');
  assert.throws(()=>db.sql(asUser(b,`insert into portal_private.notification_reads values('${a}',(select id from portal_private.notification_events limit 1),statement_timestamp())`)),/row-level security/);
  for(const field of ['user_id','event_id'])assert.equal(db.sql(`select has_column_privilege('authenticated','portal_private.notification_reads','${field}','update')`),'f');
  assert.throws(()=>db.sql(asUser(null,'select public.portal_notifications()')),/permission denied/);
  assert.match(db.sql(asUser(a,'select public.portal_notifications() is null',{is_anonymous:true})),/t/);
 });
 await t.test('official Pickem publish emits once; repeated seeds and deadline changes do not duplicate',()=>{
  const pub=asUser(a,`select public.cj7_pickem_publish_seeds('${JSON.stringify(seeds)}')`,{email:adminEmail});db.sql(pub);db.sql(pub);assert.equal(count(),'2');
  const n=inbox(b).items[0];assert.equal(n.kind,'pickem_playoffs_open');assert.equal(n.phase,'playoffs');assert.equal(n.season,'COPA_JUNGE_7');
  db.sql("update public.cj7_pickem_settings set playoff_pick_deadline=playoff_pick_deadline+interval '1 day'");assert.equal(count(),'2');
 });
 await t.test('private events join feed without third-party notices, terms or recipients',()=>{
  const p=call(a,'create',{contract_version:'pastries-open-odds-v4',kind:'free',statement:'Teste global sintético de Apostuca',criterion:'Comparar somente relatório sintético.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'2',multiplier_side:'creator'});
  const o=call(b,'offer',{proposal_id:p.proposal_id,base:'2'});assert.equal(inbox(a).items[0].kind,'offer');assert.equal(inbox(a).items[0].source,'apostuca');assert.equal(inbox(c).items.length,2);
  assert.match(mark(c,inbox(a).items[0].key,true),/f/);assert.equal(inbox(a).items[0].read_at,null);assert.doesNotMatch(JSON.stringify(inbox(a)),/recipient_id|actor_id|example.invalid|odds|base|term_id|teste_beta/);
  call(a,'counter',{proposal_id:p.proposal_id,term_id:o.term_id,base:'3',odds:'2',multiplier_side:'creator',statement:'Teste global sintético de Apostuca',criterion:'Comparar somente relatório sintético.',closes_at:new Date(Date.now()+1800000).toISOString()});assert.equal(inbox(b).items[0].kind,'counter');
 });
 await t.test('rollback and expired state changes never leave an opening notice',()=>{
  db.sql("update public.fantasy_rounds set status='FINALIZADA' where id=1");
  db.sql("begin;update public.fantasy_rounds set status='ABERTA' where id=2;rollback;");assert.equal(count(),'2');
  db.sql("update public.fantasy_rounds set status='ABERTA',deadline=statement_timestamp()-interval '1 minute',first_game_at=statement_timestamp()+interval '29 minutes' where id=2");assert.equal(count(),'2');
  // Inbox is not fantasy_state: it must never lock this expired ABERTA round.
  const before=db.sql('select row_to_json(r) from public.fantasy_rounds r where id=2');inbox(a);inbox(b);assert.equal(db.sql('select row_to_json(r) from public.fantasy_rounds r where id=2'),before);
 });
 await t.test('one key per edition/round/phase, with tied timestamp cursor across both sources',()=>{
  db.sql("update public.fantasy_rounds set status='ABERTA',deadline=statement_timestamp()+interval '1 day',first_game_at=statement_timestamp()+interval '1 day 30 minutes' where id=2");assert.equal(count(),'3');
  db.sql("update portal_private.notification_events set created_at='2026-10-19T12:00:00Z';update apostuca_private.notifications set created_at='2026-10-19T12:00:00Z'");
  const first=inbox(a),cursor=first.items[0];const tail=jsonResult(db.sql(asUser(a,`select public.portal_notifications(${quote(cursor.created_at)},${quote(cursor.key)})`)));assert.equal(tail.items.length,first.items.length-1);assert.equal(tail.unread_count,first.unread_count);assert.equal(new Set(first.items.map(n=>n.key)).size,first.items.length);
 });
});
