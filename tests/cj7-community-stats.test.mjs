import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CJ7_CAPTAINS,
  CJ7_PLAYERS,
  communityStatsView,
  draftViewHref,
  formatCommunityFrequency,
  validateCommunityStats,
} from '../modules/cj7-community-stats.mjs';

const formations = Array.from({length:6}, (_,team) => ({team,players:[0,18,6,7],count:3}));

test('preserves the canonical RPC index order', () => {
  assert.deepEqual(CJ7_CAPTAINS.map(item => item.name), ['umone1','iAgoLas','daftzera','LBasqueira','JubalecsTTV','imb4']);
  assert.deepEqual(CJ7_PLAYERS.map(item => item.name), ['rhandreco','nollan9','LEON1D4S','Pauletovski','bobz1k4hs','Snoop-D0gg','Roxu__','L1TTLE-xddd','polippera','Mromanino','R1tzx','tohru_sc','dhigo92','jungee-','Cissuu','caiosergioo','pedr0bear','_hoTz','zorKk','KgAdOo','mwtheus','MedzR','Leo1800','SnalpinhA']);
});

test('validates the statistics trust boundary', () => {
  assert.deepEqual(validateCommunityStats({total:0,players:[],formations:[]}), {total:0,players:[],formations:[]});
  for (const invalid of [
    {total:-1,players:[],formations:[]},
    {total:4,players:null,formations:[]},
    {total:4,players:[{team:6,player:0,count:1}],formations:[]},
    {total:4,players:[{team:0,player:24,count:1}],formations:[]},
    {total:4,players:[{team:0,player:0,count:5}],formations:[]},
    {total:4,players:[],formations:[{team:0,players:[0,0,6,7],count:2}]},
    {total:4,players:[],formations:[{team:0,players:[0,18,6,7],count:5}]},
  ]) assert.throws(() => validateCommunityStats(invalid), /Invalid statistics/);
});

test('reproduces frequencies, top three, tie and zero total', () => {
  assert.equal(formatCommunityFrequency(3,4), '75%');
  assert.equal(formatCommunityFrequency(0,0), '0%');
  const data = {total:4,players:[{team:0,player:0,count:2}],formations:[
    ...formations,
    {team:0,players:[1,19,8,9],count:3},
    {team:0,players:[2,20,10,11],count:1},
    {team:0,players:[3,21,12,13],count:1},
  ]};
  const view = communityStatsView(data,0);
  assert.equal(view.likelyTeams.length,6);
  assert.equal(view.likelyTeams[0].tied,true);
  assert.equal(view.players.length,24);
  assert.equal(view.players[0].count,2);
  assert.equal(view.players.at(-1).count,0);
  assert.equal(view.formations.length,3);
});

test('normalizes Draft/Community URLs without dropping query or hash', () => {
  const community = draftViewHref('https://example.test/draft?season=SEASON_2&ref=qa&x=1#captains',true);
  assert.equal(community,'/draft?season=COPA_JUNGE_7&ref=qa&x=1&view=community#captains');
  assert.equal(draftViewHref(`https://example.test${community}`,false),'/draft?season=COPA_JUNGE_7&ref=qa&x=1#captains');
});
