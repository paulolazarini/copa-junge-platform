const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const safeUrl = value => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
};

const displayNumber = (value, digits = 0) => Number.isFinite(Number(value))
  ? Number(value).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  : '—';

const displayTeam = team => typeof team === 'string' ? team : team?.name || 'Equipe não registrada';
const displayDate = timestamp => {
  if (!Number.isFinite(Number(timestamp))) return 'Data não registrada';
  return new Date(Number(timestamp) * 1000).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
};

function matchStreams(match) {
  return (match.youtubeStreams || []).map((stream, index) => {
    let href = safeUrl(stream.url) || (stream.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(stream.videoId)}` : '');
    if (href && stream.startSeconds && !/[?&]t=/.test(href)) {
      const url = new URL(href);
      url.searchParams.set('t', `${Number(stream.startSeconds)}s`);
      href = url.href;
    }
    if (!href) return '';
    const label = stream.label || `VOD ${index + 1}`;
    return `<a class="gp-history-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(stream.title || label)}">${escapeHtml(label)} ↗</a>`;
  }).filter(Boolean).join(' ');
}

function matchRoomUrl(match) {
  const url = safeUrl(match.faceitUrl) || (match.matchId ? `https://www.faceit.com/en/cs2/room/${encodeURIComponent(match.matchId)}` : '');
  if (url) return url;
  for (const map of match.maps || []) {
    const mapUrl = safeUrl(map.faceitUrl);
    if (mapUrl) return mapUrl;
  }
  return '';
}

function renderMatch(match) {
  const maps = (match.maps || []).map((map, index) => {
    const name = map.mapName || map.map || `Mapa ${map.mapNumber || index + 1}`;
    return `<span class="gp-history-map">${escapeHtml(name)} · ${displayNumber(map.scoreA)}–${displayNumber(map.scoreB)}</span>`;
  }).join('');
  const streams = matchStreams(match);
  const faceit = matchRoomUrl(match);
  const qualifier = match.evidenceType === 'spreadsheet-reconstruction'
    ? `<small class="gp-history-caveat">Reconstruído da planilha; placar e transmissão sem confirmação visual.</small>` : '';
  return `
    <article class="gp-history-match">
      <div class="gp-history-match-top"><span>${escapeHtml(match.label || match.phase || 'Confronto')}</span><time>${escapeHtml(displayDate(match.finishedAt))}</time></div>
      <div class="gp-history-score"><strong>${escapeHtml(displayTeam(match.teamA))}</strong><b>${displayNumber(match.scoreA)}–${displayNumber(match.scoreB)}</b><strong>${escapeHtml(displayTeam(match.teamB))}</strong></div>
      ${maps ? `<div class="gp-history-maps">${maps}</div>` : ''}
      ${qualifier}
      <div class="gp-history-links">${faceit ? `<a class="gp-history-link" href="${escapeHtml(faceit)}" target="_blank" rel="noopener noreferrer">Sala FACEIT ↗</a>` : ''}${streams || ''}</div>
    </article>
  `;
}

function renderStandingTable(title, rows, teamByName) {
  return `
    <section class="gp-history-panel">
      <header class="gp-history-section-head"><h2>${escapeHtml(title)}</h2><span>${rows.length} equipes</span></header>
      <div class="gp-history-table-scroll" role="region" aria-label="${escapeHtml(title)}; role horizontalmente para ver as colunas" tabindex="0">
        <table class="gp-history-table">
          <caption class="sr-only">${escapeHtml(title)} da Copa Junge</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Equipe</th><th scope="col">Pts</th><th scope="col">J</th><th scope="col">V</th><th scope="col">E</th><th scope="col">D</th><th scope="col">RD</th></tr></thead>
          <tbody>${rows.map((team, index) => {
            const matches = team.matches ?? ((team.wins || 0) + (team.draws || 0) + (team.losses || 0));
            const roundDiff = Number(team.roundDiff);
            const rd = Number.isFinite(roundDiff) ? `${roundDiff > 0 ? '+' : ''}${roundDiff}` : '—';
            const logo = teamByName.get(String(team.team || '').toLocaleLowerCase('pt-BR'))?.logo;
            return `<tr><td>${displayNumber(team.position ?? index + 1)}</td><th scope="row">${logo ? `<img src="${escapeHtml(logo)}" alt="" loading="lazy">` : ''}${escapeHtml(team.team)}</th><td>${displayNumber(team.pts)}</td><td>${displayNumber(matches)}</td><td>${displayNumber(team.wins)}</td><td>${displayNumber(team.draws)}</td><td>${displayNumber(team.losses)}</td><td>${rd}</td></tr>`;
          }).join('')}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderStage(title, matches) {
  const rows = (Array.isArray(matches) ? matches : [matches]).filter(Boolean);
  if (!rows.length) return '';
  return `<section class="gp-history-panel"><header class="gp-history-section-head"><h2>${escapeHtml(title)}</h2><span>${rows.length} ${rows.length === 1 ? 'confronto' : 'confrontos'}</span></header><div class="gp-history-match-grid">${rows.map(renderMatch).join('')}</div></section>`;
}

function renderPlayers(edition, teamByPlayer) {
  const players = [...(edition.players || [])].filter(player => player && player.nickname)
    .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  const columns = [
    ['nickname', 'Jogador', 0], ['team', 'Equipe', 0], ['pot', 'Pote', 0], ['matchesPlayed', 'J', 0],
    ['wins', 'V', 0], ['losses', 'D', 0], ['winRate', 'Win%', 1], ['kd', 'K/D', 2], ['kr', 'K/R', 2],
    ['adr', 'ADR', 1], ['headshotPercentage', 'HS%', 1], ['rating', 'Rating', 2],
    ['clutchWins', 'Clutches', 0], ['totalFirstKills', 'FK', 0], ['totalFirstDeaths', 'FD', 0],
    ['totalKnifeKills', 'Facas', 0], ['totalZeusKills', 'Zews', 0], ['totalUtilityDamage', 'Dano utilitário', 0]
  ];
  return `
    <section class="gp-history-panel">
      <header class="gp-history-section-head"><div><h2>Estatísticas individuais</h2><p>Dados registrados na edição · ${players.length} jogadores</p></div><a href="/historico?ed=${encodeURIComponent(edition.id)}&amp;season=${encodeURIComponent(edition.seasonKey || '')}">Arquivo histórico ↗</a></header>
      <div class="gp-history-table-scroll" role="region" aria-label="Estatísticas individuais da ${escapeHtml(edition.name)}; role horizontalmente para consultar todas as métricas" tabindex="0">
        <table class="gp-history-table gp-history-player-table">
          <caption class="sr-only">Estatísticas dos jogadores da ${escapeHtml(edition.name)}, ordenadas por rating</caption>
          <thead><tr><th scope="col">#</th>${columns.map(([, label]) => `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr></thead>
          <tbody>${players.map((player, index) => `<tr><td>${index + 1}</td>${columns.map(([key, , digits]) => {
            const value = key === 'team' ? (teamByPlayer.get(player.nickname.toLowerCase()) || '—') : player[key];
            const formatted = key === 'nickname'
              ? `<a href="/player/${encodeURIComponent(player.playerId || player.nickname)}">${escapeHtml(value)}</a>`
              : key === 'team' ? escapeHtml(value) : displayNumber(value, digits);
            return `<td>${formatted}</td>`;
          }).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function renderHistoricalEdition(edition) {
  if (!edition || !['cj5', 'cj6'].includes(String(edition.id).toLowerCase())) {
    throw new Error('A visualização histórica só aceita dados da CJ5 ou CJ6.');
  }
  const teamByName = new Map((edition.teams || []).map(team => [team.name.toLocaleLowerCase('pt-BR'), team]));
  const teamByPlayer = new Map();
  for (const team of edition.teams || []) {
    for (const nickname of team.players || []) teamByPlayer.set(String(nickname).toLowerCase(), team.name);
  }
  const standings = Array.isArray(edition.standings)
    ? [{ title: 'Classificação', rows: edition.standings }]
    : [['groupA', 'Grupo A'], ['groupB', 'Grupo B']].filter(([key]) => Array.isArray(edition.standings?.[key]))
      .map(([key, title]) => ({ title, rows: edition.standings[key] }));
  const champion = edition.metadata?.champion;
  const runnerUp = edition.metadata?.runnerUp;
  const final = edition.playoffs?.grandFinal;
  const players = edition.players || [];
  const leaders = [
    ['Rating', 'rating', 2], ['K/D', 'kd', 2], ['ADR', 'adr', 1], ['Clutches', 'clutchWins', 0]
  ].map(([label, key, digits]) => {
    const player = players.filter(item => Number.isFinite(Number(item[key])))
      .sort((a, b) => Number(b[key]) - Number(a[key]))[0];
    return player ? `<article class="gp-history-leader"><span>${escapeHtml(label)}</span><strong>${escapeHtml(player.nickname)}</strong><b>${displayNumber(player[key], digits)}</b></article>` : '';
  }).join('');
  const awards = (edition.metadata?.awards || []).map(award => `<li><strong>${escapeHtml(award.title)}</strong><span>${escapeHtml(award.player)} · ${escapeHtml(award.team)}</span><b>${escapeHtml(award.stat)}</b></li>`).join('');
  const tiebreakers = edition.standings?.tiebreakers || [];
  const stages = edition.id === 'cj5'
    ? [['Quartas de final', edition.playoffs?.quarterFinals], ['Semifinais', edition.playoffs?.semiFinals], ['Grande final', final]]
    : [['Quartas de final', edition.playoffs?.quarterFinals], ['Semifinal upper', edition.playoffs?.upperSemiFinal], ['Partidas lower', edition.playoffs?.lowerSemiFinal], ['Grande final', final]];

  return `
    <div class="gp-root gp-history" data-edition="${escapeHtml(edition.id)}">
      <header class="gp-history-hero">
        <div><span class="portal-kicker">${escapeHtml(edition.name)} · arquivo da edição</span><h1>${escapeHtml(edition.name)} — classificação e playoffs</h1><p>${escapeHtml(edition.format || 'Formato não registrado')}</p><span class="gp-history-source">Base histórica do torneio · estatísticas e resultados preservados por edição</span></div>
        <div class="gp-history-champions"><article><small>Campeão</small><strong>${escapeHtml(champion?.teamName || 'Não registrado')}</strong><span>Capitão: ${escapeHtml(champion?.captain || '—')}</span></article><article><small>Vice-campeão</small><strong>${escapeHtml(runnerUp?.teamName || 'Não registrado')}</strong><span>Capitão: ${escapeHtml(runnerUp?.captain || '—')}</span></article><b class="gp-history-final-score">${displayNumber(final?.scoreA)}–${displayNumber(final?.scoreB)}</b></div>
      </header>
      <div class="gp-history-counts"><article><span>Equipes</span><strong>${(edition.teams || []).length}</strong></article><article><span>Atletas com registro</span><strong>${players.length}</strong></article><article><span>Registros de partida</span><strong>${(edition.matches || []).length}</strong></article><article><span>Formato</span><strong>${escapeHtml(edition.id === 'cj6' ? 'Dois grupos · double elimination' : 'Round robin · playoffs BO3')}</strong></article></div>
      <section class="gp-history-panel"><header class="gp-history-section-head"><div><h2>Destaques estatísticos</h2><p>Métricas individuais preservadas na base da Copa</p></div><span>${escapeHtml(edition.metadata?.mvp?.nickname ? `MVP: ${edition.metadata.mvp.nickname} · ${edition.metadata.mvp.team}` : '')}</span></header><div class="gp-history-leaders">${leaders}</div></section>
      <div class="gp-history-standings">${standings.map(section => renderStandingTable(section.title, section.rows, teamByName)).join('')}</div>
      ${tiebreakers.length ? renderStage('Tiebreakers do Grupo B', tiebreakers) : ''}
      ${stages.map(([title, matches]) => renderStage(title, matches)).join('')}
      ${awards ? `<section class="gp-history-panel"><header class="gp-history-section-head"><h2>Premiações registradas</h2></header><ul class="gp-history-awards">${awards}</ul></section>` : ''}
      ${renderPlayers(edition, teamByPlayer)}
      <section class="gp-history-panel"><header class="gp-history-section-head"><div><h2>Partidas e transmissões associadas</h2><p>Links da auditoria local; uma live pode apontar para vários mapas da mesma série.</p></div><span>${(edition.matches || []).length} registros</span></header><div class="gp-history-match-grid">${(edition.matches || []).map(renderMatch).join('') || '<p>Sem confrontos registrados.</p>'}</div></section>
    </div>
  `;
}
