import test from'node:test';import assert from'node:assert/strict';import{createApostucaClient}from'../../services/apostuca.js';
test('guest can request only public single-proposal RPC without actor ID or privileged credentials',async()=>{
 const calls=[],client=createApostucaClient({url:'http://127.0.0.1:4358',publishableKey:'synthetic-public'},{origin:'http://127.0.0.1:4357',session:()=>null,fetch:async(url,init)=>{calls.push({url,headers:init.headers,body:JSON.parse(init.body)});return new Response(JSON.stringify({enabled:true,proposal:null}));}});
 assert.equal((await client.publicProposal('bad')).proposal,null);assert.deepEqual(calls[0].body,{p_id:'bad'});assert.equal(calls[0].url,'http://127.0.0.1:4358/rest/v1/rpc/apostuca_public_proposal');assert.equal(calls[0].headers.Authorization,'Bearer synthetic-public');await assert.rejects(client.command('accept',{},crypto.randomUUID()),/Entre/);await assert.rejects(client.inviteUsers('alfa'),/Entre/);assert.equal(calls.length,1);
});
