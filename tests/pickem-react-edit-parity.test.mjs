// Paridade da EDIÇÃO: src/lib/pickem/edit.mjs × legado modules/pickem.js (vm, relógio fixo).
// Mesma sequência de cliques → mesmos picks, mesma ordem de desempate, mesmo rascunho em
// localStorage (store), e o MESMO payload enviado ao cliente (RPC cj7_pickem_save_stage). Sem rede.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import * as core from '../modules/pickem-core.mjs';
import * as results from '../modules/pickem-results.mjs';
import * as official from '../modules/pickem-official-standings.mjs';
import * as ed from '../src/lib/pickem/edit.mjs';

const require = createRequire(import.meta.url);
const realNow = Date.now;
test.afterEach(() => { Date.now = realNow; });
const registry = require('../modules/cj7-match-results.js');
const source = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');
const USER = {id: 'u1', email: 'teste@x.com', user_metadata: {username: 'teste'}};

function memStore() {
  const m = new Map(); const log = [];
  return {m, log,
    read: id => m.get(id) || [],
    persist: (id, o) => { m.set(id, o.slice()); log.push(['persist', o.slice()]); return true; },
    clear: id => { m.delete(id); log.push(['clear']); },
  };
}

function legacy(nowIso, {fantasyRounds = null, settings = null, saved = null, store, saveImpl}) {
  const NOW = Date.parse(nowIso);
  Date.now = () => NOW;
  class FixedDate extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
  const calls = [];
  const code = source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
    .replace(/^import\s+['"][^'"]+['"];?/gm, '')
    .replace(/window\.Pickem\s*=\s*\{renderInto\};/, '')
    + `\n;globalThis.__init = (s) => { fantasyRounds = s.fantasyRounds; fantasyRoundsLoaded = true; settings = s.settings; settingsLoaded = true;
        previousGroupLockState = isGroupTieOrderLocked(fantasyRounds); currentUserId = 'u1'; loadedUserId = 'u1'; savedEntry = s.saved;
        const r = restorePickemWithPendingTieOrder('u1', s.saved?.picks || emptyPickem()); picks = r.picks; groupTieOrderPending = r.pending; groupTieOrderDraftStored = r.draftStored; stageSelectedByUser = true; activeStage = s.stage || 'group'; };
       globalThis.__click = (data) => handleClick({target:{closest:()=>({dataset:data, disabled:false, hasAttribute:k=>k.replace(/^data-/,'').replace(/-([a-z])/g,(_,c)=>c.toUpperCase()) in data})}}, globalThis.__c);
       globalThis.__save = () => savePickem(globalThis.__c);
       globalThis.__state = () => ({picks: JSON.parse(JSON.stringify(picks)), pending: groupTieOrderPending, draftStored: groupTieOrderDraftStored, formError, saved: savedEntry});`;
  const container = {isConnected: false, innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, contains: () => false, addEventListener() {}};
  const sandbox = {
    console, Date: FixedDate, Math, String, Number, Boolean, Array, Object, JSON, Intl, Map, Set, Promise, Error, AbortController,
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    document: {activeElement: null, createElement: () => ({})}, navigator: {},
    window: {CJPortalLoading: {start() {}, stop() {}}},
    ...core, ...results, ...official,
    clearPendingGroupTieOrder: id => store.clear(id), persistPendingGroupTieOrder: (id, o) => store.persist(id, o), readPendingGroupTieOrder: id => store.read(id),
    createPickemClient: () => ({save: async (st, p) => { calls.push([st, JSON.parse(JSON.stringify(p))]); return saveImpl(st, p); }}),
    readPickemSession: () => ({access_token: 't', user: USER}),
    isAdminSession: () => false, verifyAdminSession: async () => false,
    generatePickemPdfBlob: async () => null, renderIconHTML: () => '',
  };
  sandbox.globalThis = sandbox; sandbox.__c = container; sandbox.CJ7MatchResults = registry;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  ctx.__init({fantasyRounds, settings, saved});
  return {ctx, calls, NOW};
}

function react(NOW, {fantasyRounds = null, settings = null, saved = null, store, saveImpl}) {
  const calls = [];
  const c = {userId: 'u1', settings, fantasyRounds, now: NOW, store};
  const client = {save: async (st, p) => { calls.push([st, JSON.parse(JSON.stringify(p))]); return saveImpl(st, p); }};
  let s = ed.initialEditState();
  const r = ed.restoreWithPending('u1', saved?.picks || core.emptyPickem(), c);
  s = {...s, savedEntry: saved, ...r};
  return {get s() { return s; }, set s(v) { s = v; }, c, client, calls};
}

const FANTASY = [
  {number: 1, deadline: '2026-10-18T18:30:00-03:00'}, {number: 2, deadline: '2026-10-25T18:30:00-03:00'},
  {number: 3, deadline: '2026-11-08T18:30:00-03:00'}, {number: 4, deadline: '2026-11-15T18:30:00-03:00'},
  {number: 5, deadline: '2026-11-22T18:30:00-03:00'},
];
const ALL_DRAW = Object.fromEntries(core.CJ7_GROUP_MATCHES.map(m => [m.id, 'draw']));
const okSave = (st, p) => ({entry: [{username: 'teste', picks: {...p, playoffs: {}}, updated_at: '2026-10-23T03:00:00Z'}], groupTieOrderSaved: true});
const noTieSave = (st, p) => ({entry: [{username: 'teste', picks: {group: p.group, groupTieOrder: [], playoffs: {}}, updated_at: '2026-10-23T03:00:00Z'}], groupTieOrderSaved: false});
const fallbackFail = () => { const e = new Error('falhou'); e.groupTieOrderCompatibilityFallback = true; throw e; };

const SCENARIOS = [
  ['salvar normal', okSave], ['servidor sem desempate (rascunho local)', noTieSave], ['falha no fallback', fallbackFail],
];

for (const nowIso of ['2026-10-17T12:00:00-03:00', '2026-10-23T00:00:00-03:00']) for (const fantasyRounds of [null, FANTASY]) for (const [name, saveImpl] of SCENARIOS) {
  test(`edição + salvar (${name}) igual ao legado · ${nowIso} fantasy=${fantasyRounds ? 'sim' : 'fallback'}`, async () => {
    const saved = {username: 'teste', picks: {group: ALL_DRAW, groupTieOrder: [], playoffs: {}}, updated_at: '2026-10-17T10:00:00-03:00'};
    const s1 = memStore(), s2 = memStore();
    const L = legacy(nowIso, {fantasyRounds, saved, store: s1, saveImpl});
    const R = react(L.NOW, {fantasyRounds, saved, store: s2, saveImpl});
    // Mesmos cliques: troca 2 resultados (rodadas abertas ou não) e mexe no desempate.
    const clicks = [
      {pickType: 'group', pickId: 'r1-1', teamId: core.CJ7_GROUP_MATCHES[0].home},
      {pickType: 'group', pickId: 'r5-3', teamId: core.CJ7_GROUP_MATCHES[14].away},
      {pickType: 'group', pickId: 'r4-1', teamId: core.CJ7_GROUP_MATCHES[9].home},
    ];
    for (const c of clicks) { await L.ctx.__click(c); R.s = ed.applyPick(R.s, c, R.c); }
    assert.deepEqual(R.s.picks, L.ctx.__state().picks);
    const block = core.getGroupTieBlocks(R.s.picks)[0];
    if (block) {
      const mv = {teamId: block.order[1], points: block.points, direction: 'up'};
      await L.ctx.__click({tieOrderMove: mv.teamId, tiePoints: String(mv.points), tieDirection: 'up'});
      R.s = ed.moveTie(R.s, mv, R.c);
      assert.deepEqual(R.s.picks, L.ctx.__state().picks, 'desempate');
    }
    await L.ctx.__save();
    R.s = await ed.savePickemStage(R.s, 'group', R.c, R.client, 'teste');
    assert.deepEqual(R.calls, L.calls, 'payload enviado ao RPC');
    const ls = L.ctx.__state();
    assert.deepEqual(R.s.picks, ls.picks);
    assert.equal(R.s.pending, ls.pending);
    assert.equal(R.s.draftStored, ls.draftStored);
    assert.equal(R.s.formError, ls.formError);
    assert.deepEqual([...s2.m], [...s1.m], 'rascunho localStorage');
  });
}

test('rascunho pendente no navegador é restaurado como no legado', () => {
  const s1 = memStore(), s2 = memStore();
  const drawsR1 = {...ALL_DRAW};
  const saved = {picks: {group: drawsR1, groupTieOrder: [], playoffs: {}}};
  const order = core.getGroupTieBlocks(core.normalizePickem(saved.picks))[0];
  const pend = order ? [{points: order.points, teamIds: order.order.slice().reverse()}] : [];
  s1.m.set('u1', pend); s2.m.set('u1', pend);
  const L = legacy('2026-10-17T12:00:00-03:00', {saved, store: s1, saveImpl: okSave});
  const R = react(L.NOW, {saved, store: s2, saveImpl: okSave});
  const ls = L.ctx.__state();
  assert.deepEqual(R.s.picks, ls.picks); assert.equal(R.s.pending, ls.pending); assert.equal(R.s.draftStored, ls.draftStored);
});

test('seeds: validação de publicação', () => {
  assert.match(ed.validateSeedPublish(['a'], null, ed.PLAYOFF_RELEASE_NOT_BEFORE - 1), /após o último jogo/);
  assert.match(ed.validateSeedPublish(['x', 'x', 'y', 'z'], null, ed.PLAYOFF_RELEASE_NOT_BEFORE + 1), /quatro times/);
  const ids = core.CJ7_TEAMS.map(t => t.id);
  assert.equal(ed.validateSeedPublish(ids.slice(0, 4), null, ed.PLAYOFF_RELEASE_NOT_BEFORE + 1), '');
  assert.equal(ed.validateSeedPublish(ids, {group_standings_supported: true}, ed.PLAYOFF_RELEASE_NOT_BEFORE + 1), '');
});
