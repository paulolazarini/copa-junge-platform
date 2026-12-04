import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCoverageString, formatIsoTimestamp } from "../src/lib/stats/coverage.mjs";

const statsAppSrc = readFileSync(new URL("../src/components/stats/StatsApp.tsx", import.meta.url), "utf-8");
const hudCardSrc = readFileSync(new URL("../src/components/ui/hud-coverage-card.tsx", import.meta.url), "utf-8");
const dsCssSrc = readFileSync(new URL("../styles/design-system.css", import.meta.url), "utf-8");
const globalsCssSrc = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf-8");
const cj7StatsCssSrc = readFileSync(new URL("../styles/cj7-stats.css", import.meta.url), "utf-8");
const dsHtmlSrc = readFileSync(new URL("../design-system/index.html", import.meta.url), "utf-8");

test("HUD Coverage: formatIsoTimestamp converte ISO cru para data/hora amigável no fuso de Brasília", () => {
  const formatted = formatIsoTimestamp("2026-10-26T02:59:41.683720+00:00");
  assert.ok(formatted.includes("25/10/2026"), "Deveria converter a data para 25/10/2026 no fuso de Brasília");
  assert.ok(formatted.includes("23:59"), "Deveria converter a hora para 23:59 no fuso de Brasília");
  assert.equal(formatIsoTimestamp(""), "");
  assert.equal(formatIsoTimestamp(null), "");
});

test("HUD Coverage: parseCoverageString extrai métricas, badges e formata datas do texto de apuração", () => {
  const rawCoverage = "Cobertura parcial: 14 MD2 · 28 mapas · 30/30 participantes · atualizado em 22/11/2026, 23:18:50 (Brasília) · Demos validadas: 10/28 mapas · atualizado em 2026-10-26T02:59:41.683720+00:00 · Contador do jogo: 6/10 mapas";
  const parsed = parseCoverageString(rawCoverage);

  assert.ok(parsed, "Deveria retornar objeto parseado");
  assert.equal(parsed.isPartial, true);
  assert.equal(parsed.statusLabel, "COBERTURA PARCIAL");
  assert.equal(parsed.statusVariant, "warning");
  assert.equal(parsed.matches, "14");
  assert.equal(parsed.matchesUnit, "MD2");
  assert.equal(parsed.totalMaps, "28");
  assert.equal(parsed.participants, "30/30");
  assert.equal(parsed.updatedAt, "22/11/2026, 23:18:50");
  assert.equal(parsed.demos, "10/28 mapas");
  assert.ok(parsed.demosUpdatedAt.includes("25/10/2026"), "Timestamp ISO de demos deveria ser formatado");
  assert.equal(parsed.engine, "6/10 mapas");
  assert.equal(parsed.rawText, rawCoverage);
});

test("HUD Coverage: parseCoverageString lida com estado indisponível de forma segura", () => {
  const errorText = "Estatísticas indisponíveis no momento. Recarregue a página para tentar novamente.";
  const parsed = parseCoverageString(errorText);

  assert.ok(parsed);
  assert.equal(parsed.statusLabel, "INDISPONÍVEL");
  assert.equal(parsed.statusVariant, "danger");
  assert.equal(parsed.matches, "—");
  assert.equal(parsed.totalMaps, "—");
});

test("HUD Coverage: StatsApp integra HudCoverageCard preservando nó acessível de apuração", () => {
  assert.ok(statsAppSrc.includes("HudCoverageCard"), "StatsApp deve importar e usar HudCoverageCard");
  assert.ok(hudCardSrc.includes("id=\"stats-coverage\""), "HudCoverageCard deve manter o ID stats-coverage para acessibilidade e testes");
  assert.ok(hudCardSrc.includes("role=\"status\""), "HudCoverageCard deve manter role status");
});

test("HUD Coverage: Sincronização nos 5 arquivos canônicos do Design System", () => {
  // 1. styles/design-system.css
  assert.ok(dsCssSrc.includes(".stats-coverage-hud"), "design-system.css deve conter .stats-coverage-hud");
  assert.ok(dsCssSrc.includes(".hud-coverage-badge"), "design-system.css deve conter .hud-coverage-badge");
  assert.ok(dsCssSrc.includes(".hud-metric-card"), "design-system.css deve conter .hud-metric-card");
  assert.ok(dsCssSrc.includes("@keyframes hudPulse"), "design-system.css deve conter animação hudPulse");

  // 2. src/app/globals.css
  assert.ok(globalsCssSrc.includes(".stats-coverage-hud"), "globals.css deve conter .stats-coverage-hud");
  assert.ok(globalsCssSrc.includes(".hud-coverage-badge"), "globals.css deve conter .hud-coverage-badge");
  assert.ok(globalsCssSrc.includes(".hud-metric-card"), "globals.css deve conter .hud-metric-card");

  // 3. styles/cj7-stats.css
  assert.ok(cj7StatsCssSrc.includes(".stats-coverage-hud"), "cj7-stats.css deve conter .stats-coverage-hud");
  assert.ok(cj7StatsCssSrc.includes(".hud-coverage-badge"), "cj7-stats.css deve conter .hud-coverage-badge");
  assert.ok(cj7StatsCssSrc.includes(".hud-metric-card"), "cj7-stats.css deve conter .hud-metric-card");

  // 4. design-system/index.html
  assert.ok(dsHtmlSrc.includes("stats-coverage-hud"), "index.html do DS deve conter o card de cobertura");
  assert.ok(dsHtmlSrc.includes("Cobertura da Apuração"), "index.html do DS deve conter o título oficial");
});
