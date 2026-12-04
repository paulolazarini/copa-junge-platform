import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");

test("Fluxo 6: CSS canônico da Galeria de 16 Colecionáveis 3D em styles e globals", () => {
  const cssFiles = [
    path.join(root, "styles/design-system.css"),
    path.join(root, "src/app/globals.css"),
  ];

  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");

    // Grid e Cards da Galeria
    assert.match(css, /\.gallery-grid\b/, `${file} deve conter .gallery-grid`);
    assert.match(css, /\.gallery-card\b/, `${file} deve conter .gallery-card`);

    // Tiers com bordas e glow
    assert.match(css, /\.gallery-card\.tier-bronze\b/, `${file} deve conter tier-bronze`);
    assert.match(css, /\.gallery-card\.tier-silver\b/, `${file} deve conter tier-silver`);
    assert.match(css, /\.gallery-card\.tier-gold\b/, `${file} deve conter tier-gold`);
    assert.match(css, /\.gallery-card\.tier-emerald\b/, `${file} deve conter tier-emerald`);
    assert.match(css, /\.gallery-card\.tier-diamond\b/, `${file} deve conter tier-diamond`);
    assert.match(css, /\.gallery-card\.tier-legendary\b/, `${file} deve conter tier-legendary`);

    // Elementos internos do Card
    assert.match(css, /\.gallery-img-box\b/, `${file} deve conter .gallery-img-box`);
    assert.match(css, /\.gallery-img\b/, `${file} deve conter .gallery-img`);
    assert.match(css, /\.gallery-cat-tag\b/, `${file} deve conter .gallery-cat-tag`);
    assert.match(css, /\.gallery-title\b/, `${file} deve conter .gallery-title`);
    assert.match(css, /\.gallery-desc\b/, `${file} deve conter .gallery-desc`);
    assert.match(css, /\.gallery-footer-row\b/, `${file} deve conter .gallery-footer-row`);

    // Barra de Filtros
    assert.match(css, /\.badge-filter-bar\b/, `${file} deve conter .badge-filter-bar`);
    assert.match(css, /\.badge-filter-pill\b/, `${file} deve conter .badge-filter-pill`);
  }
});

test("Fluxo 6: Contrato canônico dos 16 Colecionáveis em src/types/emblems.ts", () => {
  const code = fs.readFileSync(path.join(root, "src/types/emblems.ts"), "utf8");

  // 6 Moedas do Pick'em
  assert.match(code, /coin_pickem_group_stage/, "Deve conter coin_pickem_group_stage");
  assert.match(code, /coin_playoff_bronze/, "Deve conter coin_playoff_bronze");
  assert.match(code, /coin_playoff_silver/, "Deve conter coin_playoff_silver");
  assert.match(code, /coin_playoff_gold/, "Deve conter coin_playoff_gold");
  assert.match(code, /coin_playoff_emerald/, "Deve conter coin_playoff_emerald");
  assert.match(code, /coin_playoff_diamond/, "Deve conter coin_playoff_diamond");

  // 3 Troféus do Pastola
  assert.match(code, /trophy_pastola_gold/, "Deve conter trophy_pastola_gold");
  assert.match(code, /trophy_pastola_silver/, "Deve conter trophy_pastola_silver");
  assert.match(code, /trophy_pastola_bronze/, "Deve conter trophy_pastola_bronze");

  // 3 Troféus do Pick'em
  assert.match(code, /trophy_pickem_gold/, "Deve conter trophy_pickem_gold");
  assert.match(code, /trophy_pickem_silver/, "Deve conter trophy_pickem_silver");
  assert.match(code, /trophy_pickem_bronze/, "Deve conter trophy_pickem_bronze");

  // 1 Pin de Equipe
  assert.match(code, /badge_team_refluxo/, "Deve conter badge_team_refluxo");

  // 3 Insígnias Legado Steam
  assert.match(code, /ring_champion_steam/, "Deve conter ring_champion_steam");
  assert.match(code, /medal_runnerup_steam/, "Deve conter medal_runnerup_steam");
  assert.match(code, /pin_veteran_steam/, "Deve conter pin_veteran_steam");
});

test("Fluxo 6: Componente EmblemCatalog exportado e aderente ao Design System", () => {
  const code = fs.readFileSync(path.join(root, "src/components/ui/emblem-catalog.tsx"), "utf8");

  // Exportação
  assert.match(code, /export function EmblemCatalog/, "Deve exportar EmblemCatalog");

  // Filtros com categorias canônicas
  assert.match(code, /Todos os (?:16|21|\d+)?\s*Colecionáveis/i, "Filtro deve listar Todos os Colecionáveis");
  assert.match(code, /Moedas do Pick'em/, "Filtro deve listar Moedas do Pick'em");
  assert.match(code, /Troféus do Pastola/, "Filtro deve listar Troféus do Pastola");
  assert.match(code, /Troféus do Pick'em/, "Filtro deve listar Troféus do Pick'em");
  assert.match(code, /Pins (?:de Equipe|dos 6 Times)/, "Filtro deve listar Pins de Equipe");
  assert.match(code, /Legado Steam/, "Filtro deve listar Legado Steam");

  // Classes de card e grid
  assert.match(code, /gallery-grid/, "Deve renderizar .gallery-grid");
  assert.match(code, /gallery-card/, "Deve renderizar .gallery-card");
  assert.match(code, /gallery-img-box/, "Deve renderizar .gallery-img-box");
  assert.match(code, /gallery-cat-tag/, "Deve renderizar .gallery-cat-tag");
  assert.match(code, /gallery-title/, "Deve renderizar .gallery-title");
  assert.match(code, /gallery-desc/, "Deve renderizar .gallery-desc");
  assert.match(code, /gallery-footer-row/, "Deve renderizar .gallery-footer-row");
  assert.match(code, /Inspecionar 3D →/, "Deve exibir call to action Inspecionar 3D →");

  // Integração com Modal de Inspeção 3D
  assert.match(code, /BadgeInspectionModal/, "Deve integrar BadgeInspectionModal");
});

test("Fluxo 6: Modo Galeria integrado na área de Conta (AccountApp.tsx)", () => {
  const code = fs.readFileSync(path.join(root, "src/components/conta/AccountApp.tsx"), "utf8");

  // Import do catálogo
  assert.match(code, /import\s*\{\s*EmblemCatalog\s*\}\s*from\s*["']@\/components\/ui\/emblem-catalog["']/, "AccountApp deve importar EmblemCatalog");

  // Seletor de modo
  assert.match(code, /showcaseMode/, "AccountApp deve gerenciar estado showcaseMode");
  assert.match(code, /Meus Colecionáveis/, "AccountApp deve permitir alternar para Meus Colecionáveis");
  assert.match(code, /Catálogo Completo/, "AccountApp deve permitir alternar para Catálogo Completo");

  // Renderização condicional
  assert.match(code, /<BadgeShowcase/, "AccountApp deve renderizar BadgeShowcase");
  assert.match(code, /<EmblemCatalog/, "AccountApp deve renderizar EmblemCatalog");
});

test("Fluxo 6: Documentação canônica na Seção 9 do DESIGN_SYSTEM.md", () => {
  const doc = fs.readFileSync(path.join(root, "DESIGN_SYSTEM.md"), "utf8");

  assert.match(doc, /### 9\. Catálogo Completo dos 16 Colecionáveis 3D/, "Deve conter Seção 9");
  assert.match(doc, /\.gallery-grid/, "Deve documentar .gallery-grid");
  assert.match(doc, /\.gallery-card/, "Deve documentar .gallery-card");
  assert.match(doc, /6 Moedas do Pick'em/, "Deve documentar 6 Moedas do Pick'em");
  assert.match(doc, /3 Troféus do Pastola/, "Deve documentar 3 Troféus do Pastola");
  assert.match(doc, /3 Troféus do Pick'em/, "Deve documentar 3 Troféus do Pick'em");
  assert.match(doc, /1 Pin de Equipe/, "Deve documentar 1 Pin de Equipe");
  assert.match(doc, /3 Insígnias de Legado Steam/, "Deve documentar 3 Insígnias de Legado Steam");
});
