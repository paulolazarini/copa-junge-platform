import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  STATS_UNAVAILABLE_COPY,
  createStatsFirstPaintSeed,
  stableStatsCoverage,
  stabilizeDefaultStatsOrder,
} from "../src/lib/stats/first-paint.mjs";

const readJson = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), "utf8"));
const canonical = {
  stats: readJson("cj7-stats.json"),
  demo: readJson("cj7-demo-stats.json"),
  engine: readJson("cj7-demo-engine-flashes.json"),
};
const expectedOrder = [
  '76561198992351468', '76561198342489386',
  '76561198368617314', '76561197986221353',
  '76561198749214505', '76561198097906583',
  '76561197986709534', '76561197988174997',
  '76561197975307019', '76561198067013481',
  '76561198341745819', '76561197986712351',
  '76561198201659327', '76561198803363468',
  '76561199029694858', '76561198287108482',
  '76561197995960688', '76561198050938067',
  '76561198268005846', '76561198006845233',
  '76561198055609459', '76561198097597208',
  '76561197986378536', '76561198386874942',
  '76561199549115679', '76561198119199965',
  '76561198020134748', '76561198002148532',
  '76561198049443654', '76561198100749499'
];

test("SSR seed is a small canonical coverage copy plus the final default order", () => {
  const seed = createStatsFirstPaintSeed(canonical);
  assert.deepEqual(Object.keys(seed), ["coverage", "defaultOrder"]);
  assert.equal(seed.coverage, "Cobertura parcial: 17 MD2 · 34 mapas · 30/30 participantes · atualizado em 01/12/2026, 00:04:40 (Brasília) · Demos validadas: 10/34 mapas · atualizado em 2026-10-26T02:59:41.683720+00:00 · Contador do jogo: 6/10 mapas");
  assert.deepEqual(seed.defaultOrder, expectedOrder);
  assert.ok(JSON.stringify(seed).length < 1024);
  assert.doesNotMatch(JSON.stringify(seed), /sourceHashes|provenance|roundsAudit|"maps"/);
});

test("pending canonical data stays stable, but a real client error wins over the seed", () => {
  const seed = createStatsFirstPaintSeed(canonical);
  assert.equal(stableStatsCoverage(seed, { error: false }), seed.coverage);
  assert.equal(stableStatsCoverage(seed, { error: true }), STATS_UNAVAILABLE_COPY);
});

test("seed order applies only to the untouched default ranking", () => {
  const rows = expectedOrder.slice(0, 3).reverse().map((id) => ({ id }));
  const defaults = { query: "", team: "", round: "", map: "", sort: "rating", played: false, direction: "desc" };
  assert.deepEqual(stabilizeDefaultStatsOrder(rows, expectedOrder, defaults).map((row) => row.id), expectedOrder.slice(0, 3));
  assert.deepEqual(stabilizeDefaultStatsOrder(rows, expectedOrder, { ...defaults, query: "junge" }), rows);
  assert.deepEqual(stabilizeDefaultStatsOrder(rows, expectedOrder, { ...defaults, sort: "kills" }), rows);
});
