import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {
  applyDraftPick,
  createDraftState,
  deriveDraft,
  materializeSimulation,
  setDraftMode,
  startDraft,
} from '../modules/cj7-draft.mjs';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/components/portal/portal-session') {
      return {url:new URL('../src/components/portal/portal-session.ts', import.meta.url).href, shortCircuit:true};
    }
    return nextResolve(specifier, context);
  },
});

const {loadSimulation, saveSimulation} = await import('../src/lib/draft-simulation-client.ts');
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => assert.fail('unexpected real fetch');
after(() => { globalThis.fetch = originalFetch; });

function completedSimulation(id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') {
  let state = startDraft(setDraftMode(createDraftState(), 'manual'));
  while (state.picks.length < 24) {
    const draft = deriveDraft(state);
    state = applyDraftPick(state, draft.currentTeam, draft.availablePlayers[0]);
  }
  return materializeSimulation(state, id);
}

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers:{'Content-Type':'application/json'},
});

test('anonymous save sends only public fields and the existing idempotency contract', async () => {
  const simulation = completedSimulation();
  let call;
  const result = await saveSimulation(simulation, null, undefined, async (url, init) => {
    call = {url:String(url), init, body:JSON.parse(init.body)};
    return json([call.body], 201);
  });
  assert.deepEqual(result, simulation);
  assert.equal(call.url, 'https://ofutztjbepyurgcvhegn.supabase.co/rest/v1/cj7_simulations?on_conflict=id');
  assert.equal(call.init.method, 'POST');
  const headers = new Headers(call.init.headers);
  assert.equal(headers.get('apikey'), 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0');
  assert.equal(headers.get('Content-Type'), 'application/json');
  assert.equal(headers.get('Prefer'), 'resolution=ignore-duplicates,return=representation');
  assert.equal(headers.has('Authorization'), false);
  assert.deepEqual(Object.keys(call.body).sort(), ['id','initial_order','mode','picks','version']);
  assert.equal('created_at' in call.body, false);
  assert.equal('user_id' in call.body, false);
});

test('authenticated save adds only bearer/user_id and accepts duplicate empty return without client dedupe', async () => {
  const simulation = completedSimulation();
  const session = {access_token:'synthetic-access-token', user:{id:'synthetic-user-id'}};
  const calls = [];
  const request = async (url, init) => {
    calls.push({url:String(url), headers:new Headers(init.headers), body:JSON.parse(init.body)});
    return json(calls.length === 1 ? [calls[0].body] : []);
  };
  const stored = await saveSimulation(simulation, session, undefined, request);
  assert.deepEqual(stored, simulation);
  assert.equal('user_id' in stored, false, 'private ownership metadata is not exposed');
  assert.deepEqual(await saveSimulation(simulation, session, undefined, request), simulation);
  assert.equal(calls.length, 2, 'the UI ref, not a global client Map, owns concurrent dedupe');
  for (const call of calls) {
    assert.equal(call.headers.get('Authorization'), 'Bearer synthetic-access-token');
    assert.equal(call.body.user_id, 'synthetic-user-id');
    assert.equal(call.url.includes('/rpc/'), false);
  }
});

test('load validates UUID before transport and uses the narrow public select', async () => {
  const simulation = completedSimulation();
  let call;
  const result = await loadSimulation(simulation.id, undefined, async (url, init) => {
    call = {url:String(url), init};
    return json([simulation]);
  });
  assert.deepEqual(result, simulation);
  assert.equal(call.url, `https://ofutztjbepyurgcvhegn.supabase.co/rest/v1/cj7_simulations?id=eq.${simulation.id}&select=id,version,mode,initial_order,picks&limit=1`);
  assert.equal(call.init.method, 'GET');
  assert.equal(call.init.body, undefined);
  const headers = new Headers(call.init.headers);
  assert.equal(headers.has('Authorization'), false);
  assert.equal(headers.get('apikey'), 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0');
  let calls = 0;
  await assert.rejects(loadSimulation('invalid', undefined, async () => { calls++; return json([]); }), /Invalid simulation ID/);
  assert.equal(calls, 0);
});

test('save and load fail closed on invalid rows without exposing remote fields', async () => {
  const simulation = completedSimulation();
  const altered = {...simulation, mode:'pr'};
  const cases = [
    () => saveSimulation(simulation, null, undefined, async () => json({})),
    () => saveSimulation(simulation, null, undefined, async () => json([simulation,simulation])),
    () => saveSimulation(simulation, null, undefined, async () => json([altered])),
    () => loadSimulation(simulation.id, undefined, async () => json([])),
    () => loadSimulation(simulation.id, undefined, async () => json([simulation,simulation])),
    () => loadSimulation(simulation.id, undefined, async () => json([{...simulation,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}])),
  ];
  for (const run of cases) await assert.rejects(run(), error => error.message === 'Invalid draft response');

  const invalid = {...simulation, picks:simulation.picks.slice(0,23)};
  let calls = 0;
  await assert.rejects(saveSimulation(invalid, null, undefined, async () => { calls++; return json([]); }), /Invalid draft simulation/);
  assert.equal(calls, 0);
});

test('HTTP, transport and JSON failures use a generic error without status, payload or token', async () => {
  const simulation = completedSimulation();
  const remoteSecret = 'remote-private-detail';
  const token = 'synthetic-access-token';
  const failures = [
    () => saveSimulation(simulation, {access_token:token,user:{id:'synthetic-user'}}, undefined, async () => new Response(JSON.stringify({message:remoteSecret}), {status:403})),
    () => loadSimulation(simulation.id, undefined, async () => new Response('{not-json', {status:200})),
    () => loadSimulation(simulation.id, undefined, async () => { throw new TypeError(remoteSecret); }),
  ];
  for (const run of failures) {
    await assert.rejects(run(), error => error.message === 'Draft request failed'
      && !error.message.includes(remoteSecret) && !error.message.includes(token) && !error.message.includes('403'));
  }
});

test('external abort propagates to fetch and removes its listener', async () => {
  const simulation = completedSimulation();
  const listeners = new Set();
  const signal = {
    aborted:false,
    addEventListener(_name, listener) { listeners.add(listener); },
    removeEventListener(_name, listener) { listeners.delete(listener); },
  };
  let transportSignal;
  const pending = loadSimulation(simulation.id, signal, async (_url, init) => {
    transportSignal = init.signal;
    return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), {once:true}));
  });
  assert.equal(listeners.size, 1);
  for (const listener of listeners) listener();
  await assert.rejects(pending, error => error.message === 'Draft request failed');
  assert.equal(transportSignal.aborted, true);
  assert.equal(listeners.size, 0);
});

test('timeout aborts transport and always clears the timer', async () => {
  const simulation = completedSimulation();
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let delay;
  let cleared;
  globalThis.setTimeout = (callback, ms) => {
    delay = ms;
    queueMicrotask(callback);
    return 77;
  };
  globalThis.clearTimeout = id => { cleared = id; };
  try {
    await assert.rejects(loadSimulation(simulation.id, undefined, async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('timeout detail', 'AbortError')), {once:true});
    })), error => error.message === 'Draft request failed');
    assert.equal(delay, 12_000);
    assert.equal(cleared, 77);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});
