import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectedRating, initialPrice, initialPriceFromPowerRanking, analyzeLineups, nextPrice, maintenance, playerRatings, scoreLineup, rankTeams, INITIAL_BALANCE, ECONOMY_VERSION } from '../modules/fantasy-engine.mjs';

const fixture = JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json', import.meta.url)));
test('approved economy version and initial balance', () => {
  assert.equal(ECONOMY_VERSION, 'cj7-economy-v3');
  assert.equal(fixture.initial_balance, INITIAL_BALANCE);
  assert.equal(INITIAL_BALANCE, 90);
});
test('all 30 initial prices use only Power Ranking', () => {
  assert.equal(fixture.players.length, 30);
  for (const player of fixture.players) {
    assert.equal(initialPriceFromPowerRanking(player.pr), player.price, player.nickname);
  }
});
test('initial prices use only Power Ranking, not historical Rating or match count', () => {
  assert.equal(initialPriceFromPowerRanking(1.594), 40.6);
  assert.equal(initialPriceFromPowerRanking(1.409), 29.2);
  assert.throws(() => initialPriceFromPowerRanking(Number.NaN), /Invalid Power Ranking/);
});
test('rhandreco plus the four cheapest Pot 5 players costs exactly 90 pastucas', () => {
  const pricedPlayers = fixture.players.map(player => ({
    ...player,
    price: initialPriceFromPowerRanking(player.pr),
  }));
  const fourCheapestPotFive = pricedPlayers
    .filter(player => player.pot === 5)
    .sort((a, b) => a.price - b.price)
    .slice(0, 4);
  const lineup = [...fourCheapestPotFive, pricedPlayers.find(player => player.nickname === 'rhandreco')];

  assert.deepEqual(lineup.map(player => player.nickname), ['SnalpinhA', 'Leo1800', 'MedzR', 'KgAdOo', 'rhandreco']);
  assert.deepEqual(lineup.map(player => player.price), [12.2, 12.3, 12.4, 12.5, 40.6]);
  assert.equal(lineup.reduce((total, player) => total + player.price, 0), 90);
});
// Synthetic contract examples are never competition results.
test('official series value is used directly; map-only observations stay pending', () => {
  const records = [{match:'m1',player:'test-a',granularity:'serie',rating:1.29}];
  assert.equal(playerRatings(records)['test-a'],1.29);
  assert.deepEqual(playerRatings([]),{});
  assert.throws(()=>playerRatings([...records,records[0]]),/Duplicate/);
  assert.throws(()=>playerRatings([{match:'m1',player:'test-a',granularity:'mapa',map:'de_cache',rating:1.04}]),/official FACEIT series/);
  assert.throws(()=>playerRatings([{...records[0],rating:null}]),/Invalid/);
  assert.throws(()=>playerRatings([{...records[0],rating:'1.29'}]),/Invalid/);
});
test('captain doubles earned points and a zero rating cannot create negative points', () => {
  const lineup = ['a', 'b', 'c', 'd', 'e'];
  assert.equal(scoreLineup(lineup, 'a', { a: 2, b: 1, c: 1, d: 1, e: 1 }), 8);
  assert.equal(scoreLineup(lineup, 'a', { a: 0, b: 1, c: 1, d: 1, e: 1 }), 4);
  assert.equal(scoreLineup(lineup, null, { a: 1 }), 0);
  assert.equal(scoreLineup(['a'], 'a', { a: 1 }), 0);
  assert.equal(scoreLineup(lineup, 'a', { a: 1.00005, b: 1.00005, c: 1.00005, d: 1.00005, e: 1.00005 }), 6.0003);
});
test('ranking breaks ties by current wealth and shares exact tied positions', () => {
  assert.deepEqual(rankTeams([
    { username: 'a', points: 1, patrimony: 100 },
    { username: 'b', points: 2, patrimony: 99 },
    { username: 'c', points: 2, patrimony: 100 },
    { username: 'd', points: 2, patrimony: 100 },
  ]).map(t => [t.username, t.position]), [['c', 1], ['d', 1], ['b', 3], ['a', 4]]);
});
test('the 100-pastuca comparison has the recalculated five-player lineups', () => {
  assert.deepEqual(analyzeLineups(fixture.players, 100), {
    total: 142506, affordable: 105057, withinOneOfBudget: 3206,
    withinFiveOfBudget: 15524, withoutPotFive: 24186, cheapest: 62, mostExpensive: 157.7,
    maxPot1: 2, fiveCheapestPot1: 139.2,
  });
});
test('a 90-pastuca starting balance leaves valid five-player lineups', () => {
  const analysis = analyzeLineups(fixture.players, INITIAL_BALANCE);
  assert.equal(analysis.affordable, 70913);
  assert.equal(analysis.withinOneOfBudget, 4597);
  assert.equal(analysis.withinFiveOfBudget, 19893);
  assert.equal(analysis.withoutPotFive, 12102);
  assert.equal(analysis.maxPot1, 2);
});
test('lineup analysis defaults to the approved 90-pastuca balance', () => {
  assert.equal(analyzeLineups(fixture.players).affordable, 70913);
});
test('valuation respects limits, floors, caps and freezes absent players', () => {
  assert.equal(nextPrice(42.1, 5), 43.6);
  assert.equal(nextPrice(42.1, -5), 40.6);
  assert.equal(nextPrice(6, -5), 6);
  assert.equal(nextPrice(50, 5), 50);
  assert.equal(nextPrice(6, 5), 6.9);
  assert.equal(nextPrice(12, -5), 10.8);
  assert.equal(nextPrice(42.1, null), 42.1);
  assert.equal(nextPrice(20, maintenance(20)), 20);
});
