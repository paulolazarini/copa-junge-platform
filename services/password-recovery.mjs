// OTPs are sent only to Supabase Auth; never persisted, logged or put in URLs.
export const RECOVERY_RESEND_SECONDS = 60;

function recoveryError(code, retryAfter = 0) {
  return Object.assign(new Error(code), {retryAfter});
}

export function normalizeRecoveryEmail(value) {
  const email = String(value || '').trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw recoveryError('email');
  return email;
}

export function createPasswordRecoveryClient(config, options = {}) {
  const base = new URL(config.url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if ((base.protocol !== 'https:' && !(local && base.protocol === 'http:'))
    || !config.publishableKey || config.publishableKey.startsWith('sb_secret_')) throw recoveryError('config');
  const request = options.fetch || globalThis.fetch.bind(globalThis);
  const now = options.now || Date.now;
  async function call(path, body, token) {
    let response;
    try {
      response = await request(`${base.origin}/auth/v1/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {apikey:config.publishableKey, ...(token ? {Authorization:`Bearer ${token}`} : {}),
          ...(body === undefined ? {} : {'Content-Type':'application/json'})},
        ...(body === undefined ? {} : {body:JSON.stringify(body)}),
        cache:'no-store', signal:AbortSignal.timeout(10000),
      });
    } catch { throw recoveryError('network'); }
    if (!response.ok) {
      let data;
      try { data = await response.json(); } catch {}
      if (response.status === 429) {
        const seconds = Number(response.headers?.get('Retry-After'));
        throw recoveryError('rate', Number.isFinite(seconds) ? Math.max(60, Math.min(seconds, 86400)) : 60);
      }
      if ((data?.error_code || data?.code) === 'captcha_failed') throw recoveryError('captcha');
      throw recoveryError(path === 'verify' ? 'otp' : 'request');
    }
    if (path.startsWith('recover?')) return;
    try { return await response.json(); } catch { throw recoveryError('session'); }
  }
  return {
    async send(email, origin) {
      email = normalizeRecoveryEmail(email);
      const redirect = new URL('/conta?recovery=1', origin);
      await call(`recover?redirect_to=${encodeURIComponent(redirect.href)}`, {email});
    },
    async verify(email, code) {
      email = normalizeRecoveryEmail(email);
      const token = String(code || '').replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) throw recoveryError('otp-format');
      // Request the official recovery flow; Supabase validates email ownership and enforces password-update policies.
      const data = await call('verify', {email, token, type:'recovery'});
      const expiresAt = Math.min(
        Number(data?.expires_at) > 0 ? Number(data.expires_at) * 1000 : Infinity,
        Number(data?.expires_in) > 0 ? now() + Number(data.expires_in) * 1000 : Infinity,
      );
      if (!data?.access_token || !data.refresh_token || !data.user?.id
        || (data.token_type && data.token_type !== 'bearer')
        || !Number.isFinite(expiresAt) || expiresAt <= now()) throw recoveryError('session');
      const user = await call('user', undefined, data.access_token);
      if (expiresAt <= now()) throw recoveryError('session');
      if (!user?.id || user.id !== data.user.id || user.is_anonymous
        || String(user.email || '').toLowerCase() !== email.toLowerCase()) throw recoveryError('identity');
      return {access_token:data.access_token, refresh_token:data.refresh_token,
        expires_at:expiresAt, recovery_pending:true,
        user:{id:user.id, email:user.email, user_metadata:user.user_metadata || {}}};
    },
  };
}
