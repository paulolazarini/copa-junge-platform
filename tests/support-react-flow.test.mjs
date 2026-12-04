// Suporte React: mesma sequência de chamadas à Edge Function support-ticket que modules/support.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import {submitSupport, makeCapability} from '../src/lib/support/submit.mjs';

function deps(script) {
  const calls = [];
  return {calls, supportRequest: async (action, body) => { calls.push([action, body]); return script(action, body); },
    uploadSupportFile: async (url, file) => { calls.push(['upload', url, file.name]); }};
}

test('create → verify(file_missing) → upload → verify → complete', async () => {
  const d = deps((a, b) => {
    if (a === 'create') return {submission_id: 's1', slots: [{slot_id: 'a', upload_url: 'u1'}, {slot_id: 'b', upload_url: 'u2', verified: true}]};
    if (a === 'verify' && d.calls.filter(c => c[0] === 'verify').length === 1) { const e = new Error('x'); e.code = 'file_missing'; throw e; }
    if (a === 'complete') return {ticket_id: 't', reference: 'CJ-1'};
    return {};
  });
  const files = [{file: {name: 'a.png'}}, {file: {name: 'b.png'}}];
  const r = await submitSupport({payload: {description: 'x'}, capability: 'c', files, deps: d});
  assert.equal(r.reference, 'CJ-1');
  assert.deepEqual(d.calls.map(c => c[0]), ['create', 'verify', 'upload', 'verify', 'complete']);
  assert.equal(files[0].slotId, 'a'); assert.equal(files[1].slotId, 'b');
});

test('ticket já existente na reserva encerra sem upload; erro carrega nome do arquivo', async () => {
  const d = deps(() => ({ticket_id: 't0'}));
  assert.equal((await submitSupport({payload: {}, capability: 'c', files: [], deps: d})).ticket_id, 't0');
  const d2 = deps(a => { if (a === 'create') return {submission_id: 's', slots: [{slot_id: 'a', upload_url: 'u'}]}; throw Object.assign(new Error('falhou'), {code: 'x'}); });
  await assert.rejects(submitSupport({payload: {}, capability: 'c', files: [{file: {name: 'z.mp4'}}], deps: d2}), e => e.activeFileName === 'z.mp4');
});

test('capability base64url de 32 bytes', () => { assert.match(makeCapability(), /^[A-Za-z0-9_-]{43}$/); });
