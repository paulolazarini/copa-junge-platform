import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildRoundPreview,renderRoundPreview,mountRoundPreview} from '../modules/fantasy-round-preview.mjs';
const read = path => JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
const snapshot = read('data/fantasy-round-preview-cj7-r1.json');
const catalog = read('data/fantasy-cj7-v3.json').players;
const registry = read('data/player-identities.json');
const build = s => buildRoundPreview(s,catalog,registry);
const copy = () => structuredClone(snapshot);

test('six source maps retain audit detail; twenty-nine official series values score',()=>{
  const m=build(snapshot);
  assert.equal(m.matchCount,3);assert.equal(m.mapCount,6);assert.equal(m.rows.length,30);
  assert.equal(m.ratedPlayers,29);assert.equal(m.rows.filter(r=>r.rating===null).length,0);
  const junge=m.rows.find(r=>r.playerKey==='jungee-');assert.equal(junge.rating,0);assert.equal(junge.status,'confirmed-absent');
  assert.ok(!m.rows.some(r=>/qgzera/i.test(r.nickname)));assert.equal(m.rows.find(r=>r.playerKey==='leon1d4s').rating,1.49);
  assert.equal(m.rows.find(r=>r.playerKey==='imb4').rating,1.15);
  assert.equal(m.rows.find(r=>r.playerKey==='l1ttle-xddd').rating,.98);
});
test('official series differs from map mean; missing series never falls back',()=>{
  const m=build(snapshot);
  assert.equal(m.rows.find(r=>r.playerKey==='roxu__').rating,1.29);
  const s=copy(); delete s.matches[0].series;
  const pending=build(s).rows.find(r=>r.playerKey==='leon1d4s');
  assert.equal(pending.rating,null);assert.equal(pending.status,'awaiting-rating');
  assert.equal(pending.maps.length,2);
});
test('identical replay is idempotent and conflicting replay is rejected',()=>{
  const s=copy();s.matches.push(structuredClone(s.matches[0]));assert.deepEqual(build(s),build(snapshot));
  s.matches.at(-1).maps[0].players[0].rating=2;assert.throws(()=>build(s));
});
test('snapshot revision replaces the same observation instead of adding its previous rating',()=>{
  const s=copy();s.matches[0].maps[0].players[0].rating=2;
  const m=build(s);assert.equal(m.mapCount,6);assert.equal(m.rows.find(r=>r.playerKey==='leon1d4s').rating,1.49);
});
test('null never becomes 1.0 or zero and a genuine zero is retained',()=>{
  const s=copy();s.matches[0].series[0].rating=null;
  let row=build(s).rows.find(r=>r.playerKey==='leon1d4s');assert.equal(row.rating,null);assert.equal(row.status,'awaiting-rating');
  s.matches[0].series[0].rating=0;row=build(s).rows.find(r=>r.playerKey==='leon1d4s');assert.equal(row.rating,0);assert.equal(row.maps[0].rating,1.41);
});
test('only reviewed CJ7 R1 provenance is accepted; source, match and map completeness fail closed',()=>{
  const mutations=[s=>s.edition='SEASON_2',s=>s.round=2,s=>s.mode='mock_fallback',s=>s.matches[0].source='https://example.com',s=>s.matches[0].matchId='other',s=>s.matches[0].maps.pop(),s=>s.matches[0].maps[0].map='de_mirage',s=>s.matches[0].maps[0].index=0,s=>s.matches[0].maps[0].players.pop(),s=>s.matches[0].finished=false,s=>s.matches[0].maps[0].players[0].rating=undefined];
  for(const change of mutations){const s=copy();change(s);assert.throws(()=>build(s));}
});
test('duplicate participants and wrong identities/teams cannot transfer points',()=>{
  for(const change of [s=>s.matches[0].maps[0].players[0].playerKey='jungee-',s=>s.matches[0].maps[0].players[0].playerId='eb5bf629-d7f0-44ff-8570-5b9d3fea3f53',s=>s.matches[0].maps[0].players[1]=structuredClone(s.matches[0].maps[0].players[0]),s=>s.matches[0].maps[0].players[0].playerKey='rhandreco',s=>s.exceptions[0].scope='COPA_JUNGE_7:R2']) {const s=copy();change(s);assert.throws(()=>build(s));}
});
test('render ranks athletes, distinguishes pending from zero and exposes expandable source maps',()=>{
  const html=renderRoundPreview(build(snapshot));
  assert.match(html,/Apuração parcial/);assert.match(html,/3 de 3 MD2 · 6 mapas/);assert.match(html,/29 ratings disponíveis/);
  assert.match(html,/Ausência confirmada · zero/);assert.match(html,/0,00/);
  assert.match(html,/<details>/);assert.match(html,/Coleta:/);assert.match(html,/sem atualização automática/);
  assert.ok(html.indexOf('LEON1D4S')<html.indexOf('rhandreco'));
  assert.ok(!html.includes('<summary>QGZERA')); // Complete has no ranking row or map disclosure.
});
test('public projection drops unrelated private data and does not mutate any input',()=>{
  const s=copy();s.roster=[{email:'private@example.com',captain:'secret'}];s.matches[0].maps[0].players[0].access_token='secret-token';
  const before=structuredClone(s);const output=JSON.stringify(build(s));
  assert.deepEqual(s,before);assert.ok(!/private@example|secret|access_token|roster|captain/.test(output));
});
test('mount performs three credential-free static GETs, never official RPCs or external fetches',async()=>{
  const calls=[];const target={innerHTML:'',setAttribute(){}};
  const fixtures={'/data/fantasy-round-preview-cj7-r1.json':snapshot,'/data/fantasy-cj7-v3.json':{players:catalog},'/data/player-identities.json':registry};
  await mountRoundPreview(target,async(url,options)=>{calls.push({url,options});return{ok:true,json:async()=>fixtures[url]};});
  assert.equal(calls.length,3);assert.ok(calls.every(c=>c.url.startsWith('/data/')&&c.options.method==='GET'&&c.options.credentials==='omit'));
  assert.match(target.innerHTML,/Apuração parcial/);
  const source=readFileSync(new URL('../modules/fantasy-round-preview.mjs',import.meta.url),'utf8');assert.ok(!/\.rpc\(|sessionFetch|localStorage|fantasy_state|fantasy_admin|nextPrice|scoreLineup/.test(source));
});
test('failed fetch is explicit and never produces mock or zero-filled ranking',async()=>{
  const target={innerHTML:'',setAttribute(){}};
  await mountRoundPreview(target,async()=>({ok:false}));assert.match(target.innerHTML,/Prévia indisponível/);assert.ok(!target.innerHTML.includes('<table'));
});
