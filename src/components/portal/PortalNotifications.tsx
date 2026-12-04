'use client';

/**
 * PortalNotifications — porta React do sino de notificações do header legado
 * (modules/portal-notifications.js + modules/apostuca-notifications.mjs).
 * Mesmas chamadas de dados (services/portal-notifications.js):
 *   - RPC portal_notifications(p_before, p_before_key) — leitura, 30 por página;
 *   - RPC portal_notification_read(p_key, p_read) — ESCRITA (marcar lida/não lida
 *     e ao abrir um aviso). Não exercitada em testes — ver cutover-checklist.md.
 * Polling single-flight a cada 15s com backoff (modules/apostuca-notification-poller.mjs),
 * pausado com a aba oculta; reinicia em cj7:account-updated; refaz em "online".
 * Diferença pedida: deslogado o sino aparece e abre o modal "Entrar" compartilhado
 * (o legado escondia o slot).
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortalNotificationsClient } from '../../../services/portal-notifications.js';
import { createNotificationPoller } from '../../../modules/apostuca-notification-poller.mjs';
import { notificationPresentation } from '../../../modules/portal-notification-model.mjs';
import { readSession } from '../../../services/auth-session.js';
import { PortalIcons8Icon } from './PortalIcon';
import '../../styles/portal-notifications.css';

export interface PortalNotice {
  id: string; key?: string; source?: string; kind: string; created_at: string; read_at?: string | null;
  proposal_id?: string; season?: string; phase?: string; round_number?: number;
}
interface Inbox { items: PortalNotice[]; unread_count: number }
type Client = { notifications: (b?: string | null, k?: string | null) => Promise<Inbox>; notificationRead: (k: string, r: boolean) => Promise<boolean> };

const PAGE = 30;
const itemKey = (n: PortalNotice) => n.key || n.id;
const PANEL_ID = 'portal-notifications-panel';

/** Contexto/ícone por tipo (visualContext do legado, ícones em Fluency Systems Regular). */
export function noticeVisual(n: PortalNotice): { context: string; icon: string } {
  if (n.kind === 'fantasy_market_open') return { context: 'Pastola', icon: 'clipboard' };
  if (n.kind === 'pickem_playoffs_open') return { context: 'Pick’ems', icon: 'goal' };
  const icons: Record<string, string> = { invite: 'conference', invite_declined: 'conference', offer: 'chat', counter: 'chat', accept: 'checked-checkbox', cancel: 'time-machine', result_proposed: 'trophy', result_disputed: 'sword', result_confirmed: 'trophy', result_adjudicated: 'shield' };
  return { context: 'Apostuca', icon: icons[n.kind] || 'bell' };
}

function identity(): string | null {
  try {
    const s = readSession(globalThis.localStorage, { refresh: false }) as { access_token?: string; user?: { id?: string } } | null;
    return s?.access_token ? s.user?.id || null : null;
  } catch { return null; }
}

const fmt = (v: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v));

export function PortalNotifications({ signedIn, onLoginRequest }: { signedIn: boolean; onLoginRequest: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PortalNotice[]>([]);
  const [unread, setUnread] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [status, setStatus] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<PortalNotice[]>([]);
  const sigRef = useRef('');
  const genRef = useRef(0);
  const pollerRef = useRef<ReturnType<typeof createNotificationPoller> | null>(null);
  const clientRef = useRef<Client | null>(null);
  const getClient = useCallback((): Client => (clientRef.current ??= createPortalNotificationsClient() as Client), []);

  useEffect(() => { itemsRef.current = items; }, [items]);

  useEffect(() => {
    const poller = createNotificationPoller({
      identity,
      visible: () => document.visibilityState === 'visible',
      fetchInbox: async () => getClient().notifications(),
      onReset() {
        genRef.current++; sigRef.current = ''; itemsRef.current = [];
        setItems([]); setUnread(0); setHasMore(false); setLoadingMore(false); setOpen(false);
        setState('loading'); setStatus(identity() ? 'Carregando notificações…' : '');
      },
      onError() { setState('error'); setStatus('Não foi possível atualizar os avisos. Tentaremos novamente automaticamente.'); },
      onData(data: Inbox) {
        if (!data || !Array.isArray(data.items)) throw new Error('Invalid inbox');
        setState('ready'); setStatus('');
        const next = JSON.stringify(data);
        if (next === sigRef.current) return;
        const changed = sigRef.current !== ''; sigRef.current = next; setUnread(data.unread_count);
        const prev = itemsRef.current, fresh = new Set(data.items.map(itemKey)), overlap = prev.some(n => fresh.has(itemKey(n)));
        let merged: PortalNotice[];
        if (!overlap) { merged = data.items; setLoadingMore(false); setHasMore(data.items.length === PAGE); }
        else { merged = [...data.items, ...prev.filter(n => !fresh.has(itemKey(n)))]; if (merged.length <= PAGE) setHasMore(data.items.length === PAGE); }
        itemsRef.current = merged; setItems(merged);
        if (changed) window.dispatchEvent(new Event('cj7:notifications-updated'));
      },
    });
    pollerRef.current = poller;
    const account = () => void poller.accountChanged();
    const visibility = () => void poller.visibilityChanged();
    const online = () => void poller.refresh();
    window.addEventListener('cj7:account-updated', account);
    window.addEventListener('cj7:session-ended', account);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', online);
    void poller.accountChanged();
    window.dispatchEvent(new Event('cj7:portal-notifications-ready'));
    return () => {
      poller.stop(); genRef.current++;
      window.removeEventListener('cj7:account-updated', account);
      window.removeEventListener('cj7:session-ended', account);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', online);
    };
  }, [getClient]);

  // Sessão muda pelo hook do header: reinicia o poller (mesma semântica de account-updated).
  useEffect(() => { void pollerRef.current?.accountChanged(); }, [signedIn]);

  const position = useCallback(() => {
    const t = toggleRef.current; if (!t) return;
    const r = t.getBoundingClientRect(), width = Math.min(400, innerWidth - 24);
    setPos({ left: Math.min(Math.max(12, r.right - width), innerWidth - width - 12), top: Math.max(12, Math.min(r.bottom + 8, innerHeight - 160)), width });
  }, []);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) toggleRef.current?.focus();
  }, []);

  useLayoutEffect(() => { if (open) position(); }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!rootRef.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(rootRef.current?.contains(document.activeElement) ?? false); } };
    const other = (e: Event) => { if ((e as CustomEvent<{ id?: string }>).detail?.id !== PANEL_ID) close(); };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key, true); document.addEventListener('focusin', outside);
    window.addEventListener('cj7:portal-panel-open', other); window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
    return () => {
      document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key, true); document.removeEventListener('focusin', outside);
      window.removeEventListener('cj7:portal-panel-open', other); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true);
    };
  }, [open, close, position]);

  function onToggle() {
    if (!signedIn || !identity()) { onLoginRequest(); return; }
    if (!open) window.dispatchEvent(new CustomEvent('cj7:portal-panel-open', { detail: { id: PANEL_ID } }));
    setOpen(o => !o);
    void pollerRef.current?.refresh();
  }

  // ESCRITA: portal_notification_read — mesmo fluxo do legado. Não exercitado em testes.
  async function markRead(item: PortalNotice, action: 'open' | 'read', href?: string) {
    const key = itemKey(item); if (busyKey === key) return;
    const version = genRef.current, owner = identity(), read = action === 'open' || !item.read_at;
    setBusyKey(key);
    try {
      const ok = await getClient().notificationRead(key, read);
      if (version !== genRef.current || owner !== identity()) return;
      if (!ok) throw new Error('Unavailable');
      const next = itemsRef.current.map(n => itemKey(n) === key ? { ...n, read_at: read ? (n.read_at || new Date().toISOString()) : null } : n);
      itemsRef.current = next; setItems(next);
      if (action === 'open' && href) { close(); window.location.href = href; }
      await pollerRef.current?.refresh();
    } catch {
      if (version === genRef.current) { setState('error'); setStatus('Não foi possível confirmar a leitura. Tente novamente.'); }
    } finally { setBusyKey(null); }
  }

  async function loadMore() {
    const last = itemsRef.current.at(-1); if (loadingMore || !last) return;
    const version = genRef.current, owner = identity(); setLoadingMore(true);
    try {
      const data = await getClient().notifications(last.created_at, itemKey(last));
      if (version !== genRef.current || owner !== identity()) return;
      const known = new Set(itemsRef.current.map(itemKey));
      const next = [...itemsRef.current, ...data.items.filter(n => !known.has(itemKey(n)))];
      itemsRef.current = next; setItems(next); setHasMore(data.items.length === PAGE);
    } catch {
      if (version === genRef.current) { setState('error'); setStatus('Não foi possível carregar avisos anteriores. Tente novamente.'); }
    } finally { if (version === genRef.current) setLoadingMore(false); }
  }

  const rows = items.map(n => ({ n, p: notificationPresentation(n) as { key: string; label: string; href: string } | null })).filter(r => r.p);
  const label = signedIn ? `Notificações: ${unread} não lidas` : 'Notificações (entre para ver)';
  const panelStyle = pos ? ({ '--notice-left': `${pos.left}px`, '--notice-top': `${pos.top}px`, '--notice-width': `${pos.width}px` } as React.CSSProperties) : undefined;

  return (
    <div id="portal-notifications-slot" className="portal-notifications-slot" data-testid="portal-notifications">
      <div className="portal-notifications" ref={rootRef}>
        <button ref={toggleRef} type="button" className="portal-notifications-toggle" data-notices-toggle aria-label={label} aria-expanded={open} aria-controls={PANEL_ID} onClick={onToggle}>
          <span className="portal-notifications-icon"><PortalIcons8Icon name="bell" /></span>
          {signedIn && unread > 0 ? <span data-notices-count className="portal-notifications-count">{unread > 99 ? '99+' : String(unread)}</span> : null}
        </button>
        <section id={PANEL_ID} className="portal-notification-panel" data-notices-panel data-state={state} aria-busy={state === 'loading'} aria-labelledby="portal-notifications-title" hidden={!open} style={panelStyle}>
          <div className="portal-notification-heading">
            <h2 id="portal-notifications-title">Notificações</h2>
            <span data-notices-summary aria-live="polite" aria-atomic="true" className="portal-notification-summary" hidden={state === 'loading'}>{unread === 1 ? '1 não lida' : `${unread} não lidas`}</span>
          </div>
          <p role="status" aria-live="polite" aria-atomic="true">{status}</p>
          <ol aria-label="Seus avisos">
            {rows.map(({ n, p }) => {
              const v = noticeVisual(n), read = Boolean(n.read_at), btn = read ? 'Marcar não lida' : 'Marcar lida', busy = busyKey === p!.key;
              return (
                <li key={p!.key} className="portal-notification-item" data-read={String(read)}>
                  <span className="portal-notification-event-icon"><PortalIcons8Icon name={v.icon} /></span>
                  <div className="portal-notification-body">
                    <span className="portal-notification-context">{v.context}</span>
                    <a className="portal-notification-message" href={p!.href} data-notice-action="open" data-id={p!.key} aria-disabled={busy || undefined}
                      onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); void markRead(n, 'open', p!.href); }}>{p!.label}</a>
                    <div className="portal-notification-meta"><span className="portal-notification-state">{read ? 'Lida' : 'Não lida'}</span><time dateTime={n.created_at}>{fmt(n.created_at)}</time></div>
                    <button type="button" className="portal-notification-read" data-notice-action="read" data-id={p!.key} aria-label={`${btn}: ${p!.label}`} aria-disabled={busy || undefined} onClick={() => void markRead(n, 'read')}>{btn}</button>
                  </div>
                </li>
              );
            })}
            {!rows.length && state === 'ready' ? <li>Nenhuma notificação por aqui ainda.</li> : null}
          </ol>
          {hasMore ? <button type="button" className="btn btn-secondary" data-notices-more disabled={loadingMore} onClick={() => void loadMore()}>Carregar anteriores</button> : null}
          <p className="portal-notification-footer">Atualização automática enquanto esta página estiver aberta.</p>
        </section>
      </div>
    </div>
  );
}

export default PortalNotifications;
