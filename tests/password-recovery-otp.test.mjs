import test from 'node:test';
import assert from 'node:assert/strict';
import {createPasswordRecoveryClient, normalizeRecoveryEmail, RECOVERY_RESEND_SECONDS} from '../services/password-recovery.mjs';
const config={url:'http://127.0.0.1:54321',publishableKey:'sb_publishable_fixture'};
const user={id:'fixture-user',email:'fixture@example.invalid',user_metadata:{username:'Fixture'}};
const now=1792470000000;
const session={access_token:'fixture-access',refresh_token:'fixture-refresh',expires_in:3600,token_type:'bearer',user};
const response=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json',...headers}});

test('request keeps official redirect, generic result and no login/signup operation',async()=>{
 const calls=[];
 const client=createPasswordRecoveryClient(config,{fetch:async(url,init)=>{calls.push({url,init});return response({});}});
 assert.equal(await client.send(' fixture@example.invalid ','https://site.invalid'),undefined);
 assert.equal(calls.length,1);assert.equal(calls[0].url,'http://127.0.0.1:54321/auth/v1/recover?redirect_to=https%3A%2F%2Fsite.invalid%2Fconta%3Frecovery%3D1');
 assert.deepEqual(JSON.parse(calls[0].init.body),{email:user.email});assert.equal(calls[0].init.headers.Authorization,undefined);assert.equal(RECOVERY_RESEND_SECONDS,60);
});
test('verify is a server recovery POST followed by authenticated user/identity check',async()=>{
 const calls=[];const client=createPasswordRecoveryClient(config,{now:()=>now,fetch:async(url,init)=>{calls.push({url,init});return response(url.endsWith('/verify')?session:user);}});
 const verified=await client.verify(' fixture@example.invalid ','123 456',{type:'email'});
 assert.deepEqual(JSON.parse(calls[0].init.body),{email:user.email,token:'123456',type:'recovery'});
 assert.equal(calls[0].url,'http://127.0.0.1:54321/auth/v1/verify');assert.equal(calls[0].init.method,'POST');assert.equal(calls[0].init.headers.Authorization,undefined);
 assert.equal(calls[1].init.headers.Authorization,'Bearer fixture-access');assert.equal(calls[1].init.method,'GET');
 assert.equal(verified.recovery_pending,true);assert.equal(verified.expires_at,now+3600000);assert.equal(verified.user.user_metadata.username,'Fixture');
 assert.equal(JSON.stringify(verified).includes('123456'),false);
});
test('invalid email/code formats never reach the network; numeric paste is accepted',async()=>{
 const client=createPasswordRecoveryClient(config,{fetch:()=>assert.fail('unexpected network')});
 for(const email of ['', 'missing-at', 'x@y', 'x@ y.invalid'])assert.throws(()=>normalizeRecoveryEmail(email),/email/);
 for(const code of ['','12345','12345678901','123x56','<script>'])await assert.rejects(client.verify(user.email,code),/otp-format/);
});
test('wrong, expired and used OTP responses rejected by server never yield session',async()=>{
 for(const code of ['otp_expired','otp_disabled','validation_failed']){
  let count=0;
  const client=createPasswordRecoveryClient(config,{fetch:async(_url,init)=>{count++;assert.equal(JSON.parse(init.body).type,'recovery');return response({error_code:code,msg:'private provider message'},403);}});
  await assert.rejects(client.verify(user.email,'123456'),error=>error.message==='otp'&&!error.message.includes('private'));
  assert.equal(count,1);
 }
});
test('server session must have live tokens and match independently fetched identity and submitted email',async()=>{
 for(const data of [{}, {...session,access_token:null},{...session,refresh_token:null},{...session,user:null},{...session,token_type:'other'},{...session,expires_in:0},{...session,expires_at:now/1000-1}]){
  const client=createPasswordRecoveryClient(config,{now:()=>now,fetch:async()=>response(data)});await assert.rejects(client.verify(user.email,'123456'),/session/);
 }
 for(const fetched of [{...user,id:'another'},{...user,email:'another@example.invalid'},{...user,is_anonymous:true}]){
  const client=createPasswordRecoveryClient(config,{now:()=>now,fetch:async url=>response(url.endsWith('/verify')?session:fetched)});await assert.rejects(client.verify(user.email,'123456'),/identity/);
 }
});
test('rate-limit honors Retry-After, transport errors stay sanitized, no automatic retry',async()=>{
 for(const action of ['send','verify']){
  let count=0;
  const client=createPasswordRecoveryClient(config,{fetch:async()=>{count++;return response({},429,{'Retry-After':'120'});}});
  await assert.rejects(action==='send'?client.send(user.email,'https://site.invalid'):client.verify(user.email,'123456'),error=>error.message==='rate'&&error.retryAfter===120);assert.equal(count,1);
 }
 const offline=createPasswordRecoveryClient(config,{fetch:async()=>{throw Error('private token fixture');}});
 await assert.rejects(offline.verify(user.email,'123456'),error=>error.message==='network');
 const captcha=createPasswordRecoveryClient(config,{fetch:async()=>response({error_code:'captcha_failed'},400)});await assert.rejects(captcha.verify(user.email,'123456'),/captcha/);
});
test('user-check failure or expiry during validation cannot open recovery',async()=>{
 let at=now;
 const expired=createPasswordRecoveryClient(config,{now:()=>at,fetch:async url=>{if(url.endsWith('/verify'))return response(session);at=now+3600001;return response(user);}});
 await assert.rejects(expired.verify(user.email,'123456'),/session/);
 const rejected=createPasswordRecoveryClient(config,{now:()=>now,fetch:async url=>url.endsWith('/verify')?response(session):response({},401)});
 await assert.rejects(rejected.verify(user.email,'123456'),/request/);
});

// Native provider semantics: this client does not assert cryptographic email-purpose separation.
test('provider-accepted email OTP still requires valid server session and matching identity',async()=>{
 const client=createPasswordRecoveryClient(config,{now:()=>now,fetch:async url=>response(url.endsWith('/verify')?session:user)});
 const result=await client.verify(user.email,'222222');
 assert.equal(result.recovery_pending,true,'This marker records the verified UI flow; the password endpoint remains authoritative');
});
