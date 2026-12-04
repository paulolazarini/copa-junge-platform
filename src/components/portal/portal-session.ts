'use client';

/**
 * Sessão de autenticação do header — porta fiel do formato legado
 * (services/auth-session.js + modules/admin-access.js):
 *   - storage localStorage "cj7_supabase_auth_session"
 *     { access_token, refresh_token?, expires_at?, user?{ id, email, user_metadata{ username, steam_avatar_url } } }
 *   - eventos cj7:account-updated / cj7:session-ended (mesma máquina de eventos do legado)
 *   - signOut: limpa storage, emite eventos e revoga no Supabase (best-effort)
 *   - admin: isAdminSession/verifyAdminSession (ADMIN_EMAIL do legado)
 * A renovação proativa de token (monitorSession/sessionFetch) fica fora do
 * escopo do header — ver PORT_NOTES.md.
 */

import { useEffect, useState } from 'react';

export const AUTH_STORAGE_KEY = 'cj7_supabase_auth_session';

export const DEFAULT_SUPABASE_CONFIG = {
  url: 'https://ofutztjbepyurgcvhegn.supabase.co',
  publishableKey: 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0',
} as const;

const ADMIN_EMAIL = 'admin@example.com';

export interface PortalSessionUser {
  id?: string;
  email?: string;
  user_metadata?: {
    username?: string;
    steam_avatar_url?: string;
  };
}

export interface PortalSession {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  user?: PortalSessionUser;
}

function dispatchPortalEvent(name: string): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try { window.dispatchEvent(new Event(name)); } catch { /* noop */ }
}

function isPortalSession(value: unknown): value is PortalSession {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.access_token === 'string' && record.access_token.length > 0;
}

function storedSession(): PortalSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPortalSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function sessionExpiresAt(session: PortalSession): number {
  let expires = Number(session?.expires_at) || Infinity;
  if (expires < 1e12) expires *= 1000;
  try {
    const payload = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown };
    const exp = Number(payload.exp);
    if (Number.isFinite(exp)) expires = Math.min(expires, exp * 1000);
  } catch { /* payload opaco: mantém expires_at */ }
  return expires;
}

export function readPortalSession(): PortalSession | null {
  const session = storedSession();
  if (!session) return null;
  const expired = sessionExpiresAt(session) <= Date.now();
  if (expired) {
    // Mantém representação temporária para evitar flicker na UI (renovação é
    // responsabilidade dos serviços de auth; sem refresh_token a sessão expira).
    if (session.refresh_token) return session;
    try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* noop */ }
    dispatchPortalEvent('cj7:session-ended');
    dispatchPortalEvent('cj7:account-updated');
    return null;
  }
  return session;
}

export async function signOutPortalSession(): Promise<{ revoked: boolean }> {
  const session = storedSession();
  if (!session?.access_token) return { revoked: false };
  try { localStorage.removeItem(AUTH_STORAGE_KEY); } catch { /* noop */ }
  dispatchPortalEvent('cj7:session-ended');
  dispatchPortalEvent('cj7:account-updated');
  try {
    const response = await fetch(`${DEFAULT_SUPABASE_CONFIG.url}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: {
        apikey: DEFAULT_SUPABASE_CONFIG.publishableKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    });
    return { revoked: response.ok };
  } catch {
    return { revoked: false };
  }
}

export function isAdminSession(session: PortalSession | null): boolean {
  return Boolean(
    session?.access_token
    && typeof session.user?.email === 'string'
    && session.user.email.trim().toLowerCase() === ADMIN_EMAIL,
  );
}

export async function verifyAdminSession(session: PortalSession | null): Promise<boolean> {
  if (!isAdminSession(session) || !session) return false;
  try {
    const response = await fetch(`${DEFAULT_SUPABASE_CONFIG.url}/auth/v1/user`, {
      cache: 'no-store',
      headers: {
        apikey: DEFAULT_SUPABASE_CONFIG.publishableKey,
        Authorization: `Bearer ${session.access_token}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    const user = await response.json() as { id?: string; email?: string };
    return user.id === session.user?.id
      && typeof user.email === 'string'
      && user.email.trim().toLowerCase() === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

/** Sessão reativa do header: boot + cj7:account-updated/session-ended + storage cross-tab. */
export function usePortalSession(): PortalSession | null {
  const [session, setSession] = useState<PortalSession | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => {
      if (alive) setSession(readPortalSession());
    };
    read();
    window.addEventListener('cj7:account-updated', read);
    window.addEventListener('cj7:session-ended', read);
    const onStorage = (event: StorageEvent) => {
      if (event.key === AUTH_STORAGE_KEY || event.key === null) read();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      alive = false;
      window.removeEventListener('cj7:account-updated', read);
      window.removeEventListener('cj7:session-ended', read);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return session;
}
