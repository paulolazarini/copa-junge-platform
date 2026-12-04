import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  CJ7_TEAMS, isValidPlayoffSeeds, teamName, teamLogo, emptyPickem, normalizePickem,
  projectStandings, officialSemifinals, projectedFinal, projectedSemifinals,
  getGroupTieBlocks, setGroupTieOrder, groupTieResolutionSummary, isGroupStageComplete,
  validateGroupPicks, validateGroupTieOrders, validatePlayoffPicks,
  getRoundDeadline, isRoundLocked, isGroupTieOrderLocked,
  CJ7_PICKEM_DEADLINE, CJ7_GROUP_MATCHES, CJ7_ROUND_LABELS, CJ7_PLAYOFF_PICKEM_DEADLINE, CJ7_PLAYOFFS,
} from '../modules/pickem-core.mjs';
import { validateOfficialGroupStandings, resolveOfficialGroupStandings } from '../modules/pickem-official-standings.mjs';

test('pickem.js: renders properly into container with all round markup and no errors', async () => {
  const source = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');

  // Build a minimal DOM container mock
  const elements = [];
  function createMockElement(tag = 'div') {
    const el = {
      tagName: tag.toUpperCase(),
      attributes: {},
      dataset: {},
      children: [],
      classList: {
        add() {},
        remove() {},
        contains: () => false,
      },
      innerHTML: '',
      textContent: '',
      setAttribute(k, v) { el.attributes[k] = v; },
      getAttribute(k) { return el.attributes[k] || null; },
      hasAttribute(k) { return k in el.attributes; },
      removeAttribute(k) { delete el.attributes[k]; },
      addEventListener() {},
      removeEventListener() {},
      contains() { return false; },
      querySelector(selector) {
        if (selector.includes('strong')) return createMockElement('strong');
        return createMockElement('div');
      },
      querySelectorAll() { return []; },
      focus() {},
    };
    elements.push(el);
    return el;
  }

  const container = createMockElement('div');

  // Strip imports/exports to run in VM context with mocked globals
  const codeWithoutImports = source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
    .replace(/^export\s+/gm, '')
    .replace(/window\.Pickem\s*=\s*\{renderInto\};/, '');

  const sandbox = {
    console,
    Date,
    Math,
    String,
    Number,
    Boolean,
    Array,
    Object,
    JSON,
    Intl,
    AbortController,
    clearInterval: () => {},
    setInterval: () => 1,
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    queueMicrotask: (fn) => fn(),
    document: {
      activeElement: null,
      createElement: createMockElement,
    },
    window: {
      CJ7SupabaseConfig: { url: 'http://127.0.0.1', anonKey: 'anon' },
      CJPortalLoading: { start() {}, stop() {} },
    },
    navigator: {},
    globalThis: {
      CJ7MatchResults: {},
    },
    // pickem-core exports
    CJ7_TEAMS,
    CJ7_PICKEM_DEADLINE,
    CJ7_GROUP_MATCHES,
    CJ7_ROUND_LABELS,
    CJ7_PLAYOFF_PICKEM_DEADLINE,
    CJ7_PLAYOFFS,
    isValidPlayoffSeeds,
    teamName,
    teamLogo,
    emptyPickem,
    normalizePickem,
    projectStandings,
    officialSemifinals,
    projectedFinal,
    projectedSemifinals,
    getGroupTieBlocks,
    setGroupTieOrder,
    groupTieResolutionSummary,
    isGroupStageComplete,
    validateGroupPicks,
    validateGroupTieOrders,
    validatePlayoffPicks,
    getRoundDeadline,
    isRoundLocked,
    isGroupTieOrderLocked,
    // official standings
    validateOfficialGroupStandings,
    resolveOfficialGroupStandings,
    // other modules
    clearPendingGroupTieOrder() {},
    createPickemClient: () => ({
      getSettings: async () => ({}),
      getMine: async () => null,
      getPublicEntries: async () => [],
      save: async () => ({ entry: {} }),
    }),
    persistPendingGroupTieOrder: () => true,
    readPendingGroupTieOrder: () => [],
    readPickemSession: () => ({ user: { id: 'test-user', user_metadata: { username: 'testador' } } }),
    isAdminSession: () => false,
    verifyAdminSession: async () => false,
    pickemResultFeedback: () => ({ state: 'pending', label: 'Aguardando jogo', detail: '' }),
    renderIconHTML: (name) => `<i data-icon="${name}"></i>`,
    drawShareImage: () => {},
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(codeWithoutImports, context);

  // Call renderInto
  assert.equal(typeof context.renderInto, 'function', 'renderInto must be a function');
  context.renderInto(container);

  // Validate container innerHTML
  const html = container.innerHTML;
  assert.ok(html.length > 500, 'Container innerHTML should be populated');
  assert.ok(html.includes('pickem-root'), 'Must include pickem-root');
  assert.ok(html.includes('Rodada 1'), 'Must include Rodada 1');
  assert.ok(html.includes('Rodada 5'), 'Must include Rodada 5');
  assert.ok(html.includes('pickem-round-badge'), 'Must include round badges');
  assert.ok(html.includes('Palpites abertos') || html.includes('Rodada encerrada'), 'Must include badge text');
  assert.ok(html.includes('r1-1'), 'Must include fixture r1-1');
  assert.ok(html.includes('r5-3'), 'Must include fixture r5-3');
  assert.ok(html.includes('Classificação projetada'), 'Must include standings');
  assert.ok(html.includes('Quem avança?'), 'Must include playoff qualifiers');
  assert.ok(html.includes('Fechamento das escolhas'), 'Must include countdown headline');

  // Verify functions exist
  assert.equal(typeof context.getClient, 'function');
  assert.equal(typeof context.restorePickemWithPendingTieOrder, 'function');
  assert.equal(typeof context.reconcileGroupLockTransition, 'function');
  assert.equal(typeof context.pendingTieOrderMessage, 'function');
});

test('pickem.js: future rounds with status FECHADA remain OPEN in the UI', async () => {
  const source = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');

  function createMockElement(tag = 'div') {
    const el = {
      tagName: tag.toUpperCase(),
      attributes: {},
      dataset: {},
      children: [],
      classList: { add() {}, remove() {}, contains: () => false },
      innerHTML: '',
      textContent: '',
      setAttribute(k, v) { el.attributes[k] = v; },
      getAttribute(k) { return el.attributes[k] || null; },
      hasAttribute(k) { return k in el.attributes; },
      removeAttribute(k) { delete el.attributes[k]; },
      addEventListener() {},
      removeEventListener() {},
      contains() { return false; },
      querySelector: () => createMockElement('div'),
      querySelectorAll: () => [],
      focus() {},
    };
    return el;
  }

  const container = createMockElement('div');
  const codeWithoutImports = source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
    .replace(/^export\s+/gm, '')
    .replace(/window\.Pickem\s*=\s*\{renderInto\};/, '');

  const fantasyRoundsFixture = [
    { number: 1, deadline: '2026-10-18T18:30:00-03:00', status: 'FINALIZADA' },
    { number: 2, deadline: '2026-10-25T18:30:00-03:00', status: 'ABERTA' },
    { number: 3, deadline: '2026-11-08T18:30:00-03:00', status: 'FECHADA' },
    { number: 4, deadline: '2026-11-15T18:30:00-03:00', status: 'FECHADA' },
    { number: 5, deadline: '2026-11-22T18:30:00-03:00', status: 'FECHADA' },
  ];

  const sandbox = {
    console, Date, Math, String, Number, Boolean, Array, Object, JSON, Intl, AbortController,
    clearInterval: () => {}, setInterval: () => 1, setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {},
    queueMicrotask: (fn) => fn(),
    document: { activeElement: null, createElement: createMockElement },
    window: { CJ7SupabaseConfig: {}, CJPortalLoading: { start() {}, stop() {} } },
    navigator: {},
    globalThis: { CJ7MatchResults: {} },
    CJ7_TEAMS, CJ7_PICKEM_DEADLINE, CJ7_GROUP_MATCHES, CJ7_ROUND_LABELS, CJ7_PLAYOFF_PICKEM_DEADLINE, CJ7_PLAYOFFS, isValidPlayoffSeeds,
    teamName, teamLogo, emptyPickem, normalizePickem, projectStandings, officialSemifinals, projectedFinal, projectedSemifinals,
    getGroupTieBlocks, setGroupTieOrder, groupTieResolutionSummary, isGroupStageComplete, validateGroupPicks, validateGroupTieOrders,
    validatePlayoffPicks, getRoundDeadline, isRoundLocked: (round, rounds) => isRoundLocked(round, rounds, Date.parse('2026-10-20T12:00:00-03:00')), isGroupTieOrderLocked, validateOfficialGroupStandings, resolveOfficialGroupStandings,
    clearPendingGroupTieOrder() {},
    createPickemClient: () => ({ getSettings: async () => ({}), getMine: async () => null, getPublicEntries: async () => [], save: async () => ({ entry: {} }) }),
    persistPendingGroupTieOrder: () => true,
    readPendingGroupTieOrder: () => [],
    readPickemSession: () => ({ user: { id: 'user-cj', user_metadata: { username: 'testador' } } }),
    isAdminSession: () => false,
    verifyAdminSession: async () => false,
    pickemResultFeedback: () => ({ state: 'pending', label: 'Aguardando', detail: '' }),
    renderIconHTML: () => '',
    drawShareImage: () => {},
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(codeWithoutImports, context);

  // Injetamos fantasyRounds simulando ensureFantasyRounds resolvido
  context.fantasyRounds = fantasyRoundsFixture;
  context.fantasyRoundsLoaded = true;

  context.renderInto(container);
  const html = container.innerHTML;

  // R1 deve estar travada ("Rodada encerrada")
  assert.ok(html.includes('Rodada 1</h3><span>18 e 19 out</span><span class="pickem-round-badge is-locked">Rodada encerrada</span>'));

  // R2, R3, R4 e R5 devem estar abertas no instante fixado acima.
  assert.ok(html.includes('Rodada 2</h3><span>25 e 26 out</span><span class="pickem-round-badge is-open">Palpites abertos</span>'));
  assert.ok(html.includes('Rodada 3</h3><span>08 e 09 nov</span><span class="pickem-round-badge is-open">Palpites abertos</span>'));
  assert.ok(html.includes('Rodada 4</h3><span>15 e 16 nov</span><span class="pickem-round-badge is-open">Palpites abertos</span>'));
  assert.ok(html.includes('Rodada 5</h3><span>22 e 23 nov</span><span class="pickem-round-badge is-open">Palpites abertos</span>'));

  // R3 tem status FECHADA no fantasy_rounds, mas os botões de opção de seus confrontos NÃO devem estar disabled
  // Vamos checar que o confronto r3-1 está com botões ativos (sem disabled)
  assert.match(html, /data-pick-id="r3-1"[^>]*data-team-id="lbasqueira"(?!.*disabled)/);
});
