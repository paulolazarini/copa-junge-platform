import test from 'node:test';import assert from 'node:assert/strict';
import {notificationPresentation} from '../../modules/portal-notification-model.mjs';
import {createPortalNotificationsClient} from '../../services/portal-notifications.js';
const id='10000000-0000-4000-8000-000000000001',base={id,created_at:'2026-10-19T12:00:00Z'};
test('notification links use trusted routes and source-specific keys, never arbitrary payload links',()=>{
 const a={...base,source:'apostuca',key:`apostuca:${id}`,kind:'counter',proposal_id:id,url:'https://evil.invalid'};
 assert.equal(notificationPresentation(a).href,`/apostuca?area=mine&season=COPA_JUNGE_7&proposal=${id}`);
 const f={...base,source:'portal',key:`portal:${id}`,kind:'fantasy_market_open',season:'CJ7',round_number:2,phase:'market'};
 assert.match(notificationPresentation(f).label,/rodada 2/);assert.equal(notificationPresentation(f).href,'/fantasy?season=COPA_JUNGE_7');
 const p={...f,kind:'pickem_playoffs_open',season:'COPA_JUNGE_7',phase:'playoffs'};assert.equal(notificationPresentation(p).href,'/?tab=pickem&season=COPA_JUNGE_7');
 for(const item of [{...a,proposal_id:'<script>'},{...a,key:'portal:'+id},{...f,season:'CJ6'},{...f,round_number:99},{...f,kind:'__proto__'},{...f,created_at:'bad'}])assert.equal(notificationPresentation(item),null);
});
test('global client reads only notification RPCs; guests and remote local-QA requests fail closed',async()=>{
 const config={url:'http://127.0.0.1:4518',publishableKey:'synthetic-public'},calls=[];
 const client=createPortalNotificationsClient(config,{origin:'http://127.0.0.1:4517',session:()=>({access_token:'synthetic'}),fetch:async(url,init)=>{calls.push({url,args:JSON.parse(init.body)});return new Response(JSON.stringify({items:[],unread_count:0}),{status:200});}});
 await client.notifications();await client.notifications(base.created_at,`portal:${id}`);await client.notificationRead(`portal:${id}`,true);
 assert.deepEqual(calls.map(c=>new URL(c.url).pathname),['/rest/v1/rpc/portal_notifications','/rest/v1/rpc/portal_notifications','/rest/v1/rpc/portal_notification_read']);
 assert.deepEqual(calls[1].args,{p_before:base.created_at,p_before_key:`portal:${id}`});assert.deepEqual(calls[2].args,{p_key:`portal:${id}`,p_read:true});
 const guest=createPortalNotificationsClient(config,{session:()=>null,fetch:()=>{throw Error('network must not run');}});await assert.rejects(guest.notifications(),/Entre/);
 assert.throws(()=>createPortalNotificationsClient({url:'https://example.invalid',publishableKey:'test',allowRemote:true},{origin:'http://127.0.0.1:4517'}),/local/);
});
test('401 refresh after account replacement cannot retry a read mutation with the new account',async()=>{
 const previous=globalThis.localStorage,map=new Map();globalThis.localStorage={getItem:key=>map.get(key)||null,setItem:(key,v)=>map.set(key,v),removeItem:key=>map.delete(key)};
 const key='cj7_supabase_auth_session',a={access_token:'synthetic-a',refresh_token:'a-refresh',expires_at:Date.now()+3600000,user:{id:'a'}},b={access_token:'synthetic-b',refresh_token:'b-refresh',expires_at:Date.now()+3600000,user:{id:'b'}};
 globalThis.localStorage.setItem(key,JSON.stringify(a));const calls=[];
 try{
  const client=createPortalNotificationsClient({url:'http://127.0.0.1:4518',publishableKey:'synthetic-public'},{origin:'http://127.0.0.1:4517',fetch:async(url,init)=>{calls.push({url,authorization:new Headers(init.headers).get('Authorization')});globalThis.localStorage.setItem(key,JSON.stringify(b));return new Response(JSON.stringify({code:'PGRST301'}),{status:401});}});
  await assert.rejects(client.notificationRead(`portal:${id}`,true));assert.equal(calls.length,1);assert.equal(calls[0].authorization,'Bearer synthetic-a');assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(key)),b);
 }finally{globalThis.localStorage=previous;}
});
