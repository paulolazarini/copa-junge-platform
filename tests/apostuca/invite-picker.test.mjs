import test from 'node:test';import assert from 'node:assert/strict';
import {inviteQuery,invitePickerHTML} from '../../modules/apostuca-invite-picker.mjs';
import {notificationPresentation} from '../../modules/portal-notification-model.mjs';
import {createApostucaClient} from '../../services/apostuca.js';
test('public username picker normalizes query and escapes selected identity without rendering unrequested metadata',()=>{
 assert.equal(inviteQuery(' @RoXu '),'RoXu');assert.equal(inviteQuery('e\u0301'),'é');
 const html=invitePickerHTML({id:'x',username:'<img onerror="x">',avatar:'javascript:alert(1)',email:'secret@example.invalid'});
 assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img onerror'));assert.ok(!html.includes('secret@example.invalid'));assert.ok(html.includes('role="combobox"'));assert.ok(html.includes('role="listbox"'));assert.ok(html.includes('somente essa conta'));assert.ok(html.includes('continuará pública'));
});
test('username lookup uses the authenticated RPC and never requests auth.users or email fields',async()=>{
 const calls=[],config={url:'http://127.0.0.1:4358',publishableKey:'synthetic-public'};
 const client=createApostucaClient(config,{origin:'http://127.0.0.1:4357',session:()=>({access_token:'synthetic-1'}),fetch:async(url,init)=>{calls.push({url,body:JSON.parse(init.body)});return new Response('{"items":[]}',{status:200});}});
 await client.inviteUsers('ro');assert.deepEqual(calls,[{url:config.url+'/rest/v1/rpc/apostuca_invite_users',body:{p_query:'ro'}}]);
 const guest=createApostucaClient(config,{origin:'http://127.0.0.1:4357',session:()=>null,fetch:()=>{throw Error('no network');}});await assert.rejects(guest.inviteUsers('ro'),/Entre/);
});
test('invite and decline notices only open the proposal, never accept it or use an arbitrary link',()=>{
 const id='10000000-0000-4000-8000-000000000001';for(const kind of ['invite','invite_declined']){
  const p=notificationPresentation({id,kind,proposal_id:id,created_at:'2026-10-19T12:00:00Z',url:'https://evil.invalid/accept'});
  assert.ok(p.label.includes('convite'));assert.equal(p.href,`/apostuca?area=mine&season=COPA_JUNGE_7&proposal=${id}`);
 }
});
