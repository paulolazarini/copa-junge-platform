export const AUTH_SESSION_KEY = 'cj7_supabase_auth_session';
const MONITOR_SESSION_KEY = Symbol.for('cj7.auth-session.monitor-session');
const ORIGINAL_FETCH_KEY = Symbol.for('cj7.auth-session.original-fetch');

export const DEFAULT_SUPABASE_CONFIG = {
  url: 'https://ofutztjbepyurgcvhegn.supabase.co',
  publishableKey: 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0',
};

export function isPublicSupabaseApiKey(value) {
  if (typeof value !== 'string' || !value || value.startsWith('sb_secret_')) return false;
  const parts = value.split('.');
  if (parts.length !== 3) return true;
  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')));
    return claims.role !== 'service_role';
  } catch { return true; }
}

const SESSION_ERRORS = new Set([
  'bad_jwt',
  'session_expired',
  'session_not_found',
  'refresh_token_not_found',
  'refresh_token_already_used',
  'user_not_found',
  'user_banned',
  'PGRST301',
  'PGRST303',
  'invalid_grant',
]);

function dispatchAuthEvent(eventName) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try { window.dispatchEvent(new Event(eventName)); } catch {}
  }
}

export function getSupabaseConfig(overrideConfig) {
  if (overrideConfig?.url && overrideConfig?.publishableKey) {
    return overrideConfig;
  }
  const globalCfg = globalThis.CJ7SupabaseConfig || (typeof window !== 'undefined' ? window.CJ7SupabaseConfig : undefined);
  if (globalCfg?.url && globalCfg?.publishableKey) {
    return globalCfg;
  }
  return DEFAULT_SUPABASE_CONFIG;
}

function storedSession(storage = globalThis.localStorage) {
  try { return JSON.parse(storage?.getItem(AUTH_SESSION_KEY)) || null; } catch { return null; }
}

export function sessionExpiresAt(session) {
  let expires = Number(session?.expires_at) || Infinity;
  if (expires < 1e12) expires *= 1000;
  try {
    const payload = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (Number.isFinite(payload.exp)) expires = Math.min(expires, payload.exp * 1000);
  } catch {}
  return expires;
}

export function clearSession(token, storage = globalThis.localStorage) {
  const current = storedSession(storage);
  if (!current || (token && current.access_token !== token)) return;
  try { storage?.removeItem(AUTH_SESSION_KEY); } catch {}
  dispatchAuthEvent('cj7:session-ended');
  dispatchAuthEvent('cj7:account-updated');
}

// Clear immediately; a late response must never end a replacement login.
export async function signOutSession(options = {}) {
  const storage = options.storage || globalThis.localStorage;
  const session = storedSession(storage);
  if (!session?.access_token) return;
  const config = getSupabaseConfig(options.config);
  const request = unwrapFetch(options.fetch || globalThis.fetch);
  clearSession(session.access_token, storage);
  try {
    const response = await invokeFetch(request, `${config.url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: {apikey: config.publishableKey, Authorization: `Bearer ${session.access_token}`},
    });
    return {revoked: response.ok};
  } catch {
    return {revoked: false};
  }
}

let activeRefresh = null;

function invokeFetch(request, input, init) {
  const monitor = globalThis[MONITOR_SESSION_KEY];
  if (!monitor?.wrapper) return request(input, init);

  // A caller may have captured a bound copy of the global wrapper. Keep auth's
  // own network requests outside that wrapper while preserving its error path.
  monitor.bypassDepth++;
  try {
    return request(input, init);
  } finally {
    monitor.bypassDepth--;
  }
}

function unwrapFetch(request) {
  let current = request;
  const seen = new Set();
  while (typeof current === 'function' && current[ORIGINAL_FETCH_KEY] && !seen.has(current)) {
    seen.add(current);
    current = current[ORIGINAL_FETCH_KEY];
  }
  return current;
}

async function doRefreshSession(options = {}) {
  const storage = options.storage || globalThis.localStorage;
  const minRemainingMs = options.minRemainingMs ?? 60000;
  const current = storedSession(storage);
  if (!current?.refresh_token) {
    throw new Error('Sessão inexistente ou sem token de renovação.');
  }

  // Se outra aba já atualizou e o token vence em mais de minRemainingMs, adota o novo token imediatamente sem custo de rede
  const remaining = sessionExpiresAt(current) - Date.now();
  if (!options.force && remaining > minRemainingMs) {
    return current;
  }

  const cfg = getSupabaseConfig(options.config);
  const projectUrl = new URL(cfg.url).origin;
  // Always use the plain network fetch: going through the session wrapper
  // (sessionFetch -> readSession -> refreshSession) can recurse forever.
  const request = unwrapFetch(options.fetch || globalThis[MONITOR_SESSION_KEY]?.request || globalThis.fetch.bind(globalThis));
  const requestRefreshToken = current.refresh_token;
  const currentAccessToken = current.access_token;

  let response;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      response = await invokeFetch(request, `${projectUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: cfg.publishableKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: requestRefreshToken }),
        signal: controller?.signal,
      });
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch (networkError) {
    // Erros transitórios de rede / timeout / offline: mantém sessão intacta e propaga erro sem deslogar
    throw networkError;
  }

  if (!response.ok) {
    let data;
    try { data = await response.json(); } catch {}
    const status = response.status;
    const errorCode = data?.error_code || data?.code || data?.error;
    const isDefinitive = (status === 400 || status === 401 || status === 403) &&
      (SESSION_ERRORS.has(errorCode) || errorCode === 'invalid_grant' || !errorCode);

    if (isDefinitive) {
      clearSession(currentAccessToken, storage);
    }

    const error = new Error(data?.message || data?.error_description || data?.msg || 'Falha ao renovar sessão.');
    error.status = status;
    error.code = errorCode;
    throw error;
  }

  const data = await response.json();
  const latest = storedSession(storage);
  // Nunca recria uma sessão removida durante o refresh (por exemplo, após logout).
  if (!latest) return null;
  // Se outra aba, login ou logout substituiu a sessão durante a requisição,
  // respeita a sessão atual e descarta a resposta antiga.
  if (latest.access_token !== currentAccessToken || latest.refresh_token !== requestRefreshToken) {
    return sessionExpiresAt(latest) > Date.now() ? latest : null;
  }

  const expiresIn = Number(data.expires_in) || 3600;
  const updated = {
    ...current,
    user: data.user || current.user,
    access_token: data.access_token,
    refresh_token: data.refresh_token || current.refresh_token,
    expires_at: Date.now() + expiresIn * 1000,
  };

  try {
    storage?.setItem(AUTH_SESSION_KEY, JSON.stringify(updated));
  } catch {}

  dispatchAuthEvent('cj7:account-updated');
  return updated;
}

export function refreshSession(options = {}) {
  const storage = options.storage || globalThis.localStorage;
  const minRemainingMs = options.minRemainingMs ?? 60000;
  const current = storedSession(storage);
  if (!current?.refresh_token) {
    return Promise.reject(new Error('Sessão inexistente ou sem token de renovação.'));
  }

  const remaining = sessionExpiresAt(current) - Date.now();
  if (!options.force && remaining > minRemainingMs) {
    return Promise.resolve(current);
  }

  const tokenKey = current.refresh_token;
  if (activeRefresh && activeRefresh.token === tokenKey) {
    return activeRefresh.promise;
  }

  // Registra o single-flight antes de iniciar doRefreshSession: fetch wrappers
  // podem reentrar sincronamente antes do primeiro await da renovação.
  const promise = Promise.resolve().then(() => doRefreshSession(options)).finally(() => {
    if (activeRefresh && activeRefresh.token === tokenKey) {
      activeRefresh = null;
    }
  });

  activeRefresh = { token: tokenKey, promise };
  return promise;
}

export function readSession(storage = globalThis.localStorage, options = {}) {
  const session = storedSession(storage);
  if (!session) return null;
  const expired = sessionExpiresAt(session) <= Date.now();
  if (expired) {
    if (session.refresh_token) {
      // Dispara renovação em segundo plano e mantém representação temporária para evitar flicker na UI.
      // Nunca inicia nova renovação enquanto outra está em andamento (evita recursão).
      if (options.refresh !== false && !activeRefresh) {
        const request = options.fetch || globalThis[MONITOR_SESSION_KEY]?.request;
        refreshSession({storage, ...(request ? {fetch: request} : {})}).catch(() => {});
      }
      return session;
    }
    clearSession(session.access_token, storage);
    return null;
  }
  return session;
}

function setAuthHeader(init, authValue) {
  if (!init) return { headers: { Authorization: authValue } };
  if (!init.headers) return { ...init, headers: { Authorization: authValue } };
  if (init.headers instanceof Headers) {
    const copy = new Headers(init.headers);
    copy.set('Authorization', authValue);
    return { ...init, headers: copy };
  }
  if (Array.isArray(init.headers)) {
    return {
      ...init,
      headers: [...init.headers.filter(([k]) => k.toLowerCase() !== 'authorization'), ['Authorization', authValue]],
    };
  }
  return {
    ...init,
    headers: { ...init.headers, Authorization: authValue },
  };
}

export async function sessionFetch(input, init, request = globalThis.fetch, sessionOptions = {}) {
  request = unwrapFetch(request);
  const storage = globalThis.localStorage;
  const url = new URL(input instanceof Request ? input.url : input, globalThis.location?.origin);
  const isRefreshRequest = url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token';
  // Refresh requests issued while a refresh is in flight are auth's own traffic: send them
  // as plain fetch so they never re-enter readSession/refreshSession.
  if (isRefreshRequest && activeRefresh) return invokeFetch(request, input, init);
  let requestedRefreshToken = null;
  if (isRefreshRequest) {
    try {
      const body = init?.body !== undefined ? JSON.parse(init.body) : input instanceof Request ? await input.clone().json() : null;
      requestedRefreshToken = body?.refresh_token;
    } catch {}
  }

  // Token refresh requests must not call effectful readSession before being
  // recognized; ordinary requests use a pure read and refresh below if needed.
  let current = isRefreshRequest ? storedSession(storage) : readSession(storage, {refresh: false});
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  const authHeader = headers.get('Authorization');
  let authenticated = Boolean(current?.access_token && authHeader === `Bearer ${current.access_token}`);
  const refreshing = isRefreshRequest && requestedRefreshToken === current?.refresh_token;

  let effectiveInit = init;
  let effectiveInput = input;

  // 1. Renovação proativa se o token for expirar em menos de 30 segundos
  if (authenticated && current?.refresh_token && !refreshing && sessionExpiresAt(current) - Date.now() < 30000) {
    try {
      const refreshed = await refreshSession({ config: sessionOptions.config, fetch: request, storage, force: true });
      if (refreshed?.access_token) {
        current = refreshed;
        authenticated = true;
        effectiveInit = setAuthHeader(effectiveInit, `Bearer ${current.access_token}`);
        if (effectiveInput instanceof Request) {
          const reqHeaders = new Headers(effectiveInput.headers);
          reqHeaders.set('Authorization', `Bearer ${current.access_token}`);
          effectiveInput = new Request(effectiveInput, { headers: reqHeaders });
        }
      }
    } catch {}

    // Do not send an old request after logout or a session replacement that
    // happened while the proactive refresh was in flight.
    const latest = storedSession(storage);
    if (!latest || latest.access_token !== current?.access_token) {
      return new Response(JSON.stringify({code:'session_ended',message:'Sessão encerrada.'}), {
        status: 401,
        headers: {'Content-Type':'application/json'},
      });
    }
  }

  let response = await invokeFetch(request, effectiveInput, effectiveInit);

  // 2. Auto-retry se receber 401 ou PGRST301 em requisição autenticada
  if (!response.ok && authenticated && !refreshing && current?.refresh_token) {
    let data;
    try { data = await response.clone().json(); } catch {}
    const code = data?.error_code || data?.code || data?.error;
    const isAuthExpired = response.status === 401 || code === 'PGRST301' || code === 'bad_jwt';

    if (isAuthExpired) {
      try {
        const refreshed = await refreshSession({ config: sessionOptions.config, fetch: request, storage, force: true });
        if (refreshed?.access_token && refreshed.access_token !== current.access_token) {
          current = refreshed;
          const retryInit = setAuthHeader(effectiveInit, `Bearer ${current.access_token}`);
          let retryInput = effectiveInput;
          if (retryInput instanceof Request) {
            const reqHeaders = new Headers(retryInput.headers);
            reqHeaders.set('Authorization', `Bearer ${current.access_token}`);
            retryInput = new Request(retryInput, { headers: reqHeaders });
          }
          const retryResponse = await invokeFetch(request, retryInput, retryInit);
          if (retryResponse.ok) {
            return retryResponse;
          }
          response = retryResponse;
        }
      } catch {}
    }
  }

  // 3. Limpeza de sessão para erros definitivos de autenticação não recuperados
  if (!response.ok && (authenticated || refreshing)) {
    let data;
    try { data = await response.clone().json(); } catch {}
    const code = data?.error_code || data?.code || data?.error;
    if ((authenticated && response.status === 401) || SESSION_ERRORS.has(code) || code === 'invalid_grant') {
      clearSession(current?.access_token, storage);
    }
  }

  return response;
}

export function monitorSession() {
  const existing = globalThis[MONITOR_SESSION_KEY];
  if (existing) {
    existing.schedule();
    return existing;
  }

  let timer;
  const request = globalThis.fetch.bind(globalThis);
  const monitor = {request, wrapper: null, bypassDepth: 0, schedule: null};
  globalThis[MONITOR_SESSION_KEY] = monitor;

  function schedule() {
    clearTimeout(timer);
    const session = storedSession(globalThis.localStorage);
    if (!session) return;
    const expiresAt = sessionExpiresAt(session);
    const now = Date.now();
    const remaining = expiresAt - now;

    if (!session.refresh_token) {
      if (remaining <= 0) {
        clearSession(session.access_token);
        return;
      }
      timer = setTimeout(schedule, Math.min(Math.max(remaining, 0), 2147483647));
      return;
    }

    // Renovação proativa 5 minutos antes da expiração
    const proactiveDelay = remaining - 5 * 60 * 1000;
    if (proactiveDelay <= 0) {
      refreshSession({fetch: request}).catch(() => {});
      // Se falhar temporariamente (ex: offline), checa novamente em 30 segundos
      timer = setTimeout(schedule, 30000);
    } else {
      timer = setTimeout(async () => {
        try {
          await refreshSession({fetch: request});
        } catch {}
        schedule();
      }, Math.min(proactiveDelay, 2147483647));
    }
  }

  monitor.schedule = schedule;
  // shortcut: inline pages use global fetch; remove this guard when their Supabase calls move into services.
  const wrapper = (input, init) => {
    if (monitor.bypassDepth > 0) return request(input, init);
    const url = new URL(input instanceof Request ? input.url : input, location.origin);
    const configured = (typeof window !== 'undefined' ? window.CJ7SupabaseConfig?.url : undefined) || DEFAULT_SUPABASE_CONFIG.url;
    const supabase = url.hostname.endsWith('.supabase.co') || (configured && url.origin === new URL(configured).origin);
    return supabase ? sessionFetch(input, init, request) : request(input, init);
  };
  Object.defineProperty(wrapper, ORIGINAL_FETCH_KEY, {value: request});
  monitor.wrapper = wrapper;
  globalThis.fetch = wrapper;

  function onWakeOrFocus() {
    const session = storedSession(globalThis.localStorage);
    if (!session?.refresh_token) {
      schedule();
      return;
    }
    const remaining = sessionExpiresAt(session) - Date.now();
    if (remaining <= 5 * 60 * 1000) {
      refreshSession({fetch: request}).catch(() => {});
    }
    schedule();
  }

  window.addEventListener('cj7:account-updated', schedule);
  window.addEventListener('storage', event => {
    if (event.key !== AUTH_SESSION_KEY && event.key !== null) return;
    if (!storedSession(globalThis.localStorage)) {
      dispatchAuthEvent('cj7:session-ended');
    }
    schedule();
  });
  window.addEventListener('focus', onWakeOrFocus);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      onWakeOrFocus();
    }
  });
  schedule();
  return monitor;
}
