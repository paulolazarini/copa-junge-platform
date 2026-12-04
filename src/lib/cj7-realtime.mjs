// Cliente mínimo do Supabase Realtime (protocolo Phoenix v1) só para ESCUTAR postgres_changes.
// Sem dependência nova (o projeto não usa supabase-js). Somente leitura: assina, não envia dados.
// Uso no hub: subscribeTableChanges({url, publishableKey, table:'cj7_match_results', onChange}).
// O polling de 30 s continua sendo o fallback; aqui só antecipamos o refresh.

export function realtimeSocketUrl(url, publishableKey) {
  const u = new URL(url);
  u.protocol = u.protocol === 'http:' ? 'ws:' : 'wss:';
  u.pathname = '/realtime/v1/websocket';
  u.search = new URLSearchParams({apikey: publishableKey, vsn: '1.0.0'}).toString();
  return u.toString();
}

export function joinMessage({table, schema = 'public', accessToken, ref}) {
  return {
    topic: `realtime:${schema}:${table}`, event: 'phx_join', ref: String(ref), join_ref: String(ref),
    payload: {config: {broadcast: {self: false}, presence: {key: ''}, postgres_changes: [{event: '*', schema, table}]}, access_token: accessToken},
  };
}

export function isChangeMessage(msg, table) {
  return msg?.event === 'postgres_changes' && (msg?.payload?.data?.table ?? table) === table;
}

export function subscribeTableChanges({url, publishableKey, table, schema = 'public', accessToken, onChange, onStatus = () => {},
  WebSocketImpl = globalThis.WebSocket, heartbeatMs = 25_000, maxBackoffMs = 60_000, setTimer = setTimeout, clearTimer = clearTimeout,
  setRepeat = setInterval, clearRepeat = clearInterval} = {}) {
  if (typeof WebSocketImpl !== 'function') { onStatus('unsupported'); return () => {}; }
  let ws = null, ref = 0, hb = null, retry = null, attempts = 0, closed = false;
  const send = m => { try { ws?.readyState === 1 && ws.send(JSON.stringify(m)); } catch {} };
  const connect = () => {
    if (closed) return;
    try { ws = new WebSocketImpl(realtimeSocketUrl(url, publishableKey)); } catch { schedule(); return; }
    ws.onopen = () => {
      attempts = 0;
      send(joinMessage({table, schema, accessToken: accessToken || publishableKey, ref: ++ref}));
      hb = setRepeat(() => send({topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref)}), heartbeatMs);
    };
    ws.onmessage = ev => {
      let msg; try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.event === 'phx_reply' && msg.topic?.startsWith('realtime:')) onStatus(msg.payload?.status === 'ok' ? 'subscribed' : 'error');
      else if (msg.event === 'system' && msg.payload?.status === 'error') onStatus('error');
      else if (isChangeMessage(msg, table)) onChange?.(msg.payload?.data || null);
    };
    ws.onclose = () => { if (hb) clearRepeat(hb); hb = null; onStatus('closed'); schedule(); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  };
  const schedule = () => {
    if (closed) return;
    const delay = Math.min(maxBackoffMs, 1000 * 2 ** attempts++);
    retry = setTimer(connect, delay);
  };
  connect();
  return () => {
    closed = true;
    if (retry) clearTimer(retry);
    if (hb) clearRepeat(hb);
    try { ws?.close(); } catch {}
  };
}
