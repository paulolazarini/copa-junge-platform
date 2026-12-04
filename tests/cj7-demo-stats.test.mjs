import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {statsRows} from '../services/cj7-stats.mjs';
import {emptyDemoStats,normalizeDemoStats,upsertDemoMap,demoPlayerDetails} from '../services/cj7-demo-stats.mjs';
import {faceitFixture as faceit,demoFixture,completeSteam} from './fixtures/cj7-demo-synthetic.mjs';

test('official identity whitelist removes complete from players and duels, preserving roster30 and FACEIT',()=>{
  const before = JSON.stringify(faceit);
  const input = demoFixture();
  input.maps[0].players[0].headToHead.push({opponentSteamId64:completeSteam,kills:4,deaths:2});
  const normalized = normalizeDemoStats(input,faceit);
  assert.equal(faceit.roster.length,30);
  assert.equal(normalized.maps[0].players.length,faceit.matches[0].maps[0].players.length);
  assert.equal(normalized.maps[0].excludedPlayers,1);
  assert.doesNotMatch(JSON.stringify(normalized), /QGZERA|76561199999999999/);
  assert.equal(JSON.stringify(faceit),before);
});

test('normalization and upsert are idempotent by edition + room + map index + name',()=>{
  const normalized = normalizeDemoStats(demoFixture(),faceit);
  assert.deepEqual(normalizeDemoStats(normalized,faceit),normalized);
  const repeated = upsertDemoMap(normalized,normalized.maps[0],faceit,normalized.updatedAt);
  assert.deepEqual(repeated,normalized);
  assert.throws(()=>normalizeDemoStats({...demoFixture(),maps:[demoFixture().maps[0],demoFixture().maps[0]]},faceit),/Duplicate demo map/);
});

test('no participation or missing measurements remain null; observed zero remains zero',()=>{
  const normalized = normalizeDemoStats(demoFixture(),faceit);
  const id = normalized.maps[0].players[0].steamId64;
  const rows = statsRows(faceit,{round:1,map:normalized.maps[0].map});
  const observed = demoPlayerDetails(normalized,rows.find(p=>p.id === id));
  assert.equal(observed.enemiesFlashed,0);
  assert.equal(observed.utilityDamage,0);
  const absent = demoPlayerDetails(emptyDemoStats(),rows.find(p=>p.id === id));
  assert.equal(absent.enemiesFlashed,null);
  assert.equal(absent.coveredMaps,0);
  const junge = statsRows(faceit,{round:1}).find(p=>p.id === '76561198002148532');
  assert.equal(junge.records.length,0);
  assert.equal(demoPlayerDetails(normalized,junge).utilityDamage,null);
  const unavailable = demoFixture();
  unavailable.maps[0].players.find(p=>p.steamId64 === id).utilityDamage = null;
  assert.equal(demoPlayerDetails(normalizeDemoStats(unavailable,faceit),rows.find(p=>p.id === id)).utilityDamage,null);
});

test('totals require full filtered coverage and sum counts without weighting',()=>{
  const one = demoFixture(1), two = demoFixture(2);
  const id = one.maps[0].players[0].steamId64;
  one.maps[0].players.find(p=>p.steamId64 === id).utilityDamage = 10;
  two.maps[0].players.find(p=>p.steamId64 === id).utilityDamage = 20;
  const row = statsRows(faceit).find(p=>p.id === id);
  const scoped = {...row,records:row.records.filter(r=>r.matchId === one.maps[0].matchId)};
  const partial = demoPlayerDetails(normalizeDemoStats(one,faceit),scoped);
  assert.equal(partial.utilityDamage,null);
  assert.deepEqual(partial.coverage,{enemiesFlashed:1,utilityDamage:1});
  const full = normalizeDemoStats({...one,maps:[...one.maps,...two.maps]},faceit);
  assert.equal(demoPlayerDetails(full,scoped).utilityDamage,30);
  const filtered = statsRows(faceit,{round:1,map:two.maps[0].map}).find(p=>p.id === id);
  assert.equal(demoPlayerDetails(full,filtered).utilityDamage,20);
  assert.equal(demoPlayerDetails(full,{...scoped,records:[]}).utilityDamage,null);
});

test('four-map coverage leaves the two missing SemXocah/Gnus demos unavailable',()=>{
  const source = demoFixture();
  source.maps = faceit.matches.flatMap((match,index)=>index === 0 || match.round !== 1 ? [] : match.maps.flatMap(map=>demoFixture(map.index,index).maps));
  const normalized = normalizeDemoStats(source,faceit);
  assert.equal(normalized.maps.length,4);
  const rows = statsRows(faceit,{round:1});
  const missing = rows.filter(p=>['SEMXOCAH','GNUS GLADIATORS'].includes(p.team));
  assert.equal(missing.length,10);
  for(const player of missing){const detail=demoPlayerDetails(normalized,player);assert.equal(detail.coveredMaps,0);assert.equal(detail.enemiesFlashed,null);assert.equal(detail.utilityDamage,null);}
  assert.equal(rows.filter(p=>demoPlayerDetails(normalized,p).coveredMaps === 2).length,20);
  assert.equal(rows.filter(p=>p.hasParticipation).length,29);
});

test('Steam identity resolves aliases and primary divergences are explicit, never overwrites',()=>{
  const raw = demoFixture();
  const p = raw.maps[0].players[0];
  p.nickname = 'untrusted alias';
  p.reference.kills++;
  p.rating = 999;
  const original = structuredClone(faceit);
  const normalized = normalizeDemoStats(raw,faceit);
  const observation = normalized.maps[0].players.find(x=>x.steamId64 === p.steamId64);
  assert.equal(observation.conflicts[0].metric,'kills');
  assert.equal(observation.conflicts[0].demo,observation.conflicts[0].faceit+1);
  assert.equal(observation.rating,undefined);
  assert.deepEqual(faceit,original);
  assert.equal(normalizeDemoStats({...raw,maps:raw.maps.map(m=>({...m,players:m.players.map(p=>({...p,nickname:'another alias'}))}))},faceit).maps[0].players.length,normalized.maps[0].players.length);
});

test('validation rejects season/map/identity/definition mismatches and invented Junge participation',()=>{
  const mutations = [
    d=>d.edition='SEASON_2', d=>d.source='faceit', d=>d.maps[0].mapIndex=99,
    d=>d.maps[0].round=2, d=>d.maps[0].map='de_unknown', d=>d.maps[0].validation='pending',
    d=>d.maps[0].players[0].steamId64=Number(d.maps[0].players[0].steamId64),
    d=>d.maps[0].players.push(d.maps[0].players[0]),
    d=>d.maps[0].players.push({steamId64:faceit.roster.find(p=>p.id==='76561198002148532').id}),
    d=>d.maps[0].definitions.enemiesFlashed='unique-players',
    d=>d.maps[0].players[0].utilityDamage=-1,
    d=>d.maps[0].players[0].enemiesFlashed=1.5,
    d=>d.maps[0].provenance.demoSha256='unverified',
  ];
  for(const mutate of mutations){const raw=demoFixture();mutate(raw);assert.throws(()=>normalizeDemoStats(raw,faceit));}
});

test('head-to-head rejects missing, duplicate, same-team and asymmetric official opponents',()=>{
  for (const mutate of [
    p=>p.headToHead.pop(), p=>p.headToHead.push(p.headToHead[0]),
    p=>p.headToHead[0].opponentSteamId64=p.steamId64, p=>p.headToHead[0].kills=1,
  ]) { const raw=demoFixture();mutate(raw.maps[0].players[0]);assert.throws(()=>normalizeDemoStats(raw,faceit)); }
  const raw=demoFixture();raw.maps[0].players[0].headToHead=null;
  assert.doesNotThrow(()=>normalizeDemoStats(raw,faceit));
});

test('match-side assignments preserve duels when a registered roster team differs from the match',()=>{
  const primary=structuredClone(faceit), raw=demoFixture();
  const match=primary.matches.find(m=>m.matchId===raw.maps[0].matchId);
  const roster=new Map(primary.roster.map(p=>[p.id,p]));
  const actualTeams=match.teams.map(team=>({team,playerIds:match.maps[0].players
    .filter(p=>roster.get(p.playerId).team===team).map(p=>p.playerId)}));
  const substitute=actualTeams[1].playerIds[0];
  roster.get(substitute).team=actualTeams[0].team;
  assert.throws(()=>normalizeDemoStats(raw,primary),/Duel opponent is not an official adversary/);
  raw.maps[0].matchTeams=actualTeams;
  const normalized=normalizeDemoStats(raw,primary).maps[0];
  assert.deepEqual(normalized.matchTeams,actualTeams.map(s=>({...s,playerIds:s.playerIds.sort()}))
    .sort((a,b)=>a.team.localeCompare(b.team)));
  assert.ok(normalized.players.every(p=>p.headToHead.length===actualTeams.find(s=>!s.playerIds.includes(p.steamId64)).playerIds.length));
  assert.throws(()=>normalizeDemoStats({...raw,maps:[{...raw.maps[0],matchTeams:actualTeams.map(s=>({...s,playerIds:s.playerIds.slice(1)}))}]},primary),/Incomplete match team assignments/);
});

test('CLI consumes normalized JSON idempotently without writing primary data',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cj7-demo-contract-'));
  try {
    const input=join(dir,'input.json'), output=join(dir,'candidate.json');
    await writeFile(input,JSON.stringify(demoFixture()));
    const run=extra=>execFileSync(process.execPath,['scripts/import-cj7-demo-stats.mjs','--input',input,'--output',output,...extra],{encoding:'utf8'});
    assert.equal(JSON.parse(run([])).maps,1);
    const first=await readFile(output,'utf8');
    run(['--existing',output]);
    assert.equal(await readFile(output,'utf8'),first);
    const report=JSON.parse(run(['--existing',output]));
    assert.equal(report.conflicts,0);
  } finally {await rm(dir,{recursive:true,force:true});}
});
