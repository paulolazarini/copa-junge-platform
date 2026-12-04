import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const statsAppPath = new URL("../src/components/stats/StatsApp.tsx", import.meta.url);
const statsAppSrc = readFileSync(statsAppPath, "utf-8");

const dsCssPath = new URL("../styles/design-system.css", import.meta.url);
const dsCssSrc = readFileSync(dsCssPath, "utf-8");

const globalsCssPath = new URL("../src/app/globals.css", import.meta.url);
const globalsCssSrc = readFileSync(globalsCssPath, "utf-8");

test("Fluxo 3: Pílulas de filtros rápidos removidas do StatsApp conforme feedback direto", () => {
  assert.ok(!statsAppSrc.includes("className=\"stats-quick-filters\""), "Não deveria conter container .stats-quick-filters ativo");
  assert.ok(!statsAppSrc.includes("⭐ Todos"), "Não deveria conter pílula ⭐ Todos");
  assert.ok(!statsAppSrc.includes("🔥 Top Rating"), "Não deveria conter pílula Top Rating");
  assert.ok(!statsAppSrc.includes("👑 Clutch Kings"), "Não deveria conter pílula Clutch Kings");
  assert.ok(!statsAppSrc.includes("⚡ Entry Fraggers"), "Não deveria conter pílula Entry Fraggers");
});

test("Fluxo 3: Comparador Head-to-Head 1v1 (.h2h-drawer) condicional (apenas com 2 atletas) e botão de limpar", () => {
  assert.ok(statsAppSrc.includes("h2h-drawer"), "Deveria conter container .h2h-drawer");
  assert.ok(statsAppSrc.includes("p1 && p2"), "Deveria renderizar drawer apenas quando ambos p1 e p2 estiverem selecionados");
  assert.ok(statsAppSrc.includes("h2h-close-btn"), "Deveria conter botão para fechar e limpar comparação 1v1");
  assert.ok(statsAppSrc.includes("h2h-pending-bar"), "Deveria conter barra pendente quando apenas 1 atleta estiver selecionado");
  assert.ok(statsAppSrc.includes("highlight-cyan"), "Deveria destacar Jogador 1 em ciano");
  assert.ok(statsAppSrc.includes("highlight-orange"), "Deveria destacar Jogador 2 em laranja");
  assert.ok(statsAppSrc.includes("h2h-vs"), "Deveria conter badge VS");
});

test("Fluxo 3: Seletor de Visualização segmentado desacoplado do botão Limpar filtros", () => {
  assert.ok(statsAppSrc.includes("stats-segmented-view"), "Deveria conter seletor segmentado independente");
  assert.ok(statsAppSrc.includes("stats-segment-btn"), "Deveria conter botões segmentados com ícones");
  assert.ok(statsAppSrc.includes("stats-reset-btn"), "Deveria estilizar botão de limpar filtros com ação secundária distinta");
  assert.ok(statsAppSrc.includes("stats-team-view") && statsAppSrc.includes("stats-table-view"), "Deveria manter IDs das opções de visualização");
  assert.ok(statsAppSrc.includes("stats-reset"), "Deveria manter ID do botão limpar filtros");
});

test("Fluxo 3: Telemetria comparativa com as 4 métricas canônicas e destaque numérico verde", () => {
  assert.ok(statsAppSrc.includes("RATING CJ7"), "Deveria comparar Rating CJ7");
  assert.ok(statsAppSrc.includes("ADR (DANO MÉDIO)"), "Deveria comparar ADR");
  assert.ok(statsAppSrc.includes("HEADSHOT %"), "Deveria comparar Headshot %");
  assert.ok(statsAppSrc.includes("K/D RATIO"), "Deveria comparar K/D Ratio");
  assert.ok(statsAppSrc.includes("color-good"), "Deveria destacar melhor índice numérico com color-good");
  assert.ok(statsAppSrc.includes("telemetry-bar-wrap"), "Deveria conter container de barras de telemetria");
  assert.ok(statsAppSrc.includes("bar-left") && statsAppSrc.includes("bar-right"), "Deveria conter barras comparativas esquerda e direita");
});

test("Fluxo 3: Grid de Cards Interativos (.players-dynamic-grid) com Tier visual e click-to-compare", () => {
  assert.ok(statsAppSrc.includes("players-dynamic-grid"), "Deveria conter grid .players-dynamic-grid");
  assert.ok(statsAppSrc.includes("player-card-interactive"), "Deveria conter cards .player-card-interactive");
  assert.ok(statsAppSrc.includes("pc-tier"), "Deveria conter badges .pc-tier");
  assert.ok(statsAppSrc.includes("TIER S+") && statsAppSrc.includes("TIER S") && statsAppSrc.includes("TIER A") && statsAppSrc.includes("TIER B"), "Deveria suportar Tiers S+, S, A e B");
  assert.ok(statsAppSrc.includes("selectPlayerForH2H"), "Deveria conter handler para carregar no comparador 1v1");
  assert.ok(statsAppSrc.includes("selected-left") && statsAppSrc.includes("selected-right"), "Deveria ter classes de seleção Slot 1 e Slot 2");
});

test("Fluxo 3: Tabela acessível em largura total mantida intacta", () => {
  assert.ok(statsAppSrc.includes("stats-table"), "Deveria manter a tabela acessível de estatísticas");
  assert.ok(statsAppSrc.includes("stats-scroll"), "Deveria manter container com rolagem horizontal da tabela");
  assert.ok(statsAppSrc.includes("stats-expand-button"), "Deveria manter botões de expansão de detalhes");
});

test("Fluxo 3: CSS do Design System inclui todas as classes de telemetria, pills e comparador", () => {
  for (const cls of [
    ".stats-quick-filters",
    ".stat-pill",
    ".h2h-drawer",
    ".h2h-matchup",
    ".player-avatar",
    ".highlight-cyan",
    ".highlight-orange",
    ".telemetry-bar-wrap",
    ".bar-left",
    ".bar-right",
    ".players-dynamic-grid",
    ".player-card-interactive",
    ".selected-left",
    ".selected-right",
    ".pc-tier",
    ".pc-stats-row",
    ".stats-segmented-view",
    ".stats-segment-btn",
    ".stats-reset-btn",
    ".h2h-close-btn",
    ".h2h-pending-bar"
  ]) {
    assert.ok(dsCssSrc.includes(cls), `design-system.css deveria conter ${cls}`);
    assert.ok(globalsCssSrc.includes(cls), `globals.css deveria conter ${cls}`);
  }
});
