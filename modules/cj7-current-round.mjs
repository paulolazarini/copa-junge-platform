/**
 * Rodada atual do hub (Pick'em e Pastola usam a mesma).
 * Regra (Paulo, 22/10/2026):
 *   - antes do deadline: "proxima" (contagem regressiva até o deadline);
 *   - do deadline até TODAS as partidas da rodada terem resultado final: "em-andamento";
 *   - com todos os resultados: "encerrada" e a próxima rodada passa a ser a atual.
 * Deadline: o da fantasy_rounds quando existir, senão o primeiro jogo da rodada (mesma regra
 * de getRoundDeadline/isRoundLocked do CJ-009 em pickem-core.mjs).
 *
 * Funciona com as duas fontes de resultado:
 *   - registro estático (modules/cj7-match-results.js: {id, round, status:'completed', maps}) e
 *   - linhas vindas do banco ({match_key:'R2-M1', round_id, status|finished_at|winner}).
 *
 * @param {Array} matches   partidas agendadas ({id|match_key, round|round_id, scheduledAt|scheduled_at})
 * @param {Array} rounds    rodadas ({number, deadline}); pode ser vazio/null
 * @param {number|Date} now
 * @param {Array} results   resultados (qualquer das duas formas). Se omitido, usa matches[].result/status.
 * @returns {{number, state:'proxima'|'em-andamento'|'encerrada', deadline, completed, total, allDone}|null}
 */
export function roundOf(item) {
  const n = Number(item?.round ?? item?.round_id ?? item?.round_number);
  if (Number.isInteger(n) && n > 0) return n;
  const key = String(item?.match_key ?? item?.fantasyMatchKey ?? '');
  const m = /^R(\d+)-M\d+$/i.exec(key) || /^r(\d+)-\d+$/i.exec(String(item?.id ?? ''));
  return m ? Number(m[1]) : null;
}

export function matchKeyOf(item) {
  const id = String(item?.id ?? '');
  if (/^r\d+-\d+$/i.test(id)) return id.toLowerCase();
  const key = String(item?.match_key ?? item?.fantasyMatchKey ?? '');
  const m = /^R(\d+)-M(\d+)$/i.exec(key);
  return m ? `r${m[1]}-${m[2]}` : id || null;
}

export function isFinalResult(result) {
  if (!result) return false;
  const status = String(result.status ?? '').toLowerCase();
  if (['completed', 'finished', 'final', 'finalizada', 'closed'].includes(status)) return true;
  if (result.finished_at || result.finishedAt) return true;
  return Boolean(result.winner || result.winner_team);
}

export function roundDeadline(number, matches = [], rounds = []) {
  const fromRounds = (rounds || []).find(r => Number(r?.number ?? r?.round_number ?? r?.id) === number)?.deadline;
  if (fromRounds) return new Date(fromRounds).toISOString();
  const first = (matches || []).filter(m => roundOf(m) === number)
    .map(m => Date.parse(m.scheduledAt ?? m.scheduled_at)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  return Number.isFinite(first) ? new Date(first).toISOString() : null;
}

export function getCurrentRound(matches, rounds, now = Date.now(), results = null) {
  const t = now instanceof Date ? now.getTime() : Number(now);
  const list = matches || [];
  const done = new Set();
  for (const r of results || []) if (isFinalResult(r)) done.add(matchKeyOf(r));
  if (!results) for (const m of list) if (isFinalResult(m.result ?? m)) done.add(matchKeyOf(m));
  const numbers = [...new Set([
    ...list.map(roundOf),
    ...(rounds || []).map(r => Number(r?.number ?? r?.round_number)),
  ].filter(n => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);

  let last = null;
  for (const number of numbers) {
    const roundMatches = list.filter(m => roundOf(m) === number);
    const total = roundMatches.length;
    const completed = roundMatches.filter(m => done.has(matchKeyOf(m))).length;
    const deadline = roundDeadline(number, list, rounds);
    const allDone = total > 0 && completed === total;
    const info = {number, deadline, completed, total, allDone};
    if (allDone) { last = {...info, state: 'encerrada'}; continue; }
    const dl = Date.parse(deadline);
    return {...info, state: Number.isFinite(dl) && t >= dl ? 'em-andamento' : 'proxima'};
  }
  return last;
}
