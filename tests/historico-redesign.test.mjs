import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Historico Redesign: Two-tier navigation, live dot, asymmetric podium and zero emojis", () => {
  const tsx = readFileSync(new URL("../src/components/historico/HistoryApp.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/styles/historico.css", import.meta.url), "utf8");

  // 1. Hero editorial com métricas canônicas
  assert.match(tsx, /className="hist-hero-card hist-hero"/);
  assert.match(tsx, /MEMÓRIA OFICIAL • COPA JUNGE/);
  assert.match(tsx, /HISTÓRICO DAS COPAS &amp; HALL OF FAME/);
  assert.match(css, /\.hist-hero\s*\{[^}]*radial-gradient/);

  // 2. Navegação em 2 níveis: Visões Principais (view-tabs) e Seletor de Edição (edition-rail)
  assert.match(tsx, /className="view-tabs"/);
  assert.match(tsx, /className=\{`view-tab sub-tab-btn \$\{view === "edicoes" \? "active" : ""\}`\}/);
  assert.match(tsx, /className=\{`view-tab sub-tab-btn \$\{view === "ranking" \? "active" : ""\}`\}/);
  assert.match(tsx, /className=\{`view-tab sub-tab-btn \$\{view === "hof" \? "active" : ""\}`\}/);
  assert.match(tsx, /className="edition-rail"/);
  assert.match(tsx, /className=\{`ed-btn sub-tab-btn \$\{isActive \? "active" : ""\}`\}/);

  // 3. Indicador live-dot no botão da CJ7 e no status da edição
  assert.match(tsx, /\{isLive && <span className="live-dot" aria-hidden="true" \/>\}/);
  assert.match(css, /\.live-dot\s*\{[^}]*background:\s*var\(--status-success,\s*#10B981\)/);

  // 4. Palco da Edição assimétrico (1.35fr / 1fr) com slots de Campeão e Vice
  assert.match(tsx, /className=\{`hist-podium-stage podium-stage/);
  assert.match(tsx, /className="podium-card champion hist-podium-slot is-champion"/);
  assert.match(tsx, /className="podium-card hist-podium-slot is-runnerup"/);
  assert.match(css, /\.podium-stage\s*\{[^}]*grid-template-columns:\s*1\.35fr 1fr/);

  // 5. Elencos Homologados com selo CAP
  assert.match(tsx, /ELENCOS HOMOLOGADOS/);
  assert.match(tsx, /className="teams-grid hist-teams-grid"/);
  assert.match(tsx, /className="team-card hist-team-card"/);
  assert.match(tsx, /className="lineup-list hist-roster-list"/);
  assert.match(tsx, /hist-roster-player is-cap/);
  assert.match(tsx, /<span className="cap-tag">CAP<\/span>/);

  // 6. Ranking Geral e Hall of Fame
  assert.match(tsx, /Quadro Histórico de Medalhas/);
  assert.match(tsx, /className="stats-table w-full min-w-\[640px\] text-\[13px\]"/);
  assert.match(tsx, /Galeria dos Campeões Históricos/);

  // 7. Acessibilidade, WCAG AA (#D44400) e min-height 44px
  assert.match(css, /--action-orange-bg:\s*#D44400/);
  assert.match(css, /\.view-tab\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /\.ed-btn\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /:focus-visible|focus/);

  // 8. ZERO emojis em todo o componente TSX e no CSS
  assert.doesNotMatch(tsx, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "Zero emojis em HistoryApp.tsx");
  assert.doesNotMatch(css, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "Zero emojis em historico.css");
});
