import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");

const CANONICAL_CLASSES = [
  "card-action-pinned",
  "profile-card-equal",
  "pastometro-card",
  "thermo-track",
  "thermo-fill",
  "stepper",
  "podium-grid",
  "stats-quick-filters",
  "stat-pill",
  "h2h-drawer",
  "missions-hero-panel",
  "challenges-list",
  "challenge-row-item",
  "gallery-grid",
  "gallery-card",
  "badge-filter-bar",
];

test("Fluxo 7: Sincronização das 16 classes canônicas em styles/design-system.css e src/app/globals.css", () => {
  const cssFiles = [
    path.join(root, "styles/design-system.css"),
    path.join(root, "src/app/globals.css"),
  ];

  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");
    for (const cls of CANONICAL_CLASSES) {
      const regex = new RegExp(`\\.${cls}\\b`);
      assert.match(css, regex, `${file} deve conter a classe .${cls}`);
    }
  }
});

test("Fluxo 7: Dossiê de UI/UX e sincronização nos 5 arquivos canônicos em DESIGN_SYSTEM.md", () => {
  const doc = fs.readFileSync(path.join(root, "DESIGN_SYSTEM.md"), "utf8");

  // Seção 10 e Matriz Canônica
  assert.match(doc, /### 10\. Sincronização Canônica do Design System nos 5 Arquivos Oficiais & Dossiê de UI\/UX \(Fluxo 7\)/);
  assert.match(doc, /styles\/design-system\.css/);
  assert.match(doc, /src\/app\/globals\.css/);
  assert.match(doc, /DESIGN_SYSTEM\.md/);
  assert.match(doc, /design-system\/index\.html/);
  assert.match(doc, /src\/components\/ui\/index\.ts/);

  // Consolidação de todos os fluxos
  assert.match(doc, /Fluxo 1/);
  assert.match(doc, /Fluxo 2/);
  assert.match(doc, /Fluxo 3/);
  assert.match(doc, /Fluxo 4/);
  assert.match(doc, /Fluxo 5/);
  assert.match(doc, /Fluxo 6/);

  // Regras de negócio essenciais
  assert.match(doc, /card-action-pinned/);
  assert.match(doc, /read-only/);
  assert.match(doc, /16 itens canônicos/);
});

test("Fluxo 7: Vitrine completa atualizada em design-system/index.html (Seções 01 a 12)", () => {
  const html = fs.readFileSync(path.join(root, "design-system/index.html"), "utf8");

  // Seções essenciais
  assert.match(html, /08 · Apostuca \/ Pastola/);
  assert.match(html, /09 · Stats & Telemetria HUD/);
  assert.match(html, /10 · Pick'em & Missões/);
  assert.match(html, /11 · Colecionáveis Oficiais/);
  assert.match(html, /12 · Governança & Dossiê/);

  // Classes renderizadas
  assert.match(html, /class="[^"]*pastometro-card[^"]*"/);
  assert.match(html, /class="[^"]*podium-grid[^"]*"/);
  assert.match(html, /class="[^"]*stats-quick-filters[^"]*"/);
  assert.match(html, /class="[^"]*h2h-drawer[^"]*"/);
  assert.match(html, /class="[^"]*missions-hero-panel[^"]*"/);
  assert.match(html, /class="[^"]*gallery-grid[^"]*"/);
  assert.match(html, /class="[^"]*badge-filter-bar[^"]*"/);
});

test("Fluxo 7: Exportação unificada em src/components/ui/index.ts", () => {
  const code = fs.readFileSync(path.join(root, "src/components/ui/index.ts"), "utf8");

  assert.match(code, /EmblemCatalog/);
  assert.match(code, /UserBadge/);
  assert.match(code, /BadgeShowcase/);
  assert.match(code, /BadgeInspectionModal/);
  assert.match(code, /PlayoffBracket/);
  assert.match(code, /Button/);
  assert.match(code, /Card/);
  assert.match(code, /Input/);
  assert.match(code, /Select/);
  assert.match(code, /Table/);
  assert.match(code, /Tabs/);
});
