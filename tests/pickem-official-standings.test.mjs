import test from 'node:test';
import assert from 'node:assert/strict';
import {CJ7_TEAMS} from '../modules/pickem-core.mjs';
import {validateOfficialGroupStandings,resolveOfficialGroupStandings} from '../modules/pickem-official-standings.mjs';
import {createPickemClient} from '../services/pickem.js';
const ids=CJ7_TEAMS.map(t=>t.id);
const local={url:'http://127.0.0.1:54321',publishableKey:'synthetic-public'};
const options={origin:'http://localhost:3000',session:()=>({access_token:'test-token'})};
test('official classification requires all six distinct canonical IDs and matching four seeds',()=>{
 assert.equal(validateOfficialGroupStandings(ids),true);
 for(const value of [null,[],ids.slice(0,4),[...ids.slice(0,5),ids[0]],[...ids.slice(0,5),'unknown']])assert.equal(validateOfficialGroupStandings(value),false);
 assert.deepEqual(resolveOfficialGroupStandings({group_standings:ids,playoff_seeds:ids.slice(0,4)}),ids);
 assert.equal(resolveOfficialGroupStandings({playoff_seeds:ids.slice(0,4)}),null);
 assert.equal(resolveOfficialGroupStandings({group_standings:ids,playoff_seeds:ids.slice(1,5)}),null);
});
test('settings reports capability and only missing-column error permits legacy fallback',async()=>{
 const calls=[];let count=0;
 const client=createPickemClient(local,{...options,fetch:async(url)=>{calls.push(url);count++;return new Response(JSON.stringify(count===1?{code:'42703',message:'missing column'}:[{id:true,playoff_seeds:ids.slice(0,4)}]),{status:count===1?400:200});}});
 assert.deepEqual(await client.loadSettings(),{id:true,playoff_seeds:ids.slice(0,4),group_standings:null,group_standings_supported:false});
 assert.equal(calls.length,2);assert.ok(calls[0].includes(',group_standings'));
 const forbidden=createPickemClient(local,{...options,fetch:async()=>new Response(JSON.stringify({code:'42501'}),{status:403})});
 await assert.rejects(forbidden.loadSettings(),e=>e.code==='42501');
});
test('new settings and publisher preserve all six positions, never silently downgrade',async()=>{
 const calls=[];const client=createPickemClient(local,{...options,fetch:async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify(url.includes('/rpc/')?{group_standings:ids}:[{group_standings:ids}]),{status:200});}});
 assert.equal((await client.loadSettings()).group_standings_supported,true);
 const published=await client.setGroupStandings(ids);
 assert.deepEqual(published,{group_standings:ids,group_standings_supported:true});
 assert.deepEqual(JSON.parse(calls[1].init.body),{p_standings:ids});
 await assert.rejects(client.setGroupStandings(ids.slice(0,4)),/seis times/);assert.equal(calls.length,2);
 const loggedOut=createPickemClient(local,{...options,session:()=>null,fetch:()=>{throw Error('must not request');}});
 await assert.rejects(loggedOut.setGroupStandings(ids),/Entre/);
});
