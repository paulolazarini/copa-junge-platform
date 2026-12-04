import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  projectedRating,
  initialPrice,
  initialPriceFromPowerRanking,
  maintenance,
  nextPrice,
  analyzeLineups,
  playerRatings,
  scoreLineup,
  rankTeams,
  roundDecimal,
  ECONOMY_VERSION
} from '../../modules/fantasy-engine.mjs';

const fixture = JSON.parse(readFileSync(new URL('../../data/fantasy-cj7-v3.json', import.meta.url)));

// ==========================================
// 1. PONTUAÇÃO POR EVENTO (SPEC & ECONOMY)
// ==========================================
test('scoreLineup: 5 jogadores válidos somam ratings e capitão dobra bônus (1x a mais)', () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const ratings = { p1: 1.20, p2: 0.95, p3: 1.50, p4: 0.80, p5: 1.10 };
  // Soma = 1.20 + 0.95 + 1.50 + 0.80 + 1.10 = 5.55
  // Capitão p3 (1.50) ganha +1.50 -> Total = 7.05
  const score = scoreLineup(players, 'p3', ratings);
  assert.equal(score, 7.05);
});

test('scoreLineup: capitão com rating zero não gera pontuação negativa', () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const ratings = { p1: 1.0, p2: 1.0, p3: 1.0, p4: 1.0, p5: 0 };
  // Soma = 1 + 1 + 1 + 1 + 0 = 4.0; o capitão com rating zero não altera a soma.
  const score = scoreLineup(players, 'p5', ratings);
  assert.equal(score, 4.0);
});

test('scoreLineup: jogador ausente na rodada (sem rating) pontua 0 sem quebrar', () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const ratings = { p1: 1.2, p2: 1.0 }; // p3, p4, p5 ausentes
  const score = scoreLineup(players, 'p1', ratings);
  // p1 (1.2) * 2 + p2 (1.0) = 3.4
  assert.equal(score, 3.4);
});

test('scoreLineup: precisão decimal arrendonda em 4 casas decimais', () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const ratings = { p1: 1.11111, p2: 1.11111, p3: 1.11111, p4: 1.11111, p5: 1.11111 };
  // 5 * 1.11111 + 1.11111 = 6.66666 -> arredonda para 6.6667
  const score = scoreLineup(players, 'p1', ratings);
  assert.equal(score, 6.6667);
});

// ==========================================
// 2. ENTRADAS INVÁLIDAS EM ESCALAÇÃO
// ==========================================
test('scoreLineup: escalação incompleta (< 5 jogadores) pontua 0', () => {
  assert.equal(scoreLineup(['p1', 'p2', 'p3', 'p4'], 'p1', { p1: 1.5 }), 0);
  assert.equal(scoreLineup([], 'p1', { p1: 1.5 }), 0);
});

test('scoreLineup: escalação com mais de 5 jogadores pontua 0', () => {
  assert.equal(scoreLineup(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'], 'p1', { p1: 1.5 }), 0);
});

test('scoreLineup: jogadores duplicados na escalação pontua 0', () => {
  assert.equal(scoreLineup(['p1', 'p1', 'p2', 'p3', 'p4'], 'p1', { p1: 1.5 }), 0);
});

test('scoreLineup: capitão nulo ou que não faz parte da escalação pontua 0', () => {
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  assert.equal(scoreLineup(players, null, { p1: 1.0 }), 0);
  assert.equal(scoreLineup(players, undefined, { p1: 1.0 }), 0);
  assert.equal(scoreLineup(players, 'outsider', { p1: 1.0 }), 0);
});

// ==========================================
// 3. PLAYER RATINGS E GRANULARIDADE (MAPA vs SÉRIE)
// ==========================================
test('playerRatings: usa diretamente o agregado oficial sem média de mapas', () => {
  assert.deepEqual(playerRatings([{match:'m1',player:'p1',granularity:'serie',rating:1.29}]),{p1:1.29});
  assert.deepEqual(playerRatings([]),{});
});
test('playerRatings: rejeita duplicatas de série e dados somente por mapa', () => {
  const record={match:'m1',player:'p1',granularity:'serie',rating:1.29};
  assert.throws(()=>playerRatings([record,record]),/Duplicate rating unit/);
  assert.throws(()=>playerRatings([{...record,granularity:'mapa',map:'de_cache',rating:1.04}]),/official FACEIT series/);
});

test('playerRatings: validações de entrada inválida ou nula', () => {
  assert.throws(() => playerRatings([{ match: null, player: 'p1', granularity: 'serie', rating: 1.0 }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: '', granularity: 'serie', rating: 1.0 }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: 'p1', granularity: 'invalida', rating: 1.0 }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: 'p1', granularity: 'serie', rating: NaN }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: 'p1', granularity: 'serie', rating: '1.2' }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: 'p1', granularity: 'mapa', map: null, rating: 1.2 }]), /Invalid rating record/);
  assert.throws(() => playerRatings([{ match: 'm1', player: 'p1', granularity: 'serie', map: 'de_mirage', rating: 1.2 }]), /Invalid rating record/);
});

// ==========================================
// 4. PRECIFICAÇÃO INICIAL E PROJEÇÃO
// ==========================================
test('initialPriceFromPowerRanking ignora rating histórico e tamanho da amostra', () => {
  // rhandreco: rating 1.54, pr 1.594, matches 148
  const proj = projectedRating({ rating: 1.54, pr: 1.594, matches: 148 });
  assert.ok(Math.abs(proj - 1.5395) < 0.001);
  assert.equal(initialPrice(proj), 42.1); // Curva genérica, não usada para os preços de entrada.
  assert.equal(initialPriceFromPowerRanking(1.594), 40.6);
  assert.notEqual(initialPriceFromPowerRanking(1.594), initialPrice(proj));
  assert.equal(initialPriceFromPowerRanking(1.409), 29.2);
  assert.throws(() => initialPriceFromPowerRanking(Number.NaN), /Invalid Power Ranking/);
});

test('projectedRating: validações de entradas inválidas', () => {
  assert.throws(() => projectedRating({ rating: null, pr: 1.0, matches: 10 }), /Invalid projection input/);
  assert.throws(() => projectedRating({ rating: 1.0, pr: undefined, matches: 10 }), /Invalid projection input/);
  assert.throws(() => projectedRating({ rating: 1.0, pr: 1.0, matches: -1 }), /Invalid projection input/);
  assert.throws(() => projectedRating({ rating: NaN, pr: 1.0, matches: 10 }), /Invalid projection input/);
});

test('initialPrice: mantém a curva genérica; somente o preço baseado em PR usa coeficiente 52.7', () => {
  // A curva genérica preserva a fórmula histórica; o helper de PR usa o coeficiente econômico novo.
  // projected = 0.8 -> 12 + 0 = 12.0
  assert.equal(initialPrice(0.8), 12.0);
  // projected = 0.0 -> 12 + 55 * 0.64 = 47.2 (parábola com vértice em 0.8)
  assert.equal(initialPrice(0.0), 47.2);
  // projected = 2.5 -> satura no teto 50
  assert.equal(initialPrice(2.5), 50.0);
  assert.throws(() => initialPrice(NaN), /Invalid projected rating/);
  assert.throws(() => initialPrice('12'), /Invalid projected rating/);
});

// ==========================================
// 5. MANUTENÇÃO E VARIAÇÃO DE PREÇO (VALORIZAÇÃO)
// ==========================================
test('maintenance: ponto de equilíbrio de rating para manter o preço', () => {
  // P=12 -> 0.80
  assert.equal(roundDecimal(maintenance(12), 2), 0.80);
  // P=42.1 -> 1.54
  assert.equal(roundDecimal(maintenance(42.1), 2), 1.54);
  // P=13 -> 0.93
  assert.equal(roundDecimal(maintenance(13), 2), 0.93);
  // P=20 -> 1.18
  assert.equal(roundDecimal(maintenance(20), 2), 1.18);
  // P=30 -> 1.37
  assert.equal(roundDecimal(maintenance(30), 2), 1.37);
});

test('maintenance: erros com preço fora da faixa permitida [6, 50]', () => {
  assert.throws(() => maintenance(5.9), /Invalid price/);
  assert.throws(() => maintenance(50.1), /Invalid price/);
  assert.throws(() => maintenance(NaN), /Invalid price/);
  assert.throws(() => maintenance(null), /Invalid price/);
});

test('nextPrice: congela preço quando jogador não jogou (rating === null)', () => {
  assert.equal(nextPrice(25.0, null), 25.0);
  assert.equal(nextPrice(42.1, null), 42.1);
});

test('nextPrice: teto de alta (+15% do preço ou +1.5, o menor)', () => {
  // Preço 12.0: 15% = 1.8. Limite de alta = min(1.5, 1.8) = 1.5.
  // Manutenção de 12 é 0.8. Se fizer rating 2.0 -> variação bruta = 5 * (2.0 - 0.8) = 6.0.
  // Limitado a +1.5 -> Novo preço = 12.0 + 1.5 = 13.5.
  assert.equal(nextPrice(12.0, 2.0), 13.5);

  // Preço 8.0: 15% = 1.2. Limite de alta = min(1.5, 1.2) = 1.2.
  // Se fizer rating alto -> Novo preço = 8.0 + 1.2 = 9.2.
  assert.equal(nextPrice(8.0, 2.0), 9.2);
});

test('nextPrice: teto de baixa (-10% do preço ou -1.5, o que for menor em módulo)', () => {
  // Preço 30.0: 10% = 3.0. Limite de baixa = min(1.5, 3.0) = 1.5.
  // Manutenção de 30 é 1.37. Se fizer rating 0.0 -> variação bruta = 5 * (0 - 1.37) = -6.85.
  // Limitado a -1.5 -> Novo preço = 30.0 - 1.5 = 28.5.
  assert.equal(nextPrice(30.0, 0.0), 28.5);

  // Preço 10.0: 10% = 1.0. Limite de baixa = min(1.5, 1.0) = 1.0.
  // Se fizer rating 0.0 -> Novo preço = 10.0 - 1.0 = 9.0.
  assert.equal(nextPrice(10.0, 0.0), 9.0);
});

test('nextPrice: saturação global nos limites [6, 50]', () => {
  assert.equal(nextPrice(6.5, 0.0), 6.0); // cai para piso 6
  assert.equal(nextPrice(6.0, 0.0), 6.0); // não desce abaixo de 6
  assert.equal(nextPrice(49.5, 2.5), 50.0); // sobe para teto 50
  assert.equal(nextPrice(50.0, 2.5), 50.0); // não sobe acima de 50
});

test('nextPrice: validações de entradas inválidas', () => {
  assert.throws(() => nextPrice(20.0, NaN), /Invalid rating/);
  assert.throws(() => nextPrice(20.0, '1.5'), /Invalid rating/);
  assert.throws(() => nextPrice(5.0, 1.0), /Invalid price/);
  assert.throws(() => nextPrice(55.0, 1.0), /Invalid price/);
});

// ==========================================
// 6. RANKING: EMPATES E DESEMPATES
// ==========================================
test('rankTeams: ordenação correta por pontos (desc), depois patrimônio (desc), depois username', () => {
  const teams = [
    { username: 'user_low', points: 10.5, patrimony: 100 },
    { username: 'user_high_wealth', points: 20.0, patrimony: 105 },
    { username: 'user_low_wealth', points: 20.0, patrimony: 95 },
  ];
  const ranked = rankTeams(teams);
  assert.equal(ranked[0].username, 'user_high_wealth');
  assert.equal(ranked[0].position, 1);
  assert.equal(ranked[1].username, 'user_low_wealth');
  assert.equal(ranked[1].position, 2);
  assert.equal(ranked[2].username, 'user_low');
  assert.equal(ranked[2].position, 3);
});

test('rankTeams: empates perfeitos compartilham mesma posição e pulam posições seguintes', () => {
  const teams = [
    { username: 'alfa', points: 30.0, patrimony: 100 },
    { username: 'beta', points: 30.0, patrimony: 100 },
    { username: 'gama', points: 25.0, patrimony: 100 },
  ];
  const ranked = rankTeams(teams);
  assert.equal(ranked[0].position, 1);
  assert.equal(ranked[1].position, 1);
  assert.equal(ranked[2].position, 3); // pula a posição 2
});

test('rankTeams: lista vazia retorna lista vazia', () => {
  assert.deepEqual(rankTeams([]), []);
});

// ==========================================
// 7. ORÇAMENTO, LIMITES DE POTE E VIABILIDADE
// ==========================================
test('analyzeLineups: confere escalações possíveis com o saldo inicial aprovado', () => {
  const analysis = analyzeLineups(fixture.players, 90);
  assert.equal(analysis.total, 142506);
  assert.equal(analysis.affordable, 70913);
  assert.equal(analysis.withoutPotFive, 12102);
  assert.equal(analysis.cheapest, 62);
  assert.equal(analysis.mostExpensive, 157.7);
  assert.equal(analysis.maxPot1, 2);
  assert.equal(analysis.fiveCheapestPot1, 139.2);
});
