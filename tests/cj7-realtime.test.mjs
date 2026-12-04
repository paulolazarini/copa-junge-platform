import test from 'node:test';
import assert from 'node:assert/strict';
import {realtimeSocketUrl, joinMessage, isChangeMessage, subscribeTableChanges} from '../src/lib/cj7-realtime.mjs';

test('url do websocket do Realtime', () => {
  assert.equal(realtimeSocketUrl('https://x.supabase.co', 'pk'), 'wss://x.supabase.co/realtime/v1/websocket?apikey=pk&vsn=1.0.0');
});

test('join assina postgres_changes da tabela', () => {
  const m = joinMessage({table: 'cj7_match_results', accessToken: 'pk', ref: 1});
  assert.equal(m.topic, 'realtime:public:cj7_match_results');
  assert.deepEqual(m.payload.config.postgres_changes, [{event: '*', schema: 'public', table: 'cj7_match_results'}]);
});

test('mensagem de mudança dispara onChange; fecha e reconecta; unsubscribe encerra', () => {
  const sockets = [];
  class FakeWS { constructor(u) { this.url = u; this.readyState = 1; this.sent = []; sockets.push(this); } send(d) { this.sent.push(JSON.parse(d)); } close() { this.onclose?.(); } }
  const timers = [];
  let changes = 0; const statuses = [];
  const off = subscribeTableChanges({url: 'https://x.supabase.co', publishableKey: 'pk', table: 'cj7_match_results', onChange: () => changes++, onStatus: s => statuses.push(s),
    WebSocketImpl: FakeWS, setTimer: fn => { timers.push(fn); return timers.length; }, clearTimer() {}, setRepeat: () => 1, clearRepeat() {}});
  sockets[0].onopen();
  assert.equal(sockets[0].sent[0].event, 'phx_join');
  sockets[0].onmessage({data: JSON.stringify({topic: 'realtime:public:cj7_match_results', event: 'phx_reply', payload: {status: 'ok'}})});
  sockets[0].onmessage({data: JSON.stringify({event: 'postgres_changes', payload: {data: {table: 'cj7_match_results', type: 'UPDATE'}}})});
  sockets[0].onmessage({data: JSON.stringify({event: 'postgres_changes', payload: {data: {table: 'outra'}}})});
  assert.equal(changes, 1);
  assert.ok(statuses.includes('subscribed'));
  sockets[0].close();
  assert.equal(timers.length, 1);
  timers[0]();
  assert.equal(sockets.length, 2);
  off();
  assert.ok(isChangeMessage({event: 'postgres_changes', payload: {data: {table: 't'}}}, 't'));
});

test('sem WebSocket: não quebra (fallback é o polling)', () => {
  const st = [];
  const off = subscribeTableChanges({url: 'https://x.supabase.co', publishableKey: 'pk', table: 't', WebSocketImpl: null, onStatus: s => st.push(s)});
  off();
  assert.deepEqual(st, ['unsupported']);
});
