import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  DEFAULT_HUD_KEY_SHA256,
  parseUrl,
  createInMemoryPollsStore,
  createPollsHttpHandler,
  create,
  read,
  close,
} from '../services/cj7-polls.mjs';
import {renderPollsListRows, renderUserParticipationRows} from '../modules/polls-admin.js';
import {
  formatRemainingTime,
  resolveCurrentPollId,
  buildPollLoginRedirectUrl,
  ensurePollAuthenticatedSession,
} from '../modules/poll-vote.js';
import {startDatabase, asUser, quote, jsonResult} from './apostuca/db-harness.mjs';

const readText = relPath => readFileSync(new URL('../' + relPath, import.meta.url), 'utf8');

test('CJ-004 parseUrl: supports all 5 Copa Junge formats and rejects strawpoll.com links', () => {
  assert.equal(parseUrl('https://copajunge.games/v/cj7m9x2k'), 'cj7m9x2k');
  assert.equal(parseUrl('https://www.copajunge.games/v/cj7m9x2k/'), 'cj7m9x2k');
  assert.equal(parseUrl('https://www.copajunge.games/enquete/cj7m9x2k'), 'cj7m9x2k');
  assert.equal(parseUrl('https://www.copajunge.games/polls/cj7m9x2k'), 'cj7m9x2k');
  assert.equal(parseUrl('https://www.copajunge.games/enquete?id=cj7m9x2k'), 'cj7m9x2k');
  assert.equal(parseUrl('https://www.copajunge.games/api/polls/cj7m9x2k'), 'cj7m9x2k');
  assert.equal(parseUrl('cj7m9x2k'), 'cj7m9x2k');

  // Explicitly rejects legacy Strawpoll URLs
  assert.equal(parseUrl('https://strawpoll.com/polls/cj7m9x2k'), null);
  assert.equal(parseUrl('https://www.strawpoll.com/cj7m9x2k'), null);
  assert.equal(parseUrl(''), null);
  assert.equal(parseUrl('ab'), null);
});

test('CJ-004 HTTP API & HUD Provider: create, read (hidden public vs HUD X-API-Key), 40-option PTW stability, 1 vote per user (409), deadline expiration (410), close, and admin participation', async () => {
  let currentNow = Date.parse('2026-10-21T22:00:00.000Z');
  const testHudKey = 'test-plain-hud-key-2026';
  const usersByToken = new Map([
    ['token-user-1', {id: '10000000-0000-4000-8000-000000000001', username: 'LEON1D4S', email: 'leo@example.com', steamId: '76561197986221353'}],
    ['token-user-2', {id: '10000000-0000-4000-8000-000000000002', username: '', email: 'bagre_fiel@example.com', steamId: null}],
    ['token-anon', {id: '10000000-0000-4000-8000-000000000099', isAnonymous: true}],
  ]);

  const store = createInMemoryPollsStore({
    allowedKeyHashes: [DEFAULT_HUD_KEY_SHA256],
    expectedPlainKey: testHudKey,
    clock: () => currentNow,
  });

  const handler = createPollsHttpHandler({
    store,
    clock: () => currentNow,
    resolveUser: async ({bearerToken}) => usersByToken.get(bearerToken) || null,
  });

  const mockFetch = async (url, init = {}) => {
    const req = new Request(url, init);
    return handler(req);
  };

  // 1) Missing or wrong X-API-Key on POST /api/polls returns 401 INVALID_API_KEY
  const unauthRes = await mockFetch('https://www.copajunge.games/api/polls', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({title: 'MVP Teste', options: ['Jogador A', 'Jogador B']}),
  });
  assert.equal(unauthRes.status, 401);
  assert.equal((await unauthRes.json()).error.code, 'INVALID_API_KEY');

  // 2) Create MVP Poll via HUD helper `create()` (default 300s, hideResultsUntilClosed: true)
  const mvpPoll = await create(
    {
      title: 'MVP da Partida — Shakthar ToNext vs Pynarol',
      type: 'mvp',
      options: [
        'LEON1D4S (Shakthar ToNext)',
        'rhandreco (Shakthar ToNext)',
        'daftzera (Shakthar ToNext)',
        'dhigo92 (Pynarol)',
        'Pauletovski (Pynarol)',
      ],
      metadata: {edition: 'COPA_JUNGE_7', matchId: '1-53532e21-cdad-42ab-9d65-acabe3c08549'},
    },
    testHudKey,
    'https://www.copajunge.games/api/polls',
    mockFetch
  );

  assert.match(mvpPoll.pollId, /^cj7/);
  assert.equal(mvpPoll.pollUrl, `https://copajunge.games/v/${mvpPoll.pollId}`);
  assert.equal(mvpPoll.status, 'open');
  assert.equal(mvpPoll.hideResultsUntilClosed, true);
  assert.equal(mvpPoll.deadlineAt, '2026-10-21T22:05:00.000Z');
  assert.equal(mvpPoll.options.length, 5);
  assert.deepEqual(
    mvpPoll.options.map(o => ({id: o.id, index: o.index})),
    [
      {id: 'opt_1', index: 0},
      {id: 'opt_2', index: 1},
      {id: 'opt_3', index: 2},
      {id: 'opt_4', index: 3},
      {id: 'opt_5', index: 4},
    ]
  );

  // 3) Voting requires authenticated non-anonymous Copa Junge user (401 AUTH_REQUIRED)
  const noSessionVoteRes = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({optionId: 'opt_2'}),
  });
  assert.equal(noSessionVoteRes.status, 401);
  assert.equal((await noSessionVoteRes.json()).error.code, 'AUTH_REQUIRED');

  const anonVoteRes = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-anon'},
    body: JSON.stringify({optionId: 'opt_2'}),
  });
  assert.equal(anonVoteRes.status, 401);
  assert.equal((await anonVoteRes.json()).error.code, 'AUTH_REQUIRED');

  // 4) User 1 votes for opt_2 ('rhandreco') and User 2 votes for opt_1 ('LEON1D4S')
  const vote1Res = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-user-1'},
    body: JSON.stringify({optionId: 'opt_2'}),
  });
  assert.equal(vote1Res.status, 200);
  const vote1Body = await vote1Res.json();
  assert.equal(vote1Body.success, true);
  assert.equal(vote1Body.myVote.optionId, 'opt_2');
  // Since poll is still open and hideResultsUntilClosed=true, voter's public snapshot hides vote counts
  assert.equal(vote1Body.poll.resultsHidden, true);
  assert.equal(vote1Body.poll.options[1].voteCount, null);

  // User 1 tries to vote a second time -> 409 ALREADY_VOTED, preserving opt_2!
  const dupVoteRes = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-user-1'},
    body: JSON.stringify({optionId: 'opt_1'}),
  });
  assert.equal(dupVoteRes.status, 409);
  const dupVoteBody = await dupVoteRes.json();
  assert.equal(dupVoteBody.error.code, 'ALREADY_VOTED');
  assert.equal(dupVoteBody.myVote.optionId, 'opt_2');

  // User 2 votes for opt_2 as well
  const vote2Res = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-user-2'},
    body: JSON.stringify({optionId: 'opt_2'}),
  });
  assert.equal(vote2Res.status, 200);

  // 5) Compare public GET (without X-API-Key) vs HUD GET (with X-API-Key) while open
  const publicListRes = await mockFetch('https://www.copajunge.games/api/polls');
  assert.equal(publicListRes.status, 200);
  const publicListData = await publicListRes.json();
  assert.equal(publicListData.success, true);
  assert.equal(publicListData.polls.length, 1);
  assert.equal(publicListData.polls[0].resultsHidden, true);
  assert.ok(publicListData.polls[0].options.every(o => o.voteCount === null && o.percentage === null));

  const hudListRes = await mockFetch('https://www.copajunge.games/api/polls', {
    headers: {'X-API-Key': testHudKey},
  });
  assert.equal(hudListRes.status, 200);
  const hudListData = await hudListRes.json();
  assert.equal(hudListData.polls[0].resultsHidden, false);
  assert.equal(hudListData.polls[0].options[1].voteCount, 2);

  const publicGetRes = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}`);
  const publicSnap = (await publicGetRes.json()).poll;
  assert.equal(publicSnap.status, 'open');
  assert.equal(publicSnap.resultsHidden, true);
  assert.equal(publicSnap.totalVotes, 2);
  assert.deepEqual(publicSnap.leaderOptionIds, []);
  assert.ok(publicSnap.options.every(o => o.voteCount === null && o.percentage === null));

  const hudSnap = await read(
    `https://copajunge.games/v/${mvpPoll.pollId}`,
    testHudKey,
    'https://www.copajunge.games/api/polls',
    mockFetch
  );
  assert.equal(hudSnap.resultsHidden, false);
  assert.equal(hudSnap.totalVotes, 2);
  assert.deepEqual(hudSnap.leaderOptionIds, ['opt_2']);
  // Verify options array was NOT reordered by votes (opt_1 is still index 0, opt_2 is still index 1)
  assert.equal(hudSnap.options[0].id, 'opt_1');
  assert.equal(hudSnap.options[0].voteCount, 0);
  assert.equal(hudSnap.options[1].id, 'opt_2');
  assert.equal(hudSnap.options[1].voteCount, 2);
  assert.equal(hudSnap.options[1].percentage, 100);

  // 6) Create PTW Poll (~40 players, 20 hours = 72000s default) and verify order/IDs stability
  const ptwOptions = Array.from({length: 40}, (_, i) => `Jogador_${i + 1} (Time ${(i % 6) + 1})`);
  const ptwPoll = await create(
    {
      title: 'Player of the Week (PTW) — Semana 1 CJ7',
      type: 'ptw',
      options: ptwOptions,
      metadata: {edition: 'COPA_JUNGE_7', week: 1},
    },
    testHudKey,
    'https://www.copajunge.games/api/polls',
    mockFetch
  );
  assert.equal(ptwPoll.type, 'ptw');
  assert.equal(ptwPoll.options.length, 40);
  assert.equal(ptwPoll.deadlineAt, '2026-10-22T18:00:00.000Z'); // +20h
  assert.equal(ptwPoll.options[39].id, 'opt_40');
  assert.equal(ptwPoll.options[39].index, 39);

  // User 1 votes in PTW poll for opt_40
  const ptwVoteRes = await mockFetch(`https://www.copajunge.games/api/polls/${ptwPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-user-1'},
    body: JSON.stringify({optionId: 'opt_40'}),
  });
  assert.equal(ptwVoteRes.status, 200);

  // 7) Close MVP poll via HUD `close()` helper and verify public GET now reveals full results
  const closedMvp = await close(
    mvpPoll.pollUrl,
    testHudKey,
    undefined,
    'https://www.copajunge.games/api/polls',
    mockFetch
  );
  assert.equal(closedMvp.status, 'closed');
  assert.equal(closedMvp.resultsHidden, false);
  assert.ok(closedMvp.closedAt);

  const publicAfterCloseRes = await mockFetch(`https://www.copajunge.games/api/polls/${mvpPoll.pollId}`);
  const publicAfterClose = (await publicAfterCloseRes.json()).poll;
  assert.equal(publicAfterClose.status, 'closed');
  assert.equal(publicAfterClose.resultsHidden, false);
  assert.equal(publicAfterClose.options[1].voteCount, 2);
  assert.deepEqual(publicAfterClose.leaderOptionIds, ['opt_2']);

  // Voting after close returns 410 POLL_CLOSED
  currentNow = Date.parse('2026-10-23T00:00:00.000Z'); // Also past PTW deadline
  const lateVoteRes = await mockFetch(`https://www.copajunge.games/api/polls/${ptwPoll.pollId}/vote`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer token-user-2'},
    body: JSON.stringify({optionId: 'opt_1'}),
  });
  assert.equal(lateVoteRes.status, 410);
  assert.equal((await lateVoteRes.json()).error.code, 'POLL_CLOSED');

  // 8) Admin participation report consolidates user votes across MVP and PTW polls
  const partRes = await mockFetch('https://www.copajunge.games/api/polls/participants?edition=COPA_JUNGE_7', {
    method: 'GET',
    headers: {'X-API-Key': testHudKey},
  });
  assert.equal(partRes.status, 200);
  const partData = await partRes.json();
  assert.equal(partData.success, true);
  assert.equal(partData.totalVotesCast, 3);
  assert.equal(partData.uniqueUsersCount, 2);

  const leoSummary = partData.userParticipation.find(u => u.nickname === 'LEON1D4S');
  assert.ok(leoSummary);
  assert.equal(leoSummary.totalPollsVoted, 2);
  assert.equal(leoSummary.mvpVotes, 1);
  assert.equal(leoSummary.ptwVotes, 1);
  assert.equal(leoSummary.votes.length, 2);

  const bagreSummary = partData.userParticipation.find(u => u.nickname === 'bagre_fiel');
  assert.ok(bagreSummary);
  assert.equal(bagreSummary.totalPollsVoted, 1);
  assert.equal(bagreSummary.mvpVotes, 1);
  assert.equal(bagreSummary.ptwVotes, 0);
});

test('CJ-004 UI, routing & Design System parity: v.html == v/index.html, canonical .portal-header, .shell, select.input, and admin participation rendering', () => {
  const vRoot = readText('v.html');
  const vIndex = readText('v/index.html');
  assert.equal(vRoot, vIndex, 'v.html and v/index.html must remain 100% synchronized');

  assert.ok(vRoot.includes('class="portal-header"'));
  assert.ok(vRoot.includes('/modules/portal-header.js'));
  assert.ok(vRoot.includes('/modules/player-auth.js'));
  assert.ok(vRoot.includes('/modules/poll-vote.js'));
  assert.ok(vRoot.includes('class="shell poll-shell"'));
  assert.ok(vRoot.includes('/styles/design-system.css'));
  assert.ok(vRoot.includes('/styles/dashboard.css'));
  assert.ok(vRoot.includes('/styles/polls.css'));

  for (const selectMatch of vRoot.matchAll(/<select\b([^>]*)>/g)) {
    assert.match(selectMatch[1], /class="[^"]*\binput\b[^"]*"/);
  }

  const adminHtml = readText('admin.html');
  assert.ok(adminHtml.includes('id="section-polls"'));
  assert.ok(adminHtml.includes('Enquetes MVP / PTW &amp; Participação por Usuário'));
  assert.ok(adminHtml.includes('/modules/polls-admin.js'));
  for (const selectMatch of adminHtml.matchAll(/<select\b([^>]*)>/g)) {
    assert.match(selectMatch[1], /class="[^"]*\binput\b[^"]*"/);
  }

  const vercelConfig = JSON.parse(readText('vercel.json'));
  const sources = vercelConfig.rewrites.map(r => r.source);
  assert.ok(sources.includes('/api/polls/(.*)') || sources.includes('/api/polls/:path*'));
  assert.ok(sources.includes('/v/:pollId'));
  assert.ok(sources.includes('/enquete/(.*)'));
  assert.ok(sources.includes('/polls/(.*)'));

  const supabaseToml = readText('supabase/config.toml');
  assert.match(supabaseToml, /\[functions\.polls\]/);

  // Test helper functions from poll-vote.js and polls-admin.js
  assert.equal(resolveCurrentPollId({href: 'https://copajunge.games/v/cj7abc12', search: ''}), 'cj7abc12');
  assert.equal(formatRemainingTime('2026-10-21T22:05:00.000Z', Date.parse('2026-10-21T22:02:30.000Z')), 'Encerra em 02:30');
  assert.equal(buildPollLoginRedirectUrl('cj7abc12'), '/?auth=true&returnTo=%2Fv%2Fcj7abc12');

  // Verify unauthenticated visit to /v/{pollId} redirects to login and returns to /v/{pollId}
  let replacedWith = null;
  const mockLocationUnauth = {
    href: 'https://www.copajunge.games/v/cj7abc12',
    search: '',
    replace(url) {
      replacedWith = url;
    },
  };
  const emptyStorage = {getItem: () => null};
  const unauthCheck = ensurePollAuthenticatedSession({
    pollId: 'cj7abc12',
    storage: emptyStorage,
    locationObj: mockLocationUnauth,
  });
  assert.equal(unauthCheck.authenticated, false);
  assert.equal(unauthCheck.redirected, true);
  assert.equal(unauthCheck.redirectUrl, '/?auth=true&returnTo=%2Fv%2Fcj7abc12');
  assert.equal(replacedWith, '/?auth=true&returnTo=%2Fv%2Fcj7abc12');

  // Verify authenticated visit to /v/{pollId} stays on page
  let authReplaced = null;
  const validStorage = {
    getItem: () => JSON.stringify({access_token: 'jwt-123', user: {id: 'u-1', email: 'leo@example.com'}}),
  };
  const authCheck = ensurePollAuthenticatedSession({
    pollId: 'cj7abc12',
    storage: validStorage,
    locationObj: {
      href: 'https://www.copajunge.games/v/cj7abc12',
      search: '',
      replace(url) {
        authReplaced = url;
      },
    },
  });
  assert.equal(authCheck.authenticated, true);
  assert.equal(authCheck.redirected, false);
  assert.equal(authReplaced, null);

  // Verify index.html login return flow supports returnTo=/v/{pollId}
  const indexHtml = readText('index.html');
  assert.match(indexHtml, /function resolveSafeAuthReturnTo/);
  assert.match(indexHtml, /location\.assign\(safeReturnTo\)/);

  const listHtml = renderPollsListRows([
    {
      pollId: 'cj7m9x2k',
      title: 'MVP — Jogo 1',
      type: 'mvp',
      status: 'open',
      totalVotes: 15,
      createdAt: '2026-10-21T22:00:00.000Z',
    },
  ]);
  assert.match(listHtml, /\/v\/cj7m9x2k/);
  assert.match(listHtml, /data-action="close-poll"/);

  const usersHtml = renderUserParticipationRows([
    {
      userId: 'u-1',
      nickname: 'LEON1D4S',
      emailPrefix: 'leo',
      steamId: '76561197986221353',
      totalPollsVoted: 2,
      mvpVotes: 1,
      ptwVotes: 1,
      lastVotedAt: '2026-10-21T22:03:00.000Z',
      votes: [{pollId: 'cj7m9x2k', pollTitle: 'MVP — Jogo 1', pollType: 'mvp', optionId: 'opt_1', optionLabel: 'LEON1D4S', votedAt: '2026-10-21T22:03:00.000Z'}],
    },
  ]);
  assert.match(usersHtml, /LEON1D4S/);
  assert.match(usersHtml, /76561197986221353/);
});

test('CJ-004 Database Migration: disposable PostgreSQL validation of 20261021150000_cj7_polls.sql (RLS, HUD key hash, RPCs, 1 vote per user, participation report)', () => {
  const db = startDatabase();
  try {
    db.sql(readText('supabase/migrations/20261021150000_cj7_polls.sql'));

    // 1) Verify RLS and revoked direct table privileges for anon and authenticated
    for (const table of ['public.cj7_polls', 'public.cj7_poll_options', 'public.cj7_poll_votes', 'cj7_polls_private.hud_api_keys']) {
      const privs = db.sql(`
        select has_table_privilege('anon', '${table}', 'SELECT') || ',' ||
               has_table_privilege('authenticated', '${table}', 'SELECT') || ',' ||
               has_table_privilege('authenticated', '${table}', 'INSERT')
      `);
      assert.equal(privs, 'false,false,false', `Direct access must be revoked on ${table}`);
    }

    // 2) Verify default-hud-key hash is present in cj7_polls_private.hud_api_keys
    const keyCount = db.sql(`
      select count(*) from cj7_polls_private.hud_api_keys
      where key_hash = ${quote(DEFAULT_HUD_KEY_SHA256)} and label = 'default-hud-key' and active is true
    `);
    assert.equal(keyCount, '1');

    // 3) Create test users in auth.users
    const user1 = '10000000-0000-4000-8000-000000000001';
    const user2 = '10000000-0000-4000-8000-000000000002';
    db.sql(`
      insert into auth.users (id, email, raw_user_meta_data) values
        (${quote(user1)}, 'leo@copajunge.games', '{"username":"LEON1D4S","steam_id":"76561197986221353"}'::jsonb),
        (${quote(user2)}, 'torcedor_raiz@copajunge.games', '{}'::jsonb);
    `);

    // 4) Create MVP poll via RPC using the registered key hash
    const createPayload = {
      title: 'MVP — Shakthar ToNext vs Pynarol',
      type: 'mvp',
      durationSeconds: 300,
      hideResultsUntilClosed: true,
      options: ['LEON1D4S (Shakthar ToNext)', 'rhandreco (Shakthar ToNext)', 'Pauletovski (Pynarol)'],
      metadata: {edition: 'COPA_JUNGE_7', matchId: '1-53532e21-cdad-42ab-9d65-acabe3c08549'},
    };

    const created = jsonResult(
      db.sql(`select public.cj7_polls_create(${quote(JSON.stringify(createPayload))}::jsonb, ${quote(DEFAULT_HUD_KEY_SHA256)}, 'idem-key-1')`)
    );
    assert.equal(created.success, true);
    assert.equal(created.httpStatus, 201);
    const pollId = created.poll.pollId;
    assert.equal(created.poll.options.length, 3);

    // Idempotency key returns exact same pollId
    const createdIdem = jsonResult(
      db.sql(`select public.cj7_polls_create(${quote(JSON.stringify(createPayload))}::jsonb, ${quote(DEFAULT_HUD_KEY_SHA256)}, 'idem-key-1')`)
    );
    assert.equal(createdIdem.poll.pollId, pollId);

    // 5) Anonymous vote fails with 401 AUTH_REQUIRED
    const anonVote = jsonResult(
      db.sql(asUser(null, `select public.cj7_polls_vote(${quote(pollId)}, 'opt_1')`))
    );
    assert.equal(anonVote.success, false);
    assert.equal(anonVote.httpStatus, 401);
    assert.equal(anonVote.error.code, 'AUTH_REQUIRED');

    // 6) User 1 votes for opt_1; User 2 (no profile username -> falls back to email prefix 'torcedor_raiz') votes for opt_1
    const u1Vote = jsonResult(
      db.sql(asUser(user1, `select public.cj7_polls_vote(${quote(pollId)}, 'opt_1')`, {sub: user1, email: 'leo@copajunge.games'}))
    );
    assert.equal(u1Vote.success, true);
    assert.equal(u1Vote.myVote.optionId, 'opt_1');

    // User 1 duplicate vote -> 409 ALREADY_VOTED
    const u1Dup = jsonResult(
      db.sql(asUser(user1, `select public.cj7_polls_vote(${quote(pollId)}, 'opt_2')`, {sub: user1, email: 'leo@copajunge.games'}))
    );
    assert.equal(u1Dup.success, false);
    assert.equal(u1Dup.httpStatus, 409);
    assert.equal(u1Dup.error.code, 'ALREADY_VOTED');
    assert.equal(u1Dup.myVote.optionId, 'opt_1');

    const u2Vote = jsonResult(
      db.sql(asUser(user2, `select public.cj7_polls_vote(${quote(pollId)}, 'opt_1')`, {sub: user2, email: 'torcedor_raiz@copajunge.games'}))
    );
    assert.equal(u2Vote.success, true);

    // 7) Public GET hides voteCount while open; HUD GET with key reveals voteCount
    const pubGet = jsonResult(
      db.sql(asUser(user1, `select public.cj7_polls_get(${quote(pollId)}, null)`, {sub: user1}))
    );
    assert.equal(pubGet.poll.resultsHidden, true);
    assert.equal(pubGet.poll.totalVotes, 2);
    assert.equal(pubGet.poll.options[0].voteCount, null);
    assert.equal(pubGet.poll.myVote.optionId, 'opt_1');

    const hudGet = jsonResult(
      db.sql(`select public.cj7_polls_get(${quote(pollId)}, ${quote(DEFAULT_HUD_KEY_SHA256)})`)
    );
    assert.equal(hudGet.poll.resultsHidden, false);
    assert.equal(hudGet.poll.options[0].voteCount, 2);
    assert.equal(hudGet.poll.options[0].percentage, 100);
    assert.deepEqual(hudGet.poll.leaderOptionIds, ['opt_1']);

    // 8) Close poll and verify public GET now reveals results
    const closedRes = jsonResult(
      db.sql(`select public.cj7_polls_close(${quote(pollId)}, '{"status":"closed"}'::jsonb, ${quote(DEFAULT_HUD_KEY_SHA256)})`)
    );
    assert.equal(closedRes.poll.status, 'closed');
    assert.equal(closedRes.poll.resultsHidden, false);

    // 9) Check cj7_polls_participants report
    const partReport = jsonResult(
      db.sql(`select public.cj7_polls_participants(${quote(pollId)}, 'COPA_JUNGE_7', ${quote(DEFAULT_HUD_KEY_SHA256)})`)
    );
    assert.equal(partReport.success, true);
    assert.equal(partReport.totalVotesCast, 2);
    assert.equal(partReport.uniqueUsersCount, 2);
    const nicknames = partReport.userParticipation.map(u => u.nickname).sort();
    assert.deepEqual(nicknames, ['LEON1D4S', 'torcedor_raiz']);
  } finally {
    db.cleanup();
  }
});
