import test from 'node:test';
import assert from 'node:assert/strict';
import {getCurrentRound} from '../modules/cj7-current-round.mjs';

const matches = [
  {id: 'r1-1', round: 1, scheduledAt: '2026-10-18T19:00:00-03:00'},
  {id: 'r1-2', round: 1, scheduledAt: '2026-10-18T21:00:00-03:00'},
  {id: 'r2-1', round: 2, scheduledAt: '2026-10-25T19:00:00-03:00'},
  {id: 'r2-2', round: 2, scheduledAt: '2026-10-25T21:00:00-03:00'},
];
const rounds = [{number: 1, deadline: '2026-10-18T21:30:00+00:00'}, {number: 2, deadline: '2026-10-25T21:30:00+00:00'}];
const at = iso => Date.parse(iso);

test('antes do deadline: próxima', () => {
  const r = getCurrentRound(matches, rounds, at('2026-10-17T12:00:00Z'), []);
  assert.equal(r.number, 1); assert.equal(r.state, 'proxima'); assert.equal(r.deadline, '2026-10-18T21:30:00.000Z');
});

test('depois do deadline, sem todos os resultados: em andamento', () => {
  const r = getCurrentRound(matches, rounds, at('2026-10-19T01:00:00Z'), [{id: 'r1-1', status: 'completed'}]);
  assert.deepEqual([r.number, r.state, r.completed, r.total], [1, 'em-andamento', 1, 2]);
});

test('todos os resultados da rodada: a próxima vira a atual (registro estático)', () => {
  const r = getCurrentRound(matches, rounds, at('2026-10-22T12:00:00Z'), [{id: 'r1-1', status: 'completed'}, {id: 'r1-2', status: 'completed'}]);
  assert.deepEqual([r.number, r.state], [2, 'proxima']);
});

test('mesma regra com linhas do banco (match_key/finished_at)', () => {
  const dbMatches = [
    {match_key: 'R1-M1', round_id: 1, scheduled_at: '2026-10-18T22:00:00Z'},
    {match_key: 'R1-M2', round_id: 1, scheduled_at: '2026-10-19T00:00:00Z'},
    {match_key: 'R2-M1', round_id: 2, scheduled_at: '2026-10-25T22:00:00Z'},
  ];
  const res = [{match_key: 'R1-M1', finished_at: '2026-10-18T23:30:00Z'}, {match_key: 'R1-M2', winner: 'x'}];
  assert.deepEqual([getCurrentRound(dbMatches, [], at('2026-10-20T00:00:00Z'), res).number, getCurrentRound(dbMatches, [], at('2026-10-20T00:00:00Z'), res).state], [2, 'proxima']);
  const r = getCurrentRound(dbMatches, [], at('2026-10-25T22:10:00Z'), res);
  assert.deepEqual([r.number, r.state, r.deadline], [2, 'em-andamento', '2026-10-25T22:00:00.000Z']);
});

test('resultado só "agendado" não encerra a rodada', () => {
  const r = getCurrentRound(matches, rounds, at('2026-10-22T12:00:00Z'), [{id: 'r1-1', status: 'completed'}, {id: 'r1-2', status: 'scheduled'}]);
  assert.deepEqual([r.number, r.state], [1, 'em-andamento']);
});

test('tudo encerrado: devolve a última rodada encerrada', () => {
  const all = matches.map(m => ({id: m.id, status: 'completed'}));
  const r = getCurrentRound(matches, rounds, at('2026-12-31T00:00:00Z'), all);
  assert.deepEqual([r.number, r.state], [2, 'encerrada']);
});
