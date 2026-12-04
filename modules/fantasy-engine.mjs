export const ECONOMY_VERSION = 'cj7-economy-v3';
export const INITIAL_BALANCE = 90;
export const INITIAL_PRICE_COEFFICIENT = 52.7;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const roundDecimal = (value, digits) => Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 10 ** digits) / 10 ** digits;

export function projectedRating({ rating, pr, matches }) {
  if (![rating, pr, matches].every(Number.isFinite) || matches < 0) throw new Error('Invalid projection input');
  return (matches * rating + 30 * (0.111962 + 0.893872 * pr)) / (matches + 30);
}

function priceFromProjection(projected, coefficient) {
  if (!Number.isFinite(projected)) throw new Error('Invalid projected rating');
  return roundDecimal(clamp(12 + coefficient * (projected - 0.8) ** 2, 6, 50), 1);
}

export function initialPrice(projected) {
  return priceFromProjection(projected, 55);
}

export function initialPriceFromPowerRanking(pr) {
  if (!Number.isFinite(pr)) throw new Error('Invalid Power Ranking');
  const projected = 0.111962 + 0.893872 * pr;
  return priceFromProjection(projected, INITIAL_PRICE_COEFFICIENT);
}

export function maintenance(price) {
  if (!Number.isFinite(price) || price < 6 || price > 50) throw new Error('Invalid price');
  return 0.8 + Math.sqrt(Math.max(price - 12, 0) / 55);
}

export function nextPrice(price, rating) {
  const threshold = maintenance(price);
  if (rating === null) return price;
  if (!Number.isFinite(rating)) throw new Error('Invalid rating');
  const change = clamp(5 * (rating - threshold), -Math.min(1.5, price * 0.1), Math.min(1.5, price * 0.15));
  return roundDecimal(clamp(price + change, 6, 50), 1);
}

export function analyzeLineups(players, budget = INITIAL_BALANCE) {
  if (!Number.isFinite(budget) || budget < 0) throw new Error('Invalid lineup budget');
  const budgetTenths = Math.round(budget * 10);
  const stats = { total: 0, affordable: 0, withinOneOfBudget: 0, withinFiveOfBudget: 0, withoutPotFive: 0, cheapest: Infinity, mostExpensive: 0, maxPot1: 0 };
  function visit(start, count, cost, pot1, pot5) {
    if (count === 5) {
      stats.total++;
      stats.cheapest = Math.min(stats.cheapest, cost);
      stats.mostExpensive = Math.max(stats.mostExpensive, cost);
      if (cost <= budgetTenths) {
        stats.affordable++;
        stats.maxPot1 = Math.max(stats.maxPot1, pot1);
        if (cost >= budgetTenths - 10) stats.withinOneOfBudget++;
        if (cost >= budgetTenths - 50) stats.withinFiveOfBudget++;
        if (pot5 === 0) stats.withoutPotFive++;
      }
      return;
    }
    for (let i = start; i <= players.length - (5 - count); i++) {
      visit(i + 1, count + 1, cost + Math.round(players[i].price * 10), pot1 + Number(players[i].pot === 1), pot5 + Number(players[i].pot === 5));
    }
  }
  visit(0, 0, 0, 0, 0);
  stats.cheapest /= 10;
  stats.mostExpensive /= 10;
  stats.fiveCheapestPot1 = players.filter(p => p.pot === 1).map(p => Math.round(p.price * 10)).sort((a, b) => a - b).slice(0, 5).reduce((a, b) => a + b, 0) / 10;
  return stats;
}

export function playerRatings(records) {
  const values = {};
  for (const row of records) {
    if (!row.match || !row.player || row.granularity !== 'serie' || row.map
      || !Number.isFinite(row.rating) || row.rating < 0 || row.rating > 3) throw new Error('Invalid rating record: official FACEIT series aggregate required');
    if (Object.hasOwn(values, row.player)) throw new Error('Duplicate rating unit');
    values[row.player] = row.rating;
  }
  return values;
}

export function scoreLineup(players, captain, ratings) {
  if (players.length !== 5 || new Set(players).size !== 5 || !players.includes(captain)) return 0;
  return roundDecimal(players.reduce((sum, player) => sum + (ratings[player] ?? 0), 0) + (ratings[captain] ?? 0), 4);
}

export function rankTeams(teams) {
  const sorted = [...teams].sort((a, b) => b.points - a.points || b.patrimony - a.patrimony || a.username.localeCompare(b.username));
  let position = 0;
  return sorted.map((team, index) => {
    if (!index || team.points !== sorted[index - 1].points || team.patrimony !== sorted[index - 1].patrimony) position = index + 1;
    return { ...team, position };
  });
}
