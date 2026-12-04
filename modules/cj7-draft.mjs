import {CJ7_CAPTAINS, CJ7_PLAYERS} from './cj7-community-stats.mjs';

export const CJ7_DRAFT_VERSION = 'cj7-v4';
export const CJ7_DRAW_WEIGHTS = Object.freeze([13, 13, 17.4, 17.4, 17.4, 21.7]);

const DEFAULT_ORDER = Object.freeze(CJ7_CAPTAINS.map((_, id) => id));
const VERSIONS = new Set(['cj7-v1', 'cj7-v2', 'cj7-v3', CJ7_DRAFT_VERSION]);
const MODES = new Set(['pr', 'manual']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENT_CAPTAIN_SCORES = CJ7_CAPTAINS.map(captain => Math.round(captain.pr * 1000));
const CURRENT_PLAYER_SCORES = CJ7_PLAYERS.map(player => Math.round(player.pr * 1000));
const LEGACY_CAPTAIN_SCORES = [1154, 1150, 1138, 1137, 1135, 1111];
const LEGACY_PLAYER_SCORES = [1594, 1434, 1410, 1393, 1374, 1292, 1236, 996, 1143, 1132, 1126, 1107, 1071, 1020, 972, 955, 953, 897, 896, 892, 868, 857, 850, 838];

const clonePicks = picks => picks.map(({team, player}) => ({team, player}));
const validOrder = order => Array.isArray(order) && order.length === CJ7_CAPTAINS.length
  && new Set(order).size === CJ7_CAPTAINS.length
  && order.every(id => Number.isInteger(id) && id >= 0 && id < CJ7_CAPTAINS.length);
const sortedTeamIds = scores => DEFAULT_ORDER.toSorted((a, b) => scores[a] - scores[b] || a - b);
const roundForPick = index => Math.floor(index / CJ7_CAPTAINS.length) + 1;
const validPot = (playerId, round, historical = false) => {
  const currentPot = CJ7_PLAYERS[playerId]?.pote;
  const pot = historical && playerId === 5 ? 1 : historical && playerId === 6 ? 2 : currentPot;
  return round === 1 ? pot === 1 : round === 2 ? pot === 5 : pot >= 2 && pot <= 4;
};

function replay(initialOrder, picks, {captainScores = CURRENT_CAPTAIN_SCORES, playerScores = CURRENT_PLAYER_SCORES, historical = false} = {}) {
  if (!validOrder(initialOrder) || !Array.isArray(picks) || picks.length > CJ7_PLAYERS.length) throw new Error('Invalid draft');
  const scores = [...captainScores];
  const playersByTeam = DEFAULT_ORDER.map(() => []);
  const roundOrders = [[...initialOrder]];
  const seen = new Set();
  let order = [...initialOrder];

  for (let index = 0; index < picks.length; index++) {
    if (index && index % CJ7_CAPTAINS.length === 0) {
      order = sortedTeamIds(scores);
      roundOrders.push(order);
    }
    const pick = picks[index];
    const round = roundForPick(index);
    if (!pick || !Number.isInteger(pick.team) || pick.team !== order[index % CJ7_CAPTAINS.length]
      || !Number.isInteger(pick.player) || pick.player < 0 || pick.player >= CJ7_PLAYERS.length
      || seen.has(pick.player) || !validPot(pick.player, round, historical)) throw new Error('Invalid draft');
    seen.add(pick.player);
    scores[pick.team] += playerScores[pick.player];
    playersByTeam[pick.team].push(pick.player);
  }
  return {scores, playersByTeam, roundOrders, seen, order};
}

function assertState(state) {
  if (!state || !MODES.has(state.mode) || !validOrder(state.manualOrder) || !['setup', 'drafting', 'complete'].includes(state.status)
    || !Array.isArray(state.initialOrder) || !Array.isArray(state.picks)) throw new Error('Invalid draft state');
  if (state.status === 'setup') {
    if (state.initialOrder.length || state.picks.length) throw new Error('Invalid draft state');
    return;
  }
  replay(state.initialOrder, state.picks);
  if ((state.status === 'complete') !== (state.picks.length === CJ7_PLAYERS.length)) throw new Error('Invalid draft state');
}

function publicSimulation(simulation) {
  return {
    id: simulation.id,
    version: simulation.version,
    mode: simulation.mode,
    initial_order: [...simulation.initial_order],
    picks: clonePicks(simulation.picks),
  };
}

export function createDraftState() {
  return {mode: 'pr', manualOrder: [...DEFAULT_ORDER], initialOrder: [], picks: [], status: 'setup'};
}

export function setDraftMode(state, mode) {
  assertState(state);
  if (state.status !== 'setup' || !MODES.has(mode)) throw new Error('Invalid draft mode');
  return {...state, mode};
}

export function setManualOrder(state, order) {
  assertState(state);
  if (state.status !== 'setup' || !validOrder(order)) throw new Error('Invalid manual order');
  return {...state, manualOrder: [...order]};
}

export function moveManualCaptain(state, position, captainId) {
  assertState(state);
  if (state.status !== 'setup' || !Number.isInteger(position) || position < 0 || position >= CJ7_CAPTAINS.length
    || !Number.isInteger(captainId) || captainId < 0 || captainId >= CJ7_CAPTAINS.length) throw new Error('Invalid manual order');
  const manualOrder = [...state.manualOrder];
  const previousPosition = manualOrder.indexOf(captainId);
  [manualOrder[position], manualOrder[previousPosition]] = [manualOrder[previousPosition], manualOrder[position]];
  return {...state, manualOrder};
}

export function drawInitialOrder(random = Math.random) {
  const remaining = CJ7_DRAW_WEIGHTS.map((weight, id) => ({id, weight}));
  const order = [];
  while (remaining.length) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new Error('Invalid random sample');
    let ticket = sample * remaining.reduce((sum, captain) => sum + captain.weight, 0);
    let index = 0;
    while (index < remaining.length - 1 && ticket >= remaining[index].weight) ticket -= remaining[index++].weight;
    order.push(remaining.splice(index, 1)[0].id);
  }
  return order;
}

export function startDraft(state, random = Math.random) {
  assertState(state);
  if (state.status !== 'setup') throw new Error('Draft already started');
  const initialOrder = state.mode === 'manual' ? [...state.manualOrder] : drawInitialOrder(random);
  return {...state, initialOrder, picks: [], status: 'drafting'};
}

export function deriveDraft(state) {
  assertState(state);
  if (state.status === 'setup') {
    return {status: 'setup', round: 0, turnIndex: 0, currentTeam: null, order: [], roundOrders: [], availablePlayers: [], teams: DEFAULT_ORDER.map(id => ({id, captain:CJ7_CAPTAINS[id], players:[], score:CURRENT_CAPTAIN_SCORES[id]}))};
  }
  const replayed = replay(state.initialOrder, state.picks);
  const complete = state.picks.length === CJ7_PLAYERS.length;
  const round = complete ? 4 : roundForPick(state.picks.length);
  const order = complete ? replayed.roundOrders.at(-1) : state.picks.length && state.picks.length % 6 === 0 ? sortedTeamIds(replayed.scores) : replayed.order;
  const roundOrders = state.picks.length && state.picks.length % 6 === 0 && !complete ? [...replayed.roundOrders, order] : replayed.roundOrders;
  const availablePlayers = CJ7_PLAYERS.map((_, id) => id).filter(id => !replayed.seen.has(id) && validPot(id, round));
  return {
    status: state.status,
    round,
    turnIndex: complete ? 6 : state.picks.length % 6,
    currentTeam: complete ? null : order[state.picks.length % 6],
    order: [...order],
    roundOrders: roundOrders.map(item => [...item]),
    availablePlayers,
    teams: DEFAULT_ORDER.map(id => ({id, captain:CJ7_CAPTAINS[id], players:[...replayed.playersByTeam[id]], score:replayed.scores[id]})),
  };
}

export function applyDraftPick(state, team, player) {
  const derived = deriveDraft(state);
  if (state.status !== 'drafting' || team !== derived.currentTeam || !derived.availablePlayers.includes(player)) throw new Error('Invalid draft pick');
  const picks = [...state.picks, {team, player}];
  return {...state, picks, status:picks.length === CJ7_PLAYERS.length ? 'complete' : 'drafting'};
}

export function restoreDraft(state, pickCount) {
  assertState(state);
  if (state.status === 'setup' || !Number.isInteger(pickCount) || pickCount < 0 || pickCount > state.picks.length) throw new Error('Invalid checkpoint');
  if (pickCount === state.picks.length) return state;
  return {...state, picks:state.picks.slice(0, pickCount), status:'drafting'};
}

export function undoDraft(state) {
  assertState(state);
  return state.status === 'setup' || state.picks.length === 0 ? state : restoreDraft(state, state.picks.length - 1);
}

export function resetDraft() {
  return createDraftState();
}

export function materializeSimulation(state, id) {
  assertState(state);
  if (state.status !== 'complete' || !UUID.test(id)) throw new Error('Incomplete draft');
  return {id, version:CJ7_DRAFT_VERSION, mode:state.mode, initial_order:[...state.initialOrder], picks:clonePicks(state.picks)};
}

export function isValidSimulation(simulation) {
  if (!simulation || !VERSIONS.has(simulation.version) || !MODES.has(simulation.mode) || typeof simulation.id !== 'string' || !UUID.test(simulation.id)
    || !validOrder(simulation.initial_order) || !Array.isArray(simulation.picks) || simulation.picks.length !== CJ7_PLAYERS.length) return false;
  const legacyPR = simulation.version === 'cj7-v1' || simulation.version === 'cj7-v2';
  const playerScores = legacyPR ? [...LEGACY_PLAYER_SCORES] : CURRENT_PLAYER_SCORES;
  if (simulation.version === 'cj7-v1') playerScores[7] = 1209;
  try {
    replay(simulation.initial_order, simulation.picks, {
      captainScores:legacyPR ? LEGACY_CAPTAIN_SCORES : CURRENT_CAPTAIN_SCORES,
      playerScores,
      historical:simulation.version !== CJ7_DRAFT_VERSION,
    });
    return true;
  } catch {
    return false;
  }
}

export function simulationIdToToken(id) {
  if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Invalid simulation ID');
  const bytes = id.replaceAll('-', '').match(/.{2}/g).map(byte => Number.parseInt(byte, 16));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function simulationIdFromToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(token)) throw new Error('Invalid simulation link');
  let hex;
  try {
    hex = Array.from(atob(`${token.replaceAll('-', '+').replaceAll('_', '/')}==`), char => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  } catch {
    throw new Error('Invalid simulation link');
  }
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  if (!UUID.test(id) || simulationIdToToken(id) !== token) throw new Error('Invalid simulation ID');
  return id;
}

export function encodeLegacySimulation(simulation) {
  if (!isValidSimulation(simulation)) throw new Error('Invalid draft');
  const token = btoa(JSON.stringify(publicSimulation(simulation))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  if (token.length > 4000) throw new Error('Invalid result link');
  return token;
}

export function decodeLegacySimulation(token) {
  if (typeof token !== 'string' || !token || token.length > 4000 || !/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('Invalid result link');
  let simulation;
  try {
    simulation = JSON.parse(atob(token.replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    throw new Error('Invalid result link');
  }
  if (!isValidSimulation(simulation)) throw new Error('Invalid draft');
  return publicSimulation(simulation);
}

export function simulationTeams(simulation) {
  if (!isValidSimulation(simulation)) throw new Error('Invalid draft');
  const teams = DEFAULT_ORDER.map(id => ({id, captain:CJ7_CAPTAINS[id], picks:[], score:CURRENT_CAPTAIN_SCORES[id]}));
  simulation.picks.forEach((pick, index) => {
    teams[pick.team].picks.push({player:pick.player, round:roundForPick(index), data:CJ7_PLAYERS[pick.player]});
    teams[pick.team].score += CURRENT_PLAYER_SCORES[pick.player];
  });
  return teams;
}
