// /v · leitura e voto (port de modules/poll-vote.js). Mesmos endpoints: /api/polls/:id e /api/polls/:id/vote,
// com fallback nas RPCs cj7_polls_get / cj7_polls_vote. fetchImpl injetável para teste.
export const SUPABASE_URL = 'https://ofutztjbepyurgcvhegn.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0';

export async function fetchPoll(pollId, accessToken = null, fetchImpl = fetch) {
  const headers = {Accept: 'application/json'};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  try {
    const res = await fetchImpl(`/api/polls/${encodeURIComponent(pollId)}`, {method: 'GET', headers, cache: 'no-store'});
    const body = await res.json().catch(() => null);
    if (body && typeof body.success === 'boolean') return {status: res.status, body};
  } catch {}
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_get`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Accept: 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${accessToken || SUPABASE_ANON_KEY}`},
    body: JSON.stringify({p_poll_id: pollId, p_api_key: null}),
  });
  const b = await r.json().catch(() => null);
  return {status: b?.httpStatus || r.status, body: b};
}

export async function submitVote(pollId, optionId, accessToken, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`/api/polls/${encodeURIComponent(pollId)}/vote`, {
      method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${accessToken}`},
      body: JSON.stringify({optionId}),
    });
    const body = await res.json().catch(() => null);
    if (body && typeof body.success === 'boolean') return {status: res.status, body};
  } catch {}
  const r = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_vote`, {
    method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${accessToken}`},
    body: JSON.stringify({p_poll_id: pollId, p_option_id: optionId}),
  });
  const b = await r.json().catch(() => null);
  return {status: b?.httpStatus || r.status, body: b};
}

export function formatRemainingTime(deadlineIso, nowMs = Date.now()) {
  const t = Date.parse(deadlineIso);
  if (!Number.isFinite(t)) return 'Prazo indefinido';
  const d = Math.max(0, Math.floor((t - nowMs) / 1000));
  if (d <= 0) return 'Votação encerrada';
  const h = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), s = d % 60;
  return h > 0 ? `Encerra em ${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s` : `Encerra em ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Estado do botão principal (renderPoll do legado). */
export function submitState({poll, authenticated, selected, submitting, now = Date.now()}) {
  const closed = poll.status === 'closed' || now >= Date.parse(poll.deadlineAt);
  if (closed) return {hidden: true};
  if (poll.myVote?.optionId) return {hidden: false, disabled: true, label: 'Voto já registrado'};
  if (!authenticated) return {hidden: false, disabled: false, label: 'Entrar na conta Copa Junge para votar'};
  return {hidden: false, disabled: !selected || submitting, label: submitting ? 'Registrando voto…' : 'Confirmar Voto'};
}
