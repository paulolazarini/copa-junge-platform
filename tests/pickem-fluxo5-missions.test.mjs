import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(".");

test("Fluxo 5: CSS das classes canônicas do Hub de Missões em styles, globals e pickem.css", () => {
  const cssFiles = [
    path.join(root, "styles/design-system.css"),
    path.join(root, "src/app/globals.css"),
    path.join(root, "src/styles/redesign/pickem.css"),
  ];

  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");

    // Hero panel e Moeda 3D
    assert.match(css, /\.missions-hero-panel\b/, `${file} deve conter .missions-hero-panel`);
    assert.match(css, /\.missions-coin-3d-box\b/, `${file} deve conter .missions-coin-3d-box`);
    assert.match(css, /\.missions-coin-img\b/, `${file} deve conter .missions-coin-img`);
    assert.match(css, /\.missions-tier-badge\b/, `${file} deve conter .missions-tier-badge`);
    assert.match(css, /\.missions-subtext\b/, `${file} deve conter .missions-subtext`);

    // Barra de progresso e checkpoints
    assert.match(css, /\.missions-progress-wrapper\b/, `${file} deve conter .missions-progress-wrapper`);
    assert.match(css, /\.missions-bar-track\b/, `${file} deve conter .missions-bar-track`);
    assert.match(css, /\.missions-bar-fill\b/, `${file} deve conter .missions-bar-fill`);
    assert.match(css, /\.missions-checkpoints\b/, `${file} deve conter .missions-checkpoints`);
    assert.match(css, /\.checkpoint-tier\b/, `${file} deve conter .checkpoint-tier`);
    assert.match(css, /\.checkpoint-tier\.achieved\b/, `${file} deve conter .checkpoint-tier.achieved`);

    // Faixa de simulação de testes
    assert.match(css, /\.simulation-control-strip\b/, `${file} deve conter .simulation-control-strip`);
    assert.match(css, /\.sim-btn\b/, `${file} deve conter .sim-btn`);

    // Lista de desafios telemetricos
    assert.match(css, /\.challenges-list\b/, `${file} deve conter .challenges-list`);
    assert.match(css, /\.challenge-row-item\b/, `${file} deve conter .challenge-row-item`);
    assert.match(css, /\.challenge-row-item\.completed\b/, `${file} deve conter .challenge-row-item.completed`);
    assert.match(css, /\.challenge-checkbox\b/, `${file} deve conter .challenge-checkbox`);
    assert.match(css, /\.challenge-num\b/, `${file} deve conter .challenge-num`);
    assert.match(css, /\.challenge-title\b/, `${file} deve conter .challenge-title`);
    assert.match(css, /\.challenge-desc\b/, `${file} deve conter .challenge-desc`);
    assert.match(css, /\.challenge-status-tag\b/, `${file} deve conter .challenge-status-tag`);
    assert.match(css, /\.challenge-status-tag\.done\b/, `${file} deve conter .challenge-status-tag.done`);
    assert.match(css, /\.challenge-status-tag\.pending\b/, `${file} deve conter .challenge-status-tag.pending`);
  }
});

test("Fluxo 5: Componente MissionsHub implementado com regras canônicas", () => {
  const code = fs.readFileSync(path.join(root, "src/components/pickem/MissionsHub.tsx"), "utf8");

  // Exportação canônica
  assert.match(code, /export function MissionsHub/, "MissionsHub.tsx deve exportar MissionsHub");

  // Hero da Moeda 3D e Checkpoints
  assert.match(code, /missions-hero-panel/, "MissionsHub deve conter .missions-hero-panel");
  assert.match(code, /missions-coin-3d-box/, "MissionsHub deve conter .missions-coin-3d-box");
  assert.match(code, /missions-coin-img/, "MissionsHub deve conter .missions-coin-img");
  assert.match(code, /missions-tier-badge/, "MissionsHub deve conter .missions-tier-badge");
  assert.match(code, /cp-bronze/, "MissionsHub deve conter checkpoint Bronze");
  assert.match(code, /cp-silver/, "MissionsHub deve conter checkpoint Prata");
  assert.match(code, /cp-gold/, "MissionsHub deve conter checkpoint Ouro");
  assert.match(code, /cp-emerald/, "MissionsHub deve conter checkpoint Esmeralda");
  assert.match(code, /cp-diamond/, "MissionsHub deve conter checkpoint Diamante");

  // Faixa de simulação de testes
  assert.match(code, /simulation-control-strip/, "MissionsHub deve conter .simulation-control-strip");
  assert.match(code, /setSimulatedCount/, "MissionsHub deve conter controle de simulação");

  // 6 Desafios canônicos
  assert.match(code, /DESAFIO 01/, "MissionsHub deve conter DESAFIO 01");
  assert.match(code, /Ative seu passe da Copa Junge 7/, "MissionsHub deve conter título do DESAFIO 01");
  assert.match(code, /DESAFIO 02/, "MissionsHub deve conter DESAFIO 02");
  assert.match(code, /Envie os palpites da Fase de Grupos/, "MissionsHub deve conter título do DESAFIO 02");
  assert.match(code, /DESAFIO 03/, "MissionsHub deve conter DESAFIO 03");
  assert.match(code, /Faça 5 escolhas corretas na Fase de Grupos/, "MissionsHub deve conter título do DESAFIO 03");
  assert.match(code, /DESAFIO 04/, "MissionsHub deve conter DESAFIO 04");
  assert.match(code, /Envie os palpites da Fase de Playoffs/, "MissionsHub deve conter título do DESAFIO 04");
  assert.match(code, /DESAFIO 05/, "MissionsHub deve conter DESAFIO 05");
  assert.match(code, /Acerte 2 escolhas corretas nas Semifinais/, "MissionsHub deve conter título do DESAFIO 05");
  assert.match(code, /DESAFIO 06/, "MissionsHub deve conter DESAFIO 06");
  assert.match(code, /Acerte a equipe Campeã da Copa Junge 7/, "MissionsHub deve conter título do DESAFIO 06");

  // Regra mandante: Checklist é estritamente read-only (sem input checkbox para o usuário)
  assert.doesNotMatch(code, /<input[^>]*type=["']checkbox["']/, "Checklist de desafios NÃO pode conter <input type='checkbox'>");

  // Leaderboard de acertos
  assert.match(code, /Ranking de Acertos do Pick/, "MissionsHub deve conter o Ranking de Acertos do Pick'em");
  assert.match(code, /acertos/, "Leaderboard deve exibir acertos");
});

test("Fluxo 5: Integração no PickemReact.tsx com nova aba 'Missões da Moeda'", () => {
  const code = fs.readFileSync(path.join(root, "src/components/pickem/PickemReact.tsx"), "utf8");

  // Importação do MissionsHub
  assert.match(code, /import\s*\{\s*MissionsHub\s*\}\s*from\s*["']\.\/MissionsHub["']/, "PickemReact deve importar MissionsHub");

  // Aba Missões da Moeda
  assert.match(code, /id:\s*"missions",\s*label:\s*"Missões da Moeda"/, "PickemReact deve conter a aba Missões da Moeda");

  // Renderização da aba
  assert.match(code, /view\s*===\s*"missions"/, "PickemReact deve renderizar MissionsHub quando view === 'missions'");
  assert.match(code, /<MissionsHub/, "PickemReact deve conter o JSX <MissionsHub");
});

test("Fluxo 5: Documentação em DESIGN_SYSTEM.md", () => {
  const doc = fs.readFileSync(path.join(root, "DESIGN_SYSTEM.md"), "utf8");
  assert.match(doc, /### 8\. Hub de Missões & Evolução Interativa da Moeda da CJ7/, "DESIGN_SYSTEM.md deve documentar a Seção 8");
  assert.match(doc, /missions-hero-panel/, "DESIGN_SYSTEM.md deve listar .missions-hero-panel");
  assert.match(doc, /simulation-control-strip/, "DESIGN_SYSTEM.md deve listar .simulation-control-strip");
  assert.match(doc, /challenge-row-item/, "DESIGN_SYSTEM.md deve listar .challenge-row-item");
  assert.match(doc, /Missões da Moeda/, "DESIGN_SYSTEM.md deve referenciar a aba Missões da Moeda");
});
