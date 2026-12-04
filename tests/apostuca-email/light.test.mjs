import test from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
import {verifyResendWebhook,createWebhookHandler} from '../../server/apostuca-email/webhook.mjs';
import {createResendTransport} from '../../server/apostuca-email/resend.mjs';
import {runWorker} from '../../server/apostuca-email/worker.mjs';
import {createApostucaEmailClient} from '../../services/apostuca-email.js';
import {mountEmailPreferences} from '../../modules/apostuca-email-preferences.mjs';
const secret='whsec_' + Buffer.from('synthetic-local-only-not-a-secret').toString('base64');const now=Date.now(),stamp=String(Math.floor(now/1000));
const body=JSON.stringify({type:'email.bounced',data:{email_id:'synthetic-id',to:['ignored@evil.invalid']}});
const headers=(payload=body,timestamp=stamp)=>({'svix-id':'msg_synthetic','svix-timestamp':timestamp,'svix-signature':'v1,'+createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(`msg_synthetic.${timestamp}.${payload}`).digest('base64')});
test('webhook validates raw bytes/time/signature, ignores supplied identities and supports the official Svix vector',()=>{
 assert.deepEqual(verifyResendWebhook({body,headers:headers(),secret,now}),{id:'msg_synthetic',kind:'email.bounced',providerId:'synthetic-id'});
 assert.throws(()=>verifyResendWebhook({body:body+' ',headers:headers(),secret,now}));assert.throws(()=>verifyResendWebhook({body,headers:headers(),secret,now:now+301000}));assert.throws(()=>verifyResendWebhook({body,headers:headers(body,String(Number(stamp)+400)),secret,now}));assert.throws(()=>verifyResendWebhook({body,headers:{...headers(),'svix-signature':'v2,invalid'},secret,now}));
 assert.equal(verifyResendWebhook({secret:['whsec', 'plJ3nmyCDGBKInavdOK15jsl'].join('_'),body:'{"event_type":"ping","data":{"success":true}}',headers:{'svix-id':'msg_loFOjxBNrRLzqYUf','svix-timestamp':'1731705121','svix-signature':'v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0='},now:1731705121000}).ignored,true);
});
test('callback rejects unsigned input before persistence and distinguishes storage outage for retry',async()=>{
 let writes=0;const handler=createWebhookHandler({secret,store:{webhook:async()=>{writes++}}});
 assert.equal((await handler(new Request('http://localhost/callback',{method:'POST',body}))).status,400);assert.equal(writes,0);
 assert.equal((await handler(new Request('http://localhost/callback',{method:'POST',body,headers:headers()}))).status,204);assert.equal(writes,1);
 const failing=createWebhookHandler({secret,store:{webhook:async()=>{throw Error('secret response')}}});assert.equal((await failing(new Request('http://localhost/callback',{method:'POST',body,headers:headers()}))).status,503);
 assert.equal((await handler(new Request('http://localhost/callback',{method:'POST',body:'a'.repeat(65537)}))).status,413);
});
test('real worker and transport cannot access credentials, storage or network while gate is closed',async()=>{
 let calls=0;const transport=createResendTransport({getApiKey:()=>{calls++;return 'not-a-key'},request:()=>{calls++}});await assert.rejects(()=>transport.send({}),/disabled/);assert.equal((await runWorker({store:{claim(){calls++}},transport})).state,'disabled');assert.equal(calls,0);
});
test('preference client restricts local gateway, owns session and cannot forge target or leak to replacement account',async()=>{
 let session={access_token:'synthetic-a',user:{id:'a'}},calls=[];const config={url:'http://127.0.0.1:4998',publishableKey:'synthetic-public'};
 const client=createApostucaEmailClient(config,{origin:'http://127.0.0.1:4997',session:()=>session,fetch:async(url,init)=>{calls.push(JSON.parse(init.body));return Response.json({enabled:true,verified:true,sending_enabled:false})}});
 await client.set(true);assert.deepEqual(calls,[{p_enabled:true,p_version:'apostuca-email-v1',p_invite_version:'apostuca-email-invites-v1',p_rules_version:'fictional-points-v1'}]);assert.throws(()=>client.set({userId:'b'}));session=null;await assert.rejects(()=>client.get());assert.equal(calls.length,1);
 assert.throws(()=>createApostucaEmailClient({url:'https://remote.invalid',publishableKey:'public',allowRemote:true},{origin:'http://127.0.0.1'}));
});
function element(){return {listeners:new Map(),disabled:false,checked:false,textContent:'',addEventListener(k,v){this.listeners.set(k,v)},removeEventListener(k){this.listeners.delete(k)}}}
test('UI default off, explicit save, owner replacement discards stale responses and logout clears state',async()=>{
 const previous=globalThis.window;globalThis.window={addEventListener(){},removeEventListener(){}};
 try{const form=element(),box=element(),button=element(),status=element(),root={querySelector:s=>s==='form'?form:s.includes('name=')?box:s==='button'?button:status};let actor='a',writes=[];let resolve;let current={get:()=>new Promise(r=>resolve=r),set:async v=>{writes.push(v);return {enabled:v}}};
 const ui=mountEmailPreferences({root,identity:()=>actor,getClient:async()=>current});await new Promise(r=>setImmediate(r));assert.equal(box.checked,false);assert.equal(box.disabled,true);
 const oldResolve=resolve;actor='b';current={get:async()=>({enabled:false,verified:true}),set:async v=>{writes.push(v);return {enabled:v}}};await ui.refresh();oldResolve({enabled:true,verified:true});await new Promise(r=>setImmediate(r));assert.equal(box.checked,false);box.checked=true;await form.listeners.get('submit')({preventDefault(){}});assert.deepEqual(writes,[true]);assert.equal(box.checked,true);assert.ok(status.textContent.includes('desativado'));actor=null;await ui.refresh();assert.equal(box.checked,false);assert.equal(button.disabled,true);ui.destroy();
 }finally{globalThis.window=previous;}
});

test('an unverified account can still opt out of an existing email preference',async()=>{
 const previous=globalThis.window;globalThis.window={addEventListener(){},removeEventListener(){}};
 try{const form=element(),box=element(),button=element(),status=element(),root={querySelector:s=>s==='form'?form:s.includes('name=')?box:s==='button'?button:status};let saved;const ui=mountEmailPreferences({root,identity:()=>'a',getClient:async()=>({get:async()=>({enabled:true,verified:false}),set:async value=>{saved=value;return {enabled:false,verified:false}}})});await new Promise(r=>setImmediate(r));assert.equal(box.checked,true);assert.equal(box.disabled,false);box.checked=false;await form.listeners.get('submit')({preventDefault(){}});assert.equal(saved,false);assert.equal(box.checked,false);assert.equal(box.disabled,true);ui.destroy();}finally{globalThis.window=previous;}
});
test('adapter normalizes PostgreSQL Date objects and resolves only canonical recipients',async()=>{
 const {createEmailStore}=await import('../../server/apostuca-email/adapter.mjs');
 const date=new Date();const row={id:'notice',recipient_id:'owner',proposal_id:'proposal',kind:'offer',created_at:date,acknowledged_at:date,actor_acknowledged_at:date,rules_effective_at:date,activated_at:date,proposal_created_at:date,email:'synthetic@example.invalid',email_confirmed_at:date,is_anonymous:false,deleted_at:null,enabled:true,suppressed:false,consent_version:'apostuca-email-v1',consented_at:date};
 let calls=[];const store=createEmailStore(async(sql,args)=>{calls.push({sql,args});return {rows:[row]}});const context=await store.context('notice','token');assert.equal(context.account.id,'owner');assert.equal(context.account.deleted,false);assert.equal(context.job.createdAt,date.toISOString());assert.equal(context.preference.consentedAt,date.toISOString());assert.deepEqual(calls[0].args,['notice','token']);
});
