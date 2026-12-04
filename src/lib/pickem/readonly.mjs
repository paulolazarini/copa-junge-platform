// Pick'em CJ7 · view-model somente leitura (port React, CJ-010 fase 2).
// Regras reaproveitadas 1:1 de modules/pickem-core.mjs / pickem-results.mjs (mesmos
// arquivos que o legado modules/pickem.js importa). Nada aqui grava dados.
import {
  CJ7_GROUP_MATCHES, CJ7_ROUND_LABELS, CJ7_PICKEM_DEADLINE,
  getRoundDeadline, isRoundLocked, isGroupTieOrderLocked, isGroupStageComplete, isValidPlayoffSeeds,
  normalizePickem, officialSemifinals, projectStandings, projectedFinal, projectedSemifinals,
  groupResultName, teamName, teamLogo, validateGroupTieOrders, groupTieResolutionSummary,
} from '../../../modules/pickem-core.mjs';
import {pickemResultFeedback, rankPickemEntries} from '../../../modules/pickem-results.mjs';

export const ROUNDS = [1, 2, 3, 4, 5];

/** Igual a isAllGroupLocked() do legado: grupos "encerrados" só quando as 5 rodadas fecharam. */
export function isAllGroupLocked(fantasyRounds = null, now = Date.now()) {
  return ROUNDS.every(r => isRoundLocked(r, fantasyRounds, now));
}

export function nextOpenRound(fantasyRounds = null, now = Date.now()) {
  return ROUNDS.find(r => !isRoundLocked(r, fantasyRounds, now)) || null;
}

/** playoffSeeds() do legado. */
export function playoffSeedsFrom(settings) {
  return isValidPlayoffSeeds(settings?.playoff_seeds) ? settings.playoff_seeds : null;
}

/** Rodadas (groupRoundsMarkup): deadline oficial da rodada (fantasy_rounds), fallback no 1º jogo. */
export function roundViews({picks = null, fantasyRounds = null, registry, now = Date.now()} = {}) {
  const safe = picks ? normalizePickem(picks) : null;
  return CJ7_ROUND_LABELS.map((label, index) => {
    const round = index + 1;
    const locked = isRoundLocked(round, fantasyRounds, now);
    return {
      round, label, locked,
      deadline: getRoundDeadline(round, fantasyRounds),
      badge: locked ? 'Rodada encerrada' : 'Palpites abertos',
      matches: CJ7_GROUP_MATCHES.filter(m => m.round === round).map(match => {
        const chosen = safe ? safe.group[match.id] : null;
        return {
          id: match.id, slot: match.id.split('-')[1], scheduledAt: match.scheduledAt,
          home: {id: match.home, name: teamName(match.home), logo: teamLogo(match.home)},
          away: {id: match.away, name: teamName(match.away), logo: teamLogo(match.away)},
          locked, chosen, chosenName: chosen ? groupResultName(chosen) : null,
          feedback: pickemResultFeedback({type: 'group', fixture: match, chosen, registry}),
        };
      }),
    };
  });
}

/**
 * Máscara de defesa em profundidade, espelho de cj7_private.mask_open_round_picks:
 * picks de jogos cujo horário ainda não chegou viram null. A view do Supabase já mascara;
 * aqui só garantimos que a UI nunca exibe pick de rodada aberta mesmo que receba.
 * Antes do playoff_pick_deadline, playoffs também ficam ocultos.
 */
export function maskPublicPicks(picks, {settings = null, fantasyRounds = null, now = Date.now()} = {}) {
  const group = {};
  const src = picks && typeof picks.group === 'object' && picks.group ? picks.group : {};
  for (const match of CJ7_GROUP_MATCHES) {
    group[match.id] = isPickMasked(match.id, {fantasyRounds, now}) ? null : (src[match.id] ?? null);
  }
  const playoffDeadline = Date.parse(settings?.playoff_pick_deadline || '');
  const playoffsOpen = !Number.isFinite(playoffDeadline) || now < playoffDeadline;
  return {
    group,
    groupTieOrder: Array.isArray(picks?.groupTieOrder) ? picks.groupTieOrder : [],
    playoffs: playoffsOpen ? {semifinal1: null, semifinal2: null, champion: null} : {...(picks?.playoffs || {})},
  };
}

/** Mesma regra da função SQL: deadline da fantasy_round (season CJ7) se houver; senão horário do jogo. */
export function isPickMasked(matchId, {fantasyRounds = null, now = Date.now()} = {}) {
  const m = CJ7_GROUP_MATCHES.find(x => x.id === matchId);
  if (!m) return true;
  const fr = Array.isArray(fantasyRounds) ? fantasyRounds.find(r => r.number === m.round) : null;
  const deadline = fr?.deadline ? Date.parse(fr.deadline) : Date.parse(m.scheduledAt);
  return !(now >= deadline);
}

/** Linhas do ranking público (publicTableMarkup), mesma ordenação de rankPickemEntries. */
export function publicRankingRows(entries, {registry, settings = null, fantasyRounds = null, now = Date.now()} = {}) {
  const seeds = playoffSeedsFrom(settings);
  const locked = isAllGroupLocked(fantasyRounds, now);
  return rankPickemEntries(entries || [], registry).map((entry, index) => {
    const safe = normalizePickem(entry.picks, seeds);
    const qualified = isGroupStageComplete(safe)
      ? projectStandings(safe, {autoResolveTies: locked}).slice(0, 4).map(item => item.name).join(' · ')
      : '—';
    return {
      position: index + 1, username: entry.username, updatedAt: entry.updated_at,
      correctCount: entry.correctCount, qualified, champion: teamName(safe.playoffs.champion),
      details: entryDetails(safe, {registry, seeds, fantasyRounds, now}),
    };
  });
}

/** entryDetailsMarkup do legado, como dados. */
export function entryDetails(value, {registry, seeds = null, fantasyRounds = null, now = Date.now()} = {}) {
  const safe = normalizePickem(value, seeds);
  const rounds = ROUNDS.map(round => ({
    round,
    rows: CJ7_GROUP_MATCHES.filter(m => m.round === round).map(match => ({
      id: match.id, home: teamName(match.home), away: teamName(match.away),
      homeLogo: teamLogo(match.home), awayLogo: teamLogo(match.away),
      pick: groupResultName(safe.group[match.id]), masked: isPickMasked(match.id, {fantasyRounds, now}) && !safe.group[match.id],
      feedback: pickemResultFeedback({type: 'group', fixture: match, chosen: safe.group[match.id], registry}),
    })),
  }));
  const semis = officialSemifinals(seeds);
  const final = projectedFinal(safe);
  return {
    rounds,
    playoffs: semis.length ? {
      semis: semis.map(match => ({id: match.id, home: teamName(match.home), away: teamName(match.away), pick: teamName(safe.playoffs[match.id]),
        feedback: pickemResultFeedback({type: 'playoff', fixture: match, chosen: safe.playoffs[match.id], registry})})),
      final: {home: teamName(final?.home), away: teamName(final?.away), champion: teamName(safe.playoffs.champion),
        feedback: pickemResultFeedback({type: 'champion', fixture: final, chosen: safe.playoffs.champion, registry})},
    } : null,
  };
}

/** Classificação + bracket projetados de um Pick'em (standingsMarkup/projectedBracketMarkup). */
export function projection(picks, {fantasyRounds = null, now = Date.now()} = {}) {
  const safe = normalizePickem(picks);
  const tieLocked = isGroupTieOrderLocked(fantasyRounds, now);
  const tieOptions = {autoResolveTies: tieLocked};
  const complete = isGroupStageComplete(safe);
  const standings = projectStandings(safe, tieOptions).map((item, index) => {
    const pending = item.tieStatus === 'pending';
    const automatic = item.tieStatus === 'automatic';
    const qualifying = index < 4 && !pending;
    return {
      id: item.id, name: item.name, logo: item.logo, points: item.points,
      position: pending ? '—' : `${index + 1}º`, qualifying, pending,
      status: pending ? `Empate em ${item.points} pts · ordem manual pendente` : automatic ? `Empate em ${item.points} pts · ordem automática` : qualifying ? 'Zona de classificação' : 'Fora dos playoffs',
    };
  });
  let bracket;
  if (!complete) bracket = {state: 'incomplete', message: 'Complete os 15 resultados para projetar as semifinais.'};
  else {
    const pending = validateGroupTieOrders(safe, tieOptions);
    bracket = pending.length
      ? {state: 'ties', message: `Ordene ${pending.length} empate(s) acima para definir as posições do seu bracket.`}
      : {state: 'ready', semis: projectedSemifinals(safe, tieOptions).map(m => ({label: m.label, home: teamName(m.home), away: teamName(m.away)}))};
  }
  return {complete, tieLocked, tieSummary: groupTieResolutionSummary(safe, tieOptions), standings, bracket};
}

export {CJ7_PICKEM_DEADLINE};
