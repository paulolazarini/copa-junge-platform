import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {statsRows} from '../services/cj7-stats.mjs';
import {normalizeDemoStats,demoPlayerDetails} from '../services/cj7-demo-stats.mjs';
import {renderDemoDetails} from '../modules/cj7-demo-stats-view.mjs';

const allDemos=JSON.parse(readFileSync(new URL('../data/cj7-demo-stats.json',import.meta.url)));
const demos={...allDemos,maps:allDemos.maps.filter(map=>map.round===1)};
const faceit=JSON.parse(readFileSync(new URL('../data/cj7-stats.json',import.meta.url)));
const rows=statsRows(faceit,{round:1});

test('validated R1 artifact retains six distinct map identities',()=>{
  assert.deepEqual(normalizeDemoStats(demos,faceit),demos);
  assert.equal(demos.maps.length,6);
  assert.equal(new Set(demos.maps.map(m=>`${m.matchId}/${m.mapIndex}/${m.map}`)).size,6);
  assert.equal(new Set(demos.maps.map(m=>m.provenance.demoSha256)).size,6);
  assert.equal(demos.maps.reduce((n,m)=>n+faceit.matches.find(f=>f.matchId===m.matchId).maps.find(f=>f.index===m.mapIndex).rounds,0),136);
});

test('real complement has58 official observations,280 directed duels and174 matching KDA references',()=>{
  const officials=new Set(faceit.roster.map(p=>p.id));
  const observations=demos.maps.flatMap(m=>m.players);
  assert.equal(observations.length,58);
  assert.equal(new Set(observations.map(p=>p.steamId64)).size,29);
  assert.equal(observations.flatMap(p=>p.headToHead).length,280);
  assert.equal(observations.reduce((n,p)=>n+p.utilityDamage,0),6621);
  let comparisons=0;
  for(const map of demos.maps){
    const primary=faceit.matches.find(m=>m.matchId===map.matchId).maps.find(m=>m.index===map.mapIndex);
    for(const p of map.players){
      assert.ok(officials.has(p.steamId64));
      assert.equal(p.enemiesFlashed,null);
      assert.deepEqual(p.conflicts,[]);
      assert.equal(p.headToHead.length,primary.players.filter(other=>faceit.roster.find(r=>r.id===other.playerId).team!==faceit.roster.find(r=>r.id===p.steamId64).team).length);
      for(const key of ['kills','deaths','assists']){assert.equal(p.reference[key],primary.players.find(f=>f.playerId===p.steamId64)[key]);comparisons++;}
      for(const duel of p.headToHead){
        assert.ok(officials.has(duel.opponentSteamId64));
        const reverse=map.players.find(other=>other.steamId64===duel.opponentSteamId64).headToHead.find(other=>other.opponentSteamId64===p.steamId64);
        assert.equal(duel.kills,reverse.deaths);
        assert.equal(duel.deaths,reverse.kills);
      }
      // Counter diagnostics, openings, MVP and ratings are deliberately outside this public contract.
      assert.deepEqual(Object.keys(p).sort(),['steamId64','enemiesFlashed','utilityDamage','headToHead','reference','conflicts'].sort());
    }
  }
  assert.equal(comparisons,174);
});

test('6/6 coverage measures29 FACEIT participants while Junge remains without observations',()=>{
  assert.equal(faceit.roster.length,30);
  assert.equal(rows.filter(p=>p.hasParticipation).length,29);
  assert.equal(rows.filter(p=>demoPlayerDetails(demos,p).coveredMaps===2).length,29);
  const missing=rows.filter(p=>p.hasParticipation && demoPlayerDetails(demos,p).coveredMaps===0);
  assert.equal(missing.length,0);
  assert.ok(missing.every(p=>['SEMXOCAH','GNUS GLADIATORS'].includes(p.team)));
  for(const p of missing){
    const detail=demoPlayerDetails(demos,p);
    assert.equal(detail.utilityDamage,null);
    assert.equal(detail.enemiesFlashed,null);
    const html=renderDemoDetails(demos,p,faceit.roster);
    assert.match(html,/Nenhuma demo validada integrada/);
    assert.match(html,/<dd>N\/D<small>/);
  }
  const junge=rows.find(p=>p.id==='76561198002148532');
  assert.equal(junge.hasParticipation,false);
  assert.deepEqual(demoPlayerDetails(demos,junge).records,[]);
  assert.equal(demoPlayerDetails(demos,junge).utilityDamage,null);
  assert.match(renderDemoDetails(demos,junge,faceit.roster),/Zeros apenas de apresentação/);
});

test('non-duel deaths and omitted complete interactions reconcile without changing FACEIT',()=>{
  const audit=JSON.parse(readFileSync(new URL('../evidence/cj7-stats/demos-r1/source-audit.json',import.meta.url)));
  let missingDeaths=0,enemyKills=0;
  for(const map of demos.maps){
    const source=audit.maps.find(m=>m.matchId===map.matchId && m.mapIndex===map.mapIndex && m.map===map.map);
    for(const p of map.players){
      const kills=p.headToHead.reduce((n,d)=>n+d.kills,0);
      const deaths=p.headToHead.reduce((n,d)=>n+d.deaths,0);
      assert.equal(p.reference.kills-kills,source.excludedOpponentKillsBySteamId64[p.steamId64] || 0);
      assert.equal(p.reference.deaths-deaths,(source.nonDuelDeathsBySteamId64[p.steamId64] || 0)+(source.excludedOpponentDeathsBySteamId64[p.steamId64] || 0));
      missingDeaths+=p.reference.deaths-deaths;
      enemyKills+=kills;
    }
  }
  assert.equal(missingDeaths,25);
  assert.equal(enemyKills,918);
  assert.deepEqual(audit.headToHeadReconciliation.nonEnemyDeathCategories,{world:3,teamkill:6});
});

test('event flashes remain unavailable while utility sums respect the active map filter',()=>{
  const measured=rows.find(p=>demoPlayerDetails(demos,p).coveredMaps===2);
  const detail=demoPlayerDetails(demos,measured);
  assert.equal(detail.enemiesFlashed,null);
  assert.equal(detail.coverage.enemiesFlashed,0);
  assert.equal(detail.utilityDamage,detail.records.reduce((n,r)=>n+r.utilityDamage,0));
  const html=renderDemoDetails(demos,measured,faceit.roster);
  assert.match(html,/contador do jogo não é usado como substituto/);
  const map=detail.records[0].map;
  const filtered=statsRows(faceit,{round:1,map}).find(p=>p.id===measured.id);
  const filteredDetails=demoPlayerDetails(demos,filtered);
  assert.equal(filteredDetails.records.length,1);
  assert.equal(filteredDetails.utilityDamage,filteredDetails.records[0].utilityDamage);
});
