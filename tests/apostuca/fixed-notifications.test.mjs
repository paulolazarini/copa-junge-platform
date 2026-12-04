// Run against the notifications branch without copying/replacing its migration.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
import {startDatabase,seed,userIds,commandSQL,jsonResult,asUser} from './db-harness.mjs';
const notificationFile=process.env.APOSTUCA_NOTIFICATION_MIGRATION||new URL('../../supabase/migrate-apostuca-notifications.sql',import.meta.url);
test('fixed contracts preserve the actual transactional notification producer', {skip:!existsSync(notificationFile)&&'Supply APOSTUCA_NOTIFICATION_MIGRATION until notifications is integrated'},()=>{
 for(const notificationFirst of [true,false]){
 const db=startDatabase();try{seed(db);const fixedSQL=readFileSync(new URL('../../supabase/migrate-apostuca-fixed-quantities.sql',import.meta.url),'utf8'),notifySQL=readFileSync(notificationFile,'utf8');
 db.sql(notificationFirst?notifySQL:fixedSQL);db.sql(notificationFirst?fixedSQL:notifySQL);
 const [a,b,c]=userIds,call=(actor,action,payload,key)=>jsonResult(db.sql(commandSQL(actor,action,payload,key)));
 const subject={statement:'Alfa vence o confronto sintético de teste',criterion:'Conferir somente o resultado sintético local.',closes_at:new Date(Date.now()+3600000).toISOString()};
 const p=call(a,'create',{...subject,kind:'free',contract_version:'pastries-fixed-quantities-v5',taker_quantity:'2',creator_quantity:'6'});
 assert.equal(db.sql('select count(*) from apostuca_private.notifications'),'0');
 const counter=call(b,'counter',{...subject,proposal_id:p.proposal_id,term_id:p.term_id,taker_quantity:'4',creator_quantity:'9'});
 assert.equal(db.sql("select recipient_id||':'||kind from apostuca_private.notifications"),a+':counter');
 const key=crypto.randomUUID();call(a,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id},key);call(a,'accept',{proposal_id:p.proposal_id,term_id:counter.term_id},key);
 assert.equal(db.sql("select count(*) from apostuca_private.notifications where kind='accept' and recipient_id='"+b+"'"),'1');
 call(b,'cancel',{proposal_id:p.proposal_id,reason:'Cancelamento sintético para regressão de eventos'});
 assert.equal(db.sql("select count(*) from apostuca_private.notifications where kind='cancel' and recipient_id='"+a+"'"),'1');
 assert.equal(db.sql("select count(*) from apostuca_private.notifications where recipient_id='"+c+"'"),'0');
 const payload=jsonResult(db.sql(asUser(b,'select public.apostuca_notifications()')));assert.ok(payload.items.every(n=>Object.keys(n).sort().join(',')==='created_at,id,kind,proposal_id,read_at'));
 const q=call(a,'create',{...subject,kind:'free',contract_version:'pastries-fixed-quantities-v5',taker_quantity:'7',creator_quantity:'1'});call(b,'accept',{proposal_id:q.proposal_id,term_id:q.term_id});assert.equal(db.sql(`select count(*) from apostuca_private.notifications where proposal_id='${q.proposal_id}' and kind='accept' and recipient_id='${a}'`),'1');
 }finally{db.cleanup();}}
});
