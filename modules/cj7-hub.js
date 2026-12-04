/** Hub da CJ7. */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define(['./cj7-match-results.js', './cj7-standings.js'], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./cj7-match-results.js'), require('./cj7-standings.js'));
  } else {
    root.CJ7Hub = factory(root.CJ7MatchResults, root.CJ7Standings);
  }
}(typeof self !== 'undefined' ? self : this, function (matchResults, standings) {
  const TEAMS = [
    { id:'jubalecsttv', name: 'NATUS VINTCHERE', captain: 'JubalecsTTV', pr: '5.568', logo: '/assets/teams/cj7/natus-vintchere.png' },
    { id:'iagolas', name: 'GNUS GLADIATORS', captain: 'iAgoLas', pr: '5.544', logo: '/assets/teams/cj7/gnus-gladiators.png' },
    { id:'imb4', name: 'SEMXOCAH', captain: 'imb4', pr: '5.532', logo: '/assets/teams/cj7/semxocah.png' },
    { id:'daftzera', name: 'REFLUXO', captain: 'daftzera', pr: '5.531', logo: '/assets/teams/cj7/refluxo.png' },
    { id:'lbasqueira', name: 'PINA', captain: 'LBasqueira', pr: '5.514', logo: '/assets/teams/cj7/pina.png' },
    { id:'umone1', name: 'LUMINOIA', captain: 'umone1', pr: '5.449', logo: '/assets/teams/cj7/luminoia.png' },
  ];
  const teamsById = new Map();
  TEAMS.forEach(team => {
    teamsById.set(team.id, team);
    teamsById.set(team.name.toLowerCase(), team);
    if (team.captain) teamsById.set(team.captain.toLowerCase(), team);
  });
  const teamName = id => (teamsById.get(id?.toLowerCase?.() ?? id) || teamsById.get(id))?.name || id;
  const teamLogo = id => (teamsById.get(id?.toLowerCase?.() ?? id) || teamsById.get(id))?.logo || '';
  const teamCaptain = id => (teamsById.get(id?.toLowerCase?.() ?? id) || teamsById.get(id))?.captain || '';

  const ROUNDS = [
    { label: 'Rodada 1', dateLabel: '18 e 19 out', matches: [
      { date: '2026-10-18', day: 'Dom, 18 out', time: '19h', teamA: 'imb4', teamB: 'iagolas' },
      { date: '2026-10-18', day: 'Dom, 18 out', time: '21h', teamA: 'lbasqueira', teamB: 'jubalecsttv' },
      { date: '2026-10-19', day: 'Seg, 19 out', time: '21h', teamA: 'umone1', teamB: 'daftzera' },
    ] },
    { label: 'Rodada 2', dateLabel: '25 e 26 out', matches: [
      { date: '2026-10-25', day: 'Dom, 25 out', time: '19h', teamA: 'jubalecsttv', teamB: 'daftzera' },
      { date: '2026-10-25', day: 'Dom, 25 out', time: '21h', teamA: 'iagolas', teamB: 'umone1' },
      { date: '2026-10-26', day: 'Seg, 26 out', time: '21h', teamA: 'imb4', teamB: 'lbasqueira' },
    ] },
    { label: 'Rodada 3', dateLabel: '08 e 09 nov', matches: [
      { date: '2026-11-08', day: 'Dom, 08 nov', time: '19h', teamA: 'lbasqueira', teamB: 'umone1' },
      { date: '2026-11-08', day: 'Dom, 08 nov', time: '21h', teamA: 'iagolas', teamB: 'daftzera' },
      { date: '2026-11-09', day: 'Seg, 09 nov', time: '21h', teamA: 'imb4', teamB: 'jubalecsttv' },
    ] },
    { label: 'Rodada 4', dateLabel: '15 e 16 nov', matches: [
      { date: '2026-11-15', day: 'Dom, 15 nov', time: '19h', teamA: 'lbasqueira', teamB: 'daftzera' },
      { date: '2026-11-15', day: 'Dom, 15 nov', time: '21h', teamA: 'imb4', teamB: 'umone1' },
      { date: '2026-11-16', day: 'Seg, 16 nov', time: '21h', teamA: 'iagolas', teamB: 'jubalecsttv' },
    ] },
    { label: 'Rodada 5', dateLabel: '22 e 23 nov', matches: [
      { date: '2026-11-22', day: 'Dom, 22 nov', time: '19h', teamA: 'jubalecsttv', teamB: 'umone1' },
      { date: '2026-11-22', day: 'Dom, 22 nov', time: '21h', teamA: 'imb4', teamB: 'daftzera' },
      { date: '2026-11-23', day: 'Seg, 23 nov', time: '21h', teamA: 'iagolas', teamB: 'lbasqueira' },
    ] },
    { label: 'Semifinais', dateLabel: '29 e 30 nov', matches: [
      { id: 'semifinal1', format: 'MD3', date: '2026-11-29', day: 'Dom, 29 nov', time: '19h', teamA: '2º colocado', teamB: '3º colocado' },
      { id: 'semifinal2', format: 'MD3', date: '2026-11-30', day: 'Seg, 30 nov', time: '21h', teamA: '1º colocado', teamB: '4º colocado' },
    ] },
    { label: 'Final', dateLabel: '06 dez', matches: [
      { id: 'final', format: 'MD3', date: '2026-12-06', day: 'Dom, 06 dez', time: '21h', teamA: 'Vencedor da semi 1', teamB: 'Vencedor da semi 2' },
    ] },
  ];

  function seasonHref(path, seasonKey) {
    return seasonKey ? `${path}${path.includes('?') ? '&' : '?'}season=${encodeURIComponent(seasonKey)}` : path;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function nextRoundIndex(now = new Date()) {
    const index = ROUNDS.findIndex(round => round.matches.some(match => {
      const [hour, minute] = match.time.replace('h', '').split(':').map(Number);
      const start = new Date(`${match.date}T${String(hour).padStart(2, '0')}:${String(minute || 0).padStart(2, '0')}:00`);
      return start >= now;
    }));
    return index < 0 ? ROUNDS.length - 1 : index;
  }

  function competitionStatus(season) {
    const select = typeof document !== 'undefined' ? document.getElementById('portal-season') : null;
    const status = typeof document !== 'undefined' ? document.getElementById('portal-season-status') : null;
    if (select?.value === season?.key && status?.textContent.trim()) return status.textContent.trim();
    return season?.status === 'finished' ? 'Finalizada' : season?.status === 'upcoming' ? 'Não iniciada' : 'Em andamento';
  }

  function renderMatches(container, roundIndex) {
    const round = ROUNDS[roundIndex];
    const list = container.querySelector('.cj7-fixture-list');
    const label = container.querySelector('.cj7-selected-round');
    const source = container.querySelector('.cj7-schedule-source');
    if (!round || !list || !label) return;
    label.textContent = `${round.label} · ${round.dateLabel}`;
    const roundFixtures = roundIndex < 5 ? round.matches.map((match, mIdx) => ({
      id: `r${roundIndex + 1}-${mIdx + 1}`,
      round: roundIndex + 1,
      home: match.teamA,
      away: match.teamB,
    })) : [];
    const progress = roundIndex < 5
      ? standings?.roundProgress(roundFixtures, matchResults?.matches || [], roundIndex + 1, matchResults?.officiallyClosedRounds || [])
      : null;
    const progressText = progress?.state === 'closed'
      ? `${progress.completed} de ${progress.total} jogos · rodada encerrada oficialmente`
      : progress?.state === 'pending-official-closure'
        ? `${progress.completed} de ${progress.total} jogos concluídos · fechamento oficial pendente`
        : progress?.state === 'partial'
          ? `Apuração parcial · ${progress.completed} de ${progress.total} confrontos concluídos`
          : progress ? `${progress.completed} de ${progress.total} confrontos concluídos` : '';
    if (source) source.textContent = roundIndex < 5
      ? `${progressText} · Odds da comunidade refletem Pick’ems válidos; não são probabilidades reais nem apostas.`
      : 'Séries eliminatórias em MD3 · Horários conforme a tabela oficial da competição.';
    list.innerHTML = round.matches.map((match, mIdx) => {
      const isGroupRound = roundIndex < 5;
      const matchId = isGroupRound ? `r${roundIndex + 1}-${mIdx + 1}` : (match.id || null);
      const result = matchId ? matchResults?.resultForFixture({ id: matchId, home: match.teamA, away: match.teamB }) : null;
      const seriesScore = result ? matchResults.seriesScore(result) : null;
      const resolvedTeamA = result?.teamA || match.teamA;
      const resolvedTeamB = result?.teamB || match.teamB;
      const nameA = teamName(resolvedTeamA);
      const nameB = teamName(resolvedTeamB);
      const logoA = teamLogo(resolvedTeamA);
      const logoB = teamLogo(resolvedTeamB);
      return `
      <article class="cj7-fixture">
        <div class="cj7-fixture-meta"><span>${escapeHtml(match.day)}</span><span>${escapeHtml(match.time)}${!isGroupRound ? ' · MD3' : ''}</span></div>
        <div class="cj7-fixture-versus">
          <span class="cj7-fixture-team cj7-fixture-team-home">
            ${logoA ? `<img src="${escapeHtml(logoA)}" alt="" class="cj7-fixture-team-logo" width="22" height="22">` : ''}
            <strong>${escapeHtml(nameA)}</strong>
          </span>
          ${result
            ? `<span class="cj7-fixture-vs cj7-fixture-series-score" aria-label="Série: ${escapeHtml(nameA)} ${seriesScore.teamA} a ${seriesScore.teamB} ${escapeHtml(nameB)}">${seriesScore.teamA}–${seriesScore.teamB}</span>`
            : '<span aria-hidden="true" class="cj7-fixture-vs">VS</span>'}
          <span class="cj7-fixture-team cj7-fixture-team-away">
            ${logoB ? `<img src="${escapeHtml(logoB)}" alt="" class="cj7-fixture-team-logo" width="22" height="22">` : ''}
            <strong>${escapeHtml(nameB)}</strong>
          </span>
          ${result ? `<ol class="cj7-fixture-result-maps" aria-label="Mapas disputados; placar na ordem ${escapeHtml(nameA)} e ${escapeHtml(nameB)}">${result.maps.map(map => `<li><span>${escapeHtml(map.name)}</span><strong>${map.teamAScore}–${map.teamBScore}</strong></li>`).join('')}</ol>` : ''}
          ${isGroupRound && matchId ? `<div class="cj7-fixture-odds-slot" data-cj7-odds="${matchId}" role="status" aria-live="polite" aria-atomic="true" aria-label="Odds do confronto ${escapeHtml(nameA)} contra ${escapeHtml(nameB)}"><span class="cj7-odds-loading">Carregando odds…</span></div>` : ''}
        </div>
        <div class="cj7-fixture-actions">
          <span class="cj7-fixture-state ${result ? 'is-completed' : ''}">${result ? 'Concluída' : 'Agendada'}</span>
          ${result ? `<a class="btn-secondary cj7-match-room-link" href="${escapeHtml(result.faceitUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir sala FACEIT: ${escapeHtml(nameA)} contra ${escapeHtml(nameB)}">Sala FACEIT <span aria-hidden="true">↗</span></a>` : ''}
          ${isGroupRound && matchId ? `<a class="portal-subnav-btn cj7-matchup-link" href="/confronto/${matchId}?season=COPA_JUNGE_7">Raio-X <span aria-hidden="true">→</span></a>` : ''}
        </div>
      </article>
    `;}).join('');
    container.querySelectorAll('[data-cj7-round]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.cj7Round) === roundIndex));
    });
    const EventType = container.ownerDocument?.defaultView?.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
    if (EventType && typeof container.dispatchEvent === 'function') {
      const matchIds = round.matches.map((match,index) => roundIndex < 5 ? `r${roundIndex + 1}-${index + 1}` : null).filter(Boolean);
      container.dispatchEvent(new EventType('cj7:agenda-rendered',{detail:{container,matchIds},bubbles:true}));
    }
  }

  function renderInto(container, seasonKey, season) {
    if (!container) return;
    const state = competitionStatus(season);
    const stateClass = state === 'Finalizada' ? 'is-finished' : state === 'Não iniciada' ? 'is-upcoming' : 'is-active';
    const initialRound = nextRoundIndex();
    const groupRounds = ROUNDS.slice(0, 5);
    const playoffRounds = ROUNDS.slice(5);
    const groupMatchCount = groupRounds.reduce((total, round) => total + round.matches.length, 0);
    const nextRound = ROUNDS[initialRound];
    const nextMatch = nextRound?.matches.find(match => {
      const [hour, minute] = match.time.replace('h', '').split(':').map(Number);
      return new Date(`${match.date}T${String(hour).padStart(2, '0')}:${String(minute || 0).padStart(2, '0')}:00`) >= new Date();
    }) || nextRound?.matches[0];
    container.innerHTML = `
      <nav class="portal-breadcrumb" aria-label="Breadcrumb">
        <a class="breadcrumb-item" href="${seasonHref('/?tab=classificacao', seasonKey)}">Copa Junge</a>
        <span class="breadcrumb-separator" aria-hidden="true">/</span>
        <span class="breadcrumb-current" aria-current="page">CJ7</span>
      </nav>

      <header class="cj7-hub-hero">
        <div class="cj7-hub-hero-copy">
          <span class="portal-kicker">Copa Junge · edição 07</span>
          <h1 class="font-display">${seasonKey === 'COPA_JUNGE_7' ? '<span class="sr-only">COPA JUNGE 7</span><img class="cj7-hub-official-logo" src="/assets/brand/cj7/logo-dark.png" alt="" width="768" height="280" decoding="async">' : 'COPA JUNGE 7'}</h1>
          <p>Calendário, elencos e previsões da competição em um só lugar.</p>
          <div class="cj7-hub-actions">
            <a class="btn btn-primary" href="${seasonHref('/?tab=pickem', seasonKey)}">Abrir Pick’em</a>
            <a class="portal-subnav-btn" href="${seasonHref('/?tab=times', seasonKey)}">Ver times</a>
            ${globalThis.CJ7Anthems?.renderLink('competition', seasonKey) || ''}
          </div>
        </div>
        <div class="cj7-hub-spotlight">
          ${seasonKey === 'COPA_JUNGE_7' ? '<figure class="cj7-hub-trophy"><img src="/assets/brand/cj7/trophy.png" alt="Troféu oficial da Copa Junge 7" width="166" height="360" decoding="async"><figcaption>O troféu em disputa</figcaption></figure>' : ''}
        <aside class="cj7-next-match" aria-label="Próximo confronto agendado">
          <span class="cj7-next-match-label">${nextRound ? `Próximo confronto · ${escapeHtml(nextRound.label)}` : 'Agenda da competição'}</span>
          ${nextMatch ? `<div class="cj7-next-match-teams"><strong>${escapeHtml(teamName(nextMatch.teamA))}</strong><span aria-hidden="true">×</span><strong>${escapeHtml(teamName(nextMatch.teamB))}</strong></div><p>${escapeHtml(nextMatch.day)} · ${escapeHtml(nextMatch.time)}</p>` : '<p>Consulte os confrontos publicados na agenda.</p>'}
          <span class="competition-state ${stateClass}">${state}</span>
        </aside>
        </div>
      </header>

      <section class="competition-metrics" aria-label="Resumo da CJ7">
        <div><strong>${String(TEAMS.length).padStart(2, '0')}</strong><span>times</span></div>
        <div><strong>${String(groupRounds.length).padStart(2, '0')}</strong><span>rodadas classificatórias</span></div>
        <div><strong>${String(groupMatchCount).padStart(2, '0')}</strong><span>confrontos</span></div>
        <div><strong>${String(playoffRounds.reduce((total, round) => total + round.matches.length, 0)).padStart(2, '0')}</strong><span>séries de playoffs</span></div>
      </section>

      <div class="cj7-layout">
        <section class="cj7-schedule-panel" aria-labelledby="cj7-schedule-title">
          <header class="cj7-panel-heading">
            <div>
              <span class="portal-kicker">Calendário</span>
              <h2 id="cj7-schedule-title">Agenda e resultados</h2>
            </div>
            <p class="cj7-selected-round" aria-live="polite"></p>
          </header>
          <div class="cj7-round-tabs" role="group" aria-label="Selecionar rodada">
            ${ROUNDS.map((round, index) => `<button type="button" data-cj7-round="${index}" aria-pressed="false">${index < 5 ? `R${index + 1}` : index === 5 ? 'SF' : 'F'}<span class="sr-only"> · ${round.label}</span></button>`).join('')}
          </div>
          <div class="cj7-fixture-list"></div>
          <p class="cj7-schedule-source">Horários conforme a tabela oficial da competição.</p>
        </section>

        <section class="cj7-teams-panel" aria-labelledby="cj7-teams-title">
          <header class="cj7-panel-heading">
            <div>
              <span class="portal-kicker">Elencos pós-draft</span>
              <h2 id="cj7-teams-title">Times da CJ7</h2>
            </div>
          </header>
          <ol class="cj7-team-list">
            ${TEAMS.map((team, index) => `
              <li>
                <span class="cj7-team-seed">${String(index + 1).padStart(2, '0')}</span>
                <a class="cj7-team-name cj7-team-link" href="/times/${team.id}?season=COPA_JUNGE_7">
                  <img src="${escapeHtml(team.logo)}" alt="" class="cj7-team-list-logo" width="38" height="38" loading="lazy">
                  <span class="cj7-team-info">
                    <strong>${escapeHtml(team.name)}</strong>
                    <small>Capitão: ${escapeHtml(team.captain)} · ver formação e jogos</small>
                  </span>
                </a>
                <span class="cj7-team-pr">${escapeHtml(team.pr)}<small>PR</small></span>
              </li>
            `).join('')}
          </ol>
        </section>
      </div>

      <nav class="portal-subnav cj7-tools" aria-label="Ferramentas da CJ7">
        <span class="portal-nav-label portal-nav-label-tournament">Ferramentas CJ7</span>
        <a class="portal-subnav-btn" href="${seasonHref('/scout', seasonKey)}">Scout e dossiê</a>
        <a class="portal-subnav-btn" href="${seasonHref('/?tab=draft', seasonKey)}">Simulador de draft</a>
        <a class="portal-subnav-btn" href="${seasonHref('/ranking-oficial', seasonKey)}">Power Ranking</a>
        <a class="portal-subnav-btn" href="${seasonHref('/fantasy', seasonKey)}">Pastola</a>
      </nav>
    `;
    container.querySelector('.cj7-round-tabs').addEventListener('click', event => {
      const button = event.target.closest('[data-cj7-round]');
      if (button) renderMatches(container, Number(button.dataset.cj7Round));
    });
    renderMatches(container, initialRound);
  }

  function renderTeamsInto(container, season) {
    if (!container) return;
    const state = competitionStatus(season);
    const stateClass = state === 'Finalizada' ? 'is-finished' : state === 'Não iniciada' ? 'is-upcoming' : 'is-active';
    container.innerHTML = `
      <nav class="portal-breadcrumb" aria-label="Breadcrumb">
        <a class="breadcrumb-item" href="/?tab=cj7&amp;season=COPA_JUNGE_7">Copa Junge 7</a>
        <span class="breadcrumb-separator" aria-hidden="true">/</span>
        <span class="breadcrumb-current" aria-current="page">Times</span>
      </nav>
      <header class="competition-page-head competition-page-head-cup">
        <div><span class="portal-kicker">Copa Junge · edição 07</span><h1 class="font-display">Times da CJ7</h1><p>Consulte as formações oficiais, escudos e confrontos de cada equipe.</p></div>
        <span class="competition-state ${stateClass}">${state}</span>
      </header>
      <section class="cj7-teams-panel" aria-labelledby="cj7-directory-title">
        <header class="cj7-panel-heading"><div><span class="portal-kicker">Elencos pós-draft</span><h2 id="cj7-directory-title">Todos os times</h2></div><span>${String(TEAMS.length).padStart(2, '0')} times</span></header>
        <ol class="cj7-team-list">
          ${TEAMS.map((team, index) => `
            <li>
              <span class="cj7-team-seed">${String(index + 1).padStart(2, '0')}</span>
              <a class="cj7-team-name cj7-team-link" href="/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7">
                <img src="${escapeHtml(team.logo)}" alt="" class="cj7-team-list-logo" width="38" height="38" loading="lazy">
                <span class="cj7-team-info">
                  <strong>${escapeHtml(team.name)}</strong>
                  <small>Capitão: ${escapeHtml(team.captain)} · ver formação e jogos</small>
                </span>
              </a>
              <span class="cj7-team-pr">${escapeHtml(team.pr)}<small>PR</small></span>
            </li>`).join('')}
        </ol>
      </section>`;
  }

  function renderMatchesInto(container) {
    if (!container) return;
    const initialRound = nextRoundIndex();
    container.innerHTML = `
      <div class="matches-clips-root space-y-6">
        <header class="competition-page-head competition-page-head-cup">
          <div>
            <span class="portal-kicker">Copa Junge · edição 07</span>
            <h1 class="font-display">Agenda CJ7</h1>
            <p>Calendário oficial, resultados por mapa e salas FACEIT já registradas.</p>
          </div>
          <a class="portal-subnav-btn" href="/?tab=cj7&amp;season=COPA_JUNGE_7">Calendário completo</a>
        </header>
        <section class="cj7-schedule-panel" aria-labelledby="cj7-matches-title">
          <header class="cj7-panel-heading"><div><span class="portal-kicker">Rodada selecionada</span><h2 id="cj7-matches-title">Agenda e resultados</h2></div><p class="cj7-selected-round" aria-live="polite"></p></header>
          <div class="cj7-fixture-list"></div>
          <p class="cj7-schedule-source">Horários conforme a tabela oficial da competição.</p>
        </section>
      </div>
    `;
    renderMatches(container, initialRound);
  }

  const GROUP_MATCHES = ROUNDS.slice(0, 5).flatMap((round, roundIndex) => round.matches.map((match, matchIndex) => ({
    id: `r${roundIndex + 1}-${matchIndex + 1}`,
    round: roundIndex + 1,
    home: match.teamA,
    away: match.teamB,
    scheduledAt: `${match.date}T${match.time.replace('h', ':00')}-03:00`,
  })));

  const PLAYOFF_MATCHES = ROUNDS.slice(5).flatMap((round, roundOffset) => round.matches.map(match => ({
    id: match.id,
    round: 6 + roundOffset,
    stage: 'playoff',
    format: match.format || 'MD3',
    home: match.teamA,
    away: match.teamB,
    scheduledAt: `${match.date}T${match.time.replace('h', ':00')}-03:00`,
  })));

  return { teams: TEAMS, rounds: ROUNDS, groupMatches: GROUP_MATCHES, playoffMatches: PLAYOFF_MATCHES, renderInto, renderTeamsInto, renderMatchesInto };
}));
