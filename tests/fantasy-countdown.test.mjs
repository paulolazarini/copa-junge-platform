import test from 'node:test';
import assert from 'node:assert/strict';
import { fantasyDeadlineState, hasFantasyCountdownTargets } from '../modules/fantasy-countdown.mjs';

const now = Date.parse('2026-10-17T09:00:00-03:00');
const deadline = '2026-10-18T18:30:00-03:00';

test('shows the server deadline countdown while edits are enabled', () => {
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline }, now);

  assert.equal(state.kind, 'open');
  assert.equal(state.countdown, '01d 09h 30m 00s');
  assert.match(state.detail, /editar seu time/);
});

test('warns that the final 30 minutes are the last chance to edit', () => {
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline }, Date.parse(deadline) - 29 * 60 * 1000);

  assert.equal(state.kind, 'closing-soon');
  assert.equal(state.countdown, '00d 00h 29m 00s');
  assert.match(state.detail, /prazo final/);
});

test('explains that a future deadline does not open a closed round', () => {
  const state = fantasyDeadlineState({ status: 'FECHADA', deadline }, now);

  assert.equal(state.kind, 'awaiting-open');
  assert.equal(state.countdown, '01d 09h 30m 00s');
  assert.match(state.detail, /organização ainda não liberou/);
});

test('marks an open round expired at the server deadline', () => {
  const state = fantasyDeadlineState({ status: 'ABERTA', deadline }, Date.parse(deadline));

  assert.equal(state.kind, 'expired');
  assert.equal(state.countdown, '00d 00h 00m 00s');
  assert.match(state.detail, /Sincronizando/);
});

test('does not show an editable countdown while results are being processed', () => {
  const state = fantasyDeadlineState({ status: 'EM_APURACAO', deadline }, now);

  assert.equal(state.kind, 'processing');
  assert.equal(state.countdown, '00d 00h 00m 00s');
  assert.match(state.detail, /Nenhuma alteração/);
});

test('handles unavailable round or server time without inventing a deadline', () => {
  assert.equal(fantasyDeadlineState(null, now).kind, 'unavailable');
  assert.equal(fantasyDeadlineState({ status: 'ABERTA', deadline }, Number.NaN).kind, 'unavailable');
});


test('countdown tick safely no-ops after the Pastola countdown DOM is unmounted', () => {
  const ids = [
    'fantasy-deadline', 'fantasy-round-label', 'fantasy-deadline-title',
    'fantasy-countdown-label', 'fantasy-countdown', 'fantasy-deadline-note',
    'fantasy-countdown-timer', 'fantasy-round-deadline',
  ];
  const present = new Set(ids);
  const document = {getElementById: id => present.has(id) ? {} : null};

  assert.equal(hasFantasyCountdownTargets(document), true);
  present.delete('fantasy-deadline');
  assert.equal(hasFantasyCountdownTargets(document), false);
  assert.equal(hasFantasyCountdownTargets(null), false);
});
