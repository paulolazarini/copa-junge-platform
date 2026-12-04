import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {statsRows} from '../services/cj7-stats.mjs';
import {emptyDemoStats,normalizeDemoStats} from '../services/cj7-demo-stats.mjs';
import {renderDemoDetails} from '../modules/cj7-demo-stats-view.mjs';
import {faceitFixture as faceit,demoFixture} from './fixtures/cj7-demo-synthetic.mjs';

function measured() {
  const raw=demoFixture();
  const id=raw.maps[0].players[0].steamId64;
  const row=statsRows(faceit,{map:raw.maps[0].map}).find(p=>p.id===id);
  return {raw,row:{...row,records:row.records.filter(r=>r.matchId===raw.maps[0].matchId)}};
}

test('pending/unavailable/absent participation have explicit states and N/D measurements',()=>{
  const {row}=measured();
  const pending=renderDemoDetails(emptyDemoStats(),row,faceit.roster);
  assert.match(pending,/Nenhuma demo validada integrada/);
  assert.match(pending,/<dd>N\/D<small>/);
  assert.doesNotMatch(pending,/<dd>0<small>/);
  assert.match(renderDemoDetails(emptyDemoStats(),row,faceit.roster,{unavailable:true}),/Complemento de demos indisponível/);
  const junge=statsRows(faceit,{round:1}).find(p=>p.id==='76561198002148532');
  const noPlay=renderDemoDetails(emptyDemoStats(),junge,faceit.roster);
  assert.match(noPlay,/Sem participação no recorte/);
  assert.match(noPlay,/Zeros apenas de apresentação/);
  assert.match(noPlay,/<dd>0<small>/);
});

test('observed zero, separate provenance and native accessible duel details are rendered',()=>{
  const {raw,row}=measured();
  const html=renderDemoDetails(normalizeDemoStats(raw,faceit),row,faceit.roster,{headingLevel:2});
  assert.match(html,/<h2>Análise de demos · fonte separada<\/h2>/);
  assert.match(html,/<dd>0<small>/);
  assert.match(html,/<summary class="cj-disclosure">/);
  assert.match(html,/role="region" tabindex="0" aria-label="Head-to-head/);
  assert.match(html,/<caption>Head-to-head · adversários oficiais/);
  assert.match(html,/<th scope="col">Kills/);
  assert.match(html,/<th scope="row">/);
  assert.match(html,/SHA256: <code>a{64}<\/code>/);
  assert.match(html,/não substituem FACEIT nem entram na Pastola/);
  assert.doesNotMatch(html,/QGZERA|76561199999999999/);
});

test('unavailable duels are not reconstructed as zero and primary conflicts are visible',()=>{
  const {raw,row}=measured();
  raw.maps[0].players[0].headToHead=null;
  raw.maps[0].players[0].reference.kills++;
  const html=renderDemoDetails(normalizeDemoStats(raw,faceit),row,faceit.roster);
  assert.match(html,/Head-to-head indisponível neste mapa/);
  assert.match(html,/Divergência entre fontes; FACEIT preservada/);
  assert.match(html,/Kills: FACEIT \d+, demo \d+/);
});

test('canonical names and provenance escape markup, never use raw demo nicknames',()=>{
  const {raw,row}=measured();
  const nickname='<img src=x onerror=alert(1)>';
  const roster=faceit.roster.map(p=>({...p,nickname}));
  raw.maps[0].provenance.parser='<script>bad()</script>';
  raw.maps[0].players[0].nickname='raw-nickname-never-published';
  const html=renderDemoDetails(normalizeDemoStats(raw,faceit),{...row,nickname},roster);
  assert.doesNotMatch(html,/<img|<script|raw-nickname-never-published/);
  assert.match(html,/&lt;img/);
  assert.match(html,/&lt;script&gt;/);
});

test('production manifest contains normalized validated data and app does not import synthetic fixtures',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../data/cj7-demo-stats.json',import.meta.url)));
  assert.deepEqual(manifest,normalizeDemoStats(manifest,faceit));
  assert.equal(manifest.maps.length,10);
  assert.ok(manifest.maps.every(map=>map.provenance.parser==='demoparser2'));
  const app=readFileSync(new URL('../modules/cj7-stats.js',import.meta.url),'utf8');
  assert.doesNotMatch(app,/fixtures|synthetic/);
  assert.match(app,/normalizeDemoStats\(await response.json\(\),dataset\)/);
  assert.match(app,/renderDemoDetails\(demoDataset,p,dataset.roster/);
});
