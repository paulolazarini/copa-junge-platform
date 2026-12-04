// Pastola React: filtro/ordenação do mercado, mercado aberto e args das RPCs iguais ao legado (fantasy-entry).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as m from '../src/lib/fantasy/market.mjs';

const P = [
  {player_key: 'a', nickname: 'Zeca', real_team: 'IMB4', pot: 1, price: 30, rating: 1.1, pr: 0.9},
  {player_key: 'b', nickname: 'ana', real_team: 'Umone1', pot: 3, price: 12.5, rating: 0.9, pr: 0.7},
  {player_key: 'c', nickname: 'Bia', real_team: 'IMB4', pot: 3, price: 18, rating: 1.3, pr: 1.0},
];

test('filtro + ordenação (renderMarket)', () => {
  assert.deepEqual(m.filterMarket(P, {sort: 'price'}).map(p => p.player_key), ['b', 'c', 'a']);
  assert.deepEqual(m.filterMarket(P, {sort: '-rating'}).map(p => p.player_key), ['c', 'a', 'b']);
  assert.deepEqual(m.filterMarket(P, {sort: 'nickname'}).map(p => p.nickname), ['ana', 'Bia', 'Zeca']);
  assert.deepEqual(m.filterMarket(P, {team: 'IMB4', pot: '3'}).map(p => p.player_key), ['c']);
  assert.deepEqual(m.filterMarket(P, {price: '18', search: 'b'}).map(p => p.player_key), ['c']);
});

test('elimina jogadores de LUMINOIA e REFLUXO do mercado do Pastola', () => {
  const mixed = [
    {player_key: 'p1', nickname: 'alpha', real_team: 'GNUS GLADIATORS', pot: 1, price: 20},
    {player_key: 'p2', nickname: 'beta', real_team: 'LUMINOIA', pot: 2, price: 15},
    {player_key: 'p3', nickname: 'gamma', real_team: 'REFLUXO', pot: 3, price: 14},
    {player_key: 'p4', nickname: 'delta', real_team: 'SEMXOCAH', pot: 4, price: 12},
  ];
  const filtered = m.filterMarket(mixed);
  assert.deepEqual(filtered.map(p => p.player_key), ['p4', 'p1']);
  assert.equal(m.isTeamEliminated('LUMINOIA'), true);
  assert.equal(m.isTeamEliminated('REFLUXO'), true);
  assert.equal(m.isTeamEliminated('SEMXOCAH'), false);
  assert.deepEqual(m.marketTeams(mixed), ['GNUS GLADIATORS', 'SEMXOCAH']);
});

test('mercado aberto só com ABERTA antes do deadline', () => {
  const s = {current_round: {status: 'ABERTA', deadline: '2026-10-25T18:30:00-03:00'}};
  assert.equal(m.marketOpen(s, Date.parse('2026-10-25T18:29:59-03:00')), true);
  assert.equal(m.marketOpen(s, Date.parse('2026-10-25T18:30:00-03:00')), false);
  assert.equal(m.marketOpen({current_round: {...s.current_round, status: 'FECHADA'}}, 0), false);
});

test('rating mínimo exibido é a primeira nota de duas casas que valoriza', () => {
  const price = 30, maintenance = 0.80 + Math.sqrt((price - 12) / 55);
  const minimum = m.ratingMinForGain(price, maintenance);
  const next = rating => Math.round((price + 5 * (rating - maintenance)) * 10) / 10;
  assert.equal(next(minimum - 0.01), price);
  assert.ok(next(minimum) > price);
  assert.equal(m.ratingMinForGain(50, maintenance), null);
  assert.equal(m.ratingMinForGain(price, null), null);
});

test('média por vaga e ordem da escalação na barra do mercado', () => {
  assert.deepEqual(m.slotBudget(39.9, 3), {filled: 3, openSlots: 2, perSlot: 19.95});
  assert.deepEqual(m.slotBudget(10, 4), {filled: 4, openSlots: 1, perSlot: 10});
  assert.deepEqual(m.slotBudget(8, 5), {filled: 5, openSlots: 0, perSlot: null});
  assert.deepEqual(m.slotBudget(90, 0), {filled: 0, openSlots: 5, perSlot: 18});
  assert.equal(m.slotBudget(Number.NaN, 2).perSlot, null);
  assert.deepEqual(m.LINEUP.map(s => [s.idx, s.short]), [[0, 'DF'], [1, 'LE'], [2, 'LD'], [3, 'ATA'], [4, 'AWP']]);
  for (const [idx, pos] of m.PITCH) assert.equal(m.LINEUP.find(s => s.idx === idx).pos, pos);
});

test('RPCs e args idênticos ao legado', () => {
  const src = readFileSync(new URL('../modules/fantasy-entry-e06410e6b5041fdd.js', import.meta.url), 'utf8');
  assert.match(src, /mutate\('fantasy_trade',\{p_player:player,p_action:action\}\)/);
  assert.match(src, /mutate\('fantasy_captain',\{p_player:player\}\)/);
  assert.match(src, /mutate\('fantasy_create_team',\{p_username:/);
  assert.deepEqual(m.rpcArgs.trade('a', 'buy'), ['fantasy_trade', {p_player: 'a', p_action: 'buy'}]);
  assert.deepEqual(m.rpcArgs.captain('a'), ['fantasy_captain', {p_player: 'a'}]);
  assert.deepEqual(m.rpcArgs.create('x'), ['fantasy_create_team', {p_username: 'x'}]);
  const admin = readFileSync(new URL('../modules/fantasy-admin.js', import.meta.url), 'utf8');
  assert.match(admin, /client\.rpc\('fantasy_lock',\{p_round:Number/);
  assert.deepEqual(m.rpcArgs.admin({action: 'lock', round: '2'}), ['fantasy_lock', {p_round: 2}]);
  assert.deepEqual(m.rpcArgs.admin({action: 'preview', round: '2', payload: {}, key: 'k', reason: 'r'}), ['fantasy_admin', {p_action: 'preview', p_round: 2, p_payload: {}, p_key: 'k', p_reason: 'r'}]);
  assert.equal(m.rosterValid([{}, {}, {}, {}, {is_captain: true}]), true);
  assert.equal(m.rosterValid([{is_captain: true}, {is_captain: true}, {}, {}, {}]), false);
});

test('Ticket 4/7: PastolaApp e pastola.css aplicam pitch-action-group, pitch-locked-notice, filtros de Pote simplificados, select Filtrar Time, asset pastuca.png e zero controles de simulação', () => {
  const app = readFileSync(new URL('../src/components/pastola/PastolaApp.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/redesign/pastola.css', import.meta.url), 'utf8');

  // 1. Campinho Tático: .pitch-action-group (.btn-captain, .btn-swap, .btn-sell) quando aberto e .pitch-locked-notice quando fechado
  assert.match(app, /className="pitch-action-group"/);
  assert.match(app, /pitch-action-btn btn-captain/);
  assert.match(app, /pitch-action-btn btn-swap/);
  assert.match(app, /pitch-action-btn btn-sell/);
  assert.match(app, /className="pitch-locked-notice"/);
  assert.match(css, /#fantasy-main \.pitch-action-btn::after/);
  assert.match(css, /#fantasy-main \.market-closed \.pitch-action-group/);

  // 2. Filtros de Pote simplificados (Todos, Pote 1..Pote 5), select canônico Filtrar Time e asset pastuca.png
  for (const label of ['Todos', 'Pote 1', 'Pote 2', 'Pote 3', 'Pote 4', 'Pote 5']) {
    assert.ok(app.includes(`label: "${label}"`), `Filtro ${label} deve estar presente`);
  }
  assert.match(app, /label="Filtrar Time"[\s\S]*className="select"/);
  assert.match(app, /\/assets\/pastuca\.png/);
  assert.match(app, /tabular-nums/);

  // 3. Proibido controles de simulação do protótipo e zero emojis
  assert.doesNotMatch(app, /Simular Cenário|setMarketState/);
  assert.doesNotMatch(app, /👑|⚠/);
});

