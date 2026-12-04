import test from 'node:test';import assert from 'node:assert/strict';
import {GATE,runEmailDelivery,prepareAttempt,settleAttempt,renderMessage,MAX_ATTEMPTS,RETRY_WINDOW_MS} from '../../server/apostuca-email/delivery.mjs';
const now=Date.parse('2026-10-19T22:00:00Z');
const userId='10000000-0000-4000-8000-000000000001';
const base=()=>({job:{notificationId:'20000000-0000-4000-8000-000000000001',recipientId:userId,proposalId:'30000000-0000-4000-8000-000000000001',kind:'offer',actorRulesAcknowledgedAt:new Date(now-120000).toISOString(),activatedAt:new Date(now-180000).toISOString(),rulesVersion:'fictional-points-v1',rulesEffectiveAt:new Date(now-180000).toISOString(),proposalCreatedAt:new Date(now-120000).toISOString(),rulesAcknowledgedAt:new Date(now-120000).toISOString(),createdAt:new Date(now-60000).toISOString(),firstAttemptAt:new Date(now).toISOString(),attempts:1},account:{id:userId,email:'synthetic@example.invalid',emailConfirmedAt:new Date(now-120000).toISOString(),anonymous:false,deleted:false},preference:{userId,enabled:true,suppressed:false,version:'apostuca-email-v1',consentedAt:new Date(now-120000).toISOString()},from:'avisos@copajunge.games',now});
test('hard gate cannot be enabled by environment, caller options or dependency injection; no network',async()=>{
 const previous=globalThis.fetch;let calls=0;globalThis.fetch=()=>{calls++;throw Error('network forbidden')};
 try{assert.equal(GATE.enabled,false);assert.ok(Object.isFrozen(GATE));assert.deepEqual(await runEmailDelivery({enabled:true,send(){calls++},claim(){calls++}}),{state:'disabled',reason:'local_preparation_only',claimed:0,sent:0});assert.equal(calls,0);}finally{globalThis.fetch=previous;}
});
test('only four canonical kinds; one recipient and generic branded HTML/plaintext, no private terms',()=>{
 for(const kind of ['offer','counter','accept','cancel']){const input=base();input.job.kind=kind;input.job.statement='<script>private</script>';input.job.email='other@example.invalid';input.job.odds='secret';const plan=prepareAttempt(input);assert.equal(plan.state,'prepared_local_only');assert.deepEqual(plan.body.to,[input.account.email]);assert.ok(plan.body.text.includes('https://www.copajunge.games/apostuca?season=COPA_JUNGE_7&proposal='));assert.ok(plan.body.html.includes('lang="pt-BR"'));assert.ok(plan.body.html.includes('&amp;proposal='));assert.ok(!JSON.stringify(plan.body).includes('secret'));assert.ok(!JSON.stringify(plan.body).includes('other@example.invalid'));assert.ok(!JSON.stringify(plan.body).includes('<script>'));assert.ok(!JSON.stringify(plan.body).includes(userId));}
 for(const kind of ['create','settle','reject','withdraw','<script>','__proto__'])assert.throws(()=>renderMessage({kind,proposalId:base().job.proposalId}));
 assert.throws(()=>renderMessage({kind:'offer',proposalId:'javascript:alert(1)'}));
});
test('recipient must be exact canonical participant with verified current email, never payload address',()=>{
 for(const patch of [{id:'outsider'},{anonymous:true},{anonymous:undefined},{deleted:true},{emailConfirmedAt:null},{email:'x@example.invalid\r\nBcc:y@example.invalid'},{email:'a@example.invalid,b@example.invalid'}]){const input=base();Object.assign(input.account,patch);assert.equal(prepareAttempt(input).state,'suppressed');}
 for(const from of ['attacker@example.invalid','Name <x@copajunge.games.evil.invalid>','x@copajunge.games.attacker.invalid','x@copajunge.games\r\nBcc:x@y.z'])assert.equal(prepareAttempt({...base(),from}).state,'suppressed');
});
test('fresh explicit consent and suppression rechecked on every retry; late opt-in cannot replay history',()=>{
 for(const patch of [{enabled:false},{suppressed:true},{suppressed:undefined},{userId:'other'},{version:'old'},{consentedAt:new Date(now).toISOString()}]){const input=base();Object.assign(input.preference,patch);assert.equal(prepareAttempt(input).state,'suppressed');}
});
test('stable per-notification idempotency key and immutable body protect retries/account changes',()=>{
 const input=base(),first=prepareAttempt(input);input.job.attempts=2;input.job.frozenFingerprint=first.fingerprint;const retry=prepareAttempt(input);assert.equal(retry.idempotencyKey,first.idempotencyKey);assert.deepEqual(retry.body,first.body);assert.equal(retry.fingerprint,first.fingerprint);
 input.account.email='replacement@example.invalid';assert.equal(prepareAttempt(input).reason,'immutable_payload_changed');
 input.account.id='another';assert.equal(prepareAttempt(input).reason,'unverified_recipient');
});
test('retry statuses are bounded and logs contain stable codes only',()=>{
 const job=base().job;
 for(const result of [{type:'network_unknown',message:'secret'},{type:'http',status:500},{type:'http',status:429},{type:'http',status:408},{type:'http',status:409,code:'concurrent_idempotent_requests'}]){const outcome=settleAttempt(job,result,now);assert.equal(outcome.state,'retry');assert.equal(Date.parse(outcome.nextAttemptAt)-now,60000);assert.ok(!JSON.stringify(outcome).includes('secret'));}
 for(const status of [400,401,403,404,422])assert.equal(settleAttempt(job,{type:'http',status},now).state,'dead');
 assert.equal(settleAttempt(job,{type:'http',status:409,code:'invalid_idempotent_request'},now).state,'dead');
 assert.equal(settleAttempt(job,{type:'http',status:200,emailId:'accepted-id'},now).state,'accepted');
 assert.equal(settleAttempt(job,{type:'http',status:200},now).state,'uncertain');
 assert.equal(settleAttempt({...job,attempts:MAX_ATTEMPTS},{type:'network_unknown'},now).state,'uncertain');
 assert.equal(settleAttempt({...job,attempts:MAX_ATTEMPTS},{type:'http',status:429},now).state,'dead');
});
test('retry window stays below provider 24h; expired uncertain jobs never get a new key',()=>{
 assert.ok(RETRY_WINDOW_MS<24*3600000);const input=base();input.job.firstAttemptAt=new Date(now-RETRY_WINDOW_MS).toISOString();assert.equal(prepareAttempt(input).reason,'expired_attempt');assert.equal(settleAttempt(input.job,{type:'network_unknown'},now).state,'uncertain');
});
test('actor acknowledgement and activation cutover cannot be inferred from copy/time alone',()=>{
 for(const patch of [{actorRulesAcknowledgedAt:undefined},{actorRulesAcknowledgedAt:new Date(now).toISOString()},{rulesVersion:'old'},{proposalCreatedAt:new Date(now-240000).toISOString()},{activatedAt:new Date(now).toISOString()}]){const input=base();Object.assign(input.job,patch);assert.equal(prepareAttempt(input).state,'suppressed');}
 const job=base().job;assert.equal(Date.parse(settleAttempt(job,{type:'http',status:429,retryAfterMs:120000},now).nextAttemptAt)-now,120000);
});
