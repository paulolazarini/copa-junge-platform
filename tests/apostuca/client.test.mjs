import test from 'node:test';
import assert from 'node:assert/strict';
import {createApostucaClient} from '../../services/apostuca.js';
const config={url:'http://127.0.0.1:4318',publishableKey:'synthetic-public-local'};
test('authenticated client forwards only terms and stable idempotency key, no actor ID',async()=>{
 let call;
 const client=createApostucaClient(config,{session:()=>({access_token:'synthetic-1'}),fetch:async(url,options)=>{call={url,options};return new Response('{}');}});
 await client.command('accept',{proposal_id:'p',term_id:'t'},'request-1');
 assert.equal(call.options.headers.Authorization,'Bearer synthetic-1');
 assert.deepEqual(JSON.parse(call.options.body),{p_action:'accept',p_payload:{proposal_id:'p',term_id:'t'},p_request_key:'request-1'});
});
test('logged-out mutation is rejected before network; public listing uses public key',async()=>{
 let calls=0;const client=createApostucaClient(config,{session:()=>null,fetch:async(url,options)=>{calls++;assert.equal(options.headers.Authorization,'Bearer synthetic-public-local');return new Response('{"enabled":false}');}});
 await assert.rejects(client.command('create',{},'k'),/Entre/);assert.equal(calls,0);assert.deepEqual(await client.state(),{enabled:false});
});
test('local clients reject remote/privileged config and network errors retain uncertainty',async()=>{
 assert.throws(()=>createApostucaClient({url:'https://example.supabase.co',publishableKey:'sb_publishable_example'},{origin:'http://localhost:4317'}),/local/);
 assert.throws(()=>createApostucaClient({...config,publishableKey:'sb_secret_fake'}),/pública/);
 const client=createApostucaClient(config,{session:()=>({access_token:'synthetic-1'}),fetch:async()=>{throw new TypeError('offline')}});
 await assert.rejects(client.command('accept',{},'same-key'),/confirmar a operação/);
});

const authKey='cj7_supabase_auth_session';
const fixtureJwt=exp=>`fixture.${Buffer.from(JSON.stringify({exp})).toString('base64url')}.fixture`;
function sessionStorageFor(session){const entries=new Map([[authKey,JSON.stringify(session)]]);return{getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};}
test('expiring session refreshes against the configured local gateway before protected RPC',async()=>{
 const oldStorage=globalThis.localStorage;
 const expired=fixtureJwt(Math.floor(Date.now()/1000)-10),fresh=fixtureJwt(Math.floor(Date.now()/1000)+3600);
 globalThis.localStorage=sessionStorageFor({access_token:expired,refresh_token:'local-synthetic-refresh',expires_at:Date.now()-10000});
 const calls=[];
 try{const client=createApostucaClient(config,{fetch:async(url,init)=>{calls.push(url);if(url.includes('/auth/v1/token?grant_type=refresh_token'))return new Response(JSON.stringify({access_token:fresh,refresh_token:'next-local-refresh',expires_in:3600}));assert.equal(init.headers.Authorization,`Bearer ${fresh}`);return new Response('{}');}});
 await client.command('accept',{proposal_id:'p',term_id:'t'},'same-request');
 assert.equal(calls.length,2);assert.ok(calls.every(url=>url.startsWith(config.url)));assert.match(calls[0],/grant_type=refresh_token/);
 }finally{if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;}
});
test('401 renewal retries the same RPC and idempotency key once on the configured gateway',async()=>{
 const oldStorage=globalThis.localStorage,oldToken=fixtureJwt(Math.floor(Date.now()/1000)+3600),fresh='refreshed-local-token';
 globalThis.localStorage=sessionStorageFor({access_token:oldToken,refresh_token:'local-refresh',expires_at:Date.now()+3600000});
 const bodies=[];let refreshes=0;
 try{const client=createApostucaClient(config,{fetch:async(url,init)=>{
 if(url.includes('grant_type=refresh_token')){refreshes++;return new Response(JSON.stringify({access_token:fresh,refresh_token:'next-refresh',expires_in:3600}));}
 bodies.push(init.body);return init.headers.Authorization===`Bearer ${fresh}`?new Response('{}'):new Response('{"code":"PGRST301"}',{status:401});
 }});await client.command('accept',{proposal_id:'p',term_id:'t'},'stable-key');assert.equal(refreshes,1);assert.equal(bodies.length,2);assert.equal(bodies[0],bodies[1]);assert.equal(JSON.parse(bodies[1]).p_request_key,'stable-key');
 }finally{if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;}
});
test('revoked refresh rejects a protected RPC and clears only the expired synthetic session',async()=>{
 const oldStorage=globalThis.localStorage;globalThis.localStorage=sessionStorageFor({access_token:fixtureJwt(Math.floor(Date.now()/1000)-10),refresh_token:'revoked-local',expires_at:Date.now()-10000});
 let calls=0;try{const client=createApostucaClient(config,{fetch:async(url)=>{calls++;assert.ok(url.startsWith(config.url));return new Response('{"error_code":"refresh_token_not_found"}',{status:400});}});await assert.rejects(client.command('accept',{},'same-key'));assert.equal(globalThis.localStorage.getItem(authKey),null);assert.equal(calls,1);}finally{if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;}
});

test('meter is public CJ7; results require auth and never submit an actor ID',async()=>{
 const calls=[];let logged=false;const client=createApostucaClient(config,{session:()=>logged?{access_token:'synthetic'}:null,fetch:async(url,options)=>{calls.push({url,args:JSON.parse(options.body)});return new Response('{}');}});
 await client.meter();assert.deepEqual(calls[0].args,{p_edition:'COPA_JUNGE_7'});
 await assert.rejects(client.resultCommand('confirm',{},'key'),/Entre/);await assert.rejects(client.resultQueue(),/Entre/);assert.equal(calls.length,1);
 logged=true;await client.resultCommand('confirm',{proposal_id:'p',result_id:'r'},'stable-key');assert.deepEqual(calls[1].args,{p_action:'confirm',p_payload:{proposal_id:'p',result_id:'r'},p_request_key:'stable-key'});
});
