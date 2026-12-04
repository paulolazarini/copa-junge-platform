import test from 'node:test';import assert from 'node:assert/strict';
import {validatePublicLineup,renderPublicPitch} from '../modules/fantasy-ranking-pitch.mjs';
import {initializeUserRanking,renderUserRanking} from '../modules/fantasy-user-ranking.mjs';
import {createFantasyLineupClient} from '../services/fantasy-public.js';
const input={roundNumber:1,username:'public_name'};
const response=(overrides={})=>({schema_version:1,season:'CJ7',round_number:1,server_now:new Date().toISOString(),expires_at:new Date(Date.now()+29000).toISOString(),username:'public_name',status:'available',players:['imb4','jungee-','MedzR','LEON1D4S','mwtheus'].map((nickname,i)=>({nickname,real_team:'imb4',is_captain:i===0})),...overrides});
const row={username:'public_name',official_position:1,official_points:0,official_patrimony:90,partial_position:1,round_points:4.1,partial_points:4.1,estimated_patrimony:91.5,estimated_variation:1.5};
const ranking={schema_version:1,season:'CJ7',server_now:new Date().toISOString(),round_number:1,partial:null,rows:[row]};
test('public lineup validates identity, round, expiry, exact five athletes and one captain without extra private fields',()=>{
 assert.equal(validatePublicLineup(response(),input).players.length,5);
 for(const change of [{round_number:2},{username:'other'},{season:'SEASON_2'},{server_now:'2020-01-01',expires_at:'2020-01-01'},{expires_at:new Date(Date.now()+60000).toISOString()},{email:'private'},{players:null},{players:response().players.slice(1)},{players:response().players.map(p=>({...p,is_captain:false}))},{players:response().players.map(p=>({...p,user_id:'private'}))}])assert.throws(()=>validatePublicLineup(response(change),input));
 assert.equal(validatePublicLineup(response({status:'unavailable',players:null}),input).players,null);
 assert.throws(()=>validatePublicLineup(response({status:'unavailable'}),input));
});
test('frozen pitch reuses field artwork, labels the captain and never adds editing, monetary values or unescaped content',()=>{
 const r=response();r.players[0].nickname='<img onerror=1>';const html=renderPublicPitch(validatePublicLineup(r,input));
 assert.match(html,/fantasy-soccer-pitch/);assert.equal((html.match(/class="fantasy-pitch-node/g)||[]).length,5);assert.equal((html.match(/Capitão · 2×/g)||[]).length,1);assert.match(html,/&lt;img onerror=1&gt;/);
 assert.ok(!/<button|data-action|pastuca|price|player_key|snapshot_id|user_id|email/.test(html));assert.ok(!renderPublicPitch(null).includes('fantasy-pitch-node'));
 const initial=renderUserRanking(ranking);assert.match(initial,/cj-disclosure cj-control-icon-only fantasy-ranking-pitch-toggle/);assert.match(initial,/aria-expanded="false"/);assert.match(initial,/fantasy-ranking-pitch-panel" hidden/);assert.ok(!initial.includes('jungee-'));assert.match(initial,/fantasy-ranking-pitch-cell"><button[^>]*data-ranking-pitch=/);assert.match(initial,/colspan="5"/);
});
test('lineup transport is credential-free GET only and never reads a private session',async()=>{
 let call;const client=createFantasyLineupClient({url:'https://fixture.invalid',publishableKey:'public-fixture'},async(url,options)=>{call={url,options};return{ok:true,json:async()=>response()};});
 await client(input);assert.match(call.url,/fantasy_public_lineup\?p_round=1&p_username=public_name$/);assert.equal(call.options.method,'GET');assert.equal(call.options.cache,'no-store');assert.equal(call.options.credentials,'omit');assert.equal(call.options.headers.Authorization,'Bearer public-fixture');
 await assert.rejects(()=>client({...input,roundNumber:8}));
});
test('expanded picks expire, and collapse, refresh, mode, area and visibility discard stale in-flight responses',async()=>{
 const saved=Object.fromEntries(['addEventListener','location','setInterval','clearInterval','setTimeout','clearTimeout'].map(k=>[k,globalThis[k]]));
 const events={},timers=new Map();let nextTimer=0;
 globalThis.addEventListener=(name,fn)=>events[name]=fn;globalThis.location={href:'http://127.0.0.1/fantasy?area=ranking'};
 globalThis.setInterval=()=>0;globalThis.clearInterval=()=>{};globalThis.setTimeout=fn=>{timers.set(++nextTimer,fn);return nextTimer;};globalThis.clearTimeout=id=>timers.delete(id);
 const doc={hidden:false,activeElement:null,addEventListener:(n,f)=>events[n]=f},els={};
 for(const id of ['fantasy-leaderboard','ranking-mode','ranking-sort-reset','fantasy-ranking-refresh','fantasy-ranking-status','ranking-sort-status'])els[id]={ownerDocument:doc,value:'official',innerHTML:'',contains:()=>false,querySelectorAll:()=>[],querySelector:()=>({disabled:false}),events:{},addEventListener(n,f){this.events[n]=f;},focus(){}};
 doc.getElementById=id=>els[id];let resolve,resolveScores;let calls=0,scoreCalls=0;
 const loadLineup=()=>{calls++;return new Promise(r=>resolve=r);};
 const flush=()=>new Promise(r=>setImmediate(r));
 const click=()=>els['fantasy-leaderboard'].events.click({target:{closest:s=>s.includes('data-ranking-pitch')?{dataset:{rankingPitch:input.username}}:null}});
 const closed=()=>assert.ok(!els['fantasy-leaderboard'].innerHTML.includes('jungee-'));
 try{
  const api=initializeUserRanking(doc,async()=>ranking,loadLineup,()=>{scoreCalls++;return new Promise(r=>resolveScores=r);});await flush();assert.equal(calls,0);closed();
  click();assert.match(els['fantasy-leaderboard'].innerHTML,/Consultando escalação/);click();resolve(response());await flush();closed();
  click();resolve(response());await flush();assert.match(els['fantasy-leaderboard'].innerHTML,/jungee-/);assert.equal(timers.size,1);[...timers.values()][0]();closed();
  resolveScores({round:1,rows:[]});await flush();closed();
  click();resolve(response());await flush();assert.equal(scoreCalls,2);click();resolveScores({round:1,rows:[]});await flush();closed();
  click();resolve(response({status:'unavailable',players:null}));await flush();assert.equal(scoreCalls,2);click();
  for(const invalidate of [()=>api.refresh(),()=>els['ranking-mode'].events.change(),()=>events['cj7:fantasy-area']({detail:{area:'jogadores'}}),()=>{doc.hidden=true;events.visibilitychange();}]){
    doc.hidden=false;events['cj7:fantasy-area']({detail:{area:'ranking'}});await flush();click();await invalidate();resolve(response());await flush();closed();
  }
 }finally{for(const [k,v]of Object.entries(saved)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
