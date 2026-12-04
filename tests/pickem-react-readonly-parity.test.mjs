// Paridade: view-model React (src/lib/pickem/readonly.mjs) × legado modules/pickem.js.
// O legado roda num vm com os módulos reais (pickem-core/pickem-results) e relógio fixo;
// comparamos o texto que ele renderiza com os dados do view-model. Sem rede, sem escrita.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import * as core from '../modules/pickem-core.mjs';
import * as results from '../modules/pickem-results.mjs';
import * as official from '../modules/pickem-official-standings.mjs';
import * as ro from '../src/lib/pickem/readonly.mjs';

const require = createRequire(import.meta.url);
const realNow = Date.now;
test.afterEach(() => { Date.now = realNow; });
const registry = require('../modules/cj7-match-results.js');
const source = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');

function legacyAt(nowIso, state = {}) {
  const NOW = Date.parse(nowIso);
  // pickem-core usa Date.now() do realm externo como default: fixa o relógio global também.
  Date.now = () => NOW;
  class FixedDate extends Date { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } }
  const code = source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '')
    .replace(/^import\s+['"][^'"]+['"];?/gm, '')
    .replace(/^export\s+/gm, '')
    .replace(/window\.Pickem\s*=\s*\{renderInto\};/, '')
    + `\n;globalThis.__set = s => { if ('picks' in s) picks = normalizePickem(s.picks); if ('publicEntries' in s) publicEntries = s.publicEntries;
       if ('settings' in s) settings = s.settings; if ('fantasyRounds' in s) fantasyRounds = s.fantasyRounds; };
       globalThis.__api = {publicTableMarkup, groupRoundsMarkup, standingsMarkup, projectedBracketMarkup, isLocked, entryDetailsMarkup};`;
  const sandbox = {
    console, Date: FixedDate, Math, String, Number, Boolean, Array, Object, JSON, Intl, Map, Set, Promise,
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    document: {activeElement: null, createElement: () => ({})}, navigator: {},
    window: {CJPortalLoading: {start() {}, stop() {}}},
    ...core, ...results, ...official,
    clearPendingGroupTieOrder() {}, createPickemClient: () => ({}), persistPendingGroupTieOrder: () => true,
    readPendingGroupTieOrder: () => [], readPickemSession: () => null,
    isAdminSession: () => false, verifyAdminSession: async () => false,
    generatePickemPdfBlob: async () => null, renderIconHTML: () => '',
  };
  sandbox.globalThis = sandbox;
  sandbox.CJ7MatchResults = registry;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  ctx.__set(state);
  return {api: ctx.__api, now: NOW};
}

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

const allHome = Object.fromEntries(core.CJ7_GROUP_MATCHES.map(m => [m.id, m.home]));
const allDraw = Object.fromEntries(core.CJ7_GROUP_MATCHES.map(m => [m.id, 'draw']));
const mixed = Object.fromEntries(core.CJ7_GROUP_MATCHES.map((m, i) => [m.id, [m.home, m.away, 'draw'][i % 3]]));
const ENTRIES = [
  {username: 'zeca', picks: {group: allHome, groupTieOrder: [], playoffs: {}}, updated_at: '2026-10-18T10:00:00-03:00'},
  {username: 'ana', picks: {group: allDraw, groupTieOrder: [], playoffs: {}}, updated_at: '2026-10-18T11:00:00-03:00'},
  {username: 'bia', picks: {group: mixed, groupTieOrder: [], playoffs: {}}, updated_at: '2026-10-18T12:00:00-03:00'},
];
const FANTASY = [
  {number: 1, deadline: '2026-10-18T18:30:00-03:00'}, {number: 2, deadline: '2026-10-25T18:30:00-03:00'},
  {number: 3, deadline: '2026-11-08T18:30:00-03:00'}, {number: 4, deadline: '2026-11-15T18:30:00-03:00'},
  {number: 5, deadline: '2026-11-22T18:30:00-03:00'},
];
const CLOCKS = ['2026-10-17T12:00:00-03:00', '2026-10-18T18:45:00-03:00', '2026-10-23T00:00:00-03:00', '2026-11-22T18:40:00-03:00', '2026-12-01T12:00:00-03:00'];

for (const nowIso of CLOCKS) for (const fantasyRounds of [null, FANTASY]) {
  const tag = `${nowIso} fantasy=${fantasyRounds ? 'sim' : 'fallback'}`;

  test(`rodadas: bloqueio/badge por rodada igual ao legado · ${tag}`, () => {
    const {api, now} = legacyAt(nowIso, {fantasyRounds, picks: {group: mixed}});
    const html = api.groupRoundsMarkup();
    const sections = html.split('<section class="pickem-round"').slice(1);
    const views = ro.roundViews({picks: {group: mixed}, fantasyRounds, registry, now});
    assert.equal(sections.length, views.length);
    views.forEach((v, i) => {
      assert.ok(text(sections[i]).includes(v.badge), `rodada ${v.round}: ${v.badge}`);
      assert.ok(text(sections[i]).includes(v.label));
      const lockedMatches = (sections[i].match(/pickem-round-badge is-locked">Encerrado/g) || []).length;
      assert.equal(lockedMatches, v.locked ? v.matches.length : 0);
      v.matches.forEach(m => assert.ok(sections[i].includes(`pickem-result-${m.feedback.state}`)));
    });
    assert.equal(api.isLocked(), ro.isAllGroupLocked(fantasyRounds, now));
  });

  test(`ranking público: ordem, acertos, classificados e campeão iguais ao legado · ${tag}`, () => {
    const settings = {playoff_seeds: null, playoff_pick_deadline: '2026-11-29T18:30:00-03:00'};
    const {api, now} = legacyAt(nowIso, {fantasyRounds, publicEntries: ENTRIES, settings});
    const rows = text(api.publicTableMarkup());
    const model = ro.publicRankingRows(ENTRIES, {registry, settings, fantasyRounds, now});
    let cursor = 0;
    for (const r of model) {
      const head = `#${r.position} @${r.username}`;
      const at = rows.indexOf(head, cursor);
      assert.ok(at >= cursor, `ordem: ${head}`);
      const seg = rows.slice(at, rows.indexOf('Ver todos os picks', at));
      assert.ok(seg.includes(` ${r.correctCount} `), `${head} acertos ${r.correctCount}`);
      assert.ok(seg.includes(r.qualified), `${head} classificados ${r.qualified}`);
      assert.ok(seg.includes(r.champion));
      cursor = at + 1;
    }
  });

  test(`projeção (classificação/desempates/bracket) igual ao legado · ${tag}`, () => {
    for (const group of [allHome, allDraw, mixed, {}]) {
      const {api, now} = legacyAt(nowIso, {fantasyRounds, picks: {group}});
      const st = text(api.standingsMarkup());
      const br = text(api.projectedBracketMarkup());
      const p = ro.projection({group}, {fantasyRounds, now});
      let cursor = 0;
      for (const row of p.standings) {
        const at = st.indexOf(`${row.position} ${row.name} ${row.status} ${row.points} PTS`, cursor);
        assert.ok(at >= 0, `linha ${row.position} ${row.name} ${row.status}`);
        cursor = at;
      }
      if (p.bracket.state === 'ready') p.bracket.semis.forEach(s => assert.ok(br.includes(`${s.label} ${s.home} × ${s.away}`)));
      else assert.ok(br.includes(p.bracket.message));
    }
  });
}

test('máscara pública espelha cj7_private.mask_open_round_picks (deadline da fantasy_round, senão horário do jogo)', () => {
  const now = Date.parse('2026-10-25T18:40:00-03:00');
  const withFantasy = ro.maskPublicPicks({group: allHome, playoffs: {champion: 'imb4'}}, {fantasyRounds: FANTASY, now});
  for (const m of core.CJ7_GROUP_MATCHES) assert.equal(withFantasy.group[m.id], m.round <= 2 ? m.home : null, m.id);
  const fallback = ro.maskPublicPicks({group: allHome}, {now});
  assert.equal(fallback.group['r2-1'], null); // jogo 19h ainda não começou
  assert.equal(fallback.group['r1-3'], 'umone1');
  assert.deepEqual(withFantasy.playoffs, {semifinal1: null, semifinal2: null, champion: null});
  const after = ro.maskPublicPicks({group: allHome, playoffs: {champion: 'imb4'}}, {settings: {playoff_pick_deadline: '2026-11-29T18:30:00-03:00'}, now: Date.parse('2026-12-01T00:00:00Z')});
  assert.equal(after.playoffs.champion, 'imb4');
});
