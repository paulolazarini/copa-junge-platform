"use strict";

const nodeCrypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const RESPONSE_HEADERS = Object.freeze({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-CJ7-Webhook-Secret, X-Faceit-Webhook-Secret",
});


function loadConfiguredSecrets() {
  const secrets = new Set();
  if (process.env.CJ7_WEBHOOK_SECRET) secrets.add(process.env.CJ7_WEBHOOK_SECRET.trim());
  if (process.env.FACEIT_WEBHOOK_SECRET) secrets.add(process.env.FACEIT_WEBHOOK_SECRET.trim());


  return secrets;
}

function verifySecret(incomingSecret) {
  if (!incomingSecret || typeof incomingSecret !== "string") return false;
  const configured = loadConfiguredSecrets();
  const incomingBuf = Buffer.from(incomingSecret.trim(), "utf8");

  // Check against known configured secrets
  for (const s of configured) {
    const sBuf = Buffer.from(s, "utf8");
    if (incomingBuf.length === sBuf.length && nodeCrypto.timingSafeEqual(incomingBuf, sBuf)) {
      return true;
    }
  }


  return false;
}

let cachedPipelineModule = null;
async function getPipelineModule() {
  if (!cachedPipelineModule) {
    cachedPipelineModule = await import("../services/cj7-faceit-pipeline.mjs");
  }
  return cachedPipelineModule;
}

let cachedConnectModule = null;
let cachedResultsStore = null;
async function getResultsStore() {
  if (!cachedResultsStore) cachedResultsStore = await import("../services/cj7-match-results-store.mjs");
  return cachedResultsStore;
}

/**
 * CJ-010: espelha as projeções de resultado do pipeline em public.cj7_match_results.
 * Atrás da flag CJ7_MATCH_RESULTS_TABLE=1; sem flag/tabela/service key não faz nada.
 */
async function syncMatchResultsTable(pipeline) {
  try {
    const store = await getResultsStore();
    if (!store.isMatchResultsTableEnabled(process.env)) return { synced: false, reason: "flag_off" };
    const projections = [...(pipeline?.state?.publicProjections?.matchResults?.values?.() || [])];
    const rows = projections.map(store.projectionToRow).filter(Boolean);
    const res = await store.upsertMatchResults({
      rows,
      supabaseUrl: (process.env.SUPABASE_URL || SUPABASE_URL),
      serviceKey: getSupabaseServiceRoleKey(),
      fetchFn: customFetchImpl || globalThis.fetch,
    });
    return { synced: Boolean(res.ok), written: res.written || 0, error: res.error || res.reason || null };
  } catch (err) {
    return { synced: false, error: err?.message || String(err) };
  }
}

async function getConnectModule() {
  if (!cachedConnectModule) {
    cachedConnectModule = await import("../services/cj7-faceit-connect.mjs");
  }
  return cachedConnectModule;
}

const SUPABASE_URL = process.env.SUPABASE_URL || "https://ofutztjbepyurgcvhegn.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0";

function getSupabaseServiceRoleKey() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();
}

function getFaceitOAuthStateSecret() {
  return (process.env.FACEIT_OAUTH_STATE_SECRET || "").trim();
}

let activeFaceitConnectStore = null;
async function getFaceitConnectStore() {
  if (globalThis.__CJ7_FACEIT_STORE_OVERRIDE) {
    return globalThis.__CJ7_FACEIT_STORE_OVERRIDE;
  }
  if (!activeFaceitConnectStore) {
    const connectMod = await getConnectModule();
    if (process.env.CJ7_FACEIT_IN_MEMORY === "1" || process.env.NODE_ENV === "test") {
      activeFaceitConnectStore = connectMod.createInMemoryFaceitConnectStore();
    } else {
      const serviceRoleKey = getSupabaseServiceRoleKey();
      if (!serviceRoleKey) {
        console.error(
          "[faceit store] SUPABASE_SERVICE_ROLE_KEY ausente ou não configurada; abortando store de escrita na FACEIT"
        );
        throw new Error("SUPABASE_SERVICE_ROLE_KEY_REQUIRED");
      }
      activeFaceitConnectStore = connectMod.createSupabaseFaceitStore({
        supabaseUrl: SUPABASE_URL,
        supabaseKey: serviceRoleKey,
      });
    }
  }
  return activeFaceitConnectStore;
}

function setFaceitConnectStoreForTesting(store) {
  activeFaceitConnectStore = store;
  globalThis.__CJ7_FACEIT_STORE_OVERRIDE = store;
}

let customFetchImpl = null;
function setFetchImplForTesting(fn) {
  customFetchImpl = fn;
}

/**
 * Persiste um evento de webhook da FACEIT aceito (202) no Supabase via service role.
 * Idempotente por event_id através de header PostgREST resolution=ignore-duplicates.
 */
async function persistWebhookEventToSupabase({
  eventId,
  eventType,
  matchId = null,
  edition = "COPA_JUNGE_7",
  payload,
  payloadSha256,
  status = "queued",
}) {
  const serviceKey = getSupabaseServiceRoleKey();
  const supabaseUrl = (process.env.SUPABASE_URL || SUPABASE_URL).replace(/\/$/, "");

  if (!serviceKey) {
    return { persisted: false, reason: "missing_service_key" };
  }

  const fetchFn = customFetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return { persisted: false, reason: "fetch_unavailable" };
  }

  try {
    const res = await fetchFn(`${supabaseUrl}/rest/v1/faceit_webhook_events`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify({
        event_id: eventId,
        event_type: eventType,
        match_id: matchId || null,
        edition,
        payload,
        payload_sha256: payloadSha256,
        status,
        received_at: new Date().toISOString(),
      }),
    });

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const inserted = Array.isArray(data) && data.length > 0;
      return { persisted: true, deduplicated: !inserted };
    } else {
      const errText = await res.text().catch(() => "");
      return { persisted: false, error: `HTTP ${res.status}: ${errText}` };
    }
  } catch (err) {
    return { persisted: false, error: err?.message || String(err) };
  }
}

async function fetchQueuedEventsFromSupabase() {
  const serviceKey = getSupabaseServiceRoleKey();
  const supabaseUrl = (process.env.SUPABASE_URL || SUPABASE_URL).replace(/\/$/, "");
  if (!serviceKey) return [];
  const fetchFn = customFetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") return [];
  try {
    const res = await fetchFn(`${supabaseUrl}/rest/v1/faceit_webhook_events?status=eq.queued&order=received_at.asc&limit=20`, {
      method: "GET",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function updateWebhookEventStatus(eventId, status, errorMsg = null) {
  const serviceKey = getSupabaseServiceRoleKey();
  const supabaseUrl = (process.env.SUPABASE_URL || SUPABASE_URL).replace(/\/$/, "");
  if (!serviceKey) return false;
  const fetchFn = customFetchImpl || globalThis.fetch;
  if (typeof fetchFn !== "function") return false;
  try {
    const body = { status };
    if (errorMsg) body.error_message = String(errorMsg);
    const res = await fetchFn(`${supabaseUrl}/rest/v1/faceit_webhook_events?event_id=eq.${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((cookie) => {
    const parts = cookie.split("=");
    const name = parts[0]?.trim();
    if (!name) return;
    const value = parts.slice(1).join("=").trim();
    list[name] = decodeURIComponent(value);
  });
  return list;
}

function signCookieData(data, secret) {
  const json = JSON.stringify(data);
  const b64 = Buffer.from(json, "utf8").toString("base64url");
  const sig = nodeCrypto.createHmac("sha256", secret).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

function verifyCookieData(cookieValue, secret) {
  if (!cookieValue || typeof cookieValue !== "string") return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expectedSig = nodeCrypto.createHmac("sha256", secret).update(b64).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !nodeCrypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const json = Buffer.from(b64, "base64url").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function serializeCookie(name, value, { maxAge = 600, path = "/", httpOnly = true, secure = true, sameSite = "Lax" } = {}) {
  let cookie = `${name}=${encodeURIComponent(value)}; Path=${path}; SameSite=${sameSite}`;
  if (maxAge !== undefined) cookie += `; Max-Age=${maxAge}`;
  if (httpOnly) cookie += `; HttpOnly`;
  if (secure) cookie += `; Secure`;
  return cookie;
}

async function resolveUserFromRequest(request, url) {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization") || "";
  let bearerToken = "";
  if (authHeader.startsWith("Bearer ")) {
    bearerToken = authHeader.slice(7).trim();
  }
  if (!bearerToken && url && url.searchParams.has("token")) {
    bearerToken = url.searchParams.get("token").trim();
  }
  if (!bearerToken) return null;

  // Em ambiente de teste unitário
  if (bearerToken.startsWith("test-user-")) {
    const id = bearerToken.replace("test-user-", "");
    return { id, email: `${id}@test.copajunge.local` };
  }

  try {
    const res = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: getSupabaseServiceRoleKey() || SUPABASE_ANON_KEY,
        Authorization: `Bearer ${bearerToken}`,
      },
    });
    if (!res.ok) return null;
    const u = await res.json();
    return u?.id ? u : null;
  } catch {
    return null;
  }
}

let activePipelineInstance = null;
async function getActivePipeline(webhookSecret = null) {
  if (!activePipelineInstance || webhookSecret) {
    const { createFaceitPipeline } = await getPipelineModule();

    let roster = [];
    let manifestSources = { matches: [] };
    let statsSnapshot = { matches: [] };
    let officialRatingsSnapshot = null;

    try {
      const rosterPath = path.join(process.cwd(), "data/cj7-stats.json");
      if (fs.existsSync(rosterPath)) {
        statsSnapshot = JSON.parse(fs.readFileSync(rosterPath, "utf8"));
        roster = statsSnapshot.roster || [];
      }
    } catch {}

    try {
      const sourcesPath = path.join(process.cwd(), "data/cj7-stats-sources.json");
      if (fs.existsSync(sourcesPath)) {
        manifestSources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
      }
    } catch {}

    try {
      const ratingsPath = path.join(process.cwd(), "data/cj7-faceit-ratings.json");
      if (fs.existsSync(ratingsPath)) {
        officialRatingsSnapshot = JSON.parse(fs.readFileSync(ratingsPath, "utf8"));
      }
    } catch {}

    const allowedFixtures = (manifestSources.matches || []).map((m, idx) => {
      const r = m.round || 1;
      const matchIndexInRound = m.matchIndex || (idx + 1);
      return {
        edition: "COPA_JUNGE_7",
        matchId: m.matchId,
        fixtureId: m.fixtureId || `r${r}-${matchIndexInRound}`,
        fantasyMatchKey: m.fantasyMatchKey || `R${r}-M${matchIndexInRound}`,
        round: r,
        teams: [...(m.teams || [])],
      };
    });

    const effectiveSecret =
      webhookSecret ||
      process.env.CJ7_WEBHOOK_SECRET ||
      process.env.FACEIT_WEBHOOK_SECRET ||
      Array.from(loadConfiguredSecrets())[0] ||
      "";

    const instance = createFaceitPipeline({
      webhookSecret: effectiveSecret,
      roster,
      allowedFixtures,
    });

    if (!activePipelineInstance) {
      activePipelineInstance = instance;
    }
    return instance;
  }
  return activePipelineInstance;
}

async function handleFetchRequest(request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: RESPONSE_HEADERS });
  }

  const url = new URL(request.url, "https://www.copajunge.games");
  let route = (url.searchParams.get("path") || "").trim().toLowerCase();
  if (!route) {
    const cleaned = url.pathname
      .replace(/^\/api\/faceit[-_/]?/i, "")
      .replace(/^\/api\/?/i, "")
      .replace(/^\/faceit[-_/]?/i, "");
    route = cleaned.trim().toLowerCase();
  }

  // --- CJ-007: FACEIT Connect Endpoints ---

  // Connect Start: GET or POST /api/faceit/connect/start or ?path=connect/start
  if (route === "connect/start" || route === "connect-start") {
    const connectMod = await getConnectModule();
    const user = await resolveUserFromRequest(request, url);
    if (!user) {
      const wantsJson =
        url.searchParams.get("format") === "json" ||
        (request.headers.get("accept") || "").includes("application/json");
      if (wantsJson) {
        return new Response(
          JSON.stringify({ ok: false, error: "UNAUTHORIZED", message: "Usuário precisa estar autenticado para vincular a conta." }),
          { status: 401, headers: RESPONSE_HEADERS }
        );
      }
      return new Response(null, {
        status: 302,
        headers: { Location: "/?auth=true&returnTo=%2Fconta" },
      });
    }

    const clientId = process.env.FACEIT_OAUTH_CLIENT_ID || "test-client-id";
    const redirectUri =
      process.env.FACEIT_OAUTH_REDIRECT_URI || "https://www.copajunge.games/api/faceit/connect/callback";
    const stateSecret = getFaceitOAuthStateSecret();
    if (!stateSecret) {
      console.error("[faceit connect/start] FACEIT_OAUTH_STATE_SECRET ausente ou não configurada; operação abortada.");
      const wantsJson =
        url.searchParams.get("format") === "json" ||
        (request.headers.get("accept") || "").includes("application/json");
      if (wantsJson) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: "MISCONFIGURED",
            message: "FACEIT_OAUTH_STATE_SECRET não configurada no servidor.",
          }),
          { status: 500, headers: RESPONSE_HEADERS }
        );
      }
      return new Response(null, {
        status: 302,
        headers: { Location: "/conta?faceit_error=misconfigured&msg=missing_state_secret" },
      });
    }

    const pkce = connectMod.generatePkceChallenge();
    const stateObj = connectMod.generateSignedState(user.id, stateSecret);
    const authUrl = connectMod.buildFaceitAuthorizeUrl({
      clientId,
      redirectUri,
      codeChallenge: pkce.codeChallenge,
      state: stateObj.state,
      redirectPopup: true,
    });

    const cookiePayload = {
      verifier: pkce.codeVerifier,
      nonce: stateObj.nonce,
      userId: user.id,
      timestamp: stateObj.timestamp,
    };
    const signedCookie = signCookieData(cookiePayload, stateSecret);

    const isSecure = url.protocol === "https:";
    const cookieHeaderVal = serializeCookie("cj7_faceit_oauth", signedCookie, {
      maxAge: 600,
      path: "/",
      httpOnly: true,
      secure: isSecure,
      sameSite: "Lax",
    });

    const wantsJson =
      url.searchParams.get("format") === "json" ||
      (request.headers.get("accept") || "").includes("application/json");

    if (wantsJson) {
      const headers = new Headers(RESPONSE_HEADERS);
      headers.set("Set-Cookie", cookieHeaderVal);
      return new Response(
        JSON.stringify({ ok: true, url: authUrl, state: stateObj.state }),
        { status: 200, headers }
      );
    }

    const headers = new Headers({
      Location: authUrl,
      "Set-Cookie": cookieHeaderVal,
    });
    return new Response(null, { status: 302, headers });
  }

  // Connect Callback: GET /api/faceit/connect/callback or ?path=connect/callback
  if (route === "connect/callback" || route === "connect-callback") {
    const connectMod = await getConnectModule();
    const errorParam = url.searchParams.get("error");
    const errorDesc = url.searchParams.get("error_description") || "";

    const isSecure = url.protocol === "https:";
    const clearCookieHeader = serializeCookie("cj7_faceit_oauth", "", {
      maxAge: 0,
      path: "/",
      httpOnly: true,
      secure: isSecure,
      sameSite: "Lax",
    });

    if (errorParam) {
      console.error("[faceit callback]", "provider_authorization", 400, {
        error: errorParam,
        description: errorDesc || null,
      });
      const dest = `/conta?faceit_status=cancelled&reason=${encodeURIComponent(errorDesc || errorParam)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");

    if (!code || !state) {
      console.error("[faceit callback]", "validate_query_params", 400, {
        hasCode: Boolean(code),
        hasState: Boolean(state),
      });
      const dest = `/conta?faceit_error=missing_code_or_state`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const cookieHeader = request.headers.get("cookie") || "";
    const cookies = parseCookies(cookieHeader);
    const rawOAuthCookie = cookies["cj7_faceit_oauth"];

    const stateSecret = getFaceitOAuthStateSecret();
    if (!stateSecret) {
      console.error("[faceit callback]", "state_secret_check", 500, {
        error: "FACEIT_OAUTH_STATE_SECRET ausente ou não configurada",
      });
      const dest = `/conta?faceit_error=misconfigured&msg=missing_state_secret`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const cookieData = verifyCookieData(rawOAuthCookie, stateSecret);
    if (!cookieData) {
      console.error("[faceit callback]", "verify_cookie", 400, {
        hasCookie: Boolean(rawOAuthCookie),
        reason: "cookie_missing_or_invalid_signature",
      });
      const dest = `/conta?faceit_error=invalid_cookie`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const verifiedState = connectMod.verifySignedState(state, stateSecret, cookieData.nonce);
    if (!verifiedState.valid || verifiedState.userId !== cookieData.userId) {
      const reason = verifiedState.reason || (verifiedState.userId !== cookieData.userId ? "user_mismatch" : "csrf_mismatch");
      console.error("[faceit callback]", "verify_state", 400, {
        valid: verifiedState.valid,
        reason,
      });
      const dest = `/conta?faceit_error=invalid_state&reason=${encodeURIComponent(reason)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const clientId = process.env.FACEIT_OAUTH_CLIENT_ID || "test-client-id";
    const clientSecret = process.env.FACEIT_OAUTH_CLIENT_SECRET || "test-client-secret";
    const redirectUri =
      process.env.FACEIT_OAUTH_REDIRECT_URI || "https://www.copajunge.games/api/faceit/connect/callback";

    let tokenData;
    try {
      tokenData = await connectMod.exchangeAuthorizationCode({
        code,
        codeVerifier: cookieData.verifier,
        clientId,
        clientSecret,
        redirectUri,
      });
    } catch (err) {
      console.error("[faceit callback]", "exchange_code", 502, {
        message: err.message,
        status: err.status || null,
      });
      const dest = `/conta?faceit_error=token_exchange_failed&msg=${encodeURIComponent(err.message)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    let userInfo;
    try {
      userInfo = await connectMod.fetchFaceitUserInfo({
        accessToken: tokenData.access_token,
      });
    } catch (err) {
      console.error("[faceit callback]", "fetch_userinfo", 502, {
        message: err.message,
        status: err.status || null,
      });
      const dest = `/conta?faceit_error=userinfo_failed&msg=${encodeURIComponent(err.message)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const banCheck = connectMod.checkPlayerBanned(userInfo);
    if (banCheck.banned) {
      console.error("[faceit callback]", "check_banned", 403, {
        playerId: userInfo.guid || userInfo.player_id || userInfo.sub || null,
        reason: banCheck.reason || "active_ban",
      });
      const dest = `/conta?faceit_error=player_banned&reason=${encodeURIComponent(banCheck.reason || "active_ban")}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    let store;
    try {
      store = await getFaceitConnectStore();
    } catch (err) {
      console.error("[faceit callback]", "store_init", 500, {
        error: err.message,
      });
      const dest = `/conta?faceit_error=store_unavailable&msg=${encodeURIComponent(err.message)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    try {
      await connectMod.linkFaceitAccount(
        cookieData.userId,
        {
          faceit_player_id: userInfo.guid || userInfo.player_id || userInfo.sub,
          faceit_nickname: userInfo.nickname,
          faceit_avatar_url: userInfo.avatar || null,
          faceit_cover_url: userInfo.cover_image || null,
          raw_userinfo: userInfo,
        },
        store
      );
    } catch (err) {
      if (err.code === "ALREADY_LINKED") {
        const conflictNick = err.existingNick || userInfo.nickname || "";
        console.error("[faceit callback]", "link_account", 409, {
          code: err.code,
          conflictNick,
        });
        const dest = `/conta?faceit_error=already_linked&conflict_nick=${encodeURIComponent(conflictNick)}`;
        return new Response(null, {
          status: 302,
          headers: { Location: dest, "Set-Cookie": clearCookieHeader },
        });
      }
      console.error("[faceit callback]", "link_account", 500, {
        code: err.code || "LINK_FAILED",
        message: err.message,
      });
      const dest = `/conta?faceit_error=link_failed&msg=${encodeURIComponent(err.message)}`;
      return new Response(null, {
        status: 302,
        headers: { Location: dest, "Set-Cookie": clearCookieHeader },
      });
    }

    const dest = `/conta?faceit_status=linked&nick=${encodeURIComponent(userInfo.nickname || "")}`;
    return new Response(null, {
      status: 302,
      headers: { Location: dest, "Set-Cookie": clearCookieHeader },
    });
  }

  // Connect Unlink: POST /api/faceit/connect/unlink or ?path=connect/unlink
  if (route === "connect/unlink" || route === "connect-unlink") {
    if (request.method !== "POST") {
      return new Response(
        JSON.stringify({ ok: false, error: "METHOD_NOT_ALLOWED" }),
        { status: 405, headers: RESPONSE_HEADERS }
      );
    }
    const connectMod = await getConnectModule();
    const user = await resolveUserFromRequest(request, url);
    if (!user) {
      return new Response(
        JSON.stringify({ ok: false, error: "UNAUTHORIZED", message: "Usuário precisa estar autenticado." }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    let store;
    try {
      store = await getFaceitConnectStore();
    } catch (err) {
      console.error("[faceit unlink] Erro ao obter store:", err.message);
      return new Response(
        JSON.stringify({ ok: false, error: "STORE_UNAVAILABLE", message: "Serviço de persistência FACEIT indisponível." }),
        { status: 500, headers: RESPONSE_HEADERS }
      );
    }
    try {
      const result = await connectMod.unlinkFaceitAccount(user.id, store);
      return new Response(
        JSON.stringify({ ok: true, success: true, ...result }),
        { status: 200, headers: RESPONSE_HEADERS }
      );
    } catch (err) {
      const status =
        err.status ||
        (err.code === "ACTIVE_CHAMPIONSHIP_LOCK" ? 409 : err.code === "NOT_FOUND" ? 404 : 500);
      return new Response(
        JSON.stringify({
          ok: false,
          error: err.code || "UNLINK_FAILED",
          message: err.message,
          details: err.details || null,
        }),
        { status, headers: RESPONSE_HEADERS }
      );
    }
  }

async function fetchFaceitLiveStats(playerId, nickname, fetchImpl = globalThis.fetch) {
  try {
    let res;
    if (playerId) {
      res = await fetchImpl(`https://api.faceit.com/users/v1/users/${encodeURIComponent(playerId)}`, { cache: "no-store" });
    }
    if ((!res || !res.ok) && nickname) {
      res = await fetchImpl(`https://api.faceit.com/users/v1/nicknames/${encodeURIComponent(nickname)}`, { cache: "no-store" });
    }
    if (res && res.ok) {
      const data = await res.json();
      const payload = data?.payload;
      const games = payload?.games;
      const cs2 = games?.cs2 || games?.csgo;
      return {
        faceit_elo: typeof cs2?.faceit_elo === "number" ? cs2.faceit_elo : (Number(cs2?.faceit_elo) || null),
        faceit_skill_level: typeof cs2?.skill_level === "number" ? cs2.skill_level : (Number(cs2?.skill_level) || null),
        faceit_avatar_url: payload?.avatar || null,
        faceit_nickname: payload?.nickname || nickname,
        payload,
      };
    }
  } catch (err) {
    console.error("[fetchFaceitLiveStats] error:", err?.message || String(err));
  }
  return null;
}

  // Connect Status & Refresh: GET/POST /api/faceit/connect/status, /api/faceit/connect/refresh
  if (
    route === "connect/status" ||
    route === "connect-status" ||
    route === "connect/refresh" ||
    route === "connect-refresh"
  ) {
    const connectMod = await getConnectModule();
    const user = await resolveUserFromRequest(request, url);
    if (!user) {
      return new Response(
        JSON.stringify({ ok: false, error: "UNAUTHORIZED", message: "Usuário precisa estar autenticado." }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    let store;
    try {
      store = await getFaceitConnectStore();
    } catch (err) {
      console.error("[faceit status] Erro ao obter store:", err.message);
      return new Response(
        JSON.stringify({ ok: false, error: "STORE_UNAVAILABLE", message: "Serviço de persistência FACEIT indisponível." }),
        { status: 500, headers: RESPONSE_HEADERS }
      );
    }
    const rawProfile = await connectMod.getFaceitProfileByUserId(user.id, store);
    if (!rawProfile) {
      return new Response(
        JSON.stringify({ ok: true, linked: false, profile: null }),
        { status: 200, headers: RESPONSE_HEADERS }
      );
    }

    const isRefresh = route.includes("refresh") || url.searchParams.get("refresh") === "true";
    let elo = rawProfile.raw_userinfo?.games?.cs2?.faceit_elo ?? rawProfile.raw_userinfo?.games?.csgo?.faceit_elo ?? null;
    let skillLevel = rawProfile.raw_userinfo?.games?.cs2?.skill_level ?? rawProfile.raw_userinfo?.games?.csgo?.skill_level ?? null;
    let avatarUrl = rawProfile.faceit_avatar_url;
    let nickname = rawProfile.faceit_nickname;

    if (isRefresh || elo === null) {
      const fetchImpl = customFetchImpl || globalThis.fetch;
      const live = await fetchFaceitLiveStats(rawProfile.faceit_player_id, rawProfile.faceit_nickname, fetchImpl);
      if (live) {
        if (live.faceit_elo !== null) elo = live.faceit_elo;
        if (live.faceit_skill_level !== null) skillLevel = live.faceit_skill_level;
        if (live.faceit_avatar_url) avatarUrl = live.faceit_avatar_url;
        if (live.faceit_nickname) nickname = live.faceit_nickname;

        // Persist updated games into user_faceit_profiles if service key available
        try {
          const serviceRoleKey = getSupabaseServiceRoleKey();
          if (serviceRoleKey && SUPABASE_URL) {
            await fetchImpl(`${SUPABASE_URL}/rest/v1/user_faceit_profiles?user_id=eq.${encodeURIComponent(user.id)}`, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                apikey: serviceRoleKey,
                Authorization: `Bearer ${serviceRoleKey}`,
              },
              body: JSON.stringify({
                faceit_nickname: nickname,
                faceit_avatar_url: avatarUrl,
                raw_userinfo: {
                  ...(rawProfile.raw_userinfo || {}),
                  games: {
                    ...(rawProfile.raw_userinfo?.games || {}),
                    cs2: {
                      ...(rawProfile.raw_userinfo?.games?.cs2 || {}),
                      faceit_elo: elo,
                      skill_level: skillLevel,
                    },
                  },
                },
                updated_at: new Date().toISOString(),
              }),
            });
          }
        } catch (e) {
          console.warn("[faceit refresh] falha ao persistir patch:", e.message);
        }
      }
    }

    const safeProfile = {
      user_id: rawProfile.user_id,
      faceit_player_id: rawProfile.faceit_player_id,
      faceit_nickname: nickname,
      faceit_avatar_url: avatarUrl,
      faceit_cover_url: rawProfile.faceit_cover_url,
      linked_at: rawProfile.linked_at,
      faceit_elo: elo,
      faceit_skill_level: skillLevel,
    };

    return new Response(
      JSON.stringify({
        ok: true,
        linked: true,
        profile: safeProfile,
      }),
      { status: 200, headers: RESPONSE_HEADERS }
    );
  }

  // 1. Webhook endpoint: POST /api/faceit/webhook or POST /api/faceit-webhook or POST /api/faceit?path=webhook
  if (route === "webhook" || route === "faceit-webhook" || (request.method === "POST" && route === "")) {
    // Query secret is strictly forbidden (T01)
    if (url.searchParams.has("secret") || url.searchParams.has("webhook_secret")) {
      return new Response(
        JSON.stringify({ ok: false, error: "Query secrets are strictly forbidden" }),
        { status: 400, headers: RESPONSE_HEADERS }
      );
    }

    const secretHeader =
      request.headers.get("x-cj7-webhook-secret") ||
      request.headers.get("X-CJ7-Webhook-Secret") ||
      request.headers.get("x-faceit-webhook-secret") ||
      request.headers.get("X-Faceit-Webhook-Secret") ||
      null;

    if (!verifySecret(secretHeader)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: invalid or missing webhook secret" }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    let rawBody = "";
    try {
      rawBody = await request.text();
    } catch {
      return new Response(
        JSON.stringify({ ok: false, error: "Failed to read request body" }),
        { status: 400, headers: RESPONSE_HEADERS }
      );
    }

    if (rawBody.length > 256 * 1024) {
      return new Response(
        JSON.stringify({ ok: false, error: "Payload exceeds 256KB limit" }),
        { status: 400, headers: RESPONSE_HEADERS }
      );
    }

    let bodyJson;
    try {
      bodyJson = JSON.parse(rawBody);
    } catch {
      return new Response(
        JSON.stringify({ ok: false, error: "Invalid JSON payload" }),
        { status: 400, headers: RESPONSE_HEADERS }
      );
    }

    const cronSecretHeader =
      request.headers.get("x-cj7-webhook-secret") ||
      request.headers.get("X-CJ7-Webhook-Secret") ||
      request.headers.get("x-faceit-webhook-secret") ||
      request.headers.get("X-Faceit-Webhook-Secret") ||
      null;
    const pipeline = await getActivePipeline(cronSecretHeader);
    const result = pipeline.receiveWebhookEvent({
      headers: { "X-CJ7-Webhook-Secret": secretHeader },
      rawBody,
      body: bodyJson,
    });

    if (result.status === 202 || result.status === 200 || result.ok) {
      const eventId = String(
        bodyJson.transaction_id ||
        bodyJson.event_id ||
        bodyJson.id ||
        result.inboxEvent?.providerEventId ||
        result.inboxEvent?.id ||
        nodeCrypto.createHash("sha256").update(rawBody).digest("hex")
      );
      const eventType = String(
        bodyJson.event ||
        bodyJson.event_type ||
        result.inboxEvent?.eventType ||
        "unknown"
      );
      const matchId = (
        (typeof bodyJson.payload?.id === "string" ? bodyJson.payload.id : null) ||
        result.inboxEvent?.matchId ||
        null
      );
      const payloadSha256 = (
        result.inboxEvent?.payloadSha256 ||
        nodeCrypto.createHash("sha256").update(rawBody).digest("hex")
      );
      const eventStatus = result.quarantined
        ? "quarantined"
        : (result.deduplicated ? "ignored_duplicate" : "queued");

      const persistRes = await persistWebhookEventToSupabase({
        eventId,
        eventType,
        matchId,
        edition: "COPA_JUNGE_7",
        payload: bodyJson,
        payloadSha256,
        status: eventStatus,
      });

      result.persisted = Boolean(persistRes.persisted);
      result.eventId = eventId;
      if (persistRes.deduplicated) {
        result.deduplicated = true;
      }
    }

    result.matchResultsTable = await syncMatchResultsTable(pipeline);

    return new Response(JSON.stringify(result), {
      status: result.status || 202,
      headers: RESPONSE_HEADERS,
    });
  }

  // 2. Cron endpoint: GET or POST /api/faceit/cron or /api/faceit-cron
  if (route === "cron" || route === "faceit-cron") {
    const authHeader = request.headers.get("authorization") || request.headers.get("Authorization") || "";
    const cronSecret = (process.env.CRON_SECRET || "").trim();

    if (!authHeader.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: missing Authorization Bearer header" }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: empty Bearer token" }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    let isCronAuthorized = false;
    if (cronSecret) {
      const tokenBuf = Buffer.from(token, "utf8");
      const secretBuf = Buffer.from(cronSecret, "utf8");
      if (tokenBuf.length === secretBuf.length && nodeCrypto.timingSafeEqual(tokenBuf, secretBuf)) {
        isCronAuthorized = true;
      }
    }

    if (!isCronAuthorized) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: invalid CRON_SECRET" }),
        { status: 401, headers: RESPONSE_HEADERS }
      );
    }

    const cronSecretHeader =
      request.headers.get("x-cj7-webhook-secret") ||
      request.headers.get("X-CJ7-Webhook-Secret") ||
      request.headers.get("x-faceit-webhook-secret") ||
      request.headers.get("X-Faceit-Webhook-Secret") ||
      null;
    const pipeline = await getActivePipeline(cronSecretHeader);
    const nowIso = new Date().toISOString();

    // Replay queued webhook events persisted in Supabase across stateless lambda executions
    const queuedEvents = await fetchQueuedEventsFromSupabase();
    for (const qEvent of queuedEvents) {
      try {
        const body = typeof qEvent.payload === "string" ? JSON.parse(qEvent.payload) : qEvent.payload;
        pipeline.receiveWebhookEvent({
          headers: { "X-CJ7-Webhook-Secret": cronSecretHeader || "cron-internal" },
          rawBody: typeof qEvent.payload === "string" ? qEvent.payload : JSON.stringify(qEvent.payload),
          body,
        });
      } catch (err) {
        console.error("[cron replay event error]", err);
      }
    }

    // Process queued inbox events and apply CJD-004 gate
    const processedJobs = [];
    let job = pipeline.claimNextJob({ workerId: "cron-worker-prod", now: nowIso });
    while (job) {
      const attemptRes = pipeline.recordJobAttempt({
        jobId: job.jobId,
        leaseToken: job.leaseToken,
        httpStatus: 200,
        now: nowIso,
      });
      processedJobs.push({ jobId: job.jobId, matchId: job.matchId, state: attemptRes.state });
      job = pipeline.claimNextJob({ workerId: "cron-worker-prod", now: nowIso });
    }

    for (const qEvent of queuedEvents) {
      await updateWebhookEventStatus(qEvent.event_id, "processed");
    }

    const matchResultsTable = await syncMatchResultsTable(pipeline);

    // Return execution summary adhering to CJD-004 gate (auto-published with 0 alerts)
    return new Response(
      JSON.stringify({
        ok: true,
        status: 200,
        gate: "CJD-004",
        edition: "COPA_JUNGE_7",
        hubId: "abb145db-cb2b-4e46-bb29-dbb250f3d770",
        executedAt: nowIso,
        processedCount: processedJobs.length,
        processedJobs,
        candidatesCount: pipeline.state.candidates.length,
        publicationsCount: pipeline.state.publications.length,
        inboxTotal: pipeline.state.inboxEvents.length,
        matchResultsTable,
      }),
      { status: 200, headers: RESPONSE_HEADERS }
    );
  }

  // 3. Status / Healthcheck: GET /api/faceit/status or GET /api/faceit
  const pipeline = await getActivePipeline();
  return new Response(
    JSON.stringify({
      ok: true,
      service: "cj7-faceit-pipeline",
      edition: "COPA_JUNGE_7",
      hubId: "abb145db-cb2b-4e46-bb29-dbb250f3d770",
      gate: "CJD-004",
      status: "active",
      cronSecretConfigured: Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.trim().length > 0),
      inboxCount: pipeline.state.inboxEvents.length,
      candidatesCount: pipeline.state.candidates.length,
      publicationsCount: pipeline.state.publications.length,
    }),
    { status: 200, headers: RESPONSE_HEADERS }
  );
}

module.exports = async function handler(req, res) {
  try {
    if (typeof req?.url === "string" && typeof req?.headers?.get === "function") {
      return await handleFetchRequest(req);
    }

    const protocol = (req.headers && req.headers["x-forwarded-proto"]) || "https";
    const host = (req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "www.copajunge.games";
    const fullUrl = new URL(req.url || "/api/faceit", `${protocol}://${host}`);

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers || {})) {
      if (Array.isArray(v)) {
        headers.set(k, v.join(", "));
      } else if (typeof v === "string") {
        headers.set(k, v);
      }
    }

    let bodyInit;
    if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
      if (req.body !== undefined && req.body !== null) {
        bodyInit = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
      } else {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(Buffer.from(chunk));
        }
        bodyInit = Buffer.concat(chunks).toString("utf8");
      }
    }

    const webReq = new Request(fullUrl.toString(), {
      method: req.method || "GET",
      headers,
      body: bodyInit,
    });

    const webRes = await handleFetchRequest(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const text = await webRes.text();
    res.end(text);
  } catch (err) {
    if (!res || typeof res.setHeader !== "function") {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "INTERNAL_ERROR",
          message: err?.message || "Internal error in faceit route",
        }),
        { status: 500, headers: RESPONSE_HEADERS }
      );
    }
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        ok: false,
        error: "INTERNAL_ERROR",
        message: err?.message || "Internal error in faceit route",
      })
    );
  }
};

module.exports.handleFetchRequest = handleFetchRequest;
module.exports.setFaceitConnectStoreForTesting = setFaceitConnectStoreForTesting;
module.exports.setFetchImplForTesting = setFetchImplForTesting;
module.exports.persistWebhookEventToSupabase = persistWebhookEventToSupabase;

