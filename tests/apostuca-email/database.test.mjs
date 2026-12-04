import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,asUser,commandSQL,jsonResult,quote} from '../apostuca/db-harness.mjs';
import {createEmailStore,reconcileSQL} from '../../server/apostuca-email/adapter.mjs';
import {simulateOne,runEmailDelivery} from '../../server/apostuca-email/worker.mjs';
import {scanSQL,claimSQL,finishSQL,retireSQL} from '../../server/apostuca-email/storage.mjs';
const rules={fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true};
test('sequential disposable PostgreSQL email integration: consent, immutable history, source rules and worker',async t=>{
 const db=startDatabase({fixed:true});t.after(db.cleanup);seed(db);
 db.sql(`alter table auth.users add email_confirmed_at timestamptz default clock_timestamp(),add is_anonymous boolean default false,add deleted_at timestamptz`);
 db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-notifications.sql',import.meta.url),'utf8'));
 db.sql(readFileSync(new URL('./fixtures/exclusive-invites.sql',import.meta.url),'utf8'));
 const [a,b,c]=userIds;const call=(u,action,payload,key)=>jsonResult(db.sql(commandSQL(u,action,payload,key)));
 const subject={kind:'free',contract_version:'pastries-open-odds-v4',statement:'Somente pontuação fictícia no confronto sintético',criterion:'Conferir resultado sintético sem obrigação ou prêmio real.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'3',multiplier_side:'taker'};
 const old=call(a,'create',subject),snapshot=db.sql("select jsonb_build_object('proposals',(select jsonb_agg(to_jsonb(p)) from apostuca_private.proposals p),'terms',(select jsonb_agg(to_jsonb(t)) from apostuca_private.terms t),'events',(select jsonb_agg(to_jsonb(e)) from apostuca_private.events e),'requests',(select jsonb_agg(to_jsonb(r)) from apostuca_private.requests r))");
 db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-email-preparation.sql',import.meta.url),'utf8'));
 db.sql(readFileSync(new URL('../../supabase/apostuca-email-invites.template.sql',import.meta.url),'utf8'));
 assert.equal(db.sql("select jsonb_build_object('proposals',(select jsonb_agg(to_jsonb(p)) from apostuca_private.proposals p),'terms',(select jsonb_agg(to_jsonb(t)) from apostuca_private.terms t),'events',(select jsonb_agg(to_jsonb(e)) from apostuca_private.events e),'requests',(select jsonb_agg(to_jsonb(r)) from apostuca_private.requests r))"),snapshot);
 const pref=(u,value=null,version=null)=>jsonResult(db.sql(asUser(u,`select public.apostuca_email_preferences(${value===null?'null':value},${version?quote(version):'null'})`)));
 const bind=(sql,args)=>sql.replace(/\$(\d+)\b/g,(_,i)=>args[i-1]===null?'null':quote(args[i-1]));
 const query=async(sql,args=[])=>{let statement=bind(sql,args).trim();if(!/returning|^select/i.test(statement))statement+=' returning 1';let text=db.sql(`with q as (${statement}) select coalesce(jsonb_agg(to_jsonb(q)),'[]') from q`);return {rows:JSON.parse(text)};};
 const store=createEmailStore(query,{simulation:true});
 await t.test('preferences default off; verified explicit owner consent, no auth email side effects',()=>{
  assert.equal(pref(a).enabled,false);assert.equal(pref(a).sending_enabled,false);
  assert.throws(()=>pref(null),/permission denied|Authentication required/);assert.throws(()=>db.sql(asUser(a,"select public.apostuca_email_preferences()",{is_anonymous:true})),/Authentication required/);
  assert.throws(()=>pref(a,true,'old'),/Confirme/);assert.equal(pref(a,true,'apostuca-email-v1').enabled,true);assert.equal(pref(b).enabled,false);pref(b,true,'apostuca-email-v1');pref(c,true,'apostuca-email-v1');
  const consent=db.sql(`select consented_at from apostuca_mail_private.preferences where user_id='${a}'`);pref(a,true,'apostuca-email-v1');assert.equal(db.sql(`select consented_at from apostuca_mail_private.preferences where user_id='${a}'`),consent);
  assert.equal(db.sql("select has_table_privilege('authenticated','apostuca_mail_private.preferences','select,insert,update,delete')"),'f');
  assert.equal(db.sql("select has_function_privilege('authenticated','apostuca_private.email_base_command(text,jsonb,uuid)','execute')"),'f');
  assert.equal(db.sql('select count(*) from auth.users'),'3');
 });
 await t.test('production gates remain hard-off; flags cannot be changed accidentally',async()=>{
  assert.deepEqual(await runEmailDelivery({enabled:true,store}),{state:'disabled',reason:'local_preparation_only',claimed:0,sent:0});assert.throws(()=>db.sql('update apostuca_mail_private.settings set delivery_enabled=true'),/check constraint/);await store.scan();assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'0');
  // LOCAL FIXTURE ONLY: remove hard-off checks to exercise persistence without a transport.
  db.sql("alter table apostuca_mail_private.settings drop constraint settings_delivery_enabled_check,drop constraint settings_content_approved_check;update apostuca_mail_private.settings set delivery_enabled=true,content_approved=true,activated_at=rules_effective_at");
 });
 await t.test('old proposal never gains eligibility; replay cannot retrofit rules acknowledgement',async()=>{
  call(b,'offer',{proposal_id:old.proposal_id,base:'1',...rules});await store.scan();assert.equal(db.sql('select count(*) from apostuca_mail_private.rules_acceptances'),'0');assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'0');
  const key=crypto.randomUUID(),newUnack=call(a,'create',subject,key);call(a,'create',{...subject,...rules},key);assert.equal(db.sql(`select count(*) from apostuca_mail_private.rules_acceptances where proposal_id='${newUnack.proposal_id}'`),'0');
  call(b,'offer',{proposal_id:newUnack.proposal_id,base:'1',...rules});await store.scan();assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'0');
 });
 let proposal,offer,notice;
 await t.test('new explicit rules acknowledgements and one outbox item per canonical recipient event',async()=>{
  proposal=call(a,'create',{...subject,...rules});const key=crypto.randomUUID(),payload={proposal_id:proposal.proposal_id,base:'1',...rules};offer=call(b,'offer',payload,key);call(b,'offer',payload,key);
  assert.equal(db.sql(`select count(*) from apostuca_mail_private.rules_acceptances where proposal_id='${proposal.proposal_id}'`),'2');
  await Promise.all([db.asyncSQL(scanSQL),db.asyncSQL(scanSQL)]);assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'1');notice=db.sql('select notification_id from apostuca_mail_private.outbox');
  assert.throws(()=>call(c,'accept',{proposal_id:proposal.proposal_id,term_id:offer.term_id,...rules}),/privada/);assert.equal(db.sql(`select count(*) from apostuca_mail_private.rules_acceptances where proposal_id='${proposal.proposal_id}' and user_id='${c}'`),'0');
 });
 await t.test('single lease winner, stale token rejected, recovery preserves key and frozen body',async()=>{
  const tokens=[crypto.randomUUID(),crypto.randomUUID()];const results=await Promise.all(tokens.map(x=>db.asyncSQL(`with claimed as (${bind(claimSQL,[x])}) select coalesce(jsonb_agg(to_jsonb(claimed)),'[]') from claimed`)));assert.ok(results.every(r=>r.code===0));const claims=results.map(r=>JSON.parse(r.output.trim())[0]||null);assert.equal(claims.filter(Boolean).length,1);const winner=claims.findIndex(Boolean);assert.equal(await store.finish(notice,tokens[1-winner],{state:'dead',reason:'wrong_owner'}),false);
  db.sql(`update apostuca_mail_private.outbox set lease_until=clock_timestamp()-interval '1 second' where notification_id='${notice}'`);
  const result=await simulateOne({store,from:'avisos@copajunge.games',outcome:{type:'network_unknown'}});assert.equal(result.state,'retry');assert.equal(result.sent,0);assert.equal(db.sql('select attempts from apostuca_mail_private.outbox'),'2');assert.ok(db.sql('select frozen_payload from apostuca_mail_private.outbox').includes('synthetic-0@example.invalid'));
  db.sql("update apostuca_mail_private.outbox set next_attempt_at=clock_timestamp()");const accepted=await simulateOne({store,from:'avisos@copajunge.games',outcome:{type:'http',status:200,emailId:'synthetic-email-1'}});assert.equal(accepted.state,'accepted');assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'1');
 });
 await t.test('callback receipt before ack reconciles later; duplicates/late delivered cannot clear suppression',async()=>{
  await store.webhook({id:'msg_bounce',providerId:'synthetic-email-1',kind:'email.bounced'});assert.equal(pref(a).suppressed,true);await store.webhook({id:'msg_bounce',providerId:'synthetic-email-1',kind:'email.bounced'});await store.webhook({id:'msg_delivered',providerId:'synthetic-email-1',kind:'email.delivered'});assert.equal(pref(a).suppressed,true);assert.equal(db.sql('select count(*) from apostuca_mail_private.webhook_receipts'),'2');pref(a,false);pref(a,true,'apostuca-email-v1');assert.equal(pref(a).suppressed,true);
 });
 await t.test('opt-out cancels pending work atomically without cancelling the agreement',async()=>{
  call(a,'accept',{proposal_id:proposal.proposal_id,term_id:offer.term_id,...rules});await store.scan();assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where state='queued'"),'1');pref(b,false);assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where state='queued'"),'0');assert.equal(db.sql(`select state from apostuca_private.proposals where id='${proposal.proposal_id}'`),'accepted');
  await store.scan();assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),'2');
 });
 await t.test('crashed exhausted lease retires uncertain; RLS denies stranger reads/forged source',async()=>{
  db.sql("update apostuca_mail_private.outbox set state='leased',attempts=5,lease_token=gen_random_uuid(),lease_until=clock_timestamp()-interval '1 second' where state='suppressed'");await store.retire();assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where state='uncertain'"),'1');
  assert.throws(()=>db.sql(asUser(c,'select * from apostuca_mail_private.outbox')),/permission denied/);assert.throws(()=>db.sql(asUser(c,`insert into apostuca_mail_private.rules_acceptances values('${proposal.proposal_id}','${c}','fictional-points-v1',clock_timestamp())`)),/permission denied/);
 });
 await t.test('retention purges old terminal address/body with delivery OFF, preserving tombstones and pending work',async()=>{
  const count=db.sql('select count(*) from apostuca_mail_private.outbox');
  db.sql("update apostuca_mail_private.outbox set frozen_payload='{\"to\":[\"synthetic@example.invalid\"]}'::jsonb,updated_at=clock_timestamp()-interval '31 days';update apostuca_mail_private.settings set delivery_enabled=false,content_approved=false");
  await store.purge();assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox where frozen_payload is not null'),'0');assert.equal(db.sql('select count(*) from apostuca_mail_private.outbox'),count);
  assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where provider_id='synthetic-email-1'"),'1');
  db.sql("update apostuca_mail_private.outbox set state='queued',frozen_payload='{\"to\":[\"synthetic@example.invalid\"]}'::jsonb where provider_id='synthetic-email-1'");
  await store.purge();assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where frozen_payload is not null"),'1');
  db.sql("update apostuca_mail_private.outbox set state='accepted',updated_at=clock_timestamp() where provider_id='synthetic-email-1';update apostuca_mail_private.settings set delivery_enabled=true,content_approved=true");
  await store.purge();assert.equal(db.sql("select count(*) from apostuca_mail_private.outbox where frozen_payload is not null"),'1');
 });
 await t.test('opt-out between freeze and delivery prevents simulation without changing the proposal',async()=>{
  const p=call(c,'create',{...subject,...rules});call(b,'offer',{proposal_id:p.proposal_id,base:'1',...rules});await store.scan();
  const guarded={...store,freeze:async(...args)=>{const frozen=await store.freeze(...args);pref(c,false);return frozen;}};const result=await simulateOne({store:guarded,from:'avisos@copajunge.games'});assert.equal(result.state,'lease_lost');assert.equal(result.sent,0);assert.equal(db.sql(`select state from apostuca_private.proposals where id='${p.proposal_id}'`),'open');assert.equal(db.sql(`select o.state from apostuca_mail_private.outbox o join apostuca_private.notifications n on n.id=o.notification_id where n.proposal_id='${p.proposal_id}'`),'suppressed');
 });

 await t.test('invitation consent is separate, owner-only, no backfill, deduplicated and rechecked after freeze',async()=>{
  const invitePref=(u,on,scope='apostuca-email-invites-v1')=>jsonResult(db.sql(asUser(u,`select public.apostuca_email_preferences_with_invites(${on===null?'null':on},${on?quote('apostuca-email-v1'):'null'},${on?quote(scope):'null'},${on?quote('fictional-points-v1'):'null'})`)));
  assert.throws(()=>invitePref(null,null),/permission denied|Authentication required/);
  pref(c,true,'apostuca-email-v1');assert.equal(invitePref(c,null).invites_enabled,false);
  const before=call(a,'create',{...subject,...rules,invitee_id:c});await store.scan();
  assert.equal(db.sql(`select count(*) from apostuca_mail_private.outbox o join apostuca_private.notifications n on n.id=o.notification_id where n.proposal_id='${before.proposal_id}'`),'0');
  assert.throws(()=>invitePref(c,true,'old'),/Confirme/);assert.equal(invitePref(c,null).invites_enabled,false);
  assert.equal(invitePref(c,true).invites_enabled,true);const stamp=db.sql(`select invite_consented_at from apostuca_mail_private.preferences where user_id='${c}'`);invitePref(c,true);assert.equal(db.sql(`select invite_consented_at from apostuca_mail_private.preferences where user_id='${c}'`),stamp);
  await store.scan();assert.equal(db.sql(`select count(*) from apostuca_mail_private.outbox o join apostuca_private.notifications n on n.id=o.notification_id where n.proposal_id='${before.proposal_id}'`),'0');
  const fresh=call(b,'create',{...subject,...rules,invitee_id:c});
  await Promise.all([db.asyncSQL(scanSQL),db.asyncSQL(scanSQL)]);
  assert.equal(db.sql(`select count(*) from apostuca_mail_private.outbox o join apostuca_private.notifications n on n.id=o.notification_id where n.proposal_id='${fresh.proposal_id}' and n.kind='invite' and n.recipient_id='${c}'`),'1');
  assert.equal(db.sql(`select count(*) from apostuca_mail_private.rules_acceptances where proposal_id='${fresh.proposal_id}' and user_id='${c}'`),'0');
  const guarded={...store,freeze:async(...args)=>{const ok=await store.freeze(...args);pref(c,false);return ok;}};
  assert.equal((await simulateOne({store:guarded,from:'Copa Junge <noreply@copajunge.games>'})).state,'lease_lost');
  pref(c,true,'apostuca-email-v1');assert.equal(invitePref(c,null).invites_enabled,false);
 });

});
