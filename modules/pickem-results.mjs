import {CJ7_GROUP_MATCHES, CJ7_PLAYOFFS, teamName} from './pickem-core.mjs';

const pending = () => ({state:'pending',label:'Aguardando resultado oficial',detail:''});
const PLAYOFF_MATCH_IDS = new Set([...CJ7_PLAYOFFS.map(match => match.id), 'r6-1', 'r6-2', 'r7-1']);

// Display-only feedback. Official scores, pick persistence and scoring stay in
// their canonical modules; unavailable playoff outcomes deliberately stay neutral.
export function pickemResultFeedback({type,fixture,chosen,registry} = {}) {
  if (type === 'playoff' || type === 'champion') {
    const id = String(fixture?.id || (type === 'champion' ? 'final' : ''));
    const home = fixture?.home || fixture?.teamA;
    const away = fixture?.away || fixture?.teamB;
    if (!PLAYOFF_MATCH_IDS.has(id) || !home || !away) return pending();
    if (['resultForFixture','isValidResult','seriesScore'].some(method => typeof registry?.[method] !== 'function')) {
      return {state:'unavailable',label:'Resultado oficial indisponível',detail:''};
    }
    const result = registry.resultForFixture({id,home,away});
    if (!registry.isValidResult(result)) return pending();
    const score = registry.seriesScore(result);
    if (!score || Math.max(score.teamA, score.teamB) !== 2 || score.teamA === score.teamB) return pending();
    const outcome = score.teamA > score.teamB ? home : away;
    const resultLabel = `${teamName(home)} ${score.teamA}–${score.teamB} ${teamName(away)}`;
    if (![home,away].includes(chosen)) {
      return {state:'unpicked',label:'Resultado oficial',detail:resultLabel};
    }
    const correct = chosen === outcome;
    return {
      state:correct ? 'correct' : 'incorrect',
      label:correct ? 'Correto' : 'Incorreto',
      detail:`${correct ? 'Resultado oficial' : 'Resultado correto'}: ${resultLabel}`,
    };
  }
  if (type !== 'group') return pending();
  const scheduled = CJ7_GROUP_MATCHES.find(match => match.id === fixture?.id);
  if (!scheduled || scheduled.home !== fixture.home || scheduled.away !== fixture.away) return pending();
  if (['resultForFixture','isValidResult','seriesScore'].some(method => typeof registry?.[method] !== 'function')) {
    return {state:'unavailable',label:'Resultado oficial indisponível',detail:''};
  }
  const result = registry.resultForFixture(scheduled);
  if (!registry.isValidResult(result)) return pending();
  const score = registry.seriesScore(result);
  if (!score || score.teamA + score.teamB !== 2) return pending();
  const outcome = score.teamA === score.teamB ? 'draw' : score.teamA > score.teamB ? scheduled.home : scheduled.away;
  const resultLabel = `${teamName(scheduled.home)} ${score.teamA}–${score.teamB} ${teamName(scheduled.away)}`;
  if (![scheduled.home,scheduled.away,'draw'].includes(chosen)) {
    return {state:'unpicked',label:'Resultado oficial',detail:resultLabel};
  }
  const correct = chosen === outcome;
  return {
    state:correct ? 'correct' : 'incorrect',
    label:correct ? 'Correto' : 'Incorreto',
    detail:`${correct ? 'Resultado oficial' : 'Resultado correto'}: ${resultLabel}`,
  };
}

export function rankPickemEntries(entries = [], registry) {
  return entries.map(entry => ({
    ...entry,
    correctCount:CJ7_GROUP_MATCHES.reduce((count,fixture) => count + Number(pickemResultFeedback({
      type:'group',fixture,chosen:entry.picks?.group?.[fixture.id],registry,
    }).state === 'correct'),0),
  })).sort((a,b) => b.correctCount - a.correctCount || String(a.username).localeCompare(String(b.username),'pt-BR'));
}
