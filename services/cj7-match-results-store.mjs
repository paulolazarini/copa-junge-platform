/**
 * CJ-010 · Tabela public.cj7_match_results (migration 20261023020000, aplicada à parte).
 *
 * - Servidor (api/faceit.js): projectionToRow + upsertMatchResults gravam via service_role,
 *   só com CJ7_MATCH_RESULTS_TABLE=1 (flag). Sem a flag ou sem a tabela: nada acontece.
 * - Cliente (hub/getCurrentRound): fetchMatchResultsRows lê com a publishable key.
 *   Qualquer erro (tabela ausente = 404/42P01) devolve null e o chamador usa
 *   modules/cj7-match-results.js como fallback.
 */

export const MATCH_RESULTS_TABLE = 'cj7_match_results';

export function isMatchResultsTableEnabled(env = (typeof process !== 'undefined' ? process.env : {})) {
  return String(env?.CJ7_MATCH_RESULTS_TABLE || '').trim() === '1';
}

/** Projeção do pipeline (state.publicProjections.matchResults) -> linha da tabela. */
export function projectionToRow(p) {
  if (!p || !p.fixtureId || !Array.isArray(p.teams) || p.teams.length < 2) return null;
  const [teamA, teamB] = p.teams;
  const score = Array.isArray(p.seriesScore) ? p.seriesScore : [null, null];
  const completed = p.status === 'completed' || (p.seriesResult && p.seriesResult !== 'pending');
  return {
    fixture_id: String(p.fixtureId),
    edition: 'COPA_JUNGE_7',
    round: Number(p.round) || Number(String(p.fixtureId).match(/^r(\d+)/i)?.[1]) || 1,
    team_a: String(teamA),
    team_b: String(teamB),
    status: completed ? 'completed' : (p.status === 'live' ? 'live' : 'scheduled'),
    score_a: Number.isInteger(score[0]) ? score[0] : null,
    score_b: Number.isInteger(score[1]) ? score[1] : null,
    winner: p.seriesResult && p.seriesResult !== 'pending' ? String(p.seriesResult) : null,
    maps: Array.isArray(p.maps) ? p.maps : [],
    faceit_match_id: p.matchId ? String(p.matchId) : null,
    faceit_url: p.faceitUrl || (p.matchId ? `https://www.faceit.com/pt/cs2/room/${p.matchId}` : null),
    finished_at: p.finishedAt ? new Date(typeof p.finishedAt === 'number' && p.finishedAt < 1e12 ? p.finishedAt * 1000 : p.finishedAt).toISOString() : null,
    semantic_sha256: p.semanticSha256 || null,
    version: Number.isInteger(p.version) ? p.version : 1,
    source: 'faceit-pipeline',
  };
}

/** Upsert idempotente por fixture_id via PostgREST com service_role. */
export async function upsertMatchResults({ rows, supabaseUrl, serviceKey, fetchFn = globalThis.fetch }) {
  const clean = (rows || []).filter(Boolean);
  if (!clean.length) return { ok: true, written: 0 };
  if (!serviceKey) return { ok: false, reason: 'missing_service_key' };
  try {
    const res = await fetchFn(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/${MATCH_RESULTS_TABLE}?on_conflict=fixture_id`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(clean),
    });
    if (!res.ok) return { ok: false, status: res.status, error: await res.text().catch(() => '') };
    return { ok: true, written: clean.length };
  } catch (error) {
    return { ok: false, error: error?.message || String(error) };
  }
}

/** Leitura pública. Retorna array de linhas, ou null se a tabela não existir/der erro. */
export async function fetchMatchResultsRows({ supabaseUrl, publishableKey, fetchFn = globalThis.fetch }) {
  try {
    const res = await fetchFn(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/${MATCH_RESULTS_TABLE}?select=*&order=round.asc,fixture_id.asc`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

const MAP_NAMES = { de_anubis: 'Anubis', de_nuke: 'Nuke', de_inferno: 'Inferno', de_mirage: 'Mirage', de_ancient: 'Ancient', de_dust2: 'Dust II', de_train: 'Train', de_overpass: 'Overpass', de_vertigo: 'Vertigo' };

/** Linha da tabela -> resultado no formato exato de CJ7MatchResults (passa em isValidResult). */
export function rowToResult(r) {
  if (!r || r.status !== 'completed' || !r.faceit_match_id) return null;
  const room = String(r.faceit_match_id);
  return {
    id: String(r.fixture_id),
    edition: r.edition || 'COPA_JUNGE_7',
    round: Number(r.round),
    teamA: String(r.team_a).toLowerCase(),
    teamB: String(r.team_b).toLowerCase(),
    faceitRoomId: room,
    faceitUrl: `https://www.faceit.com/pt/cs2/room/${room}`,
    statsUrl: `https://www.statscj.com/api/faceit/match/${room}/stats`,
    status: 'completed',
    maps: (r.maps || []).map(m => {
      const id = String(m.map || '');
      return {
        map: id,
        name: m.name || MAP_NAMES[id] || id.replace(/^de_/, '').replace(/^\w/, c => c.toUpperCase()),
        teamAScore: Array.isArray(m.score) ? m.score[0] : m.teamAScore,
        teamBScore: Array.isArray(m.score) ? m.score[1] : m.teamBScore,
      };
    }),
    finishedAt: r.finished_at || null,
    source: 'cj7_match_results',
  };
}

/**
 * Linhas da tabela sobrepostas ao registro estático (CJ7MatchResults.MATCHES):
 * a tabela vence por fixture_id; o estático cobre o resto. Só resultados concluídos.
 */
export function mergeWithStaticResults(staticMatches = [], rows = null) {
  if (!Array.isArray(rows) || !rows.length) return staticMatches;
  const byId = new Map(staticMatches.map(m => [m.id, m]));
  for (const r of rows) {
    const result = rowToResult(r);
    if (result) byId.set(result.id, result);
  }
  return [...byId.values()];
}

/** Aplica as linhas no registro UMD (recordResult valida cada uma; inválidas são ignoradas). */
export function applyRowsToRegistry(registry, rows) {
  let applied = 0;
  for (const r of rows || []) {
    const result = rowToResult(r);
    if (result && registry?.recordResult?.(result)) applied++;
  }
  return applied;
}
