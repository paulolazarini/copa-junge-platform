// Paridade de UI: textos do anúncio de fechamento, abas e ranking do React iguais aos do legado
// (modules/pickem.js, que é o que roda em www.copajunge.games). Pick'em nunca cita Pastola/mercado.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const legacy = readFileSync(new URL('../modules/pickem.js', import.meta.url), 'utf8');
const react = readFileSync(new URL('../src/components/pickem/PickemReact.tsx', import.meta.url), 'utf8');
const editor = readFileSync(new URL('../src/components/pickem/PickemEditor.tsx', import.meta.url), 'utf8');

test('anúncio de fechamento usa os mesmos textos do legado', () => {
  for (const s of ['Fechamento das escolhas', 'fecha em breve', '30 minutos antes do primeiro jogo da rodada', 'Bloqueio da R', 'Prazo encerrado', 'Pick’ems bloqueados', '00d 00h 00m 00s']) {
    assert.ok(legacy.includes(s), `legado: ${s}`);
    assert.ok(editor.includes(s), `react: ${s}`);
  }
});

test('abas e ranking com apuração parcial visível, mesmo título e colunas do legado', () => {
  assert.match(legacy, /activeView === 'ranking'\s*\?\s*publicMarkup\(\)/);
  assert.match(react, /view === "ranking" && \(/);
  for (const h of ['Participante', 'Acertos', 'Classificados previstos', 'Campeão previsto', 'Previsão completa', 'Ver todos os picks', 'PALPITES DE GRUPOS ENCERRADOS', 'CJ7 · picks públicos']) {
    assert.ok(legacy.includes(h) && react.includes(h), h);
  }
  assert.match(react, /\{ id: "mine", label: "Meus palpites" \}, \{ id: "ranking", label: "Ranking" \}/);
});

test('Pick’em não menciona Pastola nem mercado na UI', () => {
  for (const [name, src] of [['react', react], ['editor', editor]]) assert.doesNotMatch(src, /Pastola|mercado/i, name);
});

test('opções mantêm radiogroup e nomes completos em layout responsivo', () => {
  assert.match(editor, /pickem-match-options grid min-w-0 grid-cols-1/);
  assert.match(editor, /role="radio" aria-checked=\{selected\}/);
  assert.match(editor, /pickem-option relative flex min-h-14 w-full min-w-0/);
  assert.match(editor, /min-w-0 flex-1 break-words/);
  assert.match(editor, /aria-label=\{`\$\{label\} \$\{scoreText\}/);
  assert.doesNotMatch(editor, /opacity-55/);
});
