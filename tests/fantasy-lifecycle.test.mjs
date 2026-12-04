import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../modules/fantasy.js',import.meta.url),'utf8');
const area=source.slice(source.indexOf('function setArea('),source.indexOf('\nfunction wallet('));
const load=source.slice(source.indexOf('async function loadState('),source.indexOf('\nasync function mutate('));

test('setArea makes no DOM writes or navigation events after its Fantasy root is detached',()=>{
 let writes=0;
 const context=vm.createContext({isFantasyMounted:()=>false,$:()=>{writes++;return null;}});
 vm.runInContext(area+';setArea("ranking")',context);
 assert.equal(writes,0);
});
test('mounted setArea preserves panel visibility and dispatches the selected area',()=>{
 const ids=new Map();const areas=['time','ranking'];for(const id of ['fantasy-statusbar','fantasy-refresh','fantasy-feedback','fantasy-deadline','fantasy-drawer-open',...areas.map(v=>'fantasy-'+v)])ids.set(id,{toggleAttribute(){}});
 let event;
 const context=vm.createContext({isFantasyMounted:()=>true,$:id=>ids.get(id),areas,activeArea:'time',state:null,isPublicArea:()=>true,document:{querySelectorAll:()=>[]},window:{dispatchEvent:e=>event=e},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}});
 vm.runInContext(area+';setArea("ranking",false)',context);
 assert.equal(ids.get('fantasy-time').hidden,true);assert.equal(ids.get('fantasy-ranking').hidden,false);assert.equal(event.detail.area,'ranking');
});
test('late state response after unmount is discarded before state, score or rendering changes',async()=>{
 let mounted=true,resolveResponse,renders=0;
 const previous={unchanged:true};
 const context=vm.createContext({isFantasyMounted:()=>mounted,isPublicArea:()=>false,requestVersion:0,window:{CJPortalLoading:{start(){},stop(){}}},client:{rpc:()=>new Promise(resolve=>resolveResponse=resolve)},readSession:()=>null,state:previous,render:()=>renders++});
 const pending=vm.runInContext(load+';loadState()',context);
 mounted=false;resolveResponse({team:null,server_now:new Date().toISOString()});await pending;
 assert.equal(context.state,previous);assert.equal(renders,0);
});
test('mount identity rejects detached or replaced roots while allowing the original connected page',()=>{
 const root={isConnected:true};let current=root;
 const declaration=source.slice(source.indexOf('const fantasyRoot ='),source.indexOf('const esc ='));
 const context=vm.createContext({$:()=>current});vm.runInContext(declaration,context);
 assert.equal(vm.runInContext('isFantasyMounted()',context),true);
 current={isConnected:true};assert.equal(vm.runInContext('isFantasyMounted()',context),false);
 current=root;root.isConnected=false;assert.equal(vm.runInContext('isFantasyMounted()',context),false);
});
test('a valid response on a connected instance remains accepted and genuine source errors still reject',async()=>{
 let renders=0;
 const next={team:null,server_now:new Date().toISOString()};
 const context=vm.createContext({isFantasyMounted:()=>true,isPublicArea:()=>false,requestVersion:0,window:{CJPortalLoading:{start(){},stop(){}}},client:{rpc:async()=>next},readSession:()=>null,state:null,render:()=>renders++,feedback(){},performance:{now:()=>1},initializeFantasyAdmin(){},$:()=>({})});
 assert.equal(await vm.runInContext(load+';loadState()',context),next);assert.equal(context.state,next);assert.equal(renders,1);
 context.client.rpc=async()=>{throw new Error('real backend failure');};
 await assert.rejects(vm.runInContext('loadState()',context),/real backend failure/);
 context.client.rpc=async()=>({team:null,server_now:'invalid'});
 await assert.rejects(vm.runInContext('loadState()',context),/Horário autoritativo indisponível/);
});
test('initialization does not install old timers after a root replacement during its state await',async()=>{
 let mounted=true,resolveState,timers=0;
 const footer=source.slice(source.indexOf('const fantasySeasons ='));
 const context=vm.createContext({loadFantasySeasons:async()=>[],initializePortalHeader:async()=>{},location:{origin:'https://fixture.invalid',href:'https://fixture.invalid/fantasy'},isFantasyMounted:()=>mounted,$:()=>({disabled:false}),URL,loadState:()=>new Promise(resolve=>resolveState=resolve),setInterval:()=>++timers,window:{addEventListener(){}},feedback(){},render(){}});
 const pending=vm.runInContext('(async()=>{'+footer+'})()',context);
 await new Promise(resolve=>setImmediate(resolve));mounted=false;resolveState();await pending;
 assert.equal(timers,0);
});

for(const phase of ['state','image'])test(`late sharing ${phase} response cannot mutate a replacement page`,async()=>{
 let mounted=true,resolveState,resolveImage,writes=0;
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,new Proxy({open:true,showModal(){},classList:{add(){},remove(){}}},{set(o,k,v){writes++;o[k]=v;return true;}}));return nodes.get(id);};
 const context=vm.createContext({isFantasyMounted:()=>mounted,document:{querySelector:()=>null},$:node,loadState:()=>new Promise(r=>resolveState=r),readSession:()=>null,state:{},shareModel:()=>({round:1,username:'fixture'}),drawShareCard:()=>new Promise(r=>resolveImage=r),canvasToPdfBlob:()=>({}),feedback(){},card:null,shareBlob:null,pdfBlob:null});
 const share=source.slice(source.indexOf('async function openShare('),source.indexOf('\nif (isFantasyMounted()) {\ndocument.querySelectorAll'));
 const pending=vm.runInContext(share+';openShare()',context);
 if(phase==='image'){resolveState({});await new Promise(r=>setImmediate(r));}
 mounted=false;const before=writes;
 if(phase==='state')resolveState({});else resolveImage({blob:true});
 await pending;assert.equal(writes,before+1); // finally hides only its captured OLD overlay.
 assert.equal(context.shareBlob,null);
});
test('stale delegated actions cannot submit a trade from a detached controller',async()=>{
 let calls=0;const mutate=source.slice(source.indexOf('async function mutate('),source.indexOf('\nasync function openShare('));
 const context=vm.createContext({isFantasyMounted:()=>false,busy:false,client:{rpc(){calls++;}}});await vm.runInContext(mutate+';mutate("fantasy_trade",{})',context);assert.equal(calls,0);
});
for(const mountedAfter of [false,true])test(`native share rejection stays scoped to its live controller (${mountedAfter})`,async()=>{
 let mounted=true,handler,rejectNative,writes=0;const message={set textContent(v){writes++;}};
 const context=vm.createContext({isFantasyMounted:()=>mounted,shareBlob:{},card:{round:1,username:'fixture'},File:class{},navigator:{canShare:()=>true,share:()=>new Promise((_,r)=>rejectNative=r)},$:id=>id==='fantasy-share-native'?{addEventListener:(type,fn)=>handler=fn}:message});
 const start=source.indexOf("$('fantasy-share-native').addEventListener");vm.runInContext(source.slice(start,source.indexOf('\n});',start)+4),context);
 const pending=handler();mounted=mountedAfter;rejectNative(Error('provider failure'));await pending;assert.equal(writes,mountedAfter?1:0);
});
