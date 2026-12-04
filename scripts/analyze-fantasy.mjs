import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { analyzeLineups, nextPrice, projectedRating, roundDecimal, scoreLineup } from '../modules/fantasy-engine.mjs';

// This remains unset until the provider contract and an adapter test verify the actual parent-series field.
const VERIFIED_PARENT_SERIES_IDENTITY_SOURCE = null;

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return roundDecimal(sorted[Math.floor((sorted.length - 1) * fraction)], 2);
}

function summarizeMatchRatingEvidence(players, snapshot) {
  if (!snapshot) return null;
  assert.ok(typeof snapshot.primarySeason === 'string' && snapshot.primarySeason, 'Primary match rating season is required');
  assert.equal(snapshot.version, 'fantasy-faceit-rating-samples-v2', 'Unsupported match rating snapshot version');
  assert.equal(typeof snapshot.parentSeriesIdAvailable, 'boolean', 'Parent series identity availability must be explicit');
  const parentSeriesIdentityVerified = VERIFIED_PARENT_SERIES_IDENTITY_SOURCE !== null
    && snapshot.parentSeriesIdAvailable === true
    && snapshot.parentSeriesIdentitySource === VERIFIED_PARENT_SERIES_IDENTITY_SOURCE;
  const ratingsByPlayer = snapshot.ratingsByPlayer || {};
  const knownKeys = new Set(players.map(player => player.player_key));
  for (const key of Object.keys(ratingsByPlayer)) assert.ok(knownKeys.has(key), `Unknown match-rating player: ${key}`);

  const ratings = [];
  let playersWithSamples = 0;
  let playersWithMapSamples = 0;
  let playersFromPrimarySeason = 0;
  let playersFromHistoricalSeasons = 0;
  let mapSamples = 0;
  let unknownGranularitySamples = 0;
  for (const player of players) {
    const record = ratingsByPlayer[player.player_key] ?? { samples: [] };
    assert.ok(record && typeof record === 'object' && !Array.isArray(record), `Match rating record must be an object: ${player.player_key}`);
    const samples = record.samples ?? [];
    assert.ok(Array.isArray(samples), `Match rating samples must be an array: ${player.player_key}`);
    const seenMapObservations = new Set();
    let playerMapSamples = 0;
    for (const sample of samples) {
      assert.ok(sample && typeof sample === 'object' && !Array.isArray(sample), `Match rating sample must be an object: ${player.player_key}`);
      assert.ok(Number.isFinite(sample.rating), `Match rating must be finite: ${player.player_key}`);
      assert.match(sample.matchRef ?? '', /^[a-f0-9]{64}$/, `Source match fingerprint is invalid: ${player.player_key}`);
      if (snapshot.parentSeriesIdAvailable) {
        assert.match(sample.seriesRef ?? '', /^[a-f0-9]{64}$/, `Parent series fingerprint is required: ${player.player_key}`);
      }
      assert.ok(Number.isInteger(sample.mapIndex) && sample.mapIndex > 0, `Match map index is invalid: ${player.player_key}`);
      const hasMap = typeof sample.map === 'string' && sample.map.length > 0;
      const hasDate = typeof sample.finishedAt === 'string' && Number.isFinite(Date.parse(sample.finishedAt));
      assert.equal(hasMap, hasDate, `Match map and date provenance must be present together: ${player.player_key}`);
      if (hasMap) {
        const identity = snapshot.parentSeriesIdAvailable
          ? `${sample.seriesRef}:${sample.map.toLowerCase()}`
          : `${sample.matchRef}:${sample.map.toLowerCase()}`;
        const error = snapshot.parentSeriesIdAvailable
          ? 'Duplicate player series map observation'
          : 'Duplicate player match map observation';
        assert.ok(!seenMapObservations.has(identity), `${error}: ${player.player_key}`);
        seenMapObservations.add(identity);
        playerMapSamples++;
      } else {
        unknownGranularitySamples++;
      }
      ratings.push(sample.rating);
    }
    if (samples.length) {
      assert.ok(typeof record.season === 'string' && record.season, `Match rating season is missing: ${player.player_key}`);
      playersWithSamples++;
      if (record.season === snapshot.primarySeason) playersFromPrimarySeason++;
      else playersFromHistoricalSeasons++;
    }
    if (playerMapSamples) playersWithMapSamples++;
    mapSamples += playerMapSamples;
    if (samples.length) {
      assert.equal(record.granularity, playerMapSamples === samples.length ? 'map' : playerMapSamples === 0 ? 'unknown' : 'mixed', `Match rating granularity metadata is inconsistent: ${player.player_key}`);
    }
  }
  assert.ok(ratings.length, 'At least one observed match rating is required');

  return {
    source: snapshot.source,
    fetchedAt: snapshot.fetchedAt,
    primarySeason: snapshot.primarySeason,
    parentSeriesIdAvailable: snapshot.parentSeriesIdAvailable,
    parentSeriesIdentitySource: snapshot.parentSeriesIdentitySource ?? null,
    parentSeriesIdentityVerified,
    playersWithSamples,
    playersWithoutSamples: players.length - playersWithSamples,
    playersWithMapSamples,
    playersFromPrimarySeason,
    playersFromHistoricalSeasons,
    ratingSamples: ratings.length,
    mapSamples,
    unknownGranularitySamples,
    minimum: Math.min(...ratings),
    maximum: Math.max(...ratings)
  };
}

export function runAnalysis(fixture, observed, matchRatingSnapshot = null) {
  const players = fixture.players;
  const matchRatingEvidence = summarizeMatchRatingEvidence(players, matchRatingSnapshot);
  const samples = players.map(player => {
    const seasons = observed[player.nickname]?.seasonDetails?.filter(row => Number.isFinite(row.rating) && row.matchesPlayed > 0);
    assert.ok(seasons?.length, `Observed season ratings missing: ${player.nickname}`);
    return seasons;
  });
  const expectations = players.map(projectedRating);
  const seed = 20261012;
  const scenarioNames = ['weighted-season-bootstrap', 'observed-season-low', 'observed-season-high'];
  const matchSamplesAreComplete = matchRatingEvidence?.parentSeriesIdentityVerified === true
    && matchRatingEvidence?.playersWithMapSamples === players.length
    && matchRatingEvidence.unknownGranularitySamples === 0
    && players.every(player => (matchRatingSnapshot.ratingsByPlayer[player.player_key]?.samples?.length ?? 0) > 0
      && matchRatingSnapshot.ratingsByPlayer[player.player_key].samples.every(sample => sample.map && sample.finishedAt
        && /^[a-f0-9]{64}$/.test(sample.seriesRef ?? '')));
  if (matchSamplesAreComplete) scenarioNames.push('observed-match-bootstrap');
  const scenarios = scenarioNames.map(name => {
    const random = randomGenerator(seed);
    let prices = players.map(player => player.price);
    const teams = Array.from({ length: 120 }, (_, index) => ({ strategy: ['random', 'rating', 'value'][index % 3], balance: Math.round(fixture.initial_balance * 10), roster: [], points: 0 }));
    const rounds = [];
    for (let round = 1; round <= 7; round++) {
      const selected = Array(players.length).fill(0);
      const captains = Array(players.length).fill(0);
      let invalidLineups = 0;
      let negativeBalances = 0;
      for (const team of teams) {
        // Analytical portfolios liquidate and rebuild each round; these are not participant or match records.
        team.balance += team.roster.reduce((sum, id) => sum + Math.round(prices[id] * 10), 0);
        let best;
        for (let attempt = 0; attempt < 160; attempt++) {
          const roster = [];
          while (roster.length < 5) {
            const id = Math.floor(random() * players.length);
            if (!roster.includes(id)) roster.push(id);
          }
          const cost = roster.reduce((sum, id) => sum + Math.round(prices[id] * 10), 0);
          if (cost > team.balance) continue;
          const captain = roster.reduce((top, id) => expectations[id] > expectations[top] ? id : top);
          const projectedPoints = roster.reduce((sum, id) => sum + expectations[id], 0) + expectations[captain];
          const utility = team.strategy === 'value' ? projectedPoints / cost : projectedPoints;
          if (!best || utility > best.utility) best = { roster, cost, captain, utility };
          if (team.strategy === 'random') break;
        }
        // Always include the cheapest feasible combination rather than infer bankruptcy from a sample miss.
        if (!best) {
          const roster = players.map((_, id) => id).sort((a, b) => prices[a] - prices[b]).slice(0, 5);
          best = { roster, cost: roster.reduce((sum, id) => sum + Math.round(prices[id] * 10), 0), captain: roster[0] };
        }
        if (best.cost > team.balance || best.roster.length !== 5) invalidLineups++;
        assert.ok(best.cost <= team.balance, 'Analytical portfolio cannot fund five players');
        team.balance -= best.cost;
        team.roster = best.roster;
        team.captain = best.captain;
        team.roster.forEach(id => selected[id]++);
        captains[team.captain]++;
        if (team.balance < 0) negativeBalances++;
      }
      const ratings = name === 'observed-match-bootstrap'
        ? players.map(player => {
          const playerSamples = matchRatingSnapshot.ratingsByPlayer[player.player_key].samples;
          return playerSamples[Math.floor(random() * playerSamples.length)].rating;
        })
        : samples.map(seasons => {
        if (name === 'observed-season-low') return Math.min(...seasons.map(row => row.rating));
        if (name === 'observed-season-high') return Math.max(...seasons.map(row => row.rating));
        let ticket = random() * seasons.reduce((sum, row) => sum + row.matchesPlayed, 0);
        return seasons.find(row => (ticket -= row.matchesPlayed) < 0)?.rating ?? seasons.at(-1).rating;
      });
      teams.forEach(team => {
        const keys = team.roster.map(id => players[id].player_key);
        const ratingLookup = Object.fromEntries(team.roster.map(id => [players[id].player_key, ratings[id]]));
        team.points += scoreLineup(keys, players[team.captain].player_key, ratingLookup);
      });
      prices = prices.map((price, id) => nextPrice(price, ratings[id]));
      const patrimonies = teams.map(team => (team.balance + team.roster.reduce((sum, id) => sum + Math.round(prices[id] * 10), 0)) / 10);
      const selectionLeader = selected.indexOf(Math.max(...selected));
      const captainLeader = captains.indexOf(Math.max(...captains));
      rounds.push({ round, invalidLineups, negativeBalances, priceRange: [Math.min(...prices), Math.max(...prices)],
        patrimony: { min: Math.min(...patrimonies), p10: percentile(patrimonies, 0.1), median: percentile(patrimonies, 0.5), p90: percentile(patrimonies, 0.9), max: Math.max(...patrimonies) },
        mostSelected: players[selectionLeader].nickname, maxPlayerSelectionPercent: roundDecimal(selected[selectionLeader] / teams.length * 100, 2),
        mostCaptained: players[captainLeader].nickname, maxCaptainSelectionPercent: roundDecimal(captains[captainLeader] / teams.length * 100, 2),
        pointsMedian: percentile(teams.map(team => team.points), 0.5) });
    }
    return { name, rounds };
  });
  const launchCalibration = matchRatingEvidence
    ? matchRatingEvidence.playersWithoutSamples
      ? `PARTIAL: map-level ratings cover ${matchRatingEvidence.playersWithMapSamples}/${players.length} players; ${matchRatingEvidence.playersWithoutSamples} have no captured samples`
      : matchRatingEvidence.playersWithMapSamples < players.length
        ? `PARTIAL: map-level ratings cover ${matchRatingEvidence.playersWithMapSamples}/${players.length} players; ${matchRatingEvidence.unknownGranularitySamples} historical samples lack map/date provenance`
        : !matchRatingEvidence.parentSeriesIdentityVerified
          ? 'PARTIAL: map-level ratings cover all fixture players, but parent-series identity is unverified'
          : matchRatingEvidence.playersFromHistoricalSeasons
            ? `PARTIAL: map-level ratings cover 30/30 players; ${matchRatingEvidence.playersFromPrimarySeason}/30 come from ${matchRatingEvidence.primarySeason} and ${matchRatingEvidence.playersFromHistoricalSeasons} from prior seasons`
            : 'PASS: map-level ratings cover all fixture players'
    : 'BLOCKED: individual match-rating distribution unavailable';
  return { economyVersion: fixture.version, seed, analyticalTeams: 120, source: 'scripts/all-seasons-consolidated.json: seasonDetails',
    sourceGranularity: 'season_aggregate', matchRatingEvidence, launchCalibration,
    assumptions: ['Season scenarios use observed aggregates; observed-match-bootstrap requires verified parent-series identity plus a map and date linked to every player rating.', 'Unmapped historical ratings are reported but never treated as map- or series-level observations.', 'Each analytical portfolio sells and rebuilds every round; no invented eliminations or playoff results.', 'Three equally sized policies select random, rating or value portfolios from seeded candidate samples.', 'Low/high scenarios repeat observed seasonal extrema, not invented rating values.'],
    combinations: analyzeLineups(players, fixture.initial_balance), scenarios };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json', import.meta.url)));
  const observed = JSON.parse(readFileSync(new URL('./all-seasons-consolidated.json', import.meta.url)));
  const matchRatings = JSON.parse(readFileSync(new URL('../data/fantasy-match-ratings-v1.json', import.meta.url)));
  process.stdout.write(`${JSON.stringify(runAnalysis(fixture, observed, matchRatings), null, 2)}\n`);
}
