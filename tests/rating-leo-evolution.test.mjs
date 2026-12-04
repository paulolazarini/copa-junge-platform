import assert from "node:assert/strict";
import test from "node:test";
import { computePlayerEvolution, buildBoard } from "../src/lib/rating-leo/aggregate.mjs";

test("computePlayerEvolution agrupa rodadas e calcula médias acumuladas", () => {
  const byMap = [
    { matchId: "53532e21-cdad-42ab-9d65-acabe3c08549", rounds: 20, rating: 1.4, kills: 20, deaths: 10, adr: 80 },
    { matchId: "53532e21-cdad-42ab-9d65-acabe3c08549", rounds: 20, rating: 1.2, kills: 16, deaths: 10, adr: 70 },
    { matchId: "63325c77-038d-4523-9bed-fa8913b6ba0a", rounds: 22, rating: 1.0, kills: 15, deaths: 15, adr: 65 },
  ];

  const evo = computePlayerEvolution(byMap);
  assert.equal(evo.length, 2);

  // Rodada 1: 2 mapas
  assert.equal(evo[0].round, 1);
  assert.equal(evo[0].label, "R1");
  assert.equal(evo[0].maps, 2);
  assert.equal(Math.round(evo[0].roundRating * 100) / 100, 1.3);
  assert.equal(Math.round(evo[0].cumulativeRating * 100) / 100, 1.3);
  assert.equal(evo[0].roundKd, 36 / 20); // 1.8

  // Rodada 2: 1 mapa novo (3 mapas acumulados)
  assert.equal(evo[1].round, 2);
  assert.equal(evo[1].label, "R2");
  assert.equal(evo[1].maps, 1);
  assert.equal(evo[1].roundRating, 1.0);
  assert.equal(Math.round(evo[1].cumulativeRating * 100) / 100, 1.2); // (1.4+1.2+1.0)/3 = 1.2
  assert.equal(evo[1].kills, 15);
  assert.equal(evo[1].deaths, 15);
});

test("computePlayerEvolution retorna array vazio para entrada nula ou sem rodadas", () => {
  assert.deepEqual(computePlayerEvolution(null), []);
  assert.deepEqual(computePlayerEvolution([]), []);
  assert.deepEqual(computePlayerEvolution([{ matchId: "match-desconhecido" }]), []);
});
