// Fetchers do painel de enquetes (paridade com modules/polls-admin.js): /api/polls* com fallback às RPCs cj7_polls_*.
const SUPABASE_URL = 'https://ofutztjbepyurgcvhegn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0';
const rpc = (fetchImpl, name, body) => fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  body: JSON.stringify(body),
}).then(r => r.json().catch(() => null));

export async function fetchPollsList(apiKey, edition, fetchImpl = globalThis.fetch) {
  const qs = edition && edition !== 'ALL' ? `?edition=${encodeURIComponent(edition)}` : '';
  try {
    const data = await (await fetchImpl(`/api/polls${qs}`, { method: 'GET', headers: { Accept: 'application/json', 'X-API-Key': apiKey } })).json().catch(() => null);
    if (data?.success && Array.isArray(data.polls)) return data.polls;
  } catch { /* fallback RPC */ }
  const d = await rpc(fetchImpl, 'cj7_polls_list', { p_edition: edition === 'ALL' ? null : edition, p_type: null, p_api_key: apiKey });
  return Array.isArray(d?.polls) ? d.polls : [];
}

export async function fetchParticipation(apiKey, pollId, edition, fetchImpl = globalThis.fetch) {
  const p = pollId && pollId !== 'all' ? pollId : null, e = edition && edition !== 'ALL' ? edition : null;
  const endpoint = p ? `/api/polls/${encodeURIComponent(p)}/participants` : '/api/polls/participants';
  try {
    const data = await (await fetchImpl(`${endpoint}${e ? `?edition=${encodeURIComponent(e)}` : ''}`, { method: 'GET', headers: { Accept: 'application/json', 'X-API-Key': apiKey } })).json().catch(() => null);
    if (data?.success) return data;
  } catch { /* fallback RPC */ }
  return (await rpc(fetchImpl, 'cj7_polls_participants', { p_poll_id: p, p_edition: e, p_api_key: apiKey })) || { userParticipation: [], totalVotesCast: 0, uniqueUsersCount: 0 };
}

export async function closePoll(apiKey, pollId, fetchImpl = globalThis.fetch) {
  try {
    const data = await (await fetchImpl(`/api/polls/${encodeURIComponent(pollId)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-API-Key': apiKey }, body: JSON.stringify({ status: 'closed' }) })).json().catch(() => null);
    if (data?.success) return data;
  } catch { /* fallback RPC */ }
  return rpc(fetchImpl, 'cj7_polls_close', { p_poll_id: pollId, p_payload: { status: 'closed' }, p_api_key: apiKey });
}

export function filterVoters(list, query) {
  const q = String(query || '').trim().toLocaleLowerCase('pt-BR');
  if (!q) return list;
  return list.filter(u => [u.nickname, u.emailPrefix, u.steamId].some(v => String(v || '').toLocaleLowerCase('pt-BR').includes(q)));
}

export function potCounts(players) {
  const c = { total: players.length, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const p of players) { const pot = Number(p.pot) || 3; if (c[pot] !== undefined) c[pot]++; }
  return c;
}
