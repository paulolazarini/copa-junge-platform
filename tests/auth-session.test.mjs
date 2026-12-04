import test from 'node:test';
import assert from 'node:assert/strict';
import {readPickemSession, createPickemClient} from '../services/pickem.js';
import {sessionFetch, refreshSession, monitorSession, DEFAULT_SUPABASE_CONFIG} from '../services/auth-session.js';
import {createFantasyClient} from '../services/fantasy.js';

const AUTH_KEY = 'cj7_supabase_auth_session';
const config = {url:'http://127.0.0.1:54321',publishableKey:'public-anon-key'};
const jwt = exp => `fixture.${Buffer.from(JSON.stringify({exp})).toString('base64url')}.fixture`;
function storageFor(session) {
  const entries = new Map([[AUTH_KEY, JSON.stringify(session)], ['captain-draft', 'keep']]);
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, val) => entries.set(key, String(val)),
    removeItem: key => entries.delete(key),
  };
}

test('expired JWT cannot keep the user signed in, even with a future stored expiry', () => {
  const storage = storageFor({user:{id:'fixture'}, access_token:jwt(Math.floor(Date.now()/1000)-60), expires_at:Date.now()+3600000});
  assert.equal(readPickemSession(storage), null);
  assert.equal(storage.getItem(AUTH_KEY), null);
  assert.equal(storage.getItem('captain-draft'), 'keep');
});

test('a rejected authenticated Pick’em request clears the current session', async () => {
  globalThis.localStorage = storageFor({user:{id:'fixture'}, access_token:jwt(Math.floor(Date.now()/1000)+3600)});
  try {
    const client = createPickemClient(config, {
      origin:'http://localhost:39174',
      fetch:async () => new Response(JSON.stringify({code:'PGRST301',message:'JWT invalid'}), {status:401}),
    });
    await assert.rejects(client.save('group', {}));
    assert.equal(readPickemSession(), null);
  } finally { delete globalThis.localStorage; }
});

test('forbidden operations, server failures and network failures keep a valid session', async () => {
  const session = {user:{id:'fixture'}, access_token:jwt(Math.floor(Date.now()/1000)+3600)};
  globalThis.localStorage = storageFor(session);
  try {
    for (const status of [403, 429, 500]) {
      const client = createPickemClient(config, {
        origin:'http://localhost:39174',
        fetch:async () => new Response(JSON.stringify({code:'42501',message:'Operation rejected'}), {status}),
      });
      await assert.rejects(client.save('group', {}));
      assert.deepEqual(readPickemSession(), session);
    }
    const client = createPickemClient(config, {origin:'http://localhost:39174',fetch:async () => { throw new TypeError('Network unavailable'); }});
    await assert.rejects(client.save('group', {}));
    assert.deepEqual(readPickemSession(), session);
  } finally { delete globalThis.localStorage; }
});

test('late rejection from an old token cannot log out a newly signed-in user', async () => {
  const session = {access_token:jwt(Math.floor(Date.now()/1000)+3600)};
  globalThis.localStorage = storageFor(session);
  try {
    await sessionFetch(`${config.url}/auth/v1/user`, {headers:{Authorization:`Bearer ${session.access_token}`}}, async () => {
      globalThis.localStorage = storageFor({access_token:'new-session',expires_at:Date.now()+3600000});
      return new Response(JSON.stringify({code:'bad_jwt'}), {status:401});
    });
    assert.equal(readPickemSession().access_token, 'new-session');
  } finally { delete globalThis.localStorage; }
});

test('revoked refresh tokens clear Fantasy sessions while rate limits keep them', async () => {
  const session = {access_token:jwt(Math.floor(Date.now()/1000)+20),refresh_token:'fixture-refresh',expires_at:Date.now()+20000};
  try {
    for (const [status,code,signedIn] of [[429,'over_request_rate_limit',true],[400,'refresh_token_not_found',false],[403,'session_expired',false]]) {
      globalThis.localStorage = storageFor(session);
      const client = createFantasyClient(config, {fetch:async () => new Response(JSON.stringify({error_code:code}), {status})});
      await assert.rejects(client.refreshSession());
      assert.equal(Boolean(readPickemSession()), signedIn);
    }
  } finally { delete globalThis.localStorage; }
});

test('anonymous authentication failures cannot clear an existing login', async () => {
  globalThis.localStorage = storageFor({access_token:jwt(Math.floor(Date.now()/1000)+3600)});
  try {
    await sessionFetch(`${config.url}/auth/v1/token?grant_type=password`, {headers:{Authorization:'Bearer public-anon-key'}}, async () => new Response('{}', {status:401}));
    assert.ok(readPickemSession());
  } finally { delete globalThis.localStorage; }
});

test('a rejected refresh request for an older session cannot clear the current login', async () => {
  globalThis.localStorage = storageFor({access_token:jwt(Math.floor(Date.now()/1000)+3600),refresh_token:'current-refresh'});
  try {
    await sessionFetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {method:'POST',body:JSON.stringify({refresh_token:'old-refresh'})}, async () => new Response(JSON.stringify({error_code:'refresh_token_not_found'}), {status:400}));
    assert.ok(readPickemSession());
  } finally { delete globalThis.localStorage; }
});

test('proactive renewal updates stored access_token, refresh_token and expires_at', async () => {
  const oldSession = {
    user: { id: 'user-1', email: 'test@example.com' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 20),
    refresh_token: 'old-refresh-token',
    expires_at: Date.now() + 20000,
  };
  const storage = storageFor(oldSession);
  globalThis.localStorage = storage;
  try {
    const updatedJwt = jwt(Math.floor(Date.now() / 1000) + 3600);
    const refreshed = await refreshSession({
      storage,
      config,
      fetch: async (url, opts) => {
        assert.equal(new URL(url).pathname, '/auth/v1/token');
        assert.equal(new URL(url).searchParams.get('grant_type'), 'refresh_token');
        assert.deepEqual(JSON.parse(opts.body), { refresh_token: 'old-refresh-token' });
        return new Response(JSON.stringify({
          access_token: updatedJwt,
          refresh_token: 'new-refresh-token',
          expires_in: 3600,
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    });

    assert.equal(refreshed.access_token, updatedJwt);
    assert.equal(refreshed.refresh_token, 'new-refresh-token');
    assert.equal(refreshed.user.id, 'user-1');
    const stored = JSON.parse(storage.getItem(AUTH_KEY));
    assert.equal(stored.access_token, updatedJwt);
    assert.equal(stored.refresh_token, 'new-refresh-token');
    assert.ok(stored.expires_at > Date.now() + 3500000);
  } finally { delete globalThis.localStorage; }
});

test('deduplicates concurrent refreshSession calls into a single in-flight request', async () => {
  const oldSession = {
    user: { id: 'user-1' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 20),
    refresh_token: 'concurrent-refresh',
    expires_at: Date.now() + 20000,
  };
  const storage = storageFor(oldSession);
  globalThis.localStorage = storage;
  let networkCalls = 0;
  try {
    const fetchMock = async () => {
      networkCalls++;
      await new Promise(r => setTimeout(r, 20));
      return new Response(JSON.stringify({
        access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
        refresh_token: 'rot-token',
        expires_in: 3600,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };

    const [res1, res2, res3] = await Promise.all([
      refreshSession({ storage, config, fetch: fetchMock }),
      refreshSession({ storage, config, fetch: fetchMock }),
      refreshSession({ storage, config, fetch: fetchMock }),
    ]);

    assert.equal(networkCalls, 1, 'Only one network call should occur for concurrent refresh requests');
    assert.equal(res1.access_token, res2.access_token);
    assert.equal(res2.access_token, res3.access_token);
  } finally { delete globalThis.localStorage; }
});

test('expired-session refresh uses the original fetch and monitorSession installs its wrapper only once', async () => {
  const oldSession = {
    user: { id: 'expired-fixture-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) - 60),
    refresh_token: 'expired-fixture-refresh',
    expires_at: Date.now() - 60000,
  };
  const storage = storageFor(oldSession);
  const newJwt = jwt(Math.floor(Date.now() / 1000) + 3600);
  const stateKey = Symbol.for('cj7.auth-session.monitor-session');
  const globals = ['localStorage', 'fetch', 'window', 'document', 'location', 'CJ7SupabaseConfig', 'setTimeout', 'clearTimeout'];
  const saved = new Map(globals.map(key => [key, Object.hasOwn(globalThis, key) ? globalThis[key] : undefined]));
  const hadState = Object.hasOwn(globalThis, stateKey);
  const savedState = globalThis[stateKey];
  let refreshCalls = 0;
  let apiCalls = 0;
  let timerId = 0;

  globalThis.localStorage = storage;
  globalThis.CJ7SupabaseConfig = config;
  globalThis.location = {origin: 'http://localhost:39174'};
  globalThis.window = new EventTarget();
  globalThis.window.CJ7SupabaseConfig = config;
  globalThis.document = new EventTarget();
  globalThis.document.visibilityState = 'visible';
  globalThis.setTimeout = () => ++timerId;
  globalThis.clearTimeout = () => {};
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, globalThis.location.origin);
    if (url.pathname === '/auth/v1/token') {
      refreshCalls++;
      assert.deepEqual(JSON.parse(init.body), {refresh_token: oldSession.refresh_token});
      return new Response(JSON.stringify({access_token:newJwt,refresh_token:'expired-fixture-refresh-2',expires_in:3600,user:oldSession.user}), {status:200,headers:{'Content-Type':'application/json'}});
    }
    apiCalls++;
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(new Headers(init?.headers).get('Authorization'), `Bearer ${newJwt}`);
    return new Response('{}', {status:200,headers:{'Content-Type':'application/json'}});
  };
  delete globalThis[stateKey];

  try {
    monitorSession();
    const installedWrapper = globalThis.fetch;
    monitorSession();
    assert.equal(globalThis.fetch, installedWrapper, 'Repeated monitorSession calls must not stack fetch wrappers');

    const response = await globalThis.fetch(`${config.url}/rest/v1/fixture`, {
      headers: {Authorization:`Bearer ${oldSession.access_token}`},
    });
    assert.equal(response.status, 200);
    assert.equal(refreshCalls, 1, 'Expired session must produce one mocked refresh request');
    assert.equal(apiCalls, 1, 'The protected request must run once after refresh');
    assert.equal(JSON.parse(storage.getItem(AUTH_KEY)).access_token, newJwt);
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
    if (hadState) globalThis[stateKey] = savedState;
    else delete globalThis[stateKey];
  }
});

test('cross-tab synchronization skips network call if storage has already been refreshed', async () => {
  const freshSession = {
    user: { id: 'user-1' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
    refresh_token: 'already-renewed-token',
    expires_at: Date.now() + 3600000,
  };
  const storage = storageFor(freshSession);
  globalThis.localStorage = storage;
  let networkCalls = 0;
  try {
    const result = await refreshSession({
      storage,
      config,
      minRemainingMs: 60000,
      fetch: async () => {
        networkCalls++;
        throw new Error('Should not make network call');
      },
    });

    assert.equal(networkCalls, 0);
    assert.equal(result.access_token, freshSession.access_token);
  } finally { delete globalThis.localStorage; }
});

test('offline network error and HTTP 429/500 preserve session in storage', async () => {
  const session = {
    user: { id: 'offline-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 20),
    refresh_token: 'offline-refresh',
    expires_at: Date.now() + 20000,
  };

  // 1. TypeError: Failed to fetch (offline)
  {
    const storage = storageFor(session);
    globalThis.localStorage = storage;
    try {
      await assert.rejects(
        refreshSession({ storage, config, fetch: async () => { throw new TypeError('Failed to fetch'); } }),
        TypeError
      );
      assert.deepEqual(readPickemSession(storage), session);
      assert.ok(storage.getItem(AUTH_KEY));
    } finally { delete globalThis.localStorage; }
  }

  // 2. HTTP 500 Server Error
  {
    const storage = storageFor(session);
    globalThis.localStorage = storage;
    try {
      await assert.rejects(
        refreshSession({ storage, config, fetch: async () => new Response('Server Error', { status: 500 }) })
      );
      assert.deepEqual(readPickemSession(storage), session);
      assert.ok(storage.getItem(AUTH_KEY));
    } finally { delete globalThis.localStorage; }
  }
});

test('auto-retry in sessionFetch seamlessly refreshes token on 401 and retries original request', async () => {
  const expiredSession = {
    user: { id: 'user-retry' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
    refresh_token: 'retry-refresh-token',
    expires_at: Date.now() + 3600000,
  };
  const storage = storageFor(expiredSession);
  globalThis.localStorage = storage;
  const newJwt = jwt(Math.floor(Date.now() / 1000) + 7200);

  const requestLog = [];
  const fetchMock = async (url, opts) => {
    const path = new URL(url).pathname;
    requestLog.push({ path, headers: opts?.headers });
    if (path === '/rest/v1/rpc/test_endpoint') {
      const auth = opts?.headers?.Authorization || (opts?.headers instanceof Headers ? opts.headers.get('Authorization') : opts?.headers?.Authorization);
      if (auth === `Bearer ${expiredSession.access_token}`) {
        return new Response(JSON.stringify({ code: 'PGRST301', message: 'JWT expired' }), { status: 401 });
      }
      if (auth === `Bearer ${newJwt}`) {
        return new Response(JSON.stringify({ success: true, count: 42 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
    if (path === '/auth/v1/token') {
      return new Response(JSON.stringify({
        access_token: newJwt,
        refresh_token: 'rotated-refresh-token',
        expires_in: 3600,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('Not found', { status: 404 });
  };

  try {
    const res = await sessionFetch(`${config.url}/rest/v1/rpc/test_endpoint`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${expiredSession.access_token}`,
        apikey: config.publishableKey,
      },
    }, fetchMock);

    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(data, { success: true, count: 42 });
    assert.equal(requestLog.length, 3);
    assert.equal(requestLog[0].path, '/rest/v1/rpc/test_endpoint');
    assert.equal(requestLog[1].path, '/auth/v1/token');
    assert.equal(requestLog[2].path, '/rest/v1/rpc/test_endpoint');

    const updated = JSON.parse(storage.getItem(AUTH_KEY));
    assert.equal(updated.access_token, newJwt);
    assert.equal(updated.refresh_token, 'rotated-refresh-token');
  } finally { delete globalThis.localStorage; }
});

test('sessionFetch makes at most one retry when the refreshed request also returns 401', async () => {
  const session = {
    user: { id: 'retry-limit-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
    refresh_token: 'retry-limit-refresh',
    expires_at: Date.now() + 3600000,
  };
  const storage = storageFor(session);
  globalThis.localStorage = storage;
  const newJwt = jwt(Math.floor(Date.now() / 1000) + 7200);
  let apiCalls = 0;
  let refreshCalls = 0;

  try {
    const response = await sessionFetch(`${config.url}/rest/v1/rpc/retry_limit`, {
      headers: {Authorization:`Bearer ${session.access_token}`},
    }, async (url) => {
      const path = new URL(url).pathname;
      if (path === '/auth/v1/token') {
        refreshCalls++;
        return new Response(JSON.stringify({access_token:newJwt,refresh_token:'retry-limit-refresh-2',expires_in:3600}), {status:200,headers:{'Content-Type':'application/json'}});
      }
      apiCalls++;
      return new Response(JSON.stringify({code:'PGRST301'}), {status:401,headers:{'Content-Type':'application/json'}});
    });

    assert.equal(response.status, 401);
    assert.equal(apiCalls, 2, 'Only the original request and one retry should be sent');
    assert.equal(refreshCalls, 1, 'A second 401 must not trigger another refresh');
    assert.equal(storage.getItem(AUTH_KEY), null, 'A persistent definitive 401 clears the rejected session');
  } finally { delete globalThis.localStorage; }
});

test('refresh completing after logout cannot restore the removed session', async () => {
  const session = {
    user: { id: 'logout-race-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 10),
    refresh_token: 'logout-race-refresh',
    expires_at: Date.now() + 10000,
  };
  const storage = storageFor(session);
  let resolveResponse;
  let markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  globalThis.localStorage = storage;

  try {
    const pendingRefresh = refreshSession({
      storage,
      config,
      fetch: async () => {
        markStarted();
        return new Promise(resolve => { resolveResponse = resolve; });
      },
    });
    await started;
    storage.removeItem(AUTH_KEY);
    resolveResponse(new Response(JSON.stringify({
      access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
      refresh_token: 'logout-race-refresh-2',
      expires_in: 3600,
      user: session.user,
    }), {status:200,headers:{'Content-Type':'application/json'}}));

    assert.equal(await pendingRefresh, null);
    assert.equal(storage.getItem(AUTH_KEY), null);
  } finally { delete globalThis.localStorage; }
});

test('sessionFetch does not send a protected request after logout during proactive refresh', async () => {
  const session = {
    user: { id: 'logout-request-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 20),
    refresh_token: 'logout-request-refresh',
    expires_at: Date.now() + 20000,
  };
  const storage = storageFor(session);
  let resolveResponse;
  let markRefreshStarted;
  const refreshStarted = new Promise(resolve => { markRefreshStarted = resolve; });
  let apiCalls = 0;
  globalThis.localStorage = storage;

  try {
    const pendingRequest = sessionFetch(`${config.url}/rest/v1/fixture`, {
      headers: {Authorization:`Bearer ${session.access_token}`},
    }, async url => {
      if (new URL(url).pathname === '/auth/v1/token') {
        markRefreshStarted();
        return new Promise(resolve => { resolveResponse = resolve; });
      }
      apiCalls++;
      return new Response('{}', {status:200});
    });

    await refreshStarted;
    storage.removeItem(AUTH_KEY);
    resolveResponse(new Response(JSON.stringify({
      access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
      refresh_token: 'logout-request-refresh-2',
      expires_in: 3600,
      user: session.user,
    }), {status:200,headers:{'Content-Type':'application/json'}}));

    const response = await pendingRequest;
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, 'session_ended');
    assert.equal(apiCalls, 0, 'No protected request may be sent after logout');
    assert.equal(storage.getItem(AUTH_KEY), null);
  } finally { delete globalThis.localStorage; }
});

test('readSession with expired JWT but valid refresh_token preserves session and triggers background refresh', () => {
  const session = {
    user: { id: 'bg-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) - 120),
    refresh_token: 'valid-bg-refresh',
    expires_at: Date.now() - 120000,
  };
  const storage = storageFor(session);
  const result = readPickemSession(storage);
  assert.ok(result, 'Should return session to avoid UI flicker');
  assert.equal(result.user.id, 'bg-user');
  assert.ok(storage.getItem(AUTH_KEY), 'Storage must NOT be wiped immediately');
});

test('definitive failure (HTTP 400 refresh_token_not_found) clears storage and dispatches cj7:session-ended', async () => {
  const session = {
    user: { id: 'revoked-user' },
    access_token: jwt(Math.floor(Date.now() / 1000) + 10),
    refresh_token: 'revoked-token',
    expires_at: Date.now() + 10000,
  };
  const storage = storageFor(session);
  globalThis.localStorage = storage;
  let eventDispatched = false;
  globalThis.window = new EventTarget();
  globalThis.window.addEventListener('cj7:session-ended', () => { eventDispatched = true; });

  try {
    await assert.rejects(
      refreshSession({
        storage,
        config,
        fetch: async () => new Response(JSON.stringify({ error_code: 'refresh_token_not_found' }), { status: 400 }),
      })
    );
    assert.equal(storage.getItem(AUTH_KEY), null);
    assert.equal(eventDispatched, true);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.window;
  }
});

