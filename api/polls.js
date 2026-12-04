"use strict";
const nodeCrypto = require("crypto");

const DEFAULT_POLLS_BASE_URL = 'https://www.copajunge.games/api/polls';
const DEFAULT_HUD_KEY_SHA256 = 'cd3e1140aea97ffb0200bb3c95fec0aef0b19540b1129acf39c6a68be8fd63d4';
const MVP_DEFAULT_DURATION_SECONDS = 300;
const PTW_DEFAULT_DURATION_SECONDS = 72000;
const MIN_DURATION_SECONDS = 60;
const MAX_DURATION_SECONDS = 604800;

const RESPONSE_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, X-API-Key, Idempotency-Key',
});

/**
 * Extracts pollId from any of the 5 supported Copa Junge formats and explicitly rejects strawpoll.com (Section 5.4).
 */
function parseUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;

  if (/strawpoll\.com/i.test(raw)) {
    return null;
  }

  if (/^[a-zA-Z0-9_-]{6,36}$/.test(raw)) {
    return raw;
  }

  try {
    const url = new URL(raw, 'https://www.copajunge.games');
    if (/strawpoll\.com/i.test(url.hostname)) {
      return null;
    }
    const idParam = url.searchParams.get('id') || url.searchParams.get('pollId');
    if (idParam && /^[a-zA-Z0-9_-]{6,36}$/.test(idParam.trim())) {
      return idParam.trim();
    }
    const match = url.pathname.match(/\/(?:v|enquete|polls|api\/polls)\/([a-zA-Z0-9_-]{6,36})(?:\/close|\/vote|\/participants)?\/?$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function sha256HexUniversal(value) {
  const text = String(value ?? '');
  if (globalThis.crypto?.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  const {createHash} = await import('node:crypto');
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function verifyHudApiKey(apiKey, {allowedHashes = [DEFAULT_HUD_KEY_SHA256], expectedPlainKey = null} = {}) {
  const trimmed = String(apiKey ?? '').trim();
  if (!trimmed) return false;
  if (expectedPlainKey && trimmed === String(expectedPlainKey).trim()) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  if (/^[a-f0-9]{64}$/.test(lower) && allowedHashes.includes(lower)) {
    return true;
  }
  const hash = await sha256HexUniversal(trimmed);
  return allowedHashes.includes(hash);
}

function validateCreatePollInput(input, nowMs = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {ok: false, code: 'INVALID_PAYLOAD', message: 'Payload JSON inválido.'};
  }
  const title = String(input.title ?? '').trim();
  if (title.length < 3 || title.length > 160) {
    return {ok: false, code: 'INVALID_PAYLOAD', message: 'O título deve ter entre 3 e 160 caracteres.'};
  }

  const type = input.type === undefined || input.type === null || String(input.type).trim() === ''
    ? 'mvp'
    : String(input.type).trim();
  if (!['mvp', 'ptw', 'custom'].includes(type)) {
    return {ok: false, code: 'INVALID_PAYLOAD', message: 'Tipo de enquete inválido (use mvp, ptw ou custom).'};
  }

  if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 60) {
    return {ok: false, code: 'INVALID_PAYLOAD', message: 'A enquete deve ter entre 2 e 60 opções.'};
  }

  const normalizedOptions = [];
  const seenLabels = new Set();
  for (let index = 0; index < input.options.length; index++) {
    const rawOpt = input.options[index];
    const label = typeof rawOpt === 'string'
      ? rawOpt.trim()
      : rawOpt && typeof rawOpt === 'object' && typeof rawOpt.label === 'string'
        ? rawOpt.label.trim()
        : '';
    if (label.length < 1 || label.length > 120) {
      return {ok: false, code: 'INVALID_PAYLOAD', message: 'Cada opção deve ter entre 1 e 120 caracteres.'};
    }
    const lowerLabel = label.toLocaleLowerCase('pt-BR');
    if (seenLabels.has(lowerLabel)) {
      return {ok: false, code: 'INVALID_PAYLOAD', message: 'Opções duplicadas não são permitidas.'};
    }
    seenLabels.add(lowerLabel);
    normalizedOptions.push({
      id: `opt_${index + 1}`,
      index,
      label,
    });
  }

  let deadlineMs;
  if (input.deadlineAt !== undefined && input.deadlineAt !== null && input.deadlineAt !== '') {
    deadlineMs = typeof input.deadlineAt === 'number'
      ? input.deadlineAt
      : Date.parse(String(input.deadlineAt));
    if (!Number.isFinite(deadlineMs) || deadlineMs <= nowMs) {
      return {ok: false, code: 'INVALID_PAYLOAD', message: 'deadlineAt deve ser uma data válida no futuro.'};
    }
  } else {
    let durationSeconds = input.durationSeconds;
    if (durationSeconds === undefined || durationSeconds === null) {
      durationSeconds = type === 'ptw' ? PTW_DEFAULT_DURATION_SECONDS : MVP_DEFAULT_DURATION_SECONDS;
    } else if (typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds)) {
      return {ok: false, code: 'INVALID_PAYLOAD', message: 'durationSeconds inválido.'};
    } else {
      durationSeconds = Math.trunc(durationSeconds);
      if (durationSeconds < MIN_DURATION_SECONDS || durationSeconds > MAX_DURATION_SECONDS) {
        return {
          ok: false,
          code: 'INVALID_PAYLOAD',
          message: 'durationSeconds deve estar entre 60 e 604800 segundos.',
        };
      }
    }
    deadlineMs = nowMs + durationSeconds * 1000;
  }

  const hideResultsUntilClosed = typeof input.hideResultsUntilClosed === 'boolean'
    ? input.hideResultsUntilClosed
    : true;

  const metadata = input.metadata && typeof input.metadata === 'object' && !Array.isArray(input.metadata)
    ? structuredClone(input.metadata)
    : {};

  return {
    ok: true,
    value: {
      title,
      type,
      options: normalizedOptions,
      createdAt: new Date(nowMs).toISOString(),
      deadlineAt: new Date(deadlineMs).toISOString(),
      hideResultsUntilClosed,
      metadata,
    },
  };
}

/**
 * Formats a canonical PollSnapshot respecting order 0..N-1, stable IDs opt_1..opt_N,
 * automatic deadline closure, and privileged vs public visibility.
 */
function formatPollSnapshot(pollRecord, {
  isPrivileged = false,
  userId = null,
  nowMs = Date.now(),
  includeServerNow = true,
} = {}) {
  const deadlineMs = Date.parse(pollRecord.deadlineAt);
  const isExpired = Number.isFinite(deadlineMs) && nowMs >= deadlineMs;
  const effectiveStatus = pollRecord.status === 'closed' || isExpired ? 'closed' : 'open';
  const effectiveClosedAt = effectiveStatus === 'closed'
    ? (pollRecord.closedAt || pollRecord.deadlineAt)
    : null;

  const resultsHidden = effectiveStatus === 'open' && Boolean(pollRecord.hideResultsUntilClosed) && !isPrivileged;
  const votes = Array.isArray(pollRecord.votes) ? pollRecord.votes : [];
  const totalVotes = votes.length;

  const countsByOptionId = new Map();
  for (const opt of pollRecord.options) {
    countsByOptionId.set(opt.id, 0);
  }
  for (const v of votes) {
    if (countsByOptionId.has(v.optionId)) {
      countsByOptionId.set(v.optionId, countsByOptionId.get(v.optionId) + 1);
    }
  }

  let maxVotes = 0;
  for (const count of countsByOptionId.values()) {
    if (count > maxVotes) maxVotes = count;
  }

  // Always preserve exact creation order (index: 0..N-1) and stable IDs (opt_1..opt_N)
  const orderedOptions = [...pollRecord.options]
    .sort((a, b) => a.index - b.index)
    .map(opt => {
      const count = countsByOptionId.get(opt.id) ?? 0;
      const percentage = totalVotes === 0
        ? 0
        : Number(((count * 100) / totalVotes).toFixed(1));
      return {
        id: opt.id,
        index: opt.index,
        label: opt.label,
        voteCount: resultsHidden ? null : count,
        percentage: resultsHidden ? null : percentage,
      };
    });

  const leaderOptionIds = !resultsHidden && totalVotes > 0 && maxVotes > 0
    ? orderedOptions.filter(o => countsByOptionId.get(o.id) === maxVotes).map(o => o.id)
    : [];

  const snapshot = {
    pollId: pollRecord.pollId,
    pollUrl: `https://copajunge.games/v/${pollRecord.pollId}`,
    canonicalUrl: `https://www.copajunge.games/v/${pollRecord.pollId}`,
    title: pollRecord.title,
    type: pollRecord.type,
    status: effectiveStatus,
    hideResultsUntilClosed: Boolean(pollRecord.hideResultsUntilClosed),
    resultsHidden,
    createdAt: pollRecord.createdAt,
    deadlineAt: pollRecord.deadlineAt,
    closedAt: effectiveClosedAt,
    ...(includeServerNow ? {serverNow: new Date(nowMs).toISOString()} : {}),
    totalVotes,
    leaderOptionIds,
    options: orderedOptions,
    metadata: structuredClone(pollRecord.metadata ?? {}),
  };

  if (userId) {
    const foundVote = votes.find(v => v.userId === userId);
    snapshot.myVote = foundVote
      ? {optionId: foundVote.optionId, votedAt: foundVote.votedAt}
      : null;
  }

  return snapshot;
}

/**
 * In-memory store implementing the exact CJ-004 contract for unit/integration tests and fallback.
 */
function createInMemoryPollsStore({
  allowedKeyHashes = [DEFAULT_HUD_KEY_SHA256],
  expectedPlainKey = null,
  clock = () => Date.now(),
} = {}) {
  const polls = new Map();
  const idempotencyCache = new Map();
  let counter = 1;

  function nextPollId() {
    while (true) {
      const suffix = (counter++).toString(36).padStart(5, '0');
      const candidate = `cj7${suffix}`;
      if (!polls.has(candidate)) return candidate;
    }
  }

  async function isAuthorizedHud(apiKey, isAdminUser = false) {
    if (isAdminUser) return true;
    return verifyHudApiKey(apiKey, {allowedHashes: allowedKeyHashes, expectedPlainKey});
  }

  return {
    polls,
    async createPoll({payload, apiKey, idempotencyKey, user = null}) {
      const authorized = await isAuthorizedHud(apiKey, Boolean(user?.isAdmin));
      if (!authorized) {
        return {
          success: false,
          httpStatus: 401,
          error: {code: 'INVALID_API_KEY', message: 'Chave de API ausente ou inválida.', details: null},
        };
      }

      const cleanIdem = String(idempotencyKey ?? '').trim();
      if (cleanIdem && idempotencyCache.has(cleanIdem)) {
        return structuredClone(idempotencyCache.get(cleanIdem));
      }

      const nowMs = clock();
      const validated = validateCreatePollInput(payload, nowMs);
      if (!validated.ok) {
        return {
          success: false,
          httpStatus: 400,
          error: {code: validated.code, message: validated.message, details: null},
        };
      }

      const pollId = payload?.pollId && /^[a-zA-Z0-9_-]{6,36}$/.test(payload.pollId) && !polls.has(payload.pollId)
        ? payload.pollId
        : nextPollId();

      const record = {
        pollId,
        ...validated.value,
        status: 'open',
        closedAt: null,
        votes: [],
      };
      polls.set(pollId, record);

      const snapshot = formatPollSnapshot(record, {
        isPrivileged: true,
        userId: null,
        nowMs,
        includeServerNow: false,
      });
      const response = {success: true, httpStatus: 201, poll: snapshot};
      if (cleanIdem) {
        idempotencyCache.set(cleanIdem, structuredClone(response));
      }
      return response;
    },

    async getPoll({pollId, apiKey, user = null}) {
      const cleanId = parseUrl(pollId);
      const record = cleanId ? polls.get(cleanId) : null;
      if (!record) {
        return {
          success: false,
          httpStatus: 404,
          error: {code: 'POLL_NOT_FOUND', message: 'Enquete não encontrada.', details: null},
        };
      }

      const isPrivileged = await isAuthorizedHud(apiKey, Boolean(user?.isAdmin));
      const nowMs = clock();
      const snapshot = formatPollSnapshot(record, {
        isPrivileged,
        userId: user?.id ?? null,
        nowMs,
        includeServerNow: true,
      });

      return {success: true, httpStatus: 200, poll: snapshot};
    },

    async closePoll({pollId, payload = {}, apiKey, user = null}) {
      const authorized = await isAuthorizedHud(apiKey, Boolean(user?.isAdmin));
      if (!authorized) {
        return {
          success: false,
          httpStatus: 401,
          error: {code: 'INVALID_API_KEY', message: 'Chave de API ausente ou inválida.', details: null},
        };
      }

      const cleanId = parseUrl(pollId);
      const record = cleanId ? polls.get(cleanId) : null;
      if (!record) {
        return {
          success: false,
          httpStatus: 404,
          error: {code: 'POLL_NOT_FOUND', message: 'Enquete não encontrada.', details: null},
        };
      }

      const nowMs = clock();
      if (payload && typeof payload === 'object' && payload.deadlineAt !== undefined && payload.deadlineAt !== null) {
        const parsedDeadline = typeof payload.deadlineAt === 'number'
          ? payload.deadlineAt
          : Date.parse(String(payload.deadlineAt));
        if (!Number.isFinite(parsedDeadline)) {
          return {
            success: false,
            httpStatus: 400,
            error: {code: 'INVALID_PAYLOAD', message: 'deadlineAt inválido.', details: null},
          };
        }
        record.deadlineAt = new Date(parsedDeadline).toISOString();
      }

      const requestedStatus = payload?.status === 'open' && !(payload?.close === true || payload?.action === 'close')
        ? 'open'
        : 'closed';

      if (requestedStatus === 'open') {
        record.status = 'open';
        record.closedAt = null;
      } else {
        record.status = 'closed';
        if (!record.closedAt) {
          record.closedAt = new Date(nowMs).toISOString();
        }
      }

      const snapshot = formatPollSnapshot(record, {
        isPrivileged: true,
        userId: null,
        nowMs,
        includeServerNow: true,
      });
      return {success: true, httpStatus: 200, poll: snapshot};
    },

    async votePoll({pollId, optionId, user}) {
      if (!user || !user.id || user.isAnonymous) {
        return {
          success: false,
          httpStatus: 401,
          error: {code: 'AUTH_REQUIRED', message: 'Entre na sua conta Copa Junge para votar.', details: null},
        };
      }

      const cleanId = parseUrl(pollId);
      const record = cleanId ? polls.get(cleanId) : null;
      if (!record) {
        return {
          success: false,
          httpStatus: 404,
          error: {code: 'POLL_NOT_FOUND', message: 'Enquete não encontrada.', details: null},
        };
      }

      const existingVote = record.votes.find(v => v.userId === user.id);
      if (existingVote) {
        const myVote = {optionId: existingVote.optionId, votedAt: existingVote.votedAt};
        return {
          success: false,
          httpStatus: 409,
          error: {
            code: 'ALREADY_VOTED',
            message: 'Você já registrou seu voto nesta enquete.',
            details: {myVote},
          },
          myVote,
        };
      }

      const nowMs = clock();
      if (record.status === 'closed' || nowMs >= Date.parse(record.deadlineAt)) {
        return {
          success: false,
          httpStatus: 410,
          error: {code: 'POLL_CLOSED', message: 'Esta enquete já foi encerrada.', details: null},
        };
      }

      const cleanOptId = String(optionId ?? '').trim();
      const option = record.options.find(o => o.id === cleanOptId);
      if (!option) {
        return {
          success: false,
          httpStatus: 422,
          error: {code: 'INVALID_OPTION', message: 'A opção selecionada não pertence a esta enquete.', details: null},
        };
      }

      const emailPrefix = String(user.email ?? '').split('@')[0]?.trim() || null;
      const nickname = String(user.username || user.nickname || emailPrefix || 'jogador').trim();
      const votedAt = new Date(nowMs).toISOString();

      record.votes.push({
        userId: user.id,
        nickname,
        emailPrefix,
        steamId: user.steamId || null,
        optionId: option.id,
        optionLabel: option.label,
        votedAt,
      });

      const snapshot = formatPollSnapshot(record, {
        isPrivileged: false,
        userId: user.id,
        nowMs,
        includeServerNow: true,
      });

      return {
        success: true,
        httpStatus: 200,
        myVote: {optionId: option.id, votedAt},
        poll: snapshot,
      };
    },

    async listPolls({edition = null, type = null, apiKey = null, user = null}) {
      const isPrivileged = await isAuthorizedHud(apiKey, Boolean(user?.isAdmin));
      const nowMs = clock();
      const all = [...polls.values()]
        .filter(p => {
          if (edition && (p.metadata?.edition || 'COPA_JUNGE_7') !== edition) return false;
          if (type && p.type !== type) return false;
          return true;
        })
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map(p => formatPollSnapshot(p, {isPrivileged, userId: user?.id ?? null, nowMs, includeServerNow: true}));

      return {success: true, httpStatus: 200, polls: all};
    },

    async getParticipants({pollId = null, edition = null, apiKey = null, user = null}) {
      const authorized = await isAuthorizedHud(apiKey, Boolean(user?.isAdmin));
      if (!authorized) {
        return {
          success: false,
          httpStatus: 403,
          error: {code: 'FORBIDDEN', message: 'Permissão de Admin ou X-API-Key necessária.', details: null},
        };
      }

      const cleanPollId = pollId && pollId !== 'all' ? parseUrl(pollId) : null;
      if (pollId && pollId !== 'all' && (!cleanPollId || !polls.has(cleanPollId))) {
        return {
          success: false,
          httpStatus: 404,
          error: {code: 'POLL_NOT_FOUND', message: 'Enquete não encontrada.', details: null},
        };
      }

      const targetPolls = [...polls.values()].filter(p => {
        if (cleanPollId && p.pollId !== cleanPollId) return false;
        if (edition && (p.metadata?.edition || 'COPA_JUNGE_7') !== edition) return false;
        return true;
      });

      const participants = [];
      const byUser = new Map();

      for (const poll of targetPolls) {
        for (const v of poll.votes) {
          const entry = {
            userId: v.userId,
            nickname: v.nickname,
            emailPrefix: v.emailPrefix,
            steamId: v.steamId,
            pollId: poll.pollId,
            pollTitle: poll.title,
            pollType: poll.type,
            optionId: v.optionId,
            optionLabel: v.optionLabel,
            votedAt: v.votedAt,
          };
          participants.push(entry);

          if (!byUser.has(v.userId)) {
            byUser.set(v.userId, {
              userId: v.userId,
              nickname: v.nickname,
              emailPrefix: v.emailPrefix,
              steamId: v.steamId,
              pollsSet: new Set(),
              mvpVotes: 0,
              ptwVotes: 0,
              lastVotedAt: v.votedAt,
              votes: [],
            });
          }
          const u = byUser.get(v.userId);
          u.pollsSet.add(poll.pollId);
          if (poll.type === 'mvp') u.mvpVotes += 1;
          if (poll.type === 'ptw') u.ptwVotes += 1;
          if (Date.parse(v.votedAt) >= Date.parse(u.lastVotedAt)) {
            u.lastVotedAt = v.votedAt;
            u.nickname = v.nickname;
          }
          u.votes.push({
            pollId: poll.pollId,
            pollTitle: poll.title,
            pollType: poll.type,
            optionId: v.optionId,
            optionLabel: v.optionLabel,
            votedAt: v.votedAt,
          });
        }
      }

      participants.sort((a, b) => Date.parse(b.votedAt) - Date.parse(a.votedAt));
      const userParticipation = [...byUser.values()]
        .map(u => ({
          userId: u.userId,
          nickname: u.nickname,
          emailPrefix: u.emailPrefix,
          steamId: u.steamId,
          totalPollsVoted: u.pollsSet.size,
          mvpVotes: u.mvpVotes,
          ptwVotes: u.ptwVotes,
          lastVotedAt: u.lastVotedAt,
          votes: u.votes.sort((a, b) => Date.parse(b.votedAt) - Date.parse(a.votedAt)),
        }))
        .sort((a, b) => b.totalPollsVoted - a.totalPollsVoted || Date.parse(b.lastVotedAt) - Date.parse(a.lastVotedAt));

      return {
        success: true,
        httpStatus: 200,
        pollId: cleanPollId,
        edition: edition || 'COPA_JUNGE_7',
        totalVotesCast: participants.length,
        uniqueUsersCount: userParticipation.length,
        participants,
        userParticipation,
      };
    },
  };
}

/**
 * Supabase REST RPC store adapter for production Edge Function / Vercel Serverless Function.
 */
function createSupabasePollsStore({
  supabaseUrl,
  supabaseKey,
  fallbackStore = null,
  fetchImpl = globalThis.fetch,
} = {}) {
  async function callRpc(fnName, args, bearerToken = null, fallbackFn = null) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      apikey: supabaseKey,
    };
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    } else if (typeof supabaseKey === 'string' && supabaseKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }
    const res = await fetchImpl(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if ((res.status === 404 || data?.code === 'PGRST202') && typeof fallbackFn === 'function') {
        return fallbackFn();
      }
      return {
        success: false,
        httpStatus: res.status === 401 ? 401 : 500,
        error: {
          code: res.status === 401 ? 'AUTH_REQUIRED' : 'INTERNAL_ERROR',
          message: data?.message || 'Erro ao comunicar com o banco de enquetes.',
          details: null,
        },
      };
    }
    return data;
  }

  return {
    async createPoll({payload, apiKey, idempotencyKey, bearerToken = null, user = null}) {
      return callRpc(
        'cj7_polls_create',
        {
          p_payload: payload,
          p_api_key: apiKey || null,
          p_idempotency_key: idempotencyKey || null,
        },
        bearerToken,
        fallbackStore ? () => fallbackStore.createPoll({payload, apiKey, idempotencyKey, user}) : null
      );
    },
    async getPoll({pollId, apiKey, bearerToken = null, user = null}) {
      return callRpc(
        'cj7_polls_get',
        {p_poll_id: parseUrl(pollId) || pollId, p_api_key: apiKey || null},
        bearerToken,
        fallbackStore ? () => fallbackStore.getPoll({pollId, apiKey, user}) : null
      );
    },
    async closePoll({pollId, payload = {}, apiKey, bearerToken = null, user = null}) {
      return callRpc(
        'cj7_polls_close',
        {
          p_poll_id: parseUrl(pollId) || pollId,
          p_payload: payload || {},
          p_api_key: apiKey || null,
        },
        bearerToken,
        fallbackStore ? () => fallbackStore.closePoll({pollId, payload, apiKey, user}) : null
      );
    },
    async votePoll({pollId, optionId, bearerToken = null, user = null}) {
      if ((!bearerToken && !user?.id) || user?.isAnonymous) {
        return {
          success: false,
          httpStatus: 401,
          error: {code: 'AUTH_REQUIRED', message: 'Entre na sua conta Copa Junge para votar.', details: null},
        };
      }
      return callRpc(
        'cj7_polls_vote',
        {p_poll_id: parseUrl(pollId) || pollId, p_option_id: optionId},
        bearerToken,
        fallbackStore ? () => fallbackStore.votePoll({pollId, optionId, user}) : null
      );
    },
    async listPolls({edition = null, type = null, apiKey = null, bearerToken = null, user = null}) {
      return callRpc(
        'cj7_polls_list',
        {p_edition: edition, p_type: type, p_api_key: apiKey || null},
        bearerToken,
        fallbackStore ? () => fallbackStore.listPolls({edition, type, apiKey, user}) : null
      );
    },
    async getParticipants({pollId = null, edition = null, apiKey = null, bearerToken = null, user = null}) {
      return callRpc(
        'cj7_polls_participants',
        {p_poll_id: pollId, p_edition: edition, p_api_key: apiKey || null},
        bearerToken,
        fallbackStore ? () => fallbackStore.getParticipants({pollId, edition, apiKey, user}) : null
      );
    },
  };
}

/**
 * Unified Web Fetch API handler (`Request => Promise<Response>`) for both Supabase Edge Functions and Vercel Serverless.
 */
function createPollsHttpHandler({
  store = null,
  resolveUser = null,
  rateLimits = {},
  clock = () => Date.now(),
} = {}) {
  const activeStore = store || createInMemoryPollsStore({clock});
  const buckets = new Map();

  function checkRateLimit(bucketKey, maxRequests, windowMs) {
    const now = clock();
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const key = `${bucketKey}:${windowStart}`;
    const current = (buckets.get(key) || 0) + 1;
    buckets.set(key, current);
    if (current > maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
      return {limited: true, retryAfter};
    }
    return {limited: false, retryAfter: 0};
  }

  function jsonResponse(body, status = 200, extraHeaders = {}) {
    const cleanBody = {...body};
    delete cleanBody.httpStatus;
    return new Response(JSON.stringify(cleanBody), {
      status,
      headers: {...RESPONSE_HEADERS, ...extraHeaders},
    });
  }

  function extractRouteSegments(url) {
    const pathParam = url.searchParams.get('path');
    if (pathParam) {
      return pathParam.split('/').filter(Boolean);
    }
    const cleaned = url.pathname
      .replace(/^\/functions\/v1\/polls\/?/i, '')
      .replace(/^\/api\/polls\/?/i, '')
      .replace(/^\/polls\/?/i, '');
    return cleaned.split('/').filter(Boolean);
  }

  return async function handleRequest(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {status: 204, headers: RESPONSE_HEADERS});
    }

    const url = new URL(request.url, 'https://www.copajunge.games');
    const segments = extractRouteSegments(url);
    const apiKey = request.headers.get('x-api-key') || request.headers.get('X-API-Key') || null;
    const idempotencyKey = request.headers.get('idempotency-key') || request.headers.get('Idempotency-Key') || null;
    const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    const user = typeof resolveUser === 'function'
      ? await resolveUser({bearerToken, request})
      : null;

    // 1. POST /api/polls -> Create Poll
    if (request.method === 'POST' && segments.length === 0) {
      const rl = checkRateLimit(`create:${apiKey || clientIp}`, rateLimits.createMax ?? 30, 5 * 60 * 1000);
      if (rl.limited) {
        return jsonResponse(
          {success: false, error: {code: 'RATE_LIMITED', message: 'Limite de requisições excedido.', details: null}},
          429,
          {'Retry-After': String(rl.retryAfter)}
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(
          {success: false, error: {code: 'INVALID_PAYLOAD', message: 'JSON malformado.', details: null}},
          400
        );
      }

      const res = await activeStore.createPoll({payload: body, apiKey, idempotencyKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 201 : 400));
    }

    // 2. GET /api/polls -> List Polls (Public / Admin / HUD)
    if (request.method === 'GET' && segments.length === 0) {
      const edition = url.searchParams.get('edition') || null;
      const type = url.searchParams.get('type') || null;
      const res = await activeStore.listPolls({edition, type, apiKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 403));
    }

    // 3. GET /api/polls/participants -> Edition-wide participation report
    if (request.method === 'GET' && segments.length === 1 && segments[0] === 'participants') {
      const edition = url.searchParams.get('edition') || null;
      const pollId = url.searchParams.get('pollId') || null;
      const res = await activeStore.getParticipants({pollId, edition, apiKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 403));
    }

    // 4. GET /api/polls/:pollId -> Read Poll Snapshot
    if (request.method === 'GET' && segments.length === 1) {
      const pollId = segments[0];
      const limitMax = apiKey ? (rateLimits.readHudMax ?? 120) : (rateLimits.readPublicMax ?? 60);
      const rl = checkRateLimit(`read:${pollId}:${apiKey ? 'hud' : clientIp}`, limitMax, 60 * 1000);
      if (rl.limited) {
        return jsonResponse(
          {success: false, error: {code: 'RATE_LIMITED', message: 'Limite de requisições excedido.', details: null}},
          429,
          {'Retry-After': String(rl.retryAfter)}
        );
      }

      const res = await activeStore.getPoll({pollId, apiKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 404));
    }

    // 5. PUT /api/polls/:pollId or PUT|POST /api/polls/:pollId/close -> Close Poll / Update Deadline
    if (
      (request.method === 'PUT' && (segments.length === 1 || (segments.length === 2 && segments[1] === 'close'))) ||
      (request.method === 'POST' && segments.length === 2 && segments[1] === 'close')
    ) {
      const pollId = segments[0];
      let body = {};
      const rawText = await request.text();
      if (rawText.trim()) {
        try {
          body = JSON.parse(rawText);
        } catch {
          return jsonResponse(
            {success: false, error: {code: 'INVALID_PAYLOAD', message: 'JSON malformado.', details: null}},
            400
          );
        }
      }

      const res = await activeStore.closePoll({pollId, payload: body, apiKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 400));
    }

    // 6. POST /api/polls/:pollId/vote -> Cast Authenticated Vote
    if (request.method === 'POST' && segments.length === 2 && segments[1] === 'vote') {
      if ((!bearerToken && (!user || !user.id)) || (typeof resolveUser === 'function' && (!user || !user.id || user.isAnonymous))) {
        return jsonResponse(
          {
            success: false,
            error: {code: 'AUTH_REQUIRED', message: 'Entre na sua conta Copa Junge para votar.', details: null},
          },
          401
        );
      }

      const pollId = segments[0];
      const rl = checkRateLimit(`vote:${pollId}:${user?.id || clientIp}`, rateLimits.voteMax ?? 10, 60 * 1000);
      if (rl.limited) {
        return jsonResponse(
          {success: false, error: {code: 'RATE_LIMITED', message: 'Limite de tentativas de voto excedido.', details: null}},
          429,
          {'Retry-After': String(rl.retryAfter)}
        );
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(
          {success: false, error: {code: 'INVALID_PAYLOAD', message: 'JSON malformado.', details: null}},
          400
        );
      }

      const res = await activeStore.votePoll({
        pollId,
        optionId: body?.optionId,
        user,
        bearerToken,
      });
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 400));
    }

    // 7. GET /api/polls/:pollId/participants -> Poll Participation Report
    if (request.method === 'GET' && segments.length === 2 && segments[1] === 'participants') {
      const pollId = segments[0];
      const edition = url.searchParams.get('edition') || null;
      const res = await activeStore.getParticipants({pollId, edition, apiKey, user, bearerToken});
      return jsonResponse(res, res.httpStatus || (res.success ? 200 : 403));
    }

    return jsonResponse(
      {success: false, error: {code: 'POLL_NOT_FOUND', message: 'Rota de enquete não encontrada.', details: null}},
      404
    );
  };
}

/**
 * HUD Provider helper functions matching Section 8.2 of docs/api/polls-api.md (`create`, `read`, `close`).
 */
async function create(input, apiKey, baseUrl = DEFAULT_POLLS_BASE_URL, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({
      title: input.title,
      type: input.type ?? 'mvp',
      options: input.options,
      durationSeconds: input.durationSeconds,
      deadlineAt: input.deadlineAt,
      hideResultsUntilClosed: input.hideResultsUntilClosed ?? true,
      ...(input.metadata ? {metadata: input.metadata} : {}),
    }),
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao criar enquete (HTTP ${res.status})`);
  }
  return body.poll;
}

async function read(pollIdOrUrl, apiKey, baseUrl = DEFAULT_POLLS_BASE_URL, fetchImpl = globalThis.fetch) {
  const pollId = parseUrl(pollIdOrUrl);
  if (!pollId) {
    throw new Error('Link ou ID de enquete Copa Junge inválido.');
  }
  const headers = {Accept: 'application/json'};
  if (apiKey) headers['X-API-Key'] = apiKey;
  const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(pollId)}`, {
    method: 'GET',
    headers,
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao ler enquete (HTTP ${res.status})`);
  }
  return body.poll;
}

async function close(pollIdOrUrl, apiKey, deadlineAt, baseUrl = DEFAULT_POLLS_BASE_URL, fetchImpl = globalThis.fetch) {
  const pollId = parseUrl(pollIdOrUrl);
  if (!pollId) {
    throw new Error('Link ou ID de enquete Copa Junge inválido.');
  }
  const res = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(pollId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({
      status: 'closed',
      ...(deadlineAt !== undefined ? {deadlineAt} : {}),
    }),
  });
  const body = await res.json();
  if (!res.ok || !body?.success) {
    throw new Error(body?.error?.message || `Falha ao fechar enquete (HTTP ${res.status})`);
  }
  return body.poll;
}


const SUPABASE_URL = process.env.SUPABASE_URL || "https://ofutztjbepyurgcvhegn.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0";

async function resolveSupabaseUser({ bearerToken }) {
  if (!bearerToken) return null;
  try {
    const res = await fetch(`${SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${bearerToken}`,
      },
    });
    if (!res.ok) return null;
    const u = await res.json();
    if (!u || !u.id) return null;
    const meta = u.user_metadata || {};
    const appMeta = u.app_metadata || {};
    const email = String(u.email || "").trim().toLowerCase();
    const envAdminEmails = String(process.env.POLLS_ADMIN_EMAILS || "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    const isAdmin =
      appMeta.is_admin === true ||
      appMeta.role === "admin" ||
      envAdminEmails.includes(email);
    return {
      id: u.id,
      email: u.email || "",
      username: String(meta.username || "").trim() || null,
      nickname: String(meta.username || meta.nickname || meta.steam_username || "").trim() || null,
      steamId: String(meta.steam_id || meta.steamId || "").trim() || null,
      isAnonymous: Boolean(u.is_anonymous),
      isAdmin,
    };
  } catch {
    return null;
  }
}

const fallbackInMemoryStore = createInMemoryPollsStore({
  allowedKeyHashes: [DEFAULT_HUD_KEY_SHA256],
  expectedPlainKey: process.env.POLLS_HUD_API_KEY || null,
});

const defaultStore =
  process.env.CJ7_POLLS_IN_MEMORY === "1"
    ? fallbackInMemoryStore
    : createSupabasePollsStore({
        supabaseUrl: SUPABASE_URL,
        supabaseKey: SUPABASE_KEY,
        fallbackStore: fallbackInMemoryStore,
      });

const fetchHandler = createPollsHttpHandler({
  store: defaultStore,
  resolveUser: resolveSupabaseUser,
});

module.exports = async function handler(req, res) {
  try {
    if (typeof req?.url === "string" && typeof req?.headers?.get === "function") {
      return await fetchHandler(req);
    }

    const protocol = (req.headers && req.headers["x-forwarded-proto"]) || "https";
    const host = (req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "www.copajunge.games";
    const fullUrl = new URL(req.url || "/api/polls", `${protocol}://${host}`);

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

    const webRes = await fetchHandler(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const text = await webRes.text();
    res.end(text);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({
      success: false,
      error: { code: "INTERNAL_ERROR", message: err?.message || "Erro interno na rota de enquetes.", details: null }
    }));
  }
};
