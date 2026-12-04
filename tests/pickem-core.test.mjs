import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CJ7_GROUP_MATCHES,CJ7_PICKEM_DEADLINE,CJ7_ROUND_LABELS,CJ7_TEAMS,emptyPickem,getGroupTieBlocks,groupTieResolutionSummary,isGroupStageComplete,isPickemComplete,normalizePickem,
  groupResultName,projectStandings,projectStandingsUpToRound,projectedFinal,projectedSemifinals,officialSemifinals,setGroupTieOrder,
  validateGroupPicks,validateGroupTieOrders,validatePlayoffPicks,validatePickem,
} from '../modules/pickem-core.mjs';

function orderAllTies(picks, order = block => block.order) {
  for (const block of getGroupTieBlocks(picks)) {
    if (!block.ordered) assert.equal(setGroupTieOrder(picks,block.points,order(block)),true);
  }
}

test('official schedule is a 15-game round robin and group picks lock at game one', () => {
  assert.equal(CJ7_GROUP_MATCHES.length,15);
  assert.equal(CJ7_ROUND_LABELS.length,5);
  for (let round=1;round<=CJ7_ROUND_LABELS.length;round++) assert.equal(CJ7_GROUP_MATCHES.filter(match=>match.round===round).length,3);
  assert.equal(CJ7_TEAMS.length,6);
  for (const team of CJ7_TEAMS) assert.equal(CJ7_GROUP_MATCHES.filter(match => match.home === team.id || match.away === team.id).length,5);
  assert.equal(Date.parse(CJ7_GROUP_MATCHES[0].scheduledAt),Date.parse(CJ7_PICKEM_DEADLINE));
});

test('complete picks project the published semifinal bracket and a finalist champion', () => {
  const picks = emptyPickem();
  assert.equal(isGroupStageComplete(picks),false);
  assert.equal(validatePickem(picks).length,CJ7_GROUP_MATCHES.length);
  picks.playoffs.semifinal1 = CJ7_TEAMS[0].id;
  assert.equal(normalizePickem(picks).playoffs.semifinal1,null);
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  assert.equal(isGroupStageComplete(picks),true);
  orderAllTies(picks);
  const semifinals = projectedSemifinals(picks);
  picks.playoffs.semifinal1 = semifinals[0].home;
  picks.playoffs.semifinal2 = semifinals[1].away;
  picks.playoffs.champion = picks.playoffs.semifinal1;
  assert.equal(projectStandings(picks).length,6);
  assert.deepEqual(projectedFinal(picks),{home:picks.playoffs.semifinal1,away:picks.playoffs.semifinal2});
  assert.deepEqual(validatePickem(picks),[]);
  assert.equal(isPickemComplete(picks),true);
  picks.playoffs.champion = CJ7_TEAMS.find(team => ![picks.playoffs.semifinal1,picks.playoffs.semifinal2].includes(team.id)).id;
  assert.equal(isPickemComplete(picks),false);
});

test('group and playoff stages validate independently against published seeds', () => {
  const picks = emptyPickem();
  const seeds = ['jubalecsttv','iagolas','imb4','daftzera'];
  assert.deepEqual(officialSemifinals(seeds),[
    {id:'semifinal1',label:'Semifinal 1',home:'iagolas',away:'imb4'},
    {id:'semifinal2',label:'Semifinal 2',home:'jubalecsttv',away:'daftzera'},
  ]);
  assert.equal(validateGroupPicks(picks).length,15);
  assert.equal(validatePlayoffPicks(picks,seeds).length,3);
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  picks.playoffs.semifinal1 = 'imb4';
  picks.playoffs.semifinal2 = 'daftzera';
  picks.playoffs.champion = 'imb4';
  assert.deepEqual(validateGroupPicks(picks),[]);
  assert.deepEqual(validatePlayoffPicks(picks,seeds),[]);
  assert.equal(validatePlayoffPicks(picks,['jubalecsttv','iagolas','imb4','imb4']).length,1);
  assert.equal(normalizePickem({group:picks.group,playoffs:picks.playoffs},null).playoffs.semifinal1,null);
});

test('MD2 picks award one point per map: 2–0 gives 2/0 and 1–1 gives 1/1', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = 'draw';
  assert.deepEqual(validateGroupPicks(picks),[]);
  assert.equal(isGroupStageComplete(picks),true);
  assert.deepEqual(normalizePickem(picks,null).group,picks.group);
  assert.equal(groupResultName('draw'),'Empate (1–1)');
  assert.equal(groupResultName('imb4'),'SEMXOCAH');
  assert.equal(groupResultName(null),'—');
  for (const row of projectStandings(picks)) {
    assert.equal(row.points,5);
    assert.equal(row.wins,0);
  }
  picks.group['r1-1'] = 'imb4';
  const rows = projectStandings(picks);
  assert.equal(rows[0].id,'imb4');
  assert.equal(rows[0].points,6);
  assert.equal(rows[0].wins,1);
  assert.equal(rows.find(row => row.id === 'iagolas').points,4);

  const twoZero = emptyPickem();
  twoZero.group['r1-1'] = 'imb4';
  const twoZeroRows = projectStandings(twoZero);
  assert.equal(twoZeroRows.find(row => row.id === 'imb4').points,2);
  assert.equal(twoZeroRows.find(row => row.id === 'iagolas').points,0);
  twoZero.group['r1-1'] = 'draw';
  const drawRows = projectStandings(twoZero);
  assert.equal(drawRows.find(row => row.id === 'imb4').points,1);
  assert.equal(drawRows.find(row => row.id === 'iagolas').points,1);
});

test('two-team tie order changes only that points block and rejects teams from another score', () => {
  const picks = emptyPickem();
  picks.group['r1-1'] = 'imb4';
  picks.group['r1-3'] = 'daftzera';
  const tie = getGroupTieBlocks(picks).find(block => block.points === 2);
  assert.deepEqual(tie.teamIds,['daftzera','imb4']);
  assert.equal(tie.ordered,false);
  assert.equal(setGroupTieOrder(picks,2,['imb4','daftzera']),true);
  assert.equal(setGroupTieOrder(picks,2,['daftzera','iagolas']),false);
  const rows = projectStandings(picks);
  assert.deepEqual(rows.slice(0,2).map(row => row.id),['imb4','daftzera']);
  assert.equal(rows[0].tieStatus,'ordered');
  assert.equal(rows.find(row => row.id === 'iagolas').points,0);
  assert.equal(validateGroupTieOrders(picks).length,0); // incomplete group picks defer tie validation
});

test('multi-team tie persists through normalization and drives the projected semifinal seeds', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = 'draw';
  const block = getGroupTieBlocks(picks)[0];
  assert.equal(block.teamIds.length,6);
  const order = CJ7_TEAMS.map(team => team.id).reverse();
  assert.equal(setGroupTieOrder(picks,5,order),true);
  assert.deepEqual(validateGroupTieOrders(picks),[]);

  const restored = normalizePickem(JSON.parse(JSON.stringify(picks)));
  assert.deepEqual(restored.groupTieOrder,[{points:5,teams:order}]);
  assert.deepEqual(projectStandings(restored).map(row => row.id),order);
  assert.deepEqual(projectedSemifinals(restored),[
    {id:'semifinal1',label:'Semifinal 1',home:'lbasqueira',away:'daftzera'},
    {id:'semifinal2',label:'Semifinal 2',home:'umone1',away:'imb4'},
  ]);
});

test('changing outcomes invalidates a stale tie snapshot when the tied block moves to new points', () => {
  const picks = emptyPickem();
  picks.group['r1-1'] = 'imb4';
  picks.group['r1-3'] = 'daftzera';
  assert.equal(setGroupTieOrder(picks,2,['daftzera','imb4']),true);
  picks.group['r2-1'] = 'daftzera';
  picks.group['r2-3'] = 'imb4';
  const reconciled = normalizePickem(picks);
  assert.deepEqual(reconciled.groupTieOrder,[]);
  const updatedTie = getGroupTieBlocks(reconciled).find(block => block.points === 4);
  assert.deepEqual(updatedTie.teamIds,['daftzera','imb4']);
  assert.equal(updatedTie.ordered,false);
});

test('standings rank points before wins and reject invalid outcomes in groups and playoffs', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) {
    if ([match.home,match.away].includes('jubalecsttv')) picks.group[match.id] = 'draw';
  }
  picks.group['r2-2'] = 'iagolas';
  assert.equal(projectStandings(picks)[0].id,'jubalecsttv');
  picks.group['r1-1'] = 'jubalecsttv';
  assert.equal(normalizePickem(picks,null).group['r1-1'],null);
  assert.ok(validateGroupPicks(picks).length);
  const seeds = ['jubalecsttv','iagolas','imb4','daftzera'];
  picks.playoffs = {semifinal1:'draw',semifinal2:'daftzera',champion:'draw'};
  assert.ok(validatePlayoffPicks(picks,seeds).length);
  assert.equal(normalizePickem(picks,seeds).playoffs.semifinal1,null);
  assert.equal(normalizePickem(picks,seeds).playoffs.champion,null);
});


test('locked group ties use the existing deterministic order while saved manual orders remain definitive', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = 'draw';
  assert.equal(validateGroupTieOrders(picks).length,1);
  assert.equal(projectedSemifinals(picks).length,0);

  const finalized = {autoResolveTies:true};
  assert.deepEqual(validateGroupTieOrders(picks,finalized),[]);
  const expected = [...CJ7_TEAMS].sort((a,b) => a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base'})).map(team => team.id);
  const rows = projectStandings(picks,finalized);
  assert.deepEqual(rows.map(row => row.id),expected);
  assert.ok(rows.every(row => row.tieStatus === 'automatic'));
  assert.equal(getGroupTieBlocks(picks,5,finalized)[0].automatic,true);
  assert.deepEqual(projectedSemifinals(picks,finalized),[
    {id:'semifinal1',label:'Semifinal 1',home:expected[1],away:expected[2]},
    {id:'semifinal2',label:'Semifinal 2',home:expected[0],away:expected[3]},
  ]);
  assert.deepEqual(picks.groupTieOrder,[]);

  const manualOrder = [...expected].reverse();
  assert.equal(setGroupTieOrder(picks,5,manualOrder),true);
  assert.deepEqual(validateGroupTieOrders(picks,finalized),[]);
  assert.deepEqual(projectStandings(picks,finalized).map(row => row.id),manualOrder);
  assert.ok(projectStandings(picks,finalized).every(row => row.tieStatus === 'ordered' && row.tieSource === 'manual'));
  const block = getGroupTieBlocks(picks,5,finalized)[0];
  assert.equal(block.manualOrder,true);
  assert.equal(block.automatic,false);
});

test('tie warnings report pending, automatic, and persisted manual resolutions distinctly', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = 'draw';
  const openSummary = groupTieResolutionSummary(picks);
  assert.deepEqual({pending:openSummary.pendingCount,automatic:openSummary.automaticCount,manual:openSummary.manualCount},{pending:1,automatic:0,manual:0});

  const finalSummary = groupTieResolutionSummary(picks,{autoResolveTies:true});
  assert.deepEqual({pending:finalSummary.pendingCount,automatic:finalSummary.automaticCount,manual:finalSummary.manualCount},{pending:0,automatic:1,manual:0});
  assert.equal(finalSummary.blocks[0].automatic,true);

  const ordered = [...CJ7_TEAMS].reverse().map(team => team.id);
  assert.equal(setGroupTieOrder(picks,5,ordered),true);
  const preservedSummary = groupTieResolutionSummary(picks,{autoResolveTies:true});
  assert.deepEqual({pending:preservedSummary.pendingCount,automatic:preservedSummary.automaticCount,manual:preservedSummary.manualCount},{pending:0,automatic:0,manual:1});
  assert.deepEqual(preservedSummary.blocks[0].order,ordered);
});

test('projectStandingsUpToRound computes progressive standings for any round 1..5', () => {
  const picks = emptyPickem();
  // Round 1 matches: r1-1 (imb4 x iagolas), r1-2 (lbasqueira x jubalecsttv), r1-3 (umone1 x daftzera)
  picks.group['r1-1'] = 'imb4'; // 2 maps won = 2 points
  picks.group['r1-2'] = 'draw'; // lbasqueira (+1), jubalecsttv (+1)
  picks.group['r1-3'] = 'daftzera'; // 2 maps won = 2 points

  const r1Standings = projectStandingsUpToRound(picks, 1);
  assert.equal(r1Standings.length, 6);
  // The equal 2-point block uses neutral name order until the participant orders it.
  assert.equal(r1Standings[0].id, 'daftzera');
  assert.equal(r1Standings[0].points, 2);
  assert.equal(r1Standings[0].wins, 1);
  assert.equal(r1Standings[1].id, 'imb4');
  assert.equal(r1Standings[1].points, 2);
  assert.equal(r1Standings[1].wins, 1);
  assert.equal(r1Standings.find(t => t.id === 'lbasqueira').points, 1);
  assert.equal(r1Standings.find(t => t.id === 'jubalecsttv').points, 1);
  assert.equal(r1Standings.find(t => t.id === 'iagolas').points, 0);
  assert.equal(r1Standings.find(t => t.id === 'umone1').points, 0);

  // Round 2 picks should not affect Round 1 standings
  picks.group['r2-1'] = 'jubalecsttv';
  const r1StillSame = projectStandingsUpToRound(picks, 1);
  assert.equal(r1StillSame.find(t => t.id === 'jubalecsttv').points, 1);

  const r2Standings = projectStandingsUpToRound(picks, 2);
  assert.equal(r2Standings.find(t => t.id === 'jubalecsttv').points, 3);
});

