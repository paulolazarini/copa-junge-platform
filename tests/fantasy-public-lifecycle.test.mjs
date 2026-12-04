import test from 'node:test';import assert from 'node:assert/strict';
import{initializeFantasyPlayers}from'../modules/fantasy-players.mjs';import{initializeUserRanking}from'../modules/fantasy-user-ranking.mjs';import{publicFixture}from'./fantasy-public-fixture.mjs';
function fixture(t){
 const saved={location:globalThis.location,addEventListener:globalThis.addEventListener,removeEventListener:globalThis.removeEventListener,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
 const bus=new EventTarget(),timers=new Map();let timerId=0,writes=0;
 Object.assign(globalThis,{location:{href:'https://fixture.invalid/fantasy'},addEventListener:bus.addEventListener.bind(bus),removeEventListener:bus.removeEventListener.bind(bus),setInterval:fn=>{timers.set(++timerId,fn);return timerId;},clearInterval:id=>timers.delete(id)});
 t.after(()=>Object.assign(globalThis,saved));
 const doc=new EventTarget();doc.hidden=false;doc.activeElement=null;const root={isConnected:true};let current=root;
 const nodes=new Map();doc.getElementById=id=>id==='fantasy-main'?current:current?node(id):null;
 function node(id){if(nodes.has(id))return nodes.get(id);const target=new EventTarget();Object.assign(target,{value:id==='ranking-mode'?'partial':'',ownerDocument:doc,dataset:{},querySelector:()=>({disabled:false}),querySelectorAll:()=>[],contains:()=>false,setAttribute(){writes++;},focus(){}});const n=new Proxy(target,{set(o,k,v){writes++;o[k]=v;return true;},get(o,k){const v=o[k];return typeof v==='function'?v.bind(o):v;}});nodes.set(id,n);return n;}
 return{doc,bus,timers,node,replace(){root.isConnected=false;current={isConnected:true};},remove(){root.isConnected=false;current=null;},writes:()=>writes};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const rank=()=>({schema_version:1,season:'CJ7',server_now:'2026-10-20T00:00:00Z',round_number:1,partial:null,rows:[]});
for(const module of ['players','ranking'])for(const outcome of ['resolve','reject'])for(const removal of ['remove','replace']){
 test(`${module}: late ${outcome} after root ${removal} cannot write to the next page or leak pollers`,async t=>{
  const f=fixture(t),pending=deferred();
  const api=module==='players'?initializeFantasyPlayers(f.doc,()=>pending.promise,async()=>{throw Error('No partial fixture');},async()=>null):initializeUserRanking(f.doc,()=>pending.promise);
  const request=api.refresh();f[removal]();const before=f.writes();
  if(outcome==='resolve')pending.resolve(module==='players'?publicFixture():rank());else pending.reject(Error('Expected provider failure'));
  await request;assert.equal(f.writes(),before);assert.equal(f.timers.size,0);
  f.bus.dispatchEvent(Object.assign(new Event('cj7:fantasy-area'),{detail:{area:module==='players'?'jogadores':'ranking'}}));assert.equal(f.writes(),before);
 });
}
test('a live provider failure stays visible and explicit disposal stops polling',async t=>{
 const f=fixture(t);
 const players=initializeFantasyPlayers(f.doc,async()=>{throw Error('real error');},async()=>{throw Error();},async()=>null);await players.refresh();
 assert.match(f.node('fantasy-public-status').textContent,/indisponíveis/);players.dispose();assert.equal(f.timers.size,0);
});
test('BFCache pagehide retains the connected instance and pageshow refreshes it without reload',async t=>{
 const f=fixture(t);globalThis.location.href+='?area=ranking';let reads=0;
 const api=initializeUserRanking(f.doc,async()=>{reads++;return rank();});await new Promise(resolve=>setImmediate(resolve));
 const before=reads;f.bus.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:true}));assert.equal(f.timers.size,1);
 f.bus.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,before+1);api.dispose();assert.equal(f.timers.size,0);
});
