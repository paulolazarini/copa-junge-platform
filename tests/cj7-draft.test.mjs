import test from 'node:test';
import assert from 'node:assert/strict';
import {CJ7_CAPTAINS, CJ7_PLAYERS} from '../modules/cj7-community-stats.mjs';
import {
  CJ7_DRAFT_VERSION,
  CJ7_DRAW_WEIGHTS,
  applyDraftPick,
  createDraftState,
  decodeLegacySimulation,
  deriveDraft,
  drawInitialOrder,
  encodeLegacySimulation,
  isValidSimulation,
  materializeSimulation,
  moveManualCaptain,
  resetDraft,
  restoreDraft,
  setDraftMode,
  setManualOrder,
  simulationIdFromToken,
  simulationIdToToken,
  simulationTeams,
  startDraft,
  undoDraft,
} from '../modules/cj7-draft.mjs';

// Fixtures copied from main@8f1aca2:test-draft.cjs; they exercise the historical rule sets.
const V1 = {
  id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', version:'cj7-v1', mode:'manual', initial_order:[5,3,2,1,4,0],
  picks:[{team:5,player:0},{team:3,player:1},{team:2,player:2},{team:1,player:3},{team:4,player:4},{team:0,player:5},{team:0,player:18},{team:4,player:19},{team:1,player:20},{team:2,player:21},{team:3,player:22},{team:5,player:23},{team:0,player:6},{team:4,player:7},{team:2,player:8},{team:1,player:9},{team:3,player:10},{team:5,player:11},{team:1,player:12},{team:3,player:13},{team:2,player:14},{team:0,player:15},{team:4,player:16},{team:5,player:17}],
};
const V2 = {...V1, id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', version:'cj7-v2', picks:[...V1.picks.slice(0,18),{team:4,player:12},{team:1,player:13},{team:3,player:14},{team:2,player:15},{team:0,player:16},{team:5,player:17}]};
const V3 = {...V1, id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc', version:'cj7-v3', picks:[...V1.picks.slice(0,8),{team:2,player:20},{team:3,player:21},{team:1,player:22},{team:5,player:23},{team:0,player:6},{team:4,player:7},{team:1,player:8},{team:2,player:9},{team:3,player:10},{team:5,player:11},{team:4,player:12},{team:3,player:13},{team:0,player:14},{team:2,player:15},{team:1,player:16},{team:5,player:17}]};

function completeDraft(mode = 'manual', order = [5,3,2,1,4,0]) {
  let state = setDraftMode(createDraftState(), mode);
  if (mode === 'manual') state = setManualOrder(state, order);
  state = startDraft(state, () => 0);
  while (state.picks.length < 24) {
    const draft = deriveDraft(state);
    state = applyDraftPick(state, draft.currentTeam, draft.availablePlayers[0]);
  }
  return state;
}

test('uses the public IDs, current simulator PRs, pots and fixed draw weights', () => {
  assert.deepEqual(CJ7_CAPTAINS, [
    {name:'umone1',pr:1.154}, {name:'iAgoLas',pr:1.140}, {name:'daftzera',pr:1.127},
    {name:'LBasqueira',pr:1.138}, {name:'JubalecsTTV',pr:1.146}, {name:'imb4',pr:1.103},
  ]);
  assert.deepEqual(CJ7_PLAYERS.map(({name,pr,pote}) => [name,pr,pote]), [
    ['rhandreco',1.594,1], ['nollan9',1.421,1], ['LEON1D4S',1.409,1], ['Pauletovski',1.423,1],
    ['bobz1k4hs',1.387,1], ['Snoop-D0gg',1.255,2], ['Roxu__',1.259,1], ['L1TTLE-xddd',0.986,2],
    ['polippera',1.144,2], ['Mromanino',1.143,3], ['R1tzx',1.128,3], ['tohru_sc',1.107,3],
    ['dhigo92',1.071,4], ['jungee-',1.010,4], ['Cissuu',0.972,4], ['caiosergioo',0.955,4],
    ['pedr0bear',0.953,4], ['_hoTz',0.888,4], ['zorKk',0.887,5], ['KgAdOo',0.883,5],
    ['mwtheus',0.885,5], ['MedzR',0.866,5], ['Leo1800',0.858,5], ['SnalpinhA',0.846,5],
  ]);
  assert.deepEqual(CJ7_DRAW_WEIGHTS, [13,13,17.4,17.4,17.4,21.7]);
  assert.deepEqual(CJ7_PLAYERS[6], {name:'Roxu__',pr:1.259,pote:1});
  assert.deepEqual(CJ7_PLAYERS[5], {name:'Snoop-D0gg',pr:1.255,pote:2});
  assert.deepEqual(CJ7_PLAYERS[7], {name:'L1TTLE-xddd',pr:0.986,pote:2});
  assert.deepEqual(CJ7_PLAYERS.map(player => player.pote), [1,1,1,1,1,2,1,2,2,3,3,3,4,4,4,4,4,4,5,5,5,5,5,5]);
});

test('weighted draw covers the 999 fixed tenths and draws without replacement', () => {
  const counts = [0,0,0,0,0,0];
  for (let ticket = 0; ticket < 999; ticket++) {
    let calls = 0;
    const order = drawInitialOrder(() => calls++ === 0 ? (ticket + 0.5) / 999 : 0);
    counts[order[0]]++;
    assert.equal(new Set(order).size, 6);
  }
  assert.deepEqual(counts, [130,130,174,174,174,217]);
  const samples = [0.999, 0.23, 0, 0, 0, 0];
  assert.deepEqual(drawInitialOrder(() => samples.shift()), [5,1,0,2,3,4]);
  for (const sample of [-0.1, 1, Number.NaN]) assert.throws(() => drawInitialOrder(() => sample), /random sample/);
});

test('manual setup swaps a permutation and rejects invalid inputs without mutation', () => {
  const initial = setDraftMode(createDraftState(), 'manual');
  const moved = moveManualCaptain(initial, 0, 5);
  assert.deepEqual(moved.manualOrder, [5,1,2,3,4,0]);
  assert.deepEqual(initial.manualOrder, [0,1,2,3,4,5]);
  const invalidOrders = [[0,1,2,3,4], [0,0,2,3,4,5], [0,1,2,3,4,9], [0,1,2,3,4,4.5]];
  for (const order of invalidOrders) assert.throws(() => setManualOrder(initial, order), /manual order/);
  assert.throws(() => setDraftMode(initial, 'snake'), /draft mode/);
  assert.deepEqual(initial, {mode:'manual',manualOrder:[0,1,2,3,4,5],initialOrder:[],picks:[],status:'setup'});
  assert.deepEqual(startDraft(setManualOrder(initial, moved.manualOrder)).initialOrder, moved.manualOrder);
});

test('PR and manual modes complete 24 unique picks in four rounds with integer totals', () => {
  for (const mode of ['pr', 'manual']) {
    const state = completeDraft(mode);
    const draft = deriveDraft(state);
    assert.equal(state.status, 'complete');
    assert.equal(state.picks.length, 24);
    assert.equal(new Set(state.picks.map(pick => pick.player)).size, 24);
    assert.equal(draft.round, 4);
    assert.equal(draft.currentTeam, null);
    assert.equal(draft.roundOrders.length, 4);
    for (const team of draft.teams) {
      assert.equal(team.players.length, 4);
      assert.deepEqual(team.players.map(id => CJ7_PLAYERS[id].pote).slice(0,2), [1,5]);
      assert.ok(team.players.slice(2).every(id => CJ7_PLAYERS[id].pote >= 2 && CJ7_PLAYERS[id].pote <= 4));
      assert.equal(Number.isSafeInteger(team.score), true);
    }
  }
});

test('rounds 2–4 sort by lower integer score with stable team-ID ties', () => {
  let state = startDraft(setDraftMode(createDraftState(), 'manual'));
  for (const player of [2,3,0,1,4,6]) state = applyDraftPick(state, deriveDraft(state).currentTeam, player);
  const afterSix = deriveDraft(state);
  assert.equal(afterSix.teams[0].score, 2563);
  assert.equal(afterSix.teams[1].score, 2563);
  assert.ok(afterSix.order.indexOf(0) < afterSix.order.indexOf(1));
  for (const boundary of [12,18]) {
    while (state.picks.length < boundary) {
      const draft = deriveDraft(state);
      state = applyDraftPick(state, draft.currentTeam, draft.availablePlayers[0]);
    }
    const draft = deriveDraft(state);
    const expected = draft.teams.toSorted((a,b) => a.score - b.score || a.id - b.id).map(team => team.id);
    assert.deepEqual(draft.order, expected);
  }
});

test('rejects pre-start, wrong-pot, out-of-turn, duplicate and post-completion picks', () => {
  const setup = createDraftState();
  assert.throws(() => applyDraftPick(setup, 0, 0), /draft pick/);
  let state = startDraft(setDraftMode(setup, 'manual'));
  assert.throws(() => applyDraftPick(state, 0, 18), /draft pick/);
  assert.throws(() => applyDraftPick(state, 1, 0), /draft pick/);
  state = applyDraftPick(state, 0, 0);
  assert.throws(() => applyDraftPick(state, 1, 0), /draft pick/);
  const complete = completeDraft();
  assert.throws(() => applyDraftPick(complete, 0, 0), /draft pick/);
  assert.equal(complete.picks.length, 24);
});

test('undo and checkpoints rebuild every derived field from the retained prefix', () => {
  const complete = completeDraft();
  const originalOrder = [...complete.initialOrder];
  for (const checkpoint of [23,18,12,6,5,1,0]) {
    const restored = restoreDraft(complete, checkpoint);
    const draft = deriveDraft(restored);
    assert.deepEqual(restored.initialOrder, originalOrder);
    assert.deepEqual(restored.picks, complete.picks.slice(0, checkpoint));
    assert.equal(draft.teams.reduce((total, team) => total + team.players.length, 0), checkpoint);
    assert.equal(draft.availablePlayers.length, checkpoint < 6 ? 6 - checkpoint : checkpoint < 12 ? 12 - checkpoint : 24 - checkpoint);
    assert.equal(draft.round, Math.floor(checkpoint / 6) + 1);
    assert.equal(draft.turnIndex, checkpoint % 6);
    assert.equal(draft.currentTeam, draft.order[draft.turnIndex]);
    for (const team of draft.teams) {
      const expected = Math.round(CJ7_CAPTAINS[team.id].pr * 1000) + restored.picks.filter(pick => pick.team === team.id).reduce((sum, pick) => sum + Math.round(CJ7_PLAYERS[pick.player].pr * 1000), 0);
      assert.equal(team.score, expected);
    }
  }
  assert.equal(undoDraft(restoreDraft(complete, 0)).picks.length, 0);
  assert.equal(undoDraft(complete).picks.length, 23);
  assert.throws(() => restoreDraft(complete, -1), /checkpoint/);
  assert.throws(() => restoreDraft(complete, 25), /checkpoint/);
});

test('reset returns the exact PR setup state', () => {
  assert.deepEqual(resetDraft(completeDraft()), createDraftState());
});

test('materializes v4 and validates the traceable v1–v4 fixtures', () => {
  const state = completeDraft();
  const v4 = materializeSimulation(state, 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  assert.equal(v4.version, CJ7_DRAFT_VERSION);
  assert.equal(isValidSimulation(v4), true);
  for (const fixture of [V1,V2,V3]) assert.equal(isValidSimulation(fixture), true);

  const bad = value => assert.equal(isValidSimulation(value), false);
  bad({...v4, id:'invalid'});
  bad({...v4, version:'cj7-v5'});
  bad({...v4, mode:'snake'});
  bad({...v4, initial_order:[0,0,2,3,4,5]});
  bad({...v4, picks:v4.picks.slice(0,23)});
  bad({...v4, picks:[...v4.picks,{team:0,player:0}]});
  bad({...v4, picks:v4.picks.map((pick,index) => index === 0 ? {...pick,team:(pick.team + 1) % 6} : pick)});
  bad({...v4, picks:v4.picks.map((pick,index) => index === 1 ? {...pick,player:v4.picks[0].player} : pick)});
  bad({...v4, picks:v4.picks.map((pick,index) => index === 0 ? {...pick,player:18} : pick)});
  bad({...V3, version:'cj7-v4'});
  bad({...V1, version:'cj7-v2'});
  assert.throws(() => materializeSimulation(restoreDraft(state, 23), v4.id), /Incomplete/);
});

test('historical result teams use current PR without mutating stored payloads', () => {
  for (const fixture of [V1,V2,V3]) {
    const snapshot = structuredClone(fixture);
    const teams = simulationTeams(fixture);
    assert.deepEqual(fixture, snapshot);
    assert.equal(teams.length, 6);
    assert.ok(teams.every(team => team.picks.length === 4 && Number.isSafeInteger(team.score)));
    assert.deepEqual(teams.flatMap(team => team.picks.map(pick => pick.data.name)).sort(), CJ7_PLAYERS.map(player => player.name).sort());
  }
  assert.equal(simulationTeams(V1)[4].score, 5355);
});

test('compact UUID codec round-trips canonically and rejects malformed values', () => {
  const id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const token = simulationIdToToken(id);
  assert.equal(token.length, 22);
  assert.equal(simulationIdFromToken(token), id);
  for (const bad of ['', 'invalid', `${token}!`, 'AAAAAAAAAAAAAAAAAAAAAB']) assert.throws(() => simulationIdFromToken(bad));
  assert.throws(() => simulationIdToToken('not-a-uuid'));
});

test('legacy hash codec round-trips, enforces limits and returns only public fields', () => {
  for (const fixture of [V1,V2,V3,materializeSimulation(completeDraft(), 'dddddddd-dddd-4ddd-8ddd-dddddddddddd')]) {
    assert.deepEqual(decodeLegacySimulation(encodeLegacySimulation(fixture)), fixture);
  }
  const extended = {...V1, html:'<script>alert(1)</script>', secret:'no', picks:V1.picks.map(pick => ({...pick, name:'ignored'}))};
  const extendedToken = Buffer.from(JSON.stringify(extended)).toString('base64url');
  assert.deepEqual(decodeLegacySimulation(extendedToken), V1);
  for (const bad of ['', '!!invalid', 'A'.repeat(4001), Buffer.from('{bad json').toString('base64url')]) assert.throws(() => decodeLegacySimulation(bad));
});
