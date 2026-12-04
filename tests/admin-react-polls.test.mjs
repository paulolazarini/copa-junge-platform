import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPollsList, fetchParticipation, closePoll, filterVoters, potCounts } from '../src/lib/admin/polls.mjs';

const calls = [];
const fake = (responses) => async (url, init) => { calls.push({ url, init }); const r = responses.shift(); if (r instanceof Error) throw r; return { json: async () => r }; };

test('lista usa /api/polls e cai na RPC cj7_polls_list como o legado', async () => {
  calls.length = 0;
  assert.deepEqual(await fetchPollsList('k', 'COPA_JUNGE_7', fake([{ success: true, polls: [{ pollId: 'a' }] }])), [{ pollId: 'a' }]);
  assert.equal(calls[0].url, '/api/polls?edition=COPA_JUNGE_7'); assert.equal(calls[0].init.headers['X-API-Key'], 'k');
  calls.length = 0;
  assert.deepEqual(await fetchPollsList('k', 'ALL', fake([new Error('x'), { polls: [1] }])), [1]);
  assert.match(calls[1].url, /rpc\/cj7_polls_list$/); assert.deepEqual(JSON.parse(calls[1].init.body), { p_edition: null, p_type: null, p_api_key: 'k' });
});

test('participação e encerramento: mesmos endpoints/RPC', async () => {
  calls.length = 0;
  await fetchParticipation('k', 'p1', 'ALL', fake([{ success: false }, { userParticipation: [] }]));
  assert.equal(calls[0].url, '/api/polls/p1/participants'); assert.match(calls[1].url, /cj7_polls_participants$/);
  assert.deepEqual(JSON.parse(calls[1].init.body), { p_poll_id: 'p1', p_edition: null, p_api_key: 'k' });
  calls.length = 0;
  await closePoll('k', 'p1', fake([{ success: false }, {}]));
  assert.equal(calls[0].init.method, 'PUT'); assert.match(calls[1].url, /cj7_polls_close$/);
  assert.deepEqual(JSON.parse(calls[1].init.body), { p_poll_id: 'p1', p_payload: { status: 'closed' }, p_api_key: 'k' });
});

test('filtros e contagem de potes', () => {
  assert.equal(filterVoters([{ nickname: 'Ábc' }, { steamId: '765' }], '76').length, 1);
  assert.deepEqual(potCounts([{ pot: 1 }, { pot: 9 }, {}]), { total: 3, 1: 1, 2: 0, 3: 1, 4: 0, 5: 0 });
});
