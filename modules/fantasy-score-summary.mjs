const points = value => typeof value === 'number' && Number.isFinite(value)
  ? `${value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})} <span class="fantasy-score-unit">pts</span>` : 'Pendente';
export function renderFantasyScoreSummary(summary, roundNumber) {
  const valid = summary?.schema_version === 1 && summary.season === 'CJ7'
    && Number(summary.selected_round) === Number(roundNumber);
  const data = valid ? summary : {};
  const round = Number.isInteger(Number(roundNumber)) && Number(roundNumber)>0 ? Number(roundNumber) : '—';
  const status = data.score_status === 'official' ? 'Oficial' : data.score_status === 'partial' ? 'Parcial' : 'Pendente';
  const totalNote = typeof data.total_with_partial === 'number' && Number.isFinite(data.total_with_partial) && data.partial === null
    ? 'Sem parcial ativa · total homologado' : 'Oficial + prévia atual, quando disponível';
  return `<section class="fantasy-score-summary" aria-label="Pontuação do meu time"><dl>
    <div><dt>Pontuação oficial acumulada</dt><dd>${points(data.official_points)}<small>Somente rodadas homologadas</small></dd></div>
    <div><dt>Total com parcial</dt><dd>${points(data.total_with_partial)}<small>${totalNote}</small></dd></div>
    <div><dt>Escalação · Rodada ${round}</dt><dd>${points(data.round_points)}<small>${status} · somente esta rodada</small></dd></div>
  </dl></section>`;
}
