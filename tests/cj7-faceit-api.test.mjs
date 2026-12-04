import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { setFetchImplForTesting } from '../api/faceit.js';

test('CJ-002 Faceit Webhook API: rejects hardcoded default test secrets when CJ7_WEBHOOK_SECRET is not configured', async () => {
  const prevCj7 = process.env.CJ7_WEBHOOK_SECRET;
  const prevFaceit = process.env.FACEIT_WEBHOOK_SECRET;
  delete process.env.CJ7_WEBHOOK_SECRET;
  delete process.env.FACEIT_WEBHOOK_SECRET;
  try {
    for (const hardcoded of ['test-cj7-webhook-secret-key', 'super-confidential-webhook-secret']) {
      const req = new Request('https://www.copajunge.games/api/faceit/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CJ7-Webhook-Secret': hardcoded,
        },
        body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test-room-1' } }),
      });
      const res = await handler(req);
      assert.equal(res.status, 401, `Hardcoded secret ${hardcoded} must be rejected`);
    }
  } finally {
    if (prevCj7 !== undefined) process.env.CJ7_WEBHOOK_SECRET = prevCj7;
    if (prevFaceit !== undefined) process.env.FACEIT_WEBHOOK_SECRET = prevFaceit;
  }
});

test('CJ-002 Faceit Webhook API: rejects missing or invalid secret with 401, query secret with 400, queues valid event with 202, quarantines unknown event with 202', async () => {
  const secret = 'super-confidential-webhook-secret';
  const prevSecret = process.env.CJ7_WEBHOOK_SECRET;
  process.env.CJ7_WEBHOOK_SECRET = secret;
  try {

  // 1) Missing secret -> 401
  const unauthReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test-room-1' } }),
  });
  const unauthRes = await handler(unauthReq);
  assert.equal(unauthRes.status, 401);
  const unauthBody = await unauthRes.json();
  assert.equal(unauthBody.ok, false);

  // 2) Wrong secret -> 401
  const wrongSecretReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CJ7-Webhook-Secret': 'wrong-signature',
    },
    body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test-room-1' } }),
  });
  const wrongSecretRes = await handler(wrongSecretReq);
  assert.equal(wrongSecretRes.status, 401);

  // 3) Secret in query string -> 400
  const querySecretReq = new Request(`https://www.copajunge.games/api/faceit/webhook?secret=${secret}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CJ7-Webhook-Secret': secret,
    },
    body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test-room-1' } }),
  });
  const querySecretRes = await handler(querySecretReq);
  assert.equal(querySecretRes.status, 400);

  // 4) Valid secret + valid event -> 202 queued
  const validReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CJ7-Webhook-Secret': secret,
    },
    body: JSON.stringify({ event: 'match_status_finished', payload: { id: '1-53532e21-cdad-42ab-9d65-acabe3c08549' } }),
  });
  const validRes = await handler(validReq);
  assert.equal(validRes.status, 202);
  const validBody = await validRes.json();
  assert.equal(validBody.ok, true);
  assert.equal(validBody.quarantined, false);
  assert.equal(validBody.inboxEvent.state, 'queued');

  // 5) Valid secret + unknown event -> 202 quarantined
  const unknownReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CJ7-Webhook-Secret': secret,
    },
    body: JSON.stringify({ event: 'hub_poll_vote', payload: { id: 'test-room-1' } }),
  });
  const unknownRes = await handler(unknownReq);
  assert.equal(unknownRes.status, 202);
  const unknownBody = await unknownRes.json();
  assert.equal(unknownBody.ok, true);
  assert.equal(unknownBody.quarantined, true);
  assert.equal(unknownBody.inboxEvent.state, 'quarantined');
  } finally {
    if (prevSecret === undefined) delete process.env.CJ7_WEBHOOK_SECRET;
    else process.env.CJ7_WEBHOOK_SECRET = prevSecret;
  }
});

test('CJ-002 Faceit Cron API: rejects requests without Authorization Bearer CRON_SECRET with 401, accepts valid Bearer token and executes cycle with 200 OK', async () => {
  const cronSecret = 'test-vercel-cron-secret-2026';
  process.env.CRON_SECRET = cronSecret;

  // 1) Missing Authorization header -> 401
  const noAuthReq = new Request('https://www.copajunge.games/api/faceit/cron', {
    method: 'GET',
  });
  const noAuthRes = await handler(noAuthReq);
  assert.equal(noAuthRes.status, 401);
  const noAuthBody = await noAuthRes.json();
  assert.equal(noAuthBody.ok, false);
  assert.match(noAuthBody.error, /missing Authorization/i);

  // 2) Missing header on /api/faceit-cron -> 401
  const noAuthAliasReq = new Request('https://www.copajunge.games/api/faceit-cron', {
    method: 'GET',
  });
  const noAuthAliasRes = await handler(noAuthAliasReq);
  assert.equal(noAuthAliasRes.status, 401);

  // 3) Invalid Bearer token -> 401
  const badAuthReq = new Request('https://www.copajunge.games/api/faceit/cron', {
    method: 'GET',
    headers: {
      Authorization: 'Bearer wrong-cron-secret',
    },
  });
  const badAuthRes = await handler(badAuthReq);
  assert.equal(badAuthRes.status, 401);
  const badAuthBody = await badAuthRes.json();
  assert.equal(badAuthBody.ok, false);

  // 4) Valid Bearer token matching CRON_SECRET -> 200 OK
  const validCronReq = new Request('https://www.copajunge.games/api/faceit/cron', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${cronSecret}`,
    },
  });
  const validCronRes = await handler(validCronReq);
  assert.equal(validCronRes.status, 200);
  const validCronBody = await validCronRes.json();
  assert.equal(validCronBody.ok, true);
  assert.equal(validCronBody.status, 200);
  assert.equal(validCronBody.gate, 'CJD-004');
  assert.equal(validCronBody.edition, 'COPA_JUNGE_7');
  assert.equal(validCronBody.hubId, 'abb145db-cb2b-4e46-bb29-dbb250f3d770');
});

test('CJ-002 Faceit Status API: returns 200 OK with health status and CJD-004 gate', async () => {
  const statusReq = new Request('https://www.copajunge.games/api/faceit/status', {
    method: 'GET',
  });
  const statusRes = await handler(statusReq);
  assert.equal(statusRes.status, 200);
  const statusBody = await statusRes.json();
  assert.equal(statusBody.ok, true);
  assert.equal(statusBody.service, 'cj7-faceit-pipeline');
  assert.equal(statusBody.gate, 'CJD-004');
  assert.equal(statusBody.status, 'active');
});

test('CJ-002 Faceit Webhook Persistence: persists accepted events (202) into Supabase via service role with idempotency by event_id', async () => {
  const secret = 'super-confidential-webhook-secret';
  const prevSecret = process.env.CJ7_WEBHOOK_SECRET;
  process.env.CJ7_WEBHOOK_SECRET = secret;
  const serviceRoleKey = 'test-supabase-service-role-secret-key-123';
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey;

  const capturedCalls = [];
  setFetchImplForTesting(async (url, options) => {
    capturedCalls.push({ url, options, body: JSON.parse(options.body) });
    // Simula resposta 201 Created com representation do PostgREST
    return new Response(JSON.stringify([{ id: 'mock-uuid-1', event_id: capturedCalls[0].body.event_id }]), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  try {
    // 1) Envio de evento válido via webhook com transaction_id
    const validReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CJ7-Webhook-Secret': secret,
      },
      body: JSON.stringify({
        event: 'match_status_finished',
        transaction_id: 'tx-faceit-persist-001',
        payload: { id: '1-53532e21-cdad-42ab-9d65-acabe3c08549' },
      }),
    });

    const res = await handler(validReq);
    assert.equal(res.status, 202);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.persisted, true);
    assert.equal(body.eventId, 'tx-faceit-persist-001');

    // Verifica chamada ao Supabase
    assert.equal(capturedCalls.length, 1);
    const call = capturedCalls[0];
    assert.ok(call.url.endsWith('/rest/v1/faceit_webhook_events'));
    assert.equal(call.options.method, 'POST');
    assert.equal(call.options.headers.apikey, serviceRoleKey);
    assert.equal(call.options.headers.Authorization, `Bearer ${serviceRoleKey}`);
    assert.equal(call.options.headers.Prefer, 'resolution=ignore-duplicates,return=representation');
    assert.equal(call.body.event_id, 'tx-faceit-persist-001');
    assert.equal(call.body.event_type, 'match_status_finished');
    assert.equal(call.body.match_id, '1-53532e21-cdad-42ab-9d65-acabe3c08549');
    assert.equal(call.body.edition, 'COPA_JUNGE_7');
    assert.equal(call.body.status, 'queued');

    // 2) Reenvio idêntico do mesmo evento (idempotência):
    // PostgREST retorna [] quando resolution=ignore-duplicates ignora conflito
    setFetchImplForTesting(async (url, options) => {
      capturedCalls.push({ url, options, body: JSON.parse(options.body) });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const replayReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CJ7-Webhook-Secret': secret,
      },
      body: JSON.stringify({
        event: 'match_status_finished',
        transaction_id: 'tx-faceit-persist-001',
        payload: { id: '1-53532e21-cdad-42ab-9d65-acabe3c08549' },
      }),
    });

    const replayRes = await handler(replayReq);
    assert.equal(replayRes.status, 202);
    const replayBody = await replayRes.json();
    assert.equal(replayBody.ok, true);
    assert.equal(replayBody.persisted, true);
    assert.equal(replayBody.deduplicated, true);

    // 3) Requisição não autenticada (401) NUNCA grava no Supabase
    capturedCalls.length = 0;
    const unauthReq = new Request('https://www.copajunge.games/api/faceit/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test' } }),
    });
    const unauthRes = await handler(unauthReq);
    assert.equal(unauthRes.status, 401);
    assert.equal(capturedCalls.length, 0);

    // 4) Requisição com query secret (400) NUNCA grava no Supabase
    const querySecretReq = new Request(`https://www.copajunge.games/api/faceit/webhook?secret=${secret}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CJ7-Webhook-Secret': secret },
      body: JSON.stringify({ event: 'match_status_finished', payload: { id: 'test' } }),
    });
    const querySecretRes = await handler(querySecretReq);
    assert.equal(querySecretRes.status, 400);
    assert.equal(capturedCalls.length, 0);

  } finally {
    setFetchImplForTesting(null);
    if (prevSecret === undefined) delete process.env.CJ7_WEBHOOK_SECRET;
    else process.env.CJ7_WEBHOOK_SECRET = prevSecret;
  }
});
