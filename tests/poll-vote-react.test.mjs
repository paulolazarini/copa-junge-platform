// /v React: mesmos endpoints e fallback de modules/poll-vote.js; estado do botão igual ao renderPoll do legado.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from '../src/lib/polls/vote.mjs';
import * as legacy from '../modules/poll-vote.js';

test('voto: /api/polls/:id/vote; sem JSON válido cai na RPC cj7_polls_vote', async () => {
  const calls = [];
  const f = async (url, init) => { calls.push([url, init.method, init.body]); return url.startsWith('/api') ? {status: 500, json: async () => null} : {status: 200, json: async () => ({success: true})}; };
  const r = await v.submitVote('abc123', 'o1', 'tok', f);
  assert.equal(r.body.success, true);
  assert.deepEqual(calls.map(c => c[0]), ['/api/polls/abc123/vote', `${v.SUPABASE_URL}/rest/v1/rpc/cj7_polls_vote`]);
  assert.equal(calls[1][2], JSON.stringify({p_poll_id: 'abc123', p_option_id: 'o1'}));
});

test('leitura: /api/polls/:id e fallback cj7_polls_get', async () => {
  const calls = [];
  const f = async url => { calls.push(url); if (url.startsWith('/api')) throw new Error('rede'); return {status: 200, json: async () => ({success: true, poll: {}})}; };
  await v.fetchPoll('abc123', null, f);
  assert.deepEqual(calls, ['/api/polls/abc123', `${v.SUPABASE_URL}/rest/v1/rpc/cj7_polls_get`]);
});

test('formatRemainingTime idêntico ao legado', () => {
  const now = Date.parse('2026-10-23T00:00:00Z');
  for (const d of ['2026-10-23T00:00:30Z', '2026-10-23T03:10:05Z', '2026-10-22T00:00:00Z', 'x']) assert.equal(v.formatRemainingTime(d, now), legacy.formatRemainingTime(d, now));
});

test('botão: encerrada / já votou / deslogado / logado', () => {
  const future = '2999-01-01T00:00:00Z';
  assert.equal(v.submitState({poll: {status: 'closed', deadlineAt: future}}).hidden, true);
  assert.equal(v.submitState({poll: {deadlineAt: future, myVote: {optionId: 'a'}}}).label, 'Voto já registrado');
  assert.equal(v.submitState({poll: {deadlineAt: future}, authenticated: false}).label, 'Entrar na conta Copa Junge para votar');
  assert.equal(v.submitState({poll: {deadlineAt: future}, authenticated: true, selected: null}).disabled, true);
});
