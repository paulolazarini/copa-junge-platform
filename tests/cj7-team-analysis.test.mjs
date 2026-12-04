import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {teamAnalysis,normalizeNickname} from '../modules/cj7-team-analysis.mjs';
import {CJ7_TEAMS,CJ7_GROUP_MATCHES} from '../modules/pickem-core.mjs';
const fantasy = JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json',import.meta.url)));
const scout = JSON.parse(readFileSync(new URL('../scout-cj7.json',import.meta.url)));
const byName = new Map(scout.participants.map(player => [normalizeNickname(player.name),player]));

test('all six official rosters match five scout profiles, PR totals and five dated opponents', () => {
  const seen = new Set();
  for (const team of CJ7_TEAMS) {
    const roster = fantasy.players.filter(player => player.real_team === team.name).map(player => ({...player,scout:byName.get(normalizeNickname(player.nickname))}));
    assert.equal(roster.length,5);
    assert.equal(Math.round(roster.reduce((sum,player) => sum+player.pr,0)*1000),team.pr);
    for (const player of roster) { assert.ok(player.scout,player.nickname); assert.ok(!seen.has(player.nickname)); seen.add(player.nickname); }
    const matches = CJ7_GROUP_MATCHES.filter(match => [match.home,match.away].includes(team.id));
    assert.equal(matches.length,5);
    assert.equal(new Set(matches.map(match => match.home === team.id ? match.away : match.home)).size,5);
    assert.ok(matches.every(match => Number.isFinite(Date.parse(match.scheduledAt))));
    for (const timeframe of ['3m','6m','1y']) {
      const analysis = teamAnalysis(roster.map(player => ({...player,scout:{...player.scout,...player.scout.statsByTimeframe[timeframe]}})));
      assert.equal(analysis.coverage,5);
      assert.equal(analysis.maps.length,7);
      assert.ok(analysis.maps.every(map => map.coverage === 5 && map.rating > 0 && map.adr > 0));
      assert.equal(Object.values(analysis.roles).reduce((sum,value) => sum+value,0),5);
    }
  }
  assert.equal(seen.size,30);
});

test('aggregates actual wins and duel counts; does not average percentages or invent missing values', () => {
  const roster = [
    {nickname:'One',scout:{statsCJ:{rating:1.2},tactical:{firstKills:10,firstDeaths:0},maps:{x:{id:'x',name:'X',matches:10,wins:10,avgRating:1.2,avgAdr:80}},playstyle:{archetype:'Entry Fragger'},nemesis:{amuletoNickname:'two',amuletoWinRate:75}}},
    {nickname:'Two',scout:{statsCJ:{rating:null},tactical:{firstKills:0,firstDeaths:30},maps:{x:{id:'x',name:'X',matches:90,wins:0,avgRating:0.8,avgAdr:60}},playstyle:{archetype:'Suporte Utilitário'}}},
    {nickname:'Three'},
  ];
  const analysis=teamAnalysis(roster);
  assert.equal(analysis.rating,1.2);
  assert.equal(analysis.openingRate,25);
  assert.equal(analysis.maps[0].winRate,10);
  assert.equal(analysis.maps[0].rating,1);
  assert.equal(analysis.maps[0].coverage,2);
  assert.equal(analysis.clutches,null);
  assert.match(analysis.insights.join(' '),/Leitura parcial/);
  const empty=teamAnalysis([{nickname:'Unknown'}]);
  assert.equal(empty.rating,null);
  assert.equal(empty.openingRate,null);
  assert.equal(empty.maps.length,0);
});

test('reports archetype composition and tactical role insights', () => {
  const rosterFor=name => fantasy.players.filter(player => player.real_team === name).map(player => ({...player,scout:byName.get(normalizeNickname(player.nickname))}));
  assert.match(teamAnalysis(rosterFor('iAgoLas')).insights.join(' '),/Sem entry/);
});
