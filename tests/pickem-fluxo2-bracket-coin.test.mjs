import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const reactSrc = readFileSync(new URL('../src/components/pickem/PickemReact.tsx', import.meta.url), 'utf8');
const editorSrc = readFileSync(new URL('../src/components/pickem/PickemEditor.tsx', import.meta.url), 'utf8');
const dashboardSrc = readFileSync(new URL('../src/components/pickem/PersistentCoinDashboard.tsx', import.meta.url), 'utf8');
const bracketSrc = readFileSync(new URL('../src/components/ui/playoff-bracket.tsx', import.meta.url), 'utf8');
const globalsCss = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');

test('Fluxo 2: Dashboard Permanente da Moeda está no topo de PickemReact', () => {
  assert.ok(reactSrc.includes('<PersistentCoinDashboard'), 'PickemReact deve incluir PersistentCoinDashboard');
  assert.ok(reactSrc.indexOf('<PersistentCoinDashboard') < reactSrc.indexOf('<nav role="tablist"'), 'PersistentCoinDashboard deve estar acima da navegação de abas');
});

test('Fluxo 2: PersistentCoinDashboard possui as 3 colunas canônicas', () => {
  assert.ok(dashboardSrc.includes('persistent-coin-dashboard'), 'deve usar a classe persistent-coin-dashboard');
  assert.ok(dashboardSrc.includes('persistent-coin-col-badge'), 'Coluna 1: medalha 3D');
  assert.ok(dashboardSrc.includes('persistent-challenges-col'), 'Coluna 2: checklist dos 6 desafios');
  assert.ok(dashboardSrc.includes('persistent-leaderboard-col'), 'Coluna 3: ranking de acertos');
  assert.ok(dashboardSrc.includes('MOEDA DA COPA JUNGE 7'), 'título oficial da moeda');
});

test('Fluxo 2: Telemetria dos 6 desafios é estritamente automática e read-only (sem inputs)', () => {
  for (const label of [
    'Ative seu passe antes do início do torneio',
    'Envie os palpites dos Grupos antes do início',
    'Acerte 5 palpites na Fase de Grupos',
    'Faça todos os 3 palpites dos Playoffs antes de começar',
    'Acerte os 2 vencedores das Semifinais',
    'Acerte o Grande Campeão da Copa Junge 7',
  ]) {
    assert.ok(dashboardSrc.includes(label), `desafio canônico presente: ${label}`);
  }

  // Não pode haver checkboxes clicáveis para o usuário
  assert.doesNotMatch(dashboardSrc, /<input[^>]*type=["']checkbox["']/i, 'checklist não deve ter checkboxes clicáveis');
  assert.ok(dashboardSrc.includes('cursor: "default"') || dashboardSrc.includes('cursor: default'), 'deve indicar cursor default read-only');
});

test('Fluxo 2: Ranking de Acertos na coluna 3 não duplica moedas e ordena por acertos', () => {
  assert.ok(dashboardSrc.includes('b.correctCount - a.correctCount'), 'ordenação decrescente por acertos');
  assert.ok(dashboardSrc.includes('acertos'), 'exibe total de acertos');
  // Coluna 3 não exibe moedas na lista
  assert.doesNotMatch(dashboardSrc, /p-leader-row[^}]*coin/i, 'ranking de acertos não exibe moedas na lista');
});

test('Fluxo 2: Chaveamento dos Playoffs em largura total no PickemEditor', () => {
  assert.ok(editorSrc.includes('<PlayoffBracket'), 'PickemEditor deve incluir PlayoffBracket');
  assert.ok(editorSrc.includes('stage === "playoffs" ? "flex flex-col gap-6 w-full"'), 'deve usar largura total w-full na etapa de playoffs');
  assert.ok(editorSrc.includes('stage !== "playoffs" && ('), 'sidebar de ranking não é renderizada na aba de playoffs (anti-duplicação)');
});

test('Fluxo 2: PlayoffBracket implementa slots de 44px e viewport Valve CS2', () => {
  assert.ok(bracketSrc.includes('valve-bracket-viewport'), 'classe valve-bracket-viewport');
  assert.ok(bracketSrc.includes('min-h-[44px]'), 'slots com altura mínima de 44px');
  assert.ok(bracketSrc.includes('SEMIFINAIS (MD3)'), 'coluna de semifinais');
  assert.ok(bracketSrc.includes('GRANDE FINAL (MD3)'), 'coluna de grande final');
  assert.ok(bracketSrc.includes('BracketChampionPodium'), 'pódio do grande campeão');
  assert.ok(bracketSrc.includes('ValvePicksBadge'), 'badge de progresso dos palpites');
  assert.ok(bracketSrc.includes('Confirmar Palpites dos Playoffs'), 'botão de confirmação de palpites');
});

test('Fluxo 2: CSS no globals.css inclui todas as classes necessárias', () => {
  for (const cls of [
    '.persistent-coin-dashboard',
    '.persistent-coin-col-badge',
    '.persistent-challenges-col',
    '.persistent-leaderboard-col',
    '.valve-bracket-viewport',
    '.valve-pickem-shell',
    '.valve-bracket-tree',
    '.bracket-team-slot',
  ]) {
    assert.ok(globalsCss.includes(cls), `classe CSS presente no globals.css: ${cls}`);
  }
});
