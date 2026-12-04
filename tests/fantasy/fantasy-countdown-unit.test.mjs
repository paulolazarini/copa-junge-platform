import test from 'node:test';
import assert from 'node:assert/strict';
import { fantasyDeadlineState } from '../../modules/fantasy-countdown.mjs';

// America/Sao_Paulo (UTC-3)
// Exemplo de deadline: 2026-10-18T18:30:00-03:00 (30 minutos antes do jogo das 19:00 BRT)
const DEADLINE_ISO = '2026-10-18T18:30:00-03:00';
const DEADLINE_MS = Date.parse(DEADLINE_ISO);

test('countdown: contagem correta de dias, horas, minutos e segundos', () => {
  // 1 dia, 2 horas, 3 minutos e 4 segundos antes do deadline
  const now = DEADLINE_MS - ((1 * 86400 + 2 * 3600 + 3 * 60 + 4) * 1000);
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, now);

  assert.equal(state.kind, 'open');
  assert.equal(state.countdown, '01d 02h 03m 04s');
});

test('countdown: transição exata nos últimos 30 minutos (closing-soon)', () => {
  // Exatamente 30 minutos antes
  const thirtyMinBefore = DEADLINE_MS - 30 * 60 * 1000;
  const state30 = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, thirtyMinBefore);
  assert.equal(state30.kind, 'closing-soon');
  assert.equal(state30.countdown, '00d 00h 30m 00s');

  // 30 minutos e 1 segundo antes -> ainda é 'open'
  const thirtyMinOneSec = DEADLINE_MS - (30 * 60 + 1) * 1000;
  const state30Plus1 = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, thirtyMinOneSec);
  assert.equal(state30Plus1.kind, 'open');
  assert.equal(state30Plus1.countdown, '00d 00h 30m 01s');

  // 1 segundo antes do deadline
  const oneSecBefore = DEADLINE_MS - 1000;
  const stateOneSec = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, oneSecBefore);
  assert.equal(stateOneSec.kind, 'closing-soon');
  assert.equal(stateOneSec.countdown, '00d 00h 00m 01s');
});

test('countdown: virada no deadline exato (remainingMs = 0)', () => {
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, DEADLINE_MS);
  assert.equal(state.kind, 'expired');
  assert.equal(state.countdown, '00d 00h 00m 00s');
});

test('countdown: após deadline expirado (remainingMs < 0) em rodada ABERTA', () => {
  const afterDeadline = DEADLINE_MS + 5000;
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, afterDeadline);
  assert.equal(state.kind, 'expired');
  assert.equal(state.countdown, '00d 00h 00m 00s');
});

test('countdown: rodada FECHADA antes e depois do deadline', () => {
  // Antes do deadline: awaiting-open
  const before = DEADLINE_MS - 3600 * 1000;
  const stateBefore = fantasyDeadlineState({ status: 'FECHADA', deadline: DEADLINE_ISO }, before);
  assert.equal(stateBefore.kind, 'awaiting-open');
  assert.equal(stateBefore.countdown, '00d 01h 00m 00s');

  // Depois do deadline: closed
  const after = DEADLINE_MS + 1000;
  const stateAfter = fantasyDeadlineState({ status: 'FECHADA', deadline: DEADLINE_ISO }, after);
  assert.equal(stateAfter.kind, 'closed');
  assert.equal(stateAfter.countdown, '00d 00h 00m 00s');
});

test('countdown: rodada EM_APURACAO e FINALIZADA', () => {
  const stateProc = fantasyDeadlineState({ status: 'EM_APURACAO', deadline: DEADLINE_ISO }, DEADLINE_MS - 1000);
  assert.equal(stateProc.kind, 'processing');
  assert.equal(stateProc.countdown, '00d 00h 00m 00s');

  const stateFin = fantasyDeadlineState({ status: 'FINALIZADA', deadline: DEADLINE_ISO }, DEADLINE_MS - 1000);
  assert.equal(stateFin.kind, 'finalized');
  assert.equal(stateFin.countdown, '00d 00h 00m 00s');
});

test('countdown: robustez com fusos UTC e ISO com offset America/Sao_Paulo (-03:00)', () => {
  // Equivalente em UTC: 2026-10-18T21:30:00Z
  const deadlineUTC = '2026-10-18T21:30:00Z';
  assert.equal(Date.parse(deadlineUTC), Date.parse(DEADLINE_ISO));

  const nowUTC = Date.parse('2026-10-18T21:00:00Z'); // 30 min antes
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline: deadlineUTC }, nowUTC);
  assert.equal(state.kind, 'closing-soon');
  assert.equal(state.countdown, '00d 00h 30m 00s');
});

test('countdown: entradas nulas, inválidas e NaN', () => {
  assert.equal(fantasyDeadlineState(null, DEADLINE_MS).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({}, DEADLINE_MS).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'ABERTA' }, DEADLINE_MS).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'ABERTA', deadline: 'data-invalida' }, DEADLINE_MS).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, null).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'ABERTA', deadline: DEADLINE_ISO }, NaN).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'STATUS_DESCONHECIDO', deadline: DEADLINE_ISO }, DEADLINE_MS - 1000).kind, 'unavailable');
});
