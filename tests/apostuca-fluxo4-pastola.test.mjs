import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");

test("Fluxo 4: CSS das classes canônicas da Pastola em styles e globals", () => {
  const cssFiles = [
    path.join(root, "styles/design-system.css"),
    path.join(root, "src/app/globals.css"),
  ];

  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");

    // Ticker banner
    assert.match(css, /\.pastola-ticker-banner\b/, `${file} deve conter .pastola-ticker-banner`);
    assert.match(css, /\.ticker-icon\b/, `${file} deve conter .ticker-icon`);
    assert.match(css, /\.ticker-content\b/, `${file} deve conter .ticker-content`);
    assert.match(css, /\.ticker-highlight\b/, `${file} deve conter .ticker-highlight`);

    // Pastômetro telemétrico
    assert.match(css, /\.pastometro-card\b/, `${file} deve conter .pastometro-card`);
    assert.match(css, /\.pastometro-val\b/, `${file} deve conter .pastometro-val`);
    assert.match(css, /\.thermo-track\b/, `${file} deve conter .thermo-track`);
    assert.match(css, /\.thermo-fill\b/, `${file} deve conter .thermo-fill`);

    // Duelo ativo e simulador com stepper
    assert.match(css, /\.duel-card\b/, `${file} deve conter .duel-card`);
    assert.match(css, /\.duel-match-title\b/, `${file} deve conter .duel-match-title`);
    assert.match(css, /\.duel-versus-grid\b/, `${file} deve conter .duel-versus-grid`);
    assert.match(css, /\.duel-user\b/, `${file} deve conter .duel-user`);
    assert.match(css, /\.duel-odds\b/, `${file} deve conter .duel-odds`);
    assert.match(css, /\.bet-simulator-box\b/, `${file} deve conter .bet-simulator-box`);
    assert.match(css, /\.stepper\b/, `${file} deve conter .stepper`);
    assert.match(css, /\.step-btn\b/, `${file} deve conter .step-btn`);
    assert.match(css, /\.pastel-count-display\b/, `${file} deve conter .pastel-count-display`);
    assert.match(css, /\.payout-preview\b/, `${file} deve conter .payout-preview`);

    // WCAG AA touch target de 44px
    assert.match(css, /min-width:\s*44px/, `${file} deve definir min-width de 44px para botões táteis`);
    assert.match(css, /min-height:\s*44px/, `${file} deve definir min-height de 44px para botões táteis`);

    // Botão pinado na base
    assert.match(css, /\.card-action-pinned\b/, `${file} deve conter .card-action-pinned`);
    assert.match(css, /margin-top:\s*auto/, `${file} deve conter margin-top: auto para ação pinada`);

    // Pódio dos Magnatas
    assert.match(css, /\.podium-grid\b/, `${file} deve conter .podium-grid`);
    assert.match(css, /\.podium-item\b/, `${file} deve conter .podium-item`);
    assert.match(css, /\.podium-item\.rank-1\b/, `${file} deve conter .podium-item.rank-1`);
    assert.match(css, /\.rank-crown\b/, `${file} deve conter .rank-crown`);
    assert.match(css, /\.podium-name\b/, `${file} deve conter .podium-name`);
    assert.match(css, /\.podium-balance\b/, `${file} deve conter .podium-balance`);
  }
});

test("Fluxo 4: Componentes canônicos implementados em ApostucaApp.tsx", () => {
  const code = fs.readFileSync(path.join(root, "src/components/apostuca/ApostucaApp.tsx"), "utf8");

  // Subcomponentes canônicos
  assert.match(code, /function PastolaTickerBanner/, "ApostucaApp deve exportar/conter PastolaTickerBanner");
  assert.match(code, /function PastometroCard/, "ApostucaApp deve exportar/conter PastometroCard");
  assert.match(code, /function DuelSimulatorCard/, "ApostucaApp deve exportar/conter DuelSimulatorCard");
  assert.match(code, /function PodiumGrid/, "ApostucaApp deve exportar/conter PodiumGrid");

  // Uso de /assets/pastuca.png com transparência
  assert.match(code, /\/assets\/pastuca\.png/, "ApostucaApp deve usar /assets/pastuca.png");

  // Preservação de todas as 7 áreas
  const areas = ["open", "accepted", "completed", "cancelled", "mine", "meter", "result-admin"];
  for (const a of areas) {
    assert.match(code, new RegExp(`id:\\s*"${a}"`), `Área ${a} deve ser preservada em ApostucaApp`);
  }

  // Elementos táteis e dinâmicos do Stepper
  assert.match(code, /className="step-btn"/, "Stepper deve conter botões com classe step-btn");
  assert.match(code, /id="pastel-qty"/, "Display de pastéis deve ter id pastel-qty");
  assert.match(code, /id="pastel-payout"/, "Retorno estimado deve ter id pastel-payout");
  assert.match(code, /Bancar Desafio/, "Ação do duelo deve conter Bancar Desafio");
  assert.match(code, /card-action-pinned/, "Card do duelo deve ter botão em card-action-pinned");

  // Pódio com REI DO PASTEL
  assert.match(code, /REI DO PASTEL/, "Pódio deve coroar o 1º colocado como REI DO PASTEL");
  assert.match(code, /rank-crown/, "Pódio deve conter coroa/rank-crown");
});

test("Fluxo 4: Documentação em DESIGN_SYSTEM.md", () => {
  const doc = fs.readFileSync(path.join(root, "DESIGN_SYSTEM.md"), "utf8");
  assert.match(doc, /### 7\. Apostuca & Pastola/, "DESIGN_SYSTEM.md deve documentar a Seção 7");
  assert.match(doc, /pastola-ticker-banner/, "DESIGN_SYSTEM.md deve listar .pastola-ticker-banner");
  assert.match(doc, /pastometro-card/, "DESIGN_SYSTEM.md deve listar .pastometro-card");
  assert.match(doc, /duel-card/, "DESIGN_SYSTEM.md deve listar .duel-card");
  assert.match(doc, /podium-grid/, "DESIGN_SYSTEM.md deve listar .podium-grid");
  assert.match(doc, /WCAG AA/, "DESIGN_SYSTEM.md deve registrar conformidade WCAG AA para 44px");
});
