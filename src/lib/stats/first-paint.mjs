import { normalizeDemoStats } from "../../../services/cj7-demo-stats.mjs";
import { normalizeEngineFlashes } from "../../../services/cj7-demo-engine-flashes.mjs";
import { statsRows } from "../../../services/cj7-stats.mjs";
import { cj7RankingRows, DEFAULT_RANKING_FILTERS } from "./ranking.mjs";

export const STATS_UNAVAILABLE_COPY = "Estatísticas indisponíveis no momento. Recarregue a página para tentar novamente.";

export function statsCoverageCopy(data, demoText) {
  const totalMaps = data.matches.reduce((total, match) => total + match.maps.length, 0);
  const participants = statsRows(data).filter((player) => player.hasParticipation).length;
  const updatedAt = new Date(data.updatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  return `Cobertura parcial: ${data.matches.length} MD2 · ${totalMaps} mapas · ${participants}/30 participantes · atualizado em ${updatedAt} (Brasília) · ${demoText}`;
}

export function createStatsFirstPaintSeed({ stats, demo, engine }) {
  const normalizedDemo = normalizeDemoStats(demo, stats);
  const normalizedEngine = normalizeEngineFlashes(engine, stats, normalizedDemo);
  const totalMaps = stats.matches.reduce((total, match) => total + match.maps.length, 0);
  const demoText = `Demos validadas: ${normalizedDemo.maps.length}/${totalMaps} mapas · atualizado em ${normalizedDemo.updatedAt} · Contador do jogo: ${normalizedEngine.maps.length}/${normalizedDemo.maps.length} mapas`;
  return {
    coverage: statsCoverageCopy(stats, demoText),
    defaultOrder: cj7RankingRows(stats).map((player) => player.id),
  };
}

export function stableStatsCoverage(seed, { error, live }) {
  if (error) return STATS_UNAVAILABLE_COPY;
  return live || seed.coverage;
}

export function stabilizeDefaultStatsOrder(rows, defaultOrder, filters) {
  const isDefault = Object.entries(DEFAULT_RANKING_FILTERS).every(([key, value]) => filters[key] === value);
  if (!isDefault) return rows;
  const position = new Map(defaultOrder.map((id, index) => [id, index]));
  return [...rows].sort((a, b) => (position.get(a.id) ?? Infinity) - (position.get(b.id) ?? Infinity));
}
