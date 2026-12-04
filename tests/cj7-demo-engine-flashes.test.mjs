import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {normalizeDemoStats} from '../services/cj7-demo-stats.mjs';
import {statsRows} from '../services/cj7-stats.mjs';
import {emptyEngineFlashes,normalizeEngineFlashes,mergeEngineFlashes,engineFlashPlayerDetails} from '../services/cj7-demo-engine-flashes.mjs';
import {renderDemoDetails} from '../modules/cj7-demo-stats-view.mjs';
import {faceitFixture as faceit,demoFixture,completeSteam} from './fixtures/cj7-demo-synthetic.mjs';

function fixture(index=1){
  const demos=normalizeDemoStats(demoFixture(index),faceit);
  const raw={...emptyEngineFlashes(),maps:demos.maps.map(m=>({...m,provenance:{...m.provenance},players:[...m.players.map((p,i)=>({steamId64:p.steamId64,value:i})),{steamId64:completeSteam,value:999}]}))};
  return {demos,raw};
}

test('engine field is whitelisted separately, excludes complete, and normalizes idempotently',()=>{
  const {raw,demos}=fixture();
  const before=JSON.stringify(demos);
  const engine=normalizeEngineFlashes(raw,faceit,demos);
  assert.deepEqual(normalizeEngineFlashes(engine,faceit,demos),engine);
  assert.deepEqual(mergeEngineFlashes(engine,engine,faceit,demos),engine);
  assert.equal(engine.maps[0].excludedPlayers,1);
  assert.doesNotMatch(JSON.stringify(engine),new RegExp(completeSteam));
  assert.ok(engine.maps[0].players.every(p=>Object.keys(p).sort().join(',')==='engineEnemiesFlashed,steamId64'));
  assert.equal(JSON.stringify(demos),before);
  assert.ok(demos.maps[0].players.every(p=>p.enemiesFlashed===0));
});

test('counter validates definition, full identity key, provenance and nonnegative integer counts',()=>{
  for(const mutate of [
    r=>r.edition='SEASON_2',r=>r.property='player_blind',r=>r.durationThresholdSeconds=0,
    r=>r.maps[0].mapIndex=99,r=>r.maps[0].round=2,r=>r.maps[0].map='de_unknown',
    r=>r.maps[0].provenance.demoSha256='b'.repeat(64),r=>r.maps[0].provenance.parserVersion='wrong',
    r=>r.maps.push(r.maps[0]),r=>r.maps[0].players.push(r.maps[0].players[0]),
    r=>r.maps[0].players.shift(),r=>r.maps[0].players[0].steamId64=Number(r.maps[0].players[0].steamId64),
    r=>r.maps[0].players[0].value=-1,r=>r.maps[0].players[0].value=1.2,
    r=>r.maps[0].players[0].engineEnemiesFlashed=500,
    r=>r.maps[0].players.push({steamId64:'76561198002148532',value:12}),
  ]){const {raw,demos}=fixture();mutate(raw);assert.throws(()=>normalizeEngineFlashes(raw,faceit,demos));}
});

test('partial counter totals remain null; zero observed and nonparticipant presentation are distinct',()=>{
  const {raw,demos}=fixture();
  const engine=normalizeEngineFlashes(raw,faceit,demos);
  const id=engine.maps[0].players[0].steamId64;
  const row=statsRows(faceit).find(p=>p.id===id);
  assert.equal(engineFlashPlayerDetails(engine,row).total,null);
  const filtered=statsRows(faceit,{round:1,map:demos.maps[0].map}).find(p=>p.id===id);
  assert.equal(engineFlashPlayerDetails(engine,filtered).total,0);
  engine.maps[0].players[0].engineEnemiesFlashed=null;
  assert.equal(engineFlashPlayerDetails(engine,filtered).total,null);
  const junge=statsRows(faceit,{round:1}).find(p=>p.id==='76561198002148532');
  assert.equal(engineFlashPlayerDetails(engine,junge).total,null);
  assert.equal(engineFlashPlayerDetails(engine,junge).observations.length,0);
  assert.match(renderDemoDetails(demos,junge,faceit.roster,{engineFlashes:engine}),/data-engine-total>0<\/span>/);
});

test('merge retains other maps without double-counting and renderer labels the actual engine semantics',()=>{
  const a=fixture(1),b=fixture(2);
  const demos=normalizeDemoStats({...a.demos,maps:[...a.demos.maps,...b.demos.maps]},faceit);
  const first=normalizeEngineFlashes(a.raw,faceit,demos),second=normalizeEngineFlashes(b.raw,faceit,demos);
  const merged=mergeEngineFlashes(first,second,faceit,demos);
  assert.equal(merged.maps.length,2);
  assert.deepEqual(mergeEngineFlashes(merged,second,faceit,demos),merged);
  assert.throws(()=>mergeEngineFlashes({...first,definitionId:'different-counter'},second,faceit,demos),/definition/);
  const p=statsRows(faceit,{round:1}).find(p=>p.id===merged.maps[0].players[0].steamId64);
  const html=renderDemoDetails(demos,p,faceit.roster,{engineFlashes:merged});
  assert.match(html,/Inimigos cegados — contador do jogo/);
  assert.match(html,/title="Contador acumulado m_iEnemiesFlashed/);
  assert.match(html,/limiar de duração e a regra interna de repetições são desconhecidos/);
  assert.match(html,/Não equivale a eventos de cegamento, vítimas únicas/);
  assert.match(html,/data-engine-coverage>2\/2 mapas/);
});

test('real58 counters sum367, cover29 officials and do not populate event fields',()=>{
  const demos=JSON.parse(readFileSync(new URL('../data/cj7-demo-stats.json',import.meta.url)));
  const engine=JSON.parse(readFileSync(new URL('../data/cj7-demo-engine-flashes.json',import.meta.url)));
  assert.deepEqual(normalizeEngineFlashes(engine,faceit,demos),engine);
  const players=engine.maps.flatMap(m=>m.players);
  assert.equal(players.length,58);
  assert.equal(players.reduce((n,p)=>n+p.engineEnemiesFlashed,0),367);
  assert.equal(new Set(players.map(p=>p.steamId64)).size,29);
  assert.equal(statsRows(faceit).filter(p=>engineFlashPlayerDetails(engine,p).coveredMaps===2).length,29);
  assert.ok(demos.maps.flatMap(m=>m.players).every(p=>p.enemiesFlashed===null));
  assert.ok(engine.maps.filter(m=>m.players.length===9).every(m=>m.excludedPlayers===1));
});

test('CLI reimport of real main and engine artifacts preserves both byte-for-byte',()=>{
  const dir=mkdtempSync(join(tmpdir(),'cj7-engine-import-'));
  try{
    const main=join(dir,'main.json'),engine=join(dir,'engine.json');
    const args=['scripts/import-cj7-demo-stats.mjs','--input','data/cj7-demo-stats.json','--output',main,'--engine-input','data/cj7-demo-engine-flashes.json','--engine-output',engine];
    assert.equal(JSON.parse(execFileSync(process.execPath,args,{encoding:'utf8'})).engineValues,58);
    const firstMain=readFileSync(main,'utf8'),firstEngine=readFileSync(engine,'utf8');
    execFileSync(process.execPath,[...args,'--existing',main,'--engine-existing',engine]);
    assert.equal(readFileSync(main,'utf8'),firstMain);
    assert.equal(readFileSync(engine,'utf8'),firstEngine);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
