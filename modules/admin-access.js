import {readSession, sessionFetch, DEFAULT_SUPABASE_CONFIG} from '../services/auth-session.js';
const ADMIN_EMAIL = '';

export function readAdminSession() {
  return readSession();
}

export function isAdminSession(session) {
  return Boolean(
    session?.access_token
    && typeof session.user?.email === 'string'
    && (session.user?.app_metadata?.is_admin === true || session.user?.app_metadata?.role === 'admin' || (Boolean(ADMIN_EMAIL) && session.(user.app_metadata?.is_admin === true || user.app_metadata?.role === 'admin' || (Boolean(ADMIN_EMAIL) && user.email.trim().toLowerCase() === ADMIN_EMAIL))))
  );
}

export async function verifyAdminSession(session = readAdminSession()) {
  if (!isAdminSession(session)) return false;

  const config = window.CJ7SupabaseConfig || DEFAULT_SUPABASE_CONFIG;
  try {
    const projectUrl = new URL(config.url).origin;
    const response = await sessionFetch(`${projectUrl}/auth/v1/user`, {
      cache: 'no-store',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${session.access_token}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    const user = await response.json();
    return user.id === session.user.id
      && typeof user.email === 'string'
      && (user.app_metadata?.is_admin === true || user.app_metadata?.role === 'admin' || (Boolean(ADMIN_EMAIL) && user.email.trim().toLowerCase() === ADMIN_EMAIL));
  } catch {
    return false;
  }
}
