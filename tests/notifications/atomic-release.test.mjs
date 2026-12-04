import test from 'node:test';import assert from 'node:assert/strict';
import {preparePortalNotificationsSQL} from '../../scripts/prepare-portal-notifications-release.mjs';
import {startDatabase,seed,userIds,commandSQL,jsonResult} from '../apostuca/db-harness.mjs';import {installSources} from './source-fixture.mjs';
const sql=preparePortalNotificationsSQL();
test('atomic SQL bundle preserves existing Apostuca records and does not backfill',t=>{
 const db=startDatabase();t.after(()=>db.cleanup());seed(db);installSources(db);const[a,b]=userIds;
 const p=jsonResult(db.sql(commandSQL(a,'create',{contract_version:'pastries-open-odds-v4',kind:'free',statement:'Proposta sintética anterior à migração',criterion:'Critério apenas de teste sintético.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'2',multiplier_side:'creator'})));
 db.sql(commandSQL(b,'offer',{proposal_id:p.proposal_id,base:'2'}));
 const fingerprint=()=>db.sql(`select md5(jsonb_build_object('proposals',(select jsonb_agg(p order by id) from apostuca_private.proposals p),'terms',(select jsonb_agg(t order by id) from apostuca_private.terms t),'events',(select jsonb_agg(e order by id) from apostuca_private.events e),'requests',(select jsonb_agg(r order by actor_id,request_key) from apostuca_private.requests r))::text)`);
 const before=fingerprint();assert.equal((sql.match(/^begin;$/gm)||[]).length,1);assert.equal((sql.match(/^commit;$/gm)||[]).length,1);db.sql(sql);assert.equal(fingerprint(),before);
 assert.equal(db.sql('select count(*) from apostuca_private.notifications'),'0');assert.equal(db.sql('select count(*) from portal_private.notification_events'),'0');
 assert.throws(()=>db.sql(sql),/already exists/);assert.equal(fingerprint(),before);
});
test('missing public source rolls back private migration too, leaving no partial installation',t=>{
 const db=startDatabase();t.after(()=>db.cleanup());assert.throws(()=>db.sql(sql),/Install Apostuca notifications/);
 assert.equal(db.sql("select to_regclass('apostuca_private.notifications') is null"),'t');assert.equal(db.sql("select to_regprocedure('public.apostuca_notifications(timestamptz,uuid)') is null"),'t');
});
