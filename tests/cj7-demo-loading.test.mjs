import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {statsRows} from '../services/cj7-stats.mjs';
import {emptyDemoStats,normalizeDemoStats} from '../services/cj7-demo-stats.mjs';
import {emptyEngineFlashes,normalizeEngineFlashes} from '../services/cj7-demo-engine-flashes.mjs';
import {engineFlashPresentation} from '../modules/cj7-demo-stats-view.mjs';
import {faceitFixture} from './fixtures/cj7-demo-synthetic.mjs';

const source=readFileSync(new URL('../modules/cj7-stats.js',import.meta.url),'utf8');
const loader=source.slice(source.indexOf('async function loadDemos()'),source.indexOf('function render(){'));
const initializer=source.slice(source.indexOf('async function init()'),source.indexOf('void init();'));
function page(demoFetch,engineFetch=()=>new Promise(()=>{})) {
  const elements=new Map(), calls=[];
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:'',add(){},addEventListener(){},insertAdjacentHTML(_position,markup){this.inserted=markup;},setAttribute(){}});
    return elements.get(id);
  };
  const controls={inert:true};
  const context=vm.createContext({
    document:{querySelector:selector=>selector==='.stats-controls'?controls:null,querySelectorAll:()=>[]},
    window:{location:{href:'https://example.invalid/stats'},addEventListener(){}},
    $:element, fetch:async path=>{calls.push(path);return path==='/data/cj7-stats.json'?{ok:true,json:async()=>faceitFixture}:path==='/data/cj7-faceit-stats.json'?{ok:false}:path==='/data/cj7-demo-engine-flashes.json'?engineFetch():demoFetch();},
    LEO_METRICS:[],Option:function(label,value){return {label,value};}, METRICS:['kills'],labels:{kills:'Kills'},
    escape:String,mapName:String,renderCoverage:()=>calls.push('coverage'),render:()=>calls.push('render'),restoreFilters(){},
    statsViewFromUrl:()=> 'team',setView:view=>calls.push(`view:${view}`),
    LEO_ENABLED:false,refreshLeo:()=>{},loadLeo:()=>{},statsRows,normalizeDemoStats,filters:()=>({}),demoSection:()=>'',
    demoDataset:emptyDemoStats(),demosLoading:true,demosUnavailable:false,
    engineFlashes:emptyEngineFlashes(),engineLoading:true,engineUnavailable:false,normalizeEngineFlashes,engineFlashPresentation,
    applyFaceitStats: d=>d,
  });
  vm.runInContext(`${source.slice(source.indexOf('const DEFAULT_SORT='),source.indexOf('const state='))}\n${loader}\n${initializer}`,context);
  return {context,controls,calls};
}

test('a pending optional demo fetch cannot block FACEIT rendering or filter activation',async()=>{
  const {context,controls,calls}=page(()=>new Promise(()=>{}));
  let finished=false;
  context.init().then(()=>{finished=true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(finished,true);
  assert.equal(controls.inert,false);
  assert.ok(calls.includes('view:team'));
  assert.ok(calls.includes('/data/cj7-demo-stats.json'));
  assert.equal(context.demosLoading,true);
});

test('a failed optional demo fetch leaves FACEIT usable and updates only demo state',async()=>{
  const {context,controls,calls}=page(()=>Promise.reject(new Error('offline')));
  await context.init();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(controls.inert,false);
  assert.equal(context.demosLoading,false);
  assert.equal(context.demosUnavailable,true);
  assert.equal(context.engineLoading,false);
  assert.equal(context.engineUnavailable,true);
  assert.equal(calls.includes('/data/cj7-demo-engine-flashes.json'),false);
  assert.equal(calls.filter(call=>call==='view:team').length,1);
  assert.equal(context.dataset,faceitFixture);
});

test('a pending engine counter cannot block FACEIT or the already loaded main demo data',async()=>{
  const demos=JSON.parse(readFileSync(new URL('../data/cj7-demo-stats.json',import.meta.url)));
  const {context,controls}=page(async()=>({ok:true,json:async()=>demos}));
  await context.init();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(controls.inert,false);
  assert.equal(context.demosLoading,false);
  assert.equal(context.demosUnavailable,false);
  assert.equal(context.demoDataset.maps.length,10);
  assert.equal(context.engineLoading,true);
});

test('engine completion patches text without replacing open details or their focused summary',async()=>{
  const demos=JSON.parse(readFileSync(new URL('../data/cj7-demo-stats.json',import.meta.url)));
  const engine=JSON.parse(readFileSync(new URL('../data/cj7-demo-engine-flashes.json',import.meta.url)));
  const {context}=page(()=>new Promise(()=>{}),async()=>({ok:true,json:async()=>engine}));
  context.dataset=faceitFixture;context.demoDataset=demos;
  const player=statsRows(faceitFixture).find(p=>p.hasParticipation);
  const textNodes=new Map(['[data-engine-total]','[data-engine-coverage]','[data-engine-status]'].map(k=>[k,{textContent:'pending'}]));
  const summary={focused:true},section={dataset:{demoPlayer:player.id},open:true,querySelector:key=>textNodes.get(key),querySelectorAll:()=>[]};
  Object.defineProperty(section,'outerHTML',{set(){throw new Error('Must not replace details');}});
  context.document.querySelectorAll=()=>[section];context.document.activeElement=summary;
  await context.loadEngineFlashes();
  assert.equal(section.open,true);
  assert.equal(context.document.activeElement,summary);
  assert.equal(context.engineLoading,false);
  assert.equal(context.engineUnavailable,false);
  const expected=engineFlashPresentation(engine,player);
  assert.equal(textNodes.get('[data-engine-total]').textContent,expected.total);
  assert.equal(textNodes.get('[data-engine-coverage]').textContent,expected.coverage);
});


test('Stats page contains no Rating Léo overlay or source label',async()=>{
 const {context}=page(()=>new Promise(()=>{}));
 await context.init();
 assert.doesNotMatch(context.$('stats-sources').inserted,/Rating Léo|stats-leo-source/);
 assert.doesNotMatch(source,/Rating Léo: /);
});

test('Stats initially selects FACEIT rating descending without optional data',async()=>{
 const {context,controls}=page(()=>new Promise(()=>{}));
 await context.init();assert.equal(context.$('stats-sort').value,'rating');assert.equal(controls.inert,false);
 assert.match(source,/const state=\{direction:'desc'/);
});

test('public HS label omits qualifiers while provenance and approximation remain explicit',()=>{
 const html=readFileSync(new URL('../stats/index.html',import.meta.url),'utf8');
 assert.match(source,/hsPercent:'HS%'/);
 assert.doesNotMatch(source+html,/KAST CJ7 v1|HS% aprox\./);
 assert.match(source,/Aproximado: soma/);assert.match(html,/o valor é aproximado/);
 assert.match(readFileSync(new URL('../services/cj7-rating-leo.mjs',import.meta.url),'utf8'),/kast-cj7-v1-logical-live-5s/);
});
