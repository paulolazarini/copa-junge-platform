import {randomUUID} from 'node:crypto';
import {GATE,prepareAttempt,settleAttempt,runEmailDelivery} from './delivery.mjs';
export {runEmailDelivery};
// All real delivery remains gated. Local simulation accepts structured outcome values only.
export async function runWorker(options){
 if(!GATE.enabled)return runEmailDelivery();
 return processOne({...options,deliver:plan=>options.transport.send(plan)});
}
export async function simulateOne({store,from,outcome={type:'http',status:200,emailId:'synthetic-provider-id'},now}){
 if(store?.simulation!==true)throw Error('synthetic_store_required');
 return processOne({store,from,now,deliver:async()=>outcome,simulated:true});
}
async function processOne({store,from,now,deliver,simulated=false}){
 await store.retire();await store.reconcile();await store.scan();const token=randomUUID(),lease=await store.claim(token);
 if(!lease)return {state:'idle',sent:0};const id=lease.notification_id;
 let context=await store.context(id,token);
 if(!context){await store.finish(id,token,{state:'suppressed',reason:'context_unavailable'});return {state:'suppressed',sent:0};}
 context={...context,job:{...context.job,attempts:lease.attempts,firstAttemptAt:lease.first_attempt_at,frozenFingerprint:lease.frozen_fingerprint}};
 const time=ctx=>now??(ctx?.serverNow?Date.parse(ctx.serverNow):Date.now());
 const plan=prepareAttempt({...context,from,now:time(context)});
 if(plan.state!=='prepared_local_only'){await store.finish(id,token,plan);return {state:plan.state,reason:plan.reason,sent:0};}
 if(!lease.frozen_payload&&!await store.freeze(id,token,plan.body,plan.fingerprint))return {state:'lease_lost',sent:0};
 // Re-read after freeze, so opt-out/account change while preparing cannot cross the delivery boundary.
 const current=await store.context(id,token);if(!current)return {state:'lease_lost',sent:0};
 const checked=prepareAttempt({...current,job:{...current.job,attempts:lease.attempts,firstAttemptAt:lease.first_attempt_at,frozenFingerprint:plan.fingerprint},from,now:time(current)});
 if(checked.state!=='prepared_local_only'){await store.finish(id,token,checked);return {state:checked.state,reason:checked.reason,sent:0};}
 const beforeDelivery=Date.now();let outcome;try{outcome=await deliver(plan)}catch{outcome={type:'network_unknown'}}
 const result=settleAttempt(context.job,outcome,time(current)+(now===undefined?Date.now()-beforeDelivery:0));const saved=await store.finish(id,token,result);await store.reconcile();
 return {state:saved?result.state:'lease_lost',reason:result.reason,sent:simulated?0:1,simulated};
}
