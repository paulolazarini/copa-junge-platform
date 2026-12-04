/**
 * CJ-007: FACEIT Connect & Account Linking Service
 * Módulo de vinculação de identidade competitiva FACEIT ao perfil Copa Junge.
 * Não é login com FACEIT. É vinculação da conta Faceit ao usuário já autenticado.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const FACEIT_AUTH_BASE = "https://accounts.faceit.com/";
export const FACEIT_TOKEN_URL = "https://api.faceit.com/auth/v1/oauth/token";
export const FACEIT_USERINFO_URL = "https://api.faceit.com/auth/v1/resources/userinfo";
export const OFFICIAL_REDIRECT_URI = "https://www.copajunge.games/api/faceit/connect/callback";
export const DEFAULT_SCOPE = "openid profile";
export const DEFAULT_STATE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

/**
 * 1. Gera desafio PKCE (RFC 7636) com SHA-256 (S256).
 */
export function generatePkceChallenge() {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return {
    codeVerifier,
    codeChallenge,
    method: "S256",
  };
}

/**
 * 2. Gera state assinado anti-CSRF com HMAC-SHA256.
 * Payload: userId:nonce:timestamp
 */
export function generateSignedState(
  userId,
  secret,
  nonce = crypto.randomBytes(24).toString("hex"),
  timestamp = Date.now()
) {
  if (!userId) throw new Error("userId is required to generate signed state");
  if (!secret) throw new Error("secret is required to generate signed state");

  const payload = `${userId}:${nonce}:${timestamp}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  const encodedPayload = Buffer.from(payload, "utf8").toString("base64url");

  return {
    state: `${encodedPayload}.${signature}`,
    nonce,
    timestamp,
    userId,
  };
}

/**
 * Valida state assinado anti-CSRF.
 */
export function verifySignedState(state, secret, expectedNonce = null, maxAgeMs = DEFAULT_STATE_MAX_AGE_MS) {
  if (!state || typeof state !== "string") {
    return { valid: false, reason: "missing_state" };
  }
  if (!secret) {
    return { valid: false, reason: "missing_secret" };
  }

  const parts = state.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "malformed_state" };
  }

  const [encodedPayload, signature] = parts;
  let payloadStr = "";
  try {
    payloadStr = Buffer.from(encodedPayload, "base64url").toString("utf8");
  } catch {
    return { valid: false, reason: "malformed_payload" };
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payloadStr)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: "invalid_signature" };
  }

  const [userId, nonce, tsStr] = payloadStr.split(":");
  if (!userId || !nonce || !tsStr) {
    return { valid: false, reason: "invalid_payload_fields" };
  }

  const timestamp = Number(tsStr);
  if (!Number.isFinite(timestamp)) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  const now = Date.now();
  if (now - timestamp > maxAgeMs) {
    return { valid: false, reason: "expired" };
  }
  if (timestamp > now + 60000) {
    return { valid: false, reason: "future_timestamp" };
  }

  if (expectedNonce && nonce !== expectedNonce) {
    return { valid: false, reason: "nonce_mismatch" };
  }

  return {
    valid: true,
    userId,
    nonce,
    timestamp,
  };
}

/**
 * Constrói a URL de autorização da FACEIT com PKCE e state.
 */
export function buildFaceitAuthorizeUrl({
  clientId,
  redirectUri = OFFICIAL_REDIRECT_URI,
  codeChallenge,
  state,
  scope = DEFAULT_SCOPE,
  redirectPopup = true,
}) {
  if (!clientId) throw new Error("clientId is required to build authorize url");
  if (!codeChallenge) throw new Error("codeChallenge is required to build authorize url");
  if (!state) throw new Error("state is required to build authorize url");

  const url = new URL(FACEIT_AUTH_BASE);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", scope);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  if (redirectPopup) {
    url.searchParams.set("redirect_popup", "true");
  }

  return url.toString();
}

/**
 * 3. Troca authorization code por access_token via FACEIT Connect.
 */
export function getClientAuthHeaders(clientId, clientSecret) {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  return {
    Authorization: `Basic ${credentials}`,
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
}

export async function exchangeAuthorizationCode({
  code,
  codeVerifier,
  clientId,
  clientSecret,
  redirectUri = OFFICIAL_REDIRECT_URI,
  fetchImpl = globalThis.fetch,
}) {
  if (!code) throw new Error("code is required for token exchange");
  if (!codeVerifier) throw new Error("codeVerifier is required for token exchange");
  if (!clientId || !clientSecret) throw new Error("clientId and clientSecret are required for token exchange");

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
  });

  const response = await fetchImpl(FACEIT_TOKEN_URL, {
    method: "POST",
    headers: getClientAuthHeaders(clientId, clientSecret),
    body: body.toString(),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.access_token) {
    const errMessage =
      data?.error_description || data?.message || data?.error || `Token exchange failed (HTTP ${response.status})`;
    const error = new Error(errMessage);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

/**
 * 4. Busca informações do jogador autenticado na FACEIT (Userinfo).
 */
export async function fetchFaceitUserInfo({ accessToken, fetchImpl = globalThis.fetch }) {
  if (!accessToken) throw new Error("accessToken is required to fetch user info");

  const response = await fetchImpl(FACEIT_USERINFO_URL, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    const errMessage = data?.message || data?.error || `Failed to fetch userinfo (HTTP ${response.status})`;
    const error = new Error(errMessage);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

/**
 * 5. Checa se a conta FACEIT possui banimento ativo ou suspensão por trapaça.
 * Recomendação Aprovada #4: Bloquear vinculação de contas banidas por trapaça ou com banimento ativo na FACEIT.
 */
export function checkPlayerBanned(userInfo) {
  if (!userInfo || typeof userInfo !== "object") {
    return { banned: false };
  }

  // 1. Status direto
  const status = String(userInfo.status || "").toLowerCase().trim();
  if (status === "banned" || status === "suspended" || status === "inactive") {
    return {
      banned: true,
      reason: userInfo.ban_reason || `Conta FACEIT com status: ${status}`,
    };
  }

  // 2. Flag booleana de active_ban
  if (userInfo.active_ban === true) {
    return {
      banned: true,
      reason: userInfo.ban_reason || "Banimento ativo na plataforma FACEIT",
    };
  }

  // 3. Array de bans
  if (Array.isArray(userInfo.bans) && userInfo.bans.length > 0) {
    const now = Date.now();
    for (const ban of userInfo.bans) {
      if (typeof ban === "string") {
        return { banned: true, reason: ban };
      }
      if (typeof ban === "object" && ban !== null) {
        const isEnded = ban.ends_at && new Date(ban.ends_at).getTime() < now;
        if (!isEnded) {
          const reason = ban.reason || ban.type || "Banimento ativo na FACEIT";
          return { banned: true, reason };
        }
      }
    }
  }

  // 4. Verificação de bans aninhados no raw_userinfo
  if (userInfo.raw_userinfo && typeof userInfo.raw_userinfo === "object") {
    return checkPlayerBanned(userInfo.raw_userinfo);
  }

  return { banned: false };
}

/**
 * 6. Checa se o usuário está escalado em equipe ativa de campeonato não finalizado.
 * Recomendação Aprovada #1: Bloquear desvinculação se o usuário estiver escalado em equipe ativa de campeonato não finalizado.
 */
export async function checkUserActiveChampionship(userId, supabaseClient, faceitPlayerId = null) {
  // 1. Checagem via Supabase store / client (se disponível)
  if (supabaseClient && typeof supabaseClient.checkActiveRoster === "function") {
    const rosterCheck = await supabaseClient.checkActiveRoster({ userId, faceitPlayerId });
    if (rosterCheck?.locked) {
      return rosterCheck;
    }
  } else if (supabaseClient && typeof supabaseClient.from === "function") {
    try {
      let query = supabaseClient.from("active_tournament_rosters").select("*").eq("is_active", true);
      if (faceitPlayerId) {
        query = query.or(`user_id.eq.${userId},faceit_player_id.eq.${faceitPlayerId}`);
      } else {
        query = query.eq("user_id", userId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const item = data[0];
        return {
          locked: true,
          reason: "ACTIVE_CHAMPIONSHIP_LOCK",
          tournament: item.tournament_key || "Copa Junge 7",
          team: item.team_name || "Equipe Ativa",
          message: `Não é possível desvincular a conta FACEIT enquanto estiver escalado em uma equipe de campeonato em andamento (${item.tournament_key || "Copa Junge 7"} - ${item.team_name || "Equipe"}). Saia da equipe ou contate a administração.`,
        };
      }
    } catch {}
  }

  // 2. Checagem contra dados canônicos estáticos de torneio ativo (ex: Copa Junge 7 / Season 2)
  if (faceitPlayerId) {
    try {
      const statsPath = path.join(process.cwd(), "data/cj7-stats.json");
      const seasonsPath = path.join(process.cwd(), "data/portal-seasons.json");

      if (fs.existsSync(statsPath) && fs.existsSync(seasonsPath)) {
        const seasons = JSON.parse(fs.readFileSync(seasonsPath, "utf8"));
        const cj7Season = seasons.find((s) => s.key === "COPA_JUNGE_7");

        if (cj7Season && cj7Season.status === "active") {
          const stats = JSON.parse(fs.readFileSync(statsPath, "utf8"));
          const roster = stats.roster || [];
          const matchedPlayer = roster.find((p) => {
            const fIds = Array.isArray(p.faceitIds) ? p.faceitIds : [];
            return fIds.includes(faceitPlayerId) || p.faceitId === faceitPlayerId || p.faceit_id === faceitPlayerId;
          });

          if (matchedPlayer && matchedPlayer.team) {
            return {
              locked: true,
              reason: "ACTIVE_CHAMPIONSHIP_LOCK",
              tournament: "Copa Junge 7",
              team: matchedPlayer.team,
              message: `Não é possível desvincular a conta FACEIT enquanto estiver escalado em uma equipe de campeonato em andamento (Copa Junge 7 - ${matchedPlayer.team}). Saia da equipe ou contate a administração.`,
            };
          }
        }
      }
    } catch {}
  }

  return { locked: false };
}

/**
 * 7. Vincula a conta FACEIT ao usuário no banco.
 * Unicidade estrita: rejeita se faceit_player_id já pertencer a outro usuário.
 */
export async function linkFaceitAccount(userId, faceitData, supabaseClient) {
  if (!userId) throw new Error("userId is required to link account");
  if (!faceitData) throw new Error("faceitData is required to link account");
  if (!supabaseClient) throw new Error("supabaseClient is required to link account");

  const faceitPlayerId =
    faceitData.faceit_player_id || faceitData.guid || faceitData.player_id || faceitData.sub || faceitData.id;
  const faceitNickname = faceitData.faceit_nickname || faceitData.nickname;

  if (!faceitPlayerId) {
    throw new Error("faceit_player_id (GUID) is required to link account");
  }
  if (!faceitNickname) {
    throw new Error("faceit_nickname is required to link account");
  }

  // 1. Checagem de banimento
  const banStatus = checkPlayerBanned(faceitData.raw_userinfo || faceitData);
  if (banStatus.banned) {
    const error = new Error("Esta conta FACEIT possui um banimento ativo e não pode ser vinculada.");
    error.code = "PLAYER_BANNED";
    error.status = 403;
    error.reason = banStatus.reason;
    throw error;
  }

  // 2. Checagem de unicidade estrita: se faceitPlayerId já está vinculado a outro user
  const existingWithFaceit = await getFaceitProfileByPlayerId(faceitPlayerId, supabaseClient);
  if (existingWithFaceit && existingWithFaceit.user_id !== userId) {
    const error = new Error("Esta conta FACEIT já está vinculada a outro usuário do portal.");
    error.code = "ALREADY_LINKED";
    error.status = 409;
    error.existingNick = existingWithFaceit.faceit_nickname;
    throw error;
  }

  const avatarUrl = faceitData.faceit_avatar_url || faceitData.avatar || null;
  const coverUrl = faceitData.faceit_cover_url || faceitData.cover_image || null;
  const rawUserinfo = faceitData.raw_userinfo || faceitData;

  const record = {
    user_id: userId,
    faceit_player_id: faceitPlayerId,
    faceit_nickname: faceitNickname,
    faceit_avatar_url: avatarUrl,
    faceit_cover_url: coverUrl,
    raw_userinfo: rawUserinfo,
    linked_at: faceitData.linked_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return await supabaseClient.upsertProfile(record);
}

/**
 * 8. Desvincula a conta FACEIT do usuário caso não esteja em campeonato ativo.
 */
export async function unlinkFaceitAccount(userId, supabaseClient) {
  if (!userId) throw new Error("userId is required to unlink account");
  if (!supabaseClient) throw new Error("supabaseClient is required to unlink account");

  // 1. Localiza perfil existente
  const current = await getFaceitProfileByUserId(userId, supabaseClient);
  if (!current) {
    const error = new Error("Nenhuma conta FACEIT vinculada para este usuário.");
    error.code = "NOT_FOUND";
    error.status = 404;
    throw error;
  }

  // 2. Checa se o usuário está em campeonato ativo
  const lock = await checkUserActiveChampionship(userId, supabaseClient, current.faceit_player_id);
  if (lock.locked) {
    const error = new Error(
      lock.message || "Não é possível desvincular a conta FACEIT enquanto estiver escalado em equipe ativa."
    );
    error.code = "ACTIVE_CHAMPIONSHIP_LOCK";
    error.status = 409;
    error.details = lock;
    throw error;
  }

  // 3. Executa remoção
  await supabaseClient.deleteProfile(userId);

  return {
    success: true,
    unlinked_player_id: current.faceit_player_id,
    unlinked_at: new Date().toISOString(),
  };
}

/**
 * 9. Consulta perfil FACEIT vinculado pelo ID do usuário Copa Junge.
 */
export async function getFaceitProfileByUserId(userId, supabaseClient) {
  if (!userId || !supabaseClient) return null;
  return await supabaseClient.getProfileByUserId(userId);
}

/**
 * Consulta badge pública FACEIT pelo ID do usuário (sem raw_userinfo).
 */
export async function getPublicFaceitProfileByUserId(userId, supabaseClient) {
  if (!userId || !supabaseClient) return null;
  if (typeof supabaseClient.getPublicProfileByUserId === 'function') {
    return await supabaseClient.getPublicProfileByUserId(userId);
  }
  return await supabaseClient.getProfileByUserId(userId);
}

/**
 * Consulta perfil FACEIT vinculado pelo player_id da FACEIT.
 */
export async function getFaceitProfileByPlayerId(faceitPlayerId, supabaseClient) {
  if (!faceitPlayerId || !supabaseClient) return null;
  return await supabaseClient.getProfileByPlayerId(faceitPlayerId);
}

/**
 * Consulta badge pública FACEIT pelo player_id da FACEIT (sem raw_userinfo).
 */
export async function getPublicFaceitProfileByPlayerId(faceitPlayerId, supabaseClient) {
  if (!faceitPlayerId || !supabaseClient) return null;
  if (typeof supabaseClient.getPublicProfileByPlayerId === 'function') {
    return await supabaseClient.getPublicProfileByPlayerId(faceitPlayerId);
  }
  return await supabaseClient.getProfileByPlayerId(faceitPlayerId);
}

/**
 * Cria Store em memória para testes unitários ou ambientes locais isolados.
 */
export function createInMemoryFaceitConnectStore(initialProfiles = [], initialActiveRosters = []) {
  const profiles = new Map();
  for (const p of initialProfiles) {
    profiles.set(p.user_id, { ...p });
  }

  const activeRosters = [...initialActiveRosters];

  return {
    async getProfileByUserId(userId) {
      const p = profiles.get(userId);
      return p ? { ...p } : null;
    },
    async getPublicProfileByUserId(userId) {
      const p = profiles.get(userId);
      if (!p) return null;
      const { user_id, faceit_player_id, faceit_nickname, faceit_avatar_url, linked_at } = p;
      return { user_id, faceit_player_id, faceit_nickname, faceit_avatar_url, linked_at };
    },
    async getProfileByPlayerId(faceitPlayerId) {
      for (const p of profiles.values()) {
        if (p.faceit_player_id === faceitPlayerId) {
          return { ...p };
        }
      }
      return null;
    },
    async getPublicProfileByPlayerId(faceitPlayerId) {
      for (const p of profiles.values()) {
        if (p.faceit_player_id === faceitPlayerId) {
          const { user_id, faceit_player_id, faceit_nickname, faceit_avatar_url, linked_at } = p;
          return { user_id, faceit_player_id, faceit_nickname, faceit_avatar_url, linked_at };
        }
      }
      return null;
    },
    async upsertProfile(record) {
      profiles.set(record.user_id, { ...record });
      return { ...record };
    },
    async deleteProfile(userId) {
      profiles.delete(userId);
      return { success: true };
    },
    async checkActiveRoster({ userId, faceitPlayerId }) {
      const found = activeRosters.find(
        (r) => r.is_active && ((userId && r.user_id === userId) || (faceitPlayerId && r.faceit_player_id === faceitPlayerId))
      );
      if (found) {
        return {
          locked: true,
          reason: "ACTIVE_CHAMPIONSHIP_LOCK",
          tournament: found.tournament_key || "Copa Junge 7",
          team: found.team_name,
          message: `Não é possível desvincular a conta FACEIT enquanto estiver escalado em uma equipe de campeonato em andamento (${found.tournament_key || "Copa Junge 7"} - ${found.team_name}). Saia da equipe ou contate a administração.`,
        };
      }
      return { locked: false };
    },
    addActiveRoster(entry) {
      activeRosters.push({ is_active: true, ...entry });
    },
  };
}

/**
 * Cria adapter para o cliente Supabase via REST / PostgREST.
 */
export function createSupabaseFaceitStore({
  supabaseUrl,
  supabaseKey,
  fetchImpl = globalThis.fetch,
}) {
  const normalizedUrl = (supabaseUrl || "").replace(/\/$/, "");

  async function restRequest(endpoint, { method = "GET", body = null, headers = {} } = {}) {
    const res = await fetchImpl(`${normalizedUrl}/rest/v1/${endpoint}`, {
      method,
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (method === "DELETE" && res.status === 204) {
      return { success: true };
    }

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(data?.message || `PostgREST error: HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  return {
    async getProfileByUserId(userId) {
      const res = await restRequest(`user_faceit_profiles?user_id=eq.${encodeURIComponent(userId)}&select=*`);
      return Array.isArray(res) && res.length > 0 ? res[0] : null;
    },
    async getPublicProfileByUserId(userId) {
      const res = await restRequest(
        `public_user_faceit_profiles?user_id=eq.${encodeURIComponent(userId)}&select=user_id,faceit_player_id,faceit_nickname,faceit_avatar_url,linked_at`
      );
      return Array.isArray(res) && res.length > 0 ? res[0] : null;
    },
    async getProfileByPlayerId(faceitPlayerId) {
      const res = await restRequest(
        `user_faceit_profiles?faceit_player_id=eq.${encodeURIComponent(faceitPlayerId)}&select=*`
      );
      return Array.isArray(res) && res.length > 0 ? res[0] : null;
    },
    async getPublicProfileByPlayerId(faceitPlayerId) {
      const res = await restRequest(
        `public_user_faceit_profiles?faceit_player_id=eq.${encodeURIComponent(faceitPlayerId)}&select=user_id,faceit_player_id,faceit_nickname,faceit_avatar_url,linked_at`
      );
      return Array.isArray(res) && res.length > 0 ? res[0] : null;
    },
    async upsertProfile(record) {
      const res = await restRequest(`user_faceit_profiles`, {
        method: "POST",
        headers: {
          Prefer: "resolution=merge-duplicates,return=representation",
        },
        body: record,
      });
      return Array.isArray(res) && res.length > 0 ? res[0] : record;
    },
    async deleteProfile(userId) {
      await restRequest(`user_faceit_profiles?user_id=eq.${encodeURIComponent(userId)}`, {
        method: "DELETE",
      });
      return { success: true };
    },
    async checkActiveRoster({ userId, faceitPlayerId }) {
      try {
        let filter = `is_active=eq.true`;
        if (userId && faceitPlayerId) {
          filter += `&or=(user_id.eq.${encodeURIComponent(userId)},faceit_player_id.eq.${encodeURIComponent(faceitPlayerId)})`;
        } else if (userId) {
          filter += `&user_id=eq.${encodeURIComponent(userId)}`;
        } else if (faceitPlayerId) {
          filter += `&faceit_player_id=eq.${encodeURIComponent(faceitPlayerId)}`;
        }
        const res = await restRequest(`active_tournament_rosters?${filter}&select=*`);
        if (Array.isArray(res) && res.length > 0) {
          const item = res[0];
          return {
            locked: true,
            reason: "ACTIVE_CHAMPIONSHIP_LOCK",
            tournament: item.tournament_key || "Copa Junge 7",
            team: item.team_name,
            message: `Não é possível desvincular a conta FACEIT enquanto estiver escalado em uma equipe de campeonato em andamento (${item.tournament_key || "Copa Junge 7"} - ${item.team_name}). Saia da equipe ou contate a administração.`,
          };
        }
      } catch {}
      return { locked: false };
    },
  };
}
