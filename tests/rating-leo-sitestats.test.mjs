import assert from "node:assert/strict";
import test from "node:test";
import { buildBoard, overlayMaps, parseIngest } from "../src/lib/rating-leo/aggregate.mjs";

const map = {
  sourceFile: "demo-a.dem.zst",
  matchId: "serie-1",
  map: "mirage",
  rounds: 24,
  teamA: { name: "Alpha", score: 13 },
  teamB: { name: "Beta", score: 11 },
  winner: "Alpha",
  players: [
    {
      steamId: "1",
      name: "Ana",
      teamName: "Alpha",
      kills: 18,
      deaths: 12,
      assists: 4,
      healthDamage: 1800,
      kastRounds: 16,
      firstKills: 3,
      firstDeaths: 1,
      tradeKills: 2,
      tradeDeaths: 1,
      clutchWins: 1,
      clutchAttempts: 2,
      rating: 1.2,
      analyzerAdr: 75,
      leoFeatures: { rounds: 24, ecoKills: null, ecoDeaths: null, ecoDamage: null, swing: null },
    },
  ],
  weaponKills: [{ steamId: "1", weapon: "AK-47", kills: 10 }],
  weaponKillEvents: [
    { steamId: "1", playerName: "Ana", weapon: "Glock-18", roundNumber: 1 },
    { steamId: "1", playerName: "Ana", weapon: "AK-47", roundNumber: 4 },
  ],
  leoFeatureCoverage: { missing: true, extractionVersion: "cjclips-csda-1" },
  openingRounds: [{ roundNumber: 1, firstKillName: "Ana", firstDeathName: "Bia", winnerName: "Alpha" }],
  killSpots: [{ steamId: "1" }],
};

test("null de contexto não vira zero", () => {
  const board = buildBoard([map]);
  const ana = board.ranking[0];
  assert.equal(ana.rating, 1.2);
  assert.equal(ana.kills, 18);
  assert.equal(ana.ecoKills, null);
  assert.equal(ana.swing, null);
  assert.equal(board.missingContext, true);
  assert.equal(board.pistol[0].kills, 1);
  assert.equal(board.weapons[0].kills, 10);
  assert.equal(board.standings[0].team, "Alpha");
  assert.equal(board.standings[0].points, 1);
  assert.equal(board.maps[0].killSpots, 1);
  assert.equal(board.maps[0].openings[0].killer, "Ana");
});

test("sem eventos de pistol a seção fica ausente, não zero", () => {
  const board = buildBoard([{ ...map, weaponKillEvents: undefined }]);
  assert.equal(board.pistol, null);
});

test("ingest exige o schema e a chave sourceFile", () => {
  assert.equal(parseIngest({ schema: "outro", seed: { sourceFile: "a.dem.zst", players: [] } }).ok, false);
  const ok = parseIngest({ schema: "sitestats-map-v58", seed: map, details: { sourceFile: map.sourceFile } });
  assert.equal(ok.ok, true);
  assert.equal(ok.sourceFile, "demo-a.dem.zst");
  assert.equal(parseIngest({ schema: "sitestats-map-v58", seed: map, details: { sourceFile: "outra.dem.zst" } }).ok, false);
});

test("a tabela cobre a mesma sourceFile e não apaga o resto do seed", () => {
  const seed = [
    { sourceFile: "a.dem", map: "mirage", players: [{ name: "Ana" }] },
    { sourceFile: "b.dem", map: "anubis", players: [{ name: "Bia" }] },
  ];
  const remote = [
    { sourceFile: "a.dem", map: "mirage", players: [{ name: "Ana nova" }] },
    { sourceFile: "c.dem", map: "inferno", players: [{ name: "Caio" }] },
  ];
  const merged = overlayMaps(seed, remote);
  assert.deepEqual(merged.map((row) => row.sourceFile), ["a.dem", "b.dem", "c.dem"]);
  assert.equal(merged[0].players[0].name, "Ana nova");
  assert.equal(merged[1].players[0].name, "Bia");
  assert.equal(overlayMaps(seed, []).length, 2);
});
