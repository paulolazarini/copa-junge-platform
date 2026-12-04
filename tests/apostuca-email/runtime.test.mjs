import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {authorizedWorker,createWorkerHttpHandler,createWebhookHttpHandler} from '../../server/apostuca-email/runtime.mjs';
import {createPostgresStoreFactory} from '../../server/apostuca-email/postgres.mjs';
import {prepareAttempt,isCopaJungeSender} from '../../server/apostuca-email/delivery.mjs';

const workerKey='a'.repeat(64);
const secret='whsec_' + Buffer.from('synthetic-local-only-not-a-secret').toString('base64');
const request=(headers={},method='POST',body='{}')=>new Request('http://localhost/worker',{method,headers,...(method==='POST'?{body}:{})});
test('worker rejects anon, user JWT, missing/oversized/incorrect credentials before DB access',async()=>{
 let opened=0;const handler=createWorkerHttpHandler({getEnv:name=>name==='APOSTUCA_EMAIL_WORKER_TOKEN'?workerKey:undefined,openStore:()=>{opened++;throw Error('must not open');}});
 for(const auth of [undefined,'Bearer synthetic-anon-key','Bearer synthetic-user-jwt','Bearer '+workerKey+'x','bearer '+workerKey,'Bearer '+'x'.repeat(5000)]){
  assert.equal((await handler(request(auth?{Authorization:auth}:{}))).status,401);
 }
 assert.equal((await handler(request({},'GET'))).status,405);assert.equal(opened,0);
 assert.equal(authorizedWorker(request({Authorization:'Bearer '+workerKey}),workerKey),true);
 assert.equal(authorizedWorker(request({Authorization:'Bearer '+workerKey}),undefined),false);
});
test('authorized worker stays hard OFF before database, Resend env or HTTP, regardless of caller body',async()=>{
 const names=[];const handler=createWorkerHttpHandler({getEnv:name=>{names.push(name);if(name==='APOSTUCA_EMAIL_WORKER_TOKEN')return workerKey;throw Error('credential must not be read');},openStore:()=>{throw Error('database must not open');}});
 const response=await handler(request({Authorization:'Bearer '+workerKey},'POST','{"enabled":true,"recipient":"forged","sql":"select anything"}'));
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{state:'disabled',sent:0});assert.deepEqual(names,['APOSTUCA_EMAIL_WORKER_TOKEN']);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('worker never falls back to service_role, query/body token or short configuration',async()=>{
 const names=[];const handler=createWorkerHttpHandler({getEnv:name=>{names.push(name);return name==='SUPABASE_SERVICE_ROLE_KEY'?workerKey:undefined;},openStore:()=>{throw Error('forbidden');}});
 assert.equal((await handler(request({Authorization:'Bearer '+workerKey}))).status,401);
 assert.deepEqual(names,['APOSTUCA_EMAIL_WORKER_TOKEN']);
 assert.equal(authorizedWorker(request({Authorization:'Bearer short'}),'short'),false);
 const valid=createWorkerHttpHandler({getEnv:()=>workerKey,openStore:()=>{throw Error('forbidden');}});
 assert.equal((await valid(new Request('http://localhost/worker?token='+workerKey,{method:'POST',body:JSON.stringify({token:workerKey})}))).status,401);
});
test('rotating the dedicated token invalidates only old worker authorization',async()=>{
 let expected=workerKey;const handler=createWorkerHttpHandler({getEnv:()=>expected,openStore:()=>{throw Error('forbidden while OFF');}});
 assert.equal((await handler(request({Authorization:'Bearer '+workerKey}))).status,200);
 expected='c'.repeat(64);
 assert.equal((await handler(request({Authorization:'Bearer '+workerKey}))).status,401);
 assert.equal((await handler(request({Authorization:'Bearer '+expected}))).status,200);
});
function signedRequest(){
 const body=JSON.stringify({type:'email.bounced',data:{email_id:'synthetic-provider',to:['ignored@example.invalid']}}),id='msg_synthetic_runtime',timestamp=String(Math.floor(Date.now()/1000));
 const signature=createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(`${id}.${timestamp}.${body}`).digest('base64');
 return request({'svix-id':id,'svix-timestamp':timestamp,'svix-signature':'v1,'+signature},'POST',body);
}
test('runtime webhook opens database only after signature and closes after persistence/failure',async()=>{
 let opens=0,closes=0,events=[];const handler=createWebhookHttpHandler({getEnv:()=>secret,openStore:async()=>{opens++;return {store:{webhook:async event=>events.push(event)},close:async()=>{closes++;}};}});
 assert.equal((await handler(request())).status,400);assert.equal(opens,0);
 assert.equal((await handler(signedRequest())).status,204);assert.equal(opens,1);assert.equal(closes,1);
 assert.deepEqual(Object.keys(events[0]).sort(),['id','kind','providerId']);
 const failed=createWebhookHttpHandler({getEnv:()=>secret,openStore:async()=>({store:{webhook:async()=>{throw Error('private credential');}},close:async()=>{closes++;}})});
 const response=await failed(signedRequest());assert.equal(response.status,503);assert.equal(await response.text(),'');assert.equal(closes,2);
 const missing=createWebhookHttpHandler({getEnv:()=>undefined,openStore:()=>{throw Error('must not open');}});assert.equal((await missing(signedRequest())).status,503);
});
test('PostgreSQL runtime validates injection and uses parameterized driver, verified TLS, bounded connection and close',async()=>{
 const calls=[];let options;const sql={unsafe:async(statement,args)=>{calls.push({statement,args});return [];},end:async value=>{calls.push({end:value});}};
 const open=createPostgresStoreFactory({getEnv:()=> 'postgresql://synthetic@localhost/synthetic',postgres:(_url,opts)=>{options=opts;return sql;}});
 const connection=await open();await connection.store.claim('synthetic-token');await connection.store.purge();await connection.close();
 assert.deepEqual(calls[0].args,['synthetic-token']);assert.equal(options.max,1);assert.equal(options.prepare,false);assert.equal(options.ssl.rejectUnauthorized,true);assert.equal(options.connection.statement_timeout,5000);assert.deepEqual(calls.at(-1),{end:{timeout:1}});
 await assert.rejects(createPostgresStoreFactory({getEnv:()=>undefined,postgres:()=>{throw Error('must not instantiate');}}),/database_not_configured/);
});
test('pending approved sender name accepted; malformed display sender and header injection rejected',()=>{
 // Earliest validation is sender-independent; inspect a fully eligible synthetic envelope.
 const now=Date.now(),at=new Date(now-1000).toISOString(),id='10000000-0000-4000-8000-000000000001';
 const input={now,job:{notificationId:id,recipientId:id,proposalId:id,kind:'offer',createdAt:at,rulesVersion:'fictional-points-v1',rulesAcknowledgedAt:at,actorRulesAcknowledgedAt:at,rulesEffectiveAt:at,activatedAt:at,proposalCreatedAt:at,attempts:1,firstAttemptAt:at},account:{id,email:'synthetic@example.invalid',emailConfirmedAt:at,anonymous:false,deleted:false},preference:{userId:id,enabled:true,suppressed:false,version:'apostuca-email-v1',consentedAt:at}};
 const from='Copa Junge <notificacoes@copajunge.games>';assert.equal(prepareAttempt({...input,from}).body.from,from);
 assert.equal(isCopaJungeSender('Copa Junge <synthetic-auth-sender@copajunge.games>'),true);
 assert.equal(isCopaJungeSender('Copa Junge, Other <synthetic-auth-sender@copajunge.games>'),false);
 for(const bad of ['Copa Junge <notificacoes@copajunge.games.evil.invalid>','Copa Junge <notificacoes@copajunge.games>\r\nBcc: a@evil.invalid'])assert.equal(prepareAttempt({...input,from:bad}).reason,'unapproved_sender');
});
