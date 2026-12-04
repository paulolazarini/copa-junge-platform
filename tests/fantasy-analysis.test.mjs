import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runAnalysis } from '../scripts/analyze-fantasy.mjs';

const fixture = JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json', import.meta.url)));
const observed = JSON.parse(readFileSync(new URL('../scripts/all-seasons-consolidated.json', import.meta.url)));
const matchRatings = JSON.parse(readFileSync(new URL('../data/fantasy-match-ratings-v1.json', import.meta.url)));

test('seven-round economic sensitivity is reproducible and keeps every simulated wallet solvent', () => {
  const analysis = runAnalysis(fixture, observed);
  assert.deepEqual(runAnalysis(fixture, observed), analysis);
  assert.equal(analysis.combinations.affordable, 70913);
  assert.equal(analysis.sourceGranularity, 'season_aggregate');
  assert.equal(analysis.launchCalibration, 'BLOCKED: individual match-rating distribution unavailable');
  assert.equal(analysis.scenarios.some(scenario => scenario.name === 'observed-match-bootstrap'), false);
  for (const scenario of analysis.scenarios) {
    assert.equal(scenario.rounds.length, 7);
    for (const round of scenario.rounds) {
      assert.equal(round.invalidLineups, 0);
      assert.equal(round.negativeBalances, 0);
      assert.ok(round.priceRange[0] >= 6 && round.priceRange[1] <= 50);
      assert.ok(round.maxPlayerSelectionPercent >= 0 && round.maxPlayerSelectionPercent <= 100);
      assert.ok(round.maxCaptainSelectionPercent >= 0 && round.maxCaptainSelectionPercent <= 100);
    }
  }
});

test('missing observed player ratings fail rather than fabricating a distribution', () => {
  assert.throws(() => runAnalysis(fixture, {}), /Observed season ratings missing/);
});

test('reports map-level coverage without filling untraceable players', () => {
  const ratingsByPlayer = Object.fromEntries(fixture.players.slice(0, 2).map((player, index) => [
    player.player_key,
    { season: index === 0 ? 'SEASON_2' : 'SEASON_1', granularity: index === 0 ? 'map' : 'unknown', samples: index === 0
      ? [{ rating: 0.72, matchRef: 'a'.repeat(64), mapIndex: 1, map: 'de_mirage', finishedAt: '2026-08-01T12:00:00Z' }, { rating: 1.08, matchRef: 'b'.repeat(64), mapIndex: 1, map: 'de_inferno', finishedAt: '2026-08-02T12:00:00Z' }]
      : [{ rating: 1.22, matchRef: 'c'.repeat(64), mapIndex: 1, map: null, finishedAt: null }]
    }
  ]));
  const analysis = runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot',
    fetchedAt: '2026-10-12T23:59:00Z',
    primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2',
    parentSeriesIdAvailable: false,
    ratingsByPlayer
  });

  assert.equal(analysis.matchRatingEvidence.playersWithSamples, 2);
  assert.equal(analysis.matchRatingEvidence.playersWithoutSamples, 28);
  assert.equal(analysis.matchRatingEvidence.playersWithMapSamples, 1);
  assert.equal(analysis.matchRatingEvidence.mapSamples, 2);
  assert.equal(analysis.matchRatingEvidence.unknownGranularitySamples, 1);
  assert.match(analysis.launchCalibration, /map-level ratings cover 1\/30 players/);
  assert.equal(analysis.scenarios.some(scenario => scenario.name === 'observed-match-bootstrap'), false);
});

test('captured ratings preserve map provenance and keep incomplete empirical data exploratory', () => {
  const analysis = runAnalysis(fixture, observed, matchRatings);

  assert.equal(matchRatings.source, 'StatsCJ public API /api/faceit/hub-stats + /api/faceit/match-results');
  assert.equal(matchRatings.version, 'fantasy-faceit-rating-samples-v2');
  assert.equal(matchRatings.primarySeason, 'SEASON_2');
  assert.equal(analysis.matchRatingEvidence.playersWithSamples, 30);
  assert.equal(analysis.matchRatingEvidence.playersWithoutSamples, 0);
  assert.equal(analysis.matchRatingEvidence.playersFromPrimarySeason, 28);
  assert.equal(analysis.matchRatingEvidence.playersFromHistoricalSeasons, 2);
  assert.equal(analysis.matchRatingEvidence.ratingSamples, 1971);
  assert.equal(analysis.matchRatingEvidence.playersWithMapSamples, 28);
  assert.equal(analysis.matchRatingEvidence.mapSamples, 1691);
  assert.equal(analysis.matchRatingEvidence.unknownGranularitySamples, 280);
  assert.equal(analysis.matchRatingEvidence.parentSeriesIdAvailable, false);
  assert.match(analysis.launchCalibration, /map-level ratings cover 28\/30 players/);
  assert.equal(analysis.scenarios.some(scenario => scenario.name === 'observed-match-bootstrap'), false);
});

test('keeps the empirical bootstrap off until source series identity is verified', () => {
  const ratingsByPlayer = Object.fromEntries(fixture.players.map((player, index) => [player.player_key, {
    season: 'SEASON_2', granularity: 'map', samples: [{ rating: 1 + index / 100, matchRef: index.toString(16).padStart(64, '0'), mapIndex: 1, map: 'de_mirage', finishedAt: '2026-08-01T12:00:00Z' }]
  }]));
  const analysis = runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot', fetchedAt: '2026-10-12T23:59:00Z', primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2', parentSeriesIdAvailable: false, ratingsByPlayer
  });
  assert.equal(analysis.matchRatingEvidence.playersWithMapSamples, 30);
  assert.match(analysis.launchCalibration, /parent-series identity is unverified/);
  assert.equal(analysis.scenarios.some(scenario => scenario.name === 'observed-match-bootstrap'), false);
});

test('requires a series fingerprint on every observation before enabling empirical analysis', () => {
  const ratingsByPlayer = Object.fromEntries(fixture.players.map((player, index) => [player.player_key, {
    season: 'SEASON_2', granularity: 'map', samples: [{ rating: 1 + index / 100, matchRef: index.toString(16).padStart(64, '0'), mapIndex: 1, map: 'de_mirage', finishedAt: '2026-08-01T12:00:00Z' }]
  }]));
  assert.throws(() => runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot', fetchedAt: '2026-10-12T23:59:00Z', primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2', parentSeriesIdAvailable: true, ratingsByPlayer
  }), /Parent series fingerprint is required/);
});

test('sample hashes alone cannot attest the provider parent-series field', () => {
  const ratingsByPlayer = Object.fromEntries(fixture.players.map((player, index) => [player.player_key, {
    season: 'SEASON_2', granularity: 'map', samples: [{
      rating: 1 + index / 100, matchRef: index.toString(16).padStart(64, '0'),
      seriesRef: (index + 100).toString(16).padStart(64, '0'), mapIndex: 1,
      map: 'de_mirage', finishedAt: '2026-08-01T12:00:00Z'
    }]
  }]));
  const analysis = runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot', fetchedAt: '2026-10-12T23:59:00Z', primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2', parentSeriesIdAvailable: true,
    parentSeriesIdentitySource: 'unverified.synthetic.field', ratingsByPlayer
  });
  assert.equal(analysis.matchRatingEvidence.parentSeriesIdentityVerified, false);
  assert.match(analysis.launchCalibration, /parent-series identity is unverified/);
  assert.equal(analysis.scenarios.some(scenario => scenario.name === 'observed-match-bootstrap'), false);
});

test('rejects duplicate player map observations and invalid map provenance', () => {
  const player = fixture.players[0];
  const sample = { rating: 1.1, matchRef: 'd'.repeat(64), mapIndex: 1, map: 'de_mirage', finishedAt: '2026-08-01T12:00:00Z' };
  const duplicateMap = { ...sample, mapIndex: 2 };
  const ratingsByPlayer = { [player.player_key]: { season: 'SEASON_2', granularity: 'map', samples: [sample, duplicateMap] } };
  assert.throws(() => runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot', fetchedAt: '2026-10-12T23:59:00Z', primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2', parentSeriesIdAvailable: false, ratingsByPlayer
  }), /Duplicate player match map observation/);
});

test('rejects the same player map repeated under different match IDs in one parent series', () => {
  const player = fixture.players[0];
  const parentSeriesRef = 'e'.repeat(64);
  const samples = ['a', 'b'].map((character, index) => ({
    rating: 1 + index / 10, matchRef: character.repeat(64), seriesRef: parentSeriesRef,
    mapIndex: 1, map: 'de_mirage', finishedAt: `2026-08-0${index + 1}T12:00:00Z`
  }));
  assert.throws(() => runAnalysis(fixture, observed, {
    source: 'StatsCJ local snapshot', fetchedAt: '2026-10-12T23:59:00Z', primarySeason: 'SEASON_2',
    version: 'fantasy-faceit-rating-samples-v2', parentSeriesIdAvailable: true,
    ratingsByPlayer: { [player.player_key]: { season: 'SEASON_2', granularity: 'map', samples } }
  }), /Duplicate player series map observation/);
});
