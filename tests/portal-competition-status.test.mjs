import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {mergePortalSeasonsWithHistory} from '../modules/portal-header.js';

test('history edition lifecycle maps ongoing and active to active without marking them finished', () => {
  for (const [status,expected] of [['upcoming','upcoming'],['ongoing','active'],['active','active'],['finished','finished']]) {
    const result = mergePortalSeasonsWithHistory(
      [{key:'COPA_JUNGE_7',status:'finished',id:'existing-id',type:'tournament'}],
      [{id:'cj7',order:7,name:'Copa Junge 7',status}],
    );
    assert.equal(result[0].status,expected);
    assert.equal(result[0].id,'existing-id');
  }
});

test('R1 through R6 stay officially closed while the tournament continues toward the final', () => {
  const history = JSON.parse(readFileSync(new URL('../data/copa-junge-history.json',import.meta.url)));
  const registry = createRequire(import.meta.url)('../modules/cj7-match-results.js');
  const hub = createRequire(import.meta.url)('../modules/cj7-hub.js');
  const standings = createRequire(import.meta.url)('../modules/cj7-standings.js');
  const edition = history.editions.cj7;
  assert.equal(edition.status,'ongoing');
  assert.equal(edition.metadata.statusBadge,'Em andamento');
  assert(!edition.metadata.description.includes('ainda não começou'));
  assert.equal(mergePortalSeasonsWithHistory([], [edition])[0].status,'active');
  assert.equal(registry.matches.filter(result=>registry.isValidResult(result)).length,17);
  assert.deepEqual(registry.officiallyClosedRounds,[1, 2, 3, 4, 5, 6]);
  assert.equal(standings.roundProgress(hub.groupMatches,registry.matches,1,registry.officiallyClosedRounds).state,'closed');
  assert.equal(standings.roundProgress(hub.groupMatches,registry.matches,2,registry.officiallyClosedRounds).state,'closed');
  assert.equal(standings.roundProgress(hub.groupMatches,registry.matches,3,registry.officiallyClosedRounds).state,'closed');
  assert.equal(standings.roundProgress(hub.groupMatches,registry.matches,4,registry.officiallyClosedRounds).state,'closed');
  assert.equal(standings.roundProgress(hub.groupMatches,registry.matches,5,registry.officiallyClosedRounds).state,'closed');
  const table=standings.buildStandings(hub.teams,hub.groupMatches,registry.matches);
  assert.equal(table.completedMatchCount,15);
  assert.equal(table.pendingMatchCount,0);
});

test('merging active Copa status preserves league and finished historical editions', () => {
  const league = {key:'SEASON_2',status:'active',type:'league',order:0};
  const seasons = mergePortalSeasonsWithHistory([league], [
    {id:'cj7',order:7,name:'Copa Junge 7',status:'ongoing'},
    {id:'cj6',order:6,name:'Copa Junge 6',status:'finished'},
  ]);
  assert.deepEqual(seasons.find(season=>season.key==='SEASON_2'),league);
  assert.equal(seasons.find(season=>season.key==='COPA_JUNGE_6').status,'finished');
});
