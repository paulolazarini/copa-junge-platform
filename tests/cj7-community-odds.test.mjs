import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCommunityOdds,
  calculateMatchWinProbability,
  calculatePlayoffOdds,
} from '../modules/cj7-community-odds.mjs';

const match = { id: 'r1-1', home: 'imb4', away: 'iagolas' };

test('community odds count valid picks by outcome and never expose participant identity', () => {
  const entries = [
    { username: 'private-one', picks: { group: { 'r1-1': 'imb4' } } },
    { username: 'private-two', picks: { group: { 'r1-1': 'imb4' } } },
    { username: 'private-three', picks: { group: { 'r1-1': 'iagolas' } } },
    { username: 'private-four', picks: { group: { 'r1-1': 'draw' } } },
    { username: 'ignored', picks: { group: { 'r1-1': 'not-a-team' } } },
    { username: 'missing', picks: { group: {} } },
  ];
  const [result] = calculateCommunityOdds(entries, [match]);
  assert.equal(result.totalVotes, 4);
  assert.equal(result.decisiveVotes, 3);
  assert.deepEqual(result.outcomes.home, { votes: 2, share: 0.5, decimalOdds: 2 });
  assert.deepEqual(result.outcomes.away, { votes: 1, share: 0.25, decimalOdds: 4 });
  assert.deepEqual(result.outcomes.draw, { votes: 1, share: 0.25, decimalOdds: 4 });
  assert.equal(JSON.stringify(result).includes('private-'), false);

  // Porcentagem de vitória no confronto em específico (2 votos vs 1 voto)
  assert.equal(result.winPct.home, 67);
  assert.equal(result.winPct.away, 33);
});

test('zero valid votes and zero-vote outcomes have no invented percentage or odds', () => {
  const [zero] = calculateCommunityOdds([{ picks: { group: { 'r1-1': 'invalid' } } }], [match]);
  assert.equal(zero.totalVotes, 0);
  assert.equal(zero.decisiveVotes, 0);
  assert.deepEqual(zero.outcomes.home, { votes: 0, share: null, decimalOdds: null });
  assert.equal(zero.winPct.home, null);
  assert.equal(zero.winPct.away, null);

  const [partial] = calculateCommunityOdds([{ picks: { group: { 'r1-1': 'imb4' } } }], [match]);
  assert.equal(partial.outcomes.away.share, null);
  assert.equal(partial.outcomes.away.decimalOdds, null);
  assert.equal(partial.outcomes.home.decimalOdds, 1);
  assert.equal(partial.winPct.home, 100);
  assert.equal(partial.winPct.away, 0);
});

test('calculateMatchWinProbability returns accurate shares and head-to-head win percentages', () => {
  const mockOdds = {
    totalVotes: 10,
    outcomes: {
      home: { votes: 6 },
      away: { votes: 2 },
      draw: { votes: 2 },
    },
  };
  const prob = calculateMatchWinProbability(mockOdds);
  assert.equal(prob.totalVotes, 10);
  assert.equal(prob.decisiveVotes, 8);
  assert.equal(prob.homeWinPct, 75); // 6 / 8 = 75%
  assert.equal(prob.awayWinPct, 25); // 2 / 8 = 25%
  assert.equal(prob.homeSharePct, 60); // 6 / 10 = 60%
  assert.equal(prob.awaySharePct, 20); // 2 / 10 = 20%
  assert.equal(prob.drawSharePct, 20); // 2 / 10 = 20%
});

test('calculatePlayoffOdds computes probabilities from group h2h when playoff picks are masked', () => {
  const groupMatches = [
    { id: 'r3-3', home: 'imb4', away: 'jubalecsttv' },
    { id: 'r5-3', home: 'iagolas', away: 'lbasqueira' },
  ];
  const entries = [
    { picks: { group: { 'r3-3': 'imb4', 'r5-3': 'iagolas' } } },
    { picks: { group: { 'r3-3': 'imb4', 'r5-3': 'iagolas' } } },
    { picks: { group: { 'r3-3': 'jubalecsttv', 'r5-3': 'lbasqueira' } } },
  ];
  const top4 = [
    { id: 'iagolas', seed: 1 },
    { id: 'imb4', seed: 2 },
    { id: 'jubalecsttv', seed: 3 },
    { id: 'lbasqueira', seed: 4 },
  ];

  const odds = calculatePlayoffOdds(entries, { top4, groupMatches });
  // Semi 1: 2º (imb4) vs 3º (jubalecsttv) -> 2 vs 1 -> 67% vs 33%
  assert.equal(odds.semi1.homePct, 67);
  assert.equal(odds.semi1.awayPct, 33);
  assert.equal(odds.semi1.source, 'group_h2h');

  // Semi 2: 1º (iagolas) vs 4º (lbasqueira) -> 2 vs 1 -> 67% vs 33%
  assert.equal(odds.semi2.homePct, 67);
  assert.equal(odds.semi2.awayPct, 33);
  assert.equal(odds.semi2.source, 'group_h2h');
});
