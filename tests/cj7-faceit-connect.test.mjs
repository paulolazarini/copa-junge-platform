import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import {
  generatePkceChallenge,
  generateSignedState,
  verifySignedState,
  buildFaceitAuthorizeUrl,
  exchangeAuthorizationCode,
  fetchFaceitUserInfo,
  checkPlayerBanned,
  checkUserActiveChampionship,
  linkFaceitAccount,
  unlinkFaceitAccount,
  getFaceitProfileByUserId,
  getFaceitProfileByPlayerId,
  createInMemoryFaceitConnectStore,
} from '../services/cj7-faceit-connect.mjs';

import handler, { handleFetchRequest, setFaceitConnectStoreForTesting } from '../api/faceit.js';

test('1. PKCE: generatePkceChallenge gera desafio S256 válido, base64url e com alta entropia', () => {
  const pkce = generatePkceChallenge();
  assert.equal(pkce.method, 'S256');
  assert.ok(typeof pkce.codeVerifier === 'string');
  assert.ok(pkce.codeVerifier.length >= 43 && pkce.codeVerifier.length <= 128);
  assert.match(pkce.codeVerifier, /^[A-Za-z0-9_-]+$/);

  // Validação matemática do SHA-256 em base64url
  const expectedChallenge = crypto
    .createHash('sha256')
    .update(pkce.codeVerifier)
    .digest('base64url');
  assert.equal(pkce.codeChallenge, expectedChallenge);

  // Teste de entropia: 50 invocações devem gerar 50 verifiers únicos
  const verifiers = new Set();
  for (let i = 0; i < 50; i++) {
    const c = generatePkceChallenge();
    verifiers.add(c.codeVerifier);
  }
  assert.equal(verifiers.size, 50);
});

test('2. State Anti-CSRF: assinatura HMAC, expiração temporal e mitigação de replay', () => {
  const secret = 'super-secret-hmac-key-for-cj7-testing';
  const userId = '11111111-2222-3333-4444-555555555555';

  // 2.1 Geração e verificação básica
  const { state, nonce, timestamp } = generateSignedState(userId, secret);
  assert.ok(typeof state === 'string');
  assert.ok(state.includes('.'));

  const verified = verifySignedState(state, secret, nonce);
  assert.equal(verified.valid, true);
  assert.equal(verified.userId, userId);
  assert.equal(verified.nonce, nonce);
  assert.equal(verified.timestamp, timestamp);

  // 2.2 Rejeita assinatura violada / adulterada
  const [b64Payload, sig] = state.split('.');
  const tamperedSig = sig.slice(0, -2) + (sig.endsWith('a') ? 'b' : 'a');
  const tamperedState = `${b64Payload}.${tamperedSig}`;
  const verifyTampered = verifySignedState(tamperedState, secret, nonce);
  assert.equal(verifyTampered.valid, false);
  assert.equal(verifyTampered.reason, 'invalid_signature');

  // 2.3 Rejeita mismatch de nonce (mitigação de CSRF / replay)
  const wrongNonceResult = verifySignedState(state, secret, 'different-nonce-123');
  assert.equal(wrongNonceResult.valid, false);
  assert.equal(wrongNonceResult.reason, 'nonce_mismatch');

  // 2.4 Rejeita state expirado (> 10 minutos)
  const tenMinutesAndOneSecAgo = Date.now() - 10 * 60 * 1000 - 1000;
  const expiredStateObj = generateSignedState(userId, secret, 'nonce-expired', tenMinutesAndOneSecAgo);
  const expiredResult = verifySignedState(expiredStateObj.state, secret, 'nonce-expired');
  assert.equal(expiredResult.valid, false);
  assert.equal(expiredResult.reason, 'expired');

  // 2.5 Rejeita state com timestamp futuro
  const futureTimestamp = Date.now() + 120000;
  const futureStateObj = generateSignedState(userId, secret, 'nonce-future', futureTimestamp);
  const futureResult = verifySignedState(futureStateObj.state, secret, 'nonce-future');
  assert.equal(futureResult.valid, false);
  assert.equal(futureResult.reason, 'future_timestamp');
});

test('3. Build Authorize URL: monta parâmetros OAuth2 com PKCE e escopo estrito', () => {
  const url = buildFaceitAuthorizeUrl({
    clientId: 'cj7-client-app-id',
    redirectUri: 'https://www.copajunge.games/api/faceit/connect/callback',
    codeChallenge: 'test-challenge-hash',
    state: 'test-signed-state',
  });

  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://accounts.faceit.com');
  assert.equal(parsed.searchParams.get('response_type'), 'code');
  assert.equal(parsed.searchParams.get('client_id'), 'cj7-client-app-id');
  assert.equal(parsed.searchParams.get('redirect_uri'), 'https://www.copajunge.games/api/faceit/connect/callback');
  assert.equal(parsed.searchParams.get('scope'), 'openid profile');
  assert.equal(parsed.searchParams.get('code_challenge'), 'test-challenge-hash');
  assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(parsed.searchParams.get('state'), 'test-signed-state');
  assert.equal(parsed.searchParams.get('redirect_popup'), 'true');
});

test('4. Troca de token e busca de userinfo com mock HTTP', async () => {
  let tokenCallCount = 0;
  let userinfoCallCount = 0;

  const mockFetch = async (url, options) => {
    if (url.includes('/oauth/token')) {
      tokenCallCount++;
      assert.equal(options.method, 'POST');
      assert.ok(options.headers.Authorization.startsWith('Basic '));
      const bodyParams = new URLSearchParams(options.body);
      assert.equal(bodyParams.get('grant_type'), 'authorization_code');
      assert.equal(bodyParams.get('code'), 'faceit-auth-code-123');
      assert.equal(bodyParams.get('code_verifier'), 'test-verifier-xyz');

      return new Response(
        JSON.stringify({
          access_token: 'mock-access-token-faceit-999',
          token_type: 'Bearer',
          expires_in: 3600,
          id_token: 'mock-jwt-id-token',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url.includes('/resources/userinfo')) {
      userinfoCallCount++;
      assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer mock-access-token-faceit-999');

      return new Response(
        JSON.stringify({
          guid: 'b2f67645-1111-2222-3333-444455556666',
          nickname: 'pauletovski',
          avatar: 'https://assets.faceit-cdn.net/avatars/b2f67645.jpg',
          cover_image: 'https://assets.faceit-cdn.net/covers/b2f67645.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('Not Found', { status: 404 });
  };

  const tokenData = await exchangeAuthorizationCode({
    code: 'faceit-auth-code-123',
    codeVerifier: 'test-verifier-xyz',
    clientId: 'client-id-123',
    clientSecret: 'client-secret-abc',
    redirectUri: 'https://www.copajunge.games/api/faceit/connect/callback',
    fetchImpl: mockFetch,
  });

  assert.equal(tokenCallCount, 1);
  assert.equal(tokenData.access_token, 'mock-access-token-faceit-999');

  const userInfo = await fetchFaceitUserInfo({
    accessToken: tokenData.access_token,
    fetchImpl: mockFetch,
  });

  assert.equal(userinfoCallCount, 1);
  assert.equal(userInfo.guid, 'b2f67645-1111-2222-3333-444455556666');
  assert.equal(userInfo.nickname, 'pauletovski');
  assert.equal(userInfo.avatar, 'https://assets.faceit-cdn.net/avatars/b2f67645.jpg');
});

test('5. Rejeição de contas FACEIT banidas ou suspensas por trapaça (Recomendação #4)', () => {
  // 5.1 Status explícito
  assert.equal(checkPlayerBanned({ status: 'banned' }).banned, true);
  assert.equal(checkPlayerBanned({ status: 'suspended' }).banned, true);
  assert.equal(checkPlayerBanned({ status: 'inactive' }).banned, true);

  // 5.2 Flag active_ban
  assert.equal(checkPlayerBanned({ active_ban: true }).banned, true);

  // 5.3 Lista de bans com banimento ativo (sem ends_at ou no futuro)
  const activeBanUser = {
    guid: 'test-banned-guid',
    bans: [{ reason: 'cheating', type: 'cheat', ends_at: null }],
  };
  const banRes = checkPlayerBanned(activeBanUser);
  assert.equal(banRes.banned, true);
  assert.equal(banRes.reason, 'cheating');

  // 5.4 Conta limpa ou com banimento já expirado no passado
  const cleanUser = {
    guid: 'test-clean-guid',
    status: 'active',
    active_ban: false,
    bans: [{ reason: 'unsportsmanlike', ends_at: new Date(Date.now() - 100000).toISOString() }],
  };
  assert.equal(checkPlayerBanned(cleanUser).banned, false);
});

test('6. Unicidade Estrita: 1 conta FACEIT só pode ser vinculada a 1 usuário do portal', async () => {
  const store = createInMemoryFaceitConnectStore();
  const user1 = 'user-uuid-111';
  const user2 = 'user-uuid-222';
  const faceitGuid = 'faceit-guid-abc';

  // Usuário 1 vincula a conta Faceit ABC
  const linked = await linkFaceitAccount(
    user1,
    {
      faceit_player_id: faceitGuid,
      faceit_nickname: 'pro_gamer_1',
      faceit_avatar_url: 'https://assets.faceit-cdn.net/avatars/user1.jpg',
    },
    store
  );
  assert.equal(linked.user_id, user1);
  assert.equal(linked.faceit_player_id, faceitGuid);

  // Usuário 1 atualiza seus próprios dados (permitido)
  const updated = await linkFaceitAccount(
    user1,
    {
      faceit_player_id: faceitGuid,
      faceit_nickname: 'pro_gamer_renamed',
    },
    store
  );
  assert.equal(updated.faceit_nickname, 'pro_gamer_renamed');

  // Usuário 2 tenta vincular a mesma conta Faceit ABC -> DEVE SER REJEITADO (409 ALREADY_LINKED)
  await assert.rejects(
    async () => {
      await linkFaceitAccount(
        user2,
        {
          faceit_player_id: faceitGuid,
          faceit_nickname: 'pro_gamer_renamed',
        },
        store
      );
    },
    (err) => {
      assert.equal(err.code, 'ALREADY_LINKED');
      assert.equal(err.status, 409);
      assert.equal(err.existingNick, 'pro_gamer_renamed');
      return true;
    }
  );
});

test('7. Bloqueio de desvinculação em campeonato ativo (Recomendação #1)', async () => {
  const store = createInMemoryFaceitConnectStore();
  const userId = 'user-uuid-locked';
  const faceitGuid = 'faceit-guid-locked';

  await linkFaceitAccount(
    userId,
    {
      faceit_player_id: faceitGuid,
      faceit_nickname: 'player_active_tournament',
    },
    store
  );

  // Simula usuário escalado em time ativo de campeonato
  store.addActiveRoster({
    user_id: userId,
    faceit_player_id: faceitGuid,
    tournament_key: 'COPA_JUNGE_7',
    team_name: 'FURIA DA JUNGE',
    is_active: true,
  });

  // Tentativa de desvinculação deve retornar 409 ACTIVE_CHAMPIONSHIP_LOCK
  await assert.rejects(
    async () => {
      await unlinkFaceitAccount(userId, store);
    },
    (err) => {
      assert.equal(err.code, 'ACTIVE_CHAMPIONSHIP_LOCK');
      assert.equal(err.status, 409);
      assert.match(err.message, /FURIA DA JUNGE/);
      return true;
    }
  );
});

test('8. Desvinculação bem-sucedida quando sem campeonato ativo', async () => {
  const store = createInMemoryFaceitConnectStore();
  const userId = 'user-uuid-free';
  const faceitGuid = 'faceit-guid-free';

  await linkFaceitAccount(
    userId,
    {
      faceit_player_id: faceitGuid,
      faceit_nickname: 'free_agent_player',
    },
    store
  );

  const initialProfile = await getFaceitProfileByUserId(userId, store);
  assert.ok(initialProfile);
  assert.equal(initialProfile.faceit_nickname, 'free_agent_player');

  // Desvinculação
  const unlinkResult = await unlinkFaceitAccount(userId, store);
  assert.equal(unlinkResult.success, true);
  assert.equal(unlinkResult.unlinked_player_id, faceitGuid);

  // Consulta posterior deve retornar null
  const afterProfile = await getFaceitProfileByUserId(userId, store);
  assert.equal(afterProfile, null);
});

test('9. Paridade de UI/HTML em conta/index.html (Design System, Tokens, Contêineres, Acessibilidade)', () => {
  const htmlPath = path.join(process.cwd(), 'conta/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');

  // 9.1 Seção dedicada à conta FACEIT
  assert.ok(html.includes('id="faceit-heading"'), 'Deve conter heading da seção FACEIT');
  assert.ok(html.includes('id="faceit-unlinked-card"'), 'Deve conter container do estado não-vinculado');
  assert.ok(html.includes('id="faceit-linked-card"'), 'Deve conter container do estado vinculado');
  assert.ok(html.includes('id="faceit-status-badge"'), 'Deve conter badge de status da FACEIT');
  assert.ok(html.includes('account-state-dot'), 'Deve conter dot indicador de status com classe dedicada');
  assert.ok(html.includes('id="faceit-status-text"'), 'Deve conter texto do status FACEIT');

  const accountCss = fs.readFileSync('styles/account.css', 'utf8');
  assert.ok(accountCss.includes('#faceit-status-badge'), 'CSS deve estilizar badge FACEIT com regras sem sobreposicao');
  assert.ok(accountCss.includes('white-space:nowrap') || accountCss.includes('white-space: nowrap'));
  assert.ok(!accountCss.includes('.account-state span { width:7px; height:7px;'), 'Nao deve forcar todos os spans a 7x7px destruindo o texto');

  // 9.2 Botões e Ações
  assert.ok(html.includes('id="btn-link-faceit"'), 'Deve conter botão de vincular conta');
  assert.ok(html.includes('id="btn-unlink-faceit"'), 'Deve conter botão de desvincular conta');
  assert.ok(html.includes('id="faceit-unlink-dialog"'), 'Deve conter dialog modal de confirmação de desvinculação');
  assert.ok(html.includes('id="btn-confirm-unlink"'), 'Deve conter botão de confirmação dentro do dialog');
  assert.ok(html.includes('id="btn-cancel-unlink"'), 'Deve conter botão de cancelar dentro do dialog');

  // 9.3 Perfil e Avatar FACEIT
  assert.ok(html.includes('id="faceit-avatar"'), 'Deve conter tag de imagem do avatar FACEIT');
  assert.ok(html.includes('id="faceit-profile-link"'), 'Deve conter link externo para perfil na FACEIT');
  assert.ok(html.includes('id="faceit-message"'), 'Deve conter container de mensagens e acessibilidade aria-live');
});

test('10. Endpoints Serverless (/api/faceit/connect/*) integração e contratos', async () => {
  const store = createInMemoryFaceitConnectStore();
  setFaceitConnectStoreForTesting(store);

  const authSecret = 'test-oauth-secret-key';
  process.env.FACEIT_OAUTH_STATE_SECRET = authSecret;
  process.env.FACEIT_OAUTH_CLIENT_ID = 'test-client-id';
  process.env.FACEIT_OAUTH_CLIENT_SECRET = 'test-client-secret';

  // 10.1 GET /api/faceit/connect/start sem autenticação -> 401 (ou 302 se browser)
  const unauthReq = new Request('https://www.copajunge.games/api/faceit/connect/start?format=json', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const unauthRes = await handleFetchRequest(unauthReq);
  assert.equal(unauthRes.status, 401);

  // 10.2 GET /api/faceit/connect/start com autenticação -> 200 com URL e Set-Cookie
  const authReq = new Request('https://www.copajunge.games/api/faceit/connect/start?format=json', {
    method: 'GET',
    headers: {
      Authorization: 'Bearer test-user-player-1',
      Accept: 'application/json',
    },
  });
  const authRes = await handleFetchRequest(authReq);
  assert.equal(authRes.status, 200);
  const authBody = await authRes.json();
  assert.equal(authBody.ok, true);
  assert.ok(authBody.url.startsWith('https://accounts.faceit.com/'));
  assert.ok(authBody.url.includes('redirect_popup=true'));
  assert.ok(authRes.headers.get('set-cookie').includes('cj7_faceit_oauth'));

  // 10.2b GET /api/faceit/connect/start via browser (sem json) -> 302 com Location contendo redirect_popup=true
  const browserReq = new Request('https://www.copajunge.games/api/faceit/connect/start', {
    method: 'GET',
    headers: {
      Authorization: 'Bearer test-user-player-1',
    },
  });
  const browserRes = await handleFetchRequest(browserReq);
  assert.equal(browserRes.status, 302);
  const browserLocation = browserRes.headers.get('location');
  assert.ok(browserLocation.startsWith('https://accounts.faceit.com/'));
  assert.ok(browserLocation.includes('redirect_popup=true'));

  // 10.3 GET /api/faceit/connect/callback com cancelamento do usuário
  const cancelReq = new Request('https://www.copajunge.games/api/faceit/connect/callback?error=access_denied&error_description=User+cancelled', {
    method: 'GET',
  });
  const cancelRes = await handleFetchRequest(cancelReq);
  assert.equal(cancelRes.status, 302);
  assert.ok(cancelRes.headers.get('location').includes('faceit_status=cancelled'));

  // 10.4 GET /api/faceit/connect/status para usuário sem vínculo
  const statusEmptyReq = new Request('https://www.copajunge.games/api/faceit/connect/status', {
    method: 'GET',
    headers: { Authorization: 'Bearer test-user-player-1' },
  });
  const statusEmptyRes = await handleFetchRequest(statusEmptyReq);
  assert.equal(statusEmptyRes.status, 200);
  const statusEmptyBody = await statusEmptyRes.json();
  assert.equal(statusEmptyBody.ok, true);
  assert.equal(statusEmptyBody.linked, false);
  assert.equal(statusEmptyBody.profile, null);

  // 10.5 Vincula via store e consulta GET /api/faceit/connect/status
  await linkFaceitAccount(
    'player-1',
    {
      faceit_player_id: 'faceit-player-guid-1',
      faceit_nickname: 'pauletovski',
      faceit_avatar_url: 'https://assets.faceit-cdn.net/avatars/p1.jpg',
    },
    store
  );

  const statusLinkedReq = new Request('https://www.copajunge.games/api/faceit/connect/status', {
    method: 'GET',
    headers: { Authorization: 'Bearer test-user-player-1' },
  });
  const statusLinkedRes = await handleFetchRequest(statusLinkedReq);
  assert.equal(statusLinkedRes.status, 200);
  const statusLinkedBody = await statusLinkedRes.json();
  assert.equal(statusLinkedBody.ok, true);
  assert.equal(statusLinkedBody.linked, true);
  assert.equal(statusLinkedBody.profile.faceit_nickname, 'pauletovski');

  // 10.6 POST /api/faceit/connect/unlink desvincula com sucesso
  const unlinkReq = new Request('https://www.copajunge.games/api/faceit/connect/unlink', {
    method: 'POST',
    headers: { Authorization: 'Bearer test-user-player-1' },
  });
  const unlinkRes = await handleFetchRequest(unlinkReq);
  assert.equal(unlinkRes.status, 200);
  const unlinkBody = await unlinkRes.json();
  assert.equal(unlinkBody.ok, true);
  assert.equal(unlinkBody.success, true);
  assert.equal(unlinkBody.unlinked_player_id, 'faceit-player-guid-1');
});

test('11. Fix Faceit (CJ-007): exige FACEIT_OAUTH_STATE_SECRET e sanitiza logs no callback', async () => {
  const origSecret = process.env.FACEIT_OAUTH_STATE_SECRET;
  const loggedErrors = [];
  const origConsoleError = console.error;
  console.error = (...args) => {
    loggedErrors.push(args);
    origConsoleError(...args);
  };

  try {
    // 11.1 connect/start falha com erro 500 MISCONFIGURED se FACEIT_OAUTH_STATE_SECRET estiver ausente
    delete process.env.FACEIT_OAUTH_STATE_SECRET;
    const startReq = new Request('https://www.copajunge.games/api/faceit/connect/start?format=json', {
      method: 'GET',
      headers: {
        Authorization: 'Bearer test-user-player-1',
        Accept: 'application/json',
      },
    });
    const startRes = await handleFetchRequest(startReq);
    assert.equal(startRes.status, 500);
    const startBody = await startRes.json();
    assert.equal(startBody.ok, false);
    assert.equal(startBody.error, 'MISCONFIGURED');

    // 11.2 connect/callback redireciona para faceit_error=misconfigured se FACEIT_OAUTH_STATE_SECRET estiver ausente
    const cbMissingSecretReq = new Request('https://www.copajunge.games/api/faceit/connect/callback?code=somecode&state=somestate', {
      method: 'GET',
    });
    const cbMissingSecretRes = await handleFetchRequest(cbMissingSecretReq);
    assert.equal(cbMissingSecretRes.status, 302);
    assert.ok(cbMissingSecretRes.headers.get('location').includes('faceit_error=misconfigured'));

    // Restaura secret para validar formato dos logs
    process.env.FACEIT_OAUTH_STATE_SECRET = 'valid-test-secret';

    // 11.3 Callback com code ausente emite log estruturado [faceit callback] etapa validate_query_params
    const cbMissingCodeReq = new Request('https://www.copajunge.games/api/faceit/connect/callback?state=somestate', {
      method: 'GET',
    });
    const cbMissingCodeRes = await handleFetchRequest(cbMissingCodeReq);
    assert.equal(cbMissingCodeRes.status, 302);
    assert.ok(cbMissingCodeRes.headers.get('location').includes('faceit_error=missing_code_or_state'));

    const loggedCbError = loggedErrors.find(
      (entry) => entry[0] === '[faceit callback]' && entry[1] === 'validate_query_params'
    );
    assert.ok(loggedCbError, 'Deve emitir log estruturado [faceit callback] validate_query_params');
    assert.equal(loggedCbError[2], 400);

    // 11.4 Garante que nenhum log estruturado contenha segredos ou tokens
    for (const entry of loggedErrors) {
      if (entry[0] === '[faceit callback]') {
        const payloadStr = JSON.stringify(entry);
        assert.ok(!payloadStr.includes('access_token'), 'Log nunca deve conter access_token');
        assert.ok(!payloadStr.includes('client_secret'), 'Log nunca deve conter client_secret');
        assert.ok(!payloadStr.includes('code_verifier'), 'Log nunca deve conter code_verifier');
      }
    }
  } finally {
    console.error = origConsoleError;
    if (origSecret) {
      process.env.FACEIT_OAUTH_STATE_SECRET = origSecret;
    }
  }
});

test('12. modules/account.js: mapeamento explícito de faceit_error específicos', () => {
  const accountJs = fs.readFileSync(path.resolve('modules/account.js'), 'utf8');

  // Mapeamentos específicos devem existir no handler checkFaceitUrlParams
  assert.ok(accountJs.includes("'missing_code_or_state'"), 'Deve mapear missing_code_or_state');
  assert.ok(accountJs.includes("'invalid_cookie'"), 'Deve mapear invalid_cookie');
  assert.ok(accountJs.includes("'invalid_state'"), 'Deve mapear invalid_state');
  assert.ok(accountJs.includes("'token_exchange_failed'"), 'Deve mapear token_exchange_failed');
  assert.ok(accountJs.includes("'userinfo_failed'"), 'Deve mapear userinfo_failed');
  assert.ok(accountJs.includes("'store_unavailable'"), 'Deve mapear store_unavailable');
  assert.ok(accountJs.includes("'misconfigured'"), 'Deve mapear misconfigured');
  assert.ok(accountJs.includes('Falha na vinculação da conta FACEIT (${error}'), 'Deve exibir código do erro no fallback');
});
