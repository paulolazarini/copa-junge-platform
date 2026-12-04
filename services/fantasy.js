import {AUTH_SESSION_KEY as AUTH_KEY, isPublicSupabaseApiKey, readSession, sessionFetch, refreshSession} from './auth-session.js';
export {readSession, refreshSession};
const RPCS = new Set(['fantasy_state', 'fantasy_my_score_summary', 'fantasy_create_team', 'fantasy_trade', 'fantasy_captain', 'fantasy_lock', 'fantasy_admin']);
const SAFE_NETWORK_ERROR_NAMES = new Set(['AbortError', 'TimeoutError', 'TypeError']);
const SAFE_NETWORK_ERROR_CODES = new Set(['ECONNABORTED', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND']);

export function validateConfig(config, origin) {
  if (!config?.url || !config?.publishableKey) throw new Error('Pastola indisponível: ambiente não configurado.');
  const url = new URL(config.url);
  const local = host => ['localhost', '127.0.0.1', '[::1]'].includes(host);
  if (local(new URL(origin).hostname) && !local(url.hostname) && config.allowRemote !== true) throw new Error('A validação local exige um Supabase local ou autorização remota explícita.');
  if (url.protocol !== 'https:' && !(local(url.hostname) && url.protocol === 'http:')) throw new Error('Configuração Supabase inválida.');
  if (!isPublicSupabaseApiKey(config.publishableKey)) throw new Error('Use somente chave pública.');
  return {url:url.origin, publishableKey:config.publishableKey};
}

export function createFantasyClient(config, options = {}) {
  const request = options.fetch || globalThis.fetch.bind(globalThis);
  const session = options.session || readSession;
  function persistSession(data) {
    localStorage.setItem(AUTH_KEY, JSON.stringify({user:data.user,access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Date.now()+(data.expires_in||3600)*1000}));
  }
  async function json(path, body, token) {
    let response;
    try {
      response = await sessionFetch(`${config.url}${path}`, {
        method:'POST', cache:'no-store', headers:{'Content-Type':'application/json', apikey:config.publishableKey, Authorization:`Bearer ${token || config.publishableKey}`},
        body:JSON.stringify(body),
      }, request, {config});
    } catch (cause) {
      const diagnostic = {
        name: SAFE_NETWORK_ERROR_NAMES.has(cause?.name) ? cause.name : 'NetworkError',
        ...(SAFE_NETWORK_ERROR_CODES.has(cause?.code) ? {code:cause.code} : {}),
      };
      throw new Error('Pastola indisponível no momento. Tente novamente.', {cause:diagnostic});
    }
    if (response.status === 204) return null;
    const data = await response.json();
    if (!response.ok) {
      const authErrors = {
        over_email_send_rate_limit:'Limite de envio de emails atingido. Aguarde antes de tentar cadastrar ou recuperar a senha novamente.',
        invalid_credentials:'Email ou senha incorretos. Confira os dados ou use "Esqueceu sua senha?".',
        email_not_confirmed:'Confirme seu email pelo link recebido antes de entrar.',
      };
      const authMessage = path.startsWith('/auth/v1/') && (authErrors[data.error_code] || (response.status === 429 ? 'Muitas tentativas de autenticação. Aguarde alguns minutos antes de tentar novamente.' : ''));
      throw new Error(authMessage || data.message || data.error_description || data.msg || 'Não foi possível concluir a operação.');
    }
    return data;
  }
  return {
    rpc(name, args = {}) {
      if (!RPCS.has(name)) return Promise.reject(new Error('Operação da Pastola inválida.'));
      return json(`/rest/v1/rpc/${name}`, args, session()?.access_token);
    },
    async login(email, password) {
      const data = await json('/auth/v1/token?grant_type=password', {email,password});
      persistSession(data);
    },
    async signup(email, password, redirectUrl, signupMetadata = {}) {
      const username = String(signupMetadata.username || '').normalize('NFC').trim();
      if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(username)) throw new Error('Informe um username Copa Junge válido.');
      const data = await json(`/auth/v1/signup?redirect_to=${encodeURIComponent(redirectUrl)}`, {
        email,
        password,
        options:{emailRedirectTo:redirectUrl,email_redirect_to:redirectUrl},
        data:{
          username,
          ...(typeof signupMetadata.steam_username === 'string' ? {steam_username:signupMetadata.steam_username} : {}),
          ...(typeof signupMetadata.steam_profile_url === 'string' ? {steam_profile_url:signupMetadata.steam_profile_url} : {}),
          marketing_email_opt_in: signupMetadata.marketing_email_opt_in === true,
          ...(signupMetadata.marketing_email_opt_in === true ? {marketing_email_consent_version:'cj-email-v1'} : {}),
        },
      });
      if (data.access_token) persistSession(data);
      return data;
    },
    async logout() {
      const token = session()?.access_token;
      try { if (token) await json('/auth/v1/logout', {}, token); } finally { localStorage.removeItem(AUTH_KEY); }
    },
    async refreshSession() {
      return refreshSession({
        config,
        fetch: request,
        storage: globalThis.localStorage,
        minRemainingMs: 30000,
      });
    },
  };
}

export async function loadFantasyClient() {
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const response = await fetch(local?'/fantasy/config.local.json':'/fantasy/config.json', {cache:'no-store'});
  if (!response.ok) throw new Error('Pastola indisponível: ambiente não configurado.');
  const config = validateConfig(await response.json(), location.origin);
  return createFantasyClient(config);
}

export async function loadFantasySeasons(origin) {
  try {
    const response = await fetch(new URL('/data/portal-seasons.json',origin).href, {cache:'no-cache'});
    if (!response.ok) return [];
    return (await response.json()).sort((a,b) => a.order-b.order);
  } catch { return []; }
}
