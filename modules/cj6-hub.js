/** Hub histórico da CJ6 com proveniência explícita e dados oficiais quando disponíveis. */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CJ6Hub = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const SEASON = 'COPA_JUNGE_6';
  let renderRequest = 0;
  const DEMO_GROUPS = [
    { name: 'Grupo A', teams: [
      { position: 1, team: 'Time demonstração 01', points: 9, matches: 3, wins: 3, losses: 0, roundDiff: 22 },
      { position: 2, team: 'Time demonstração 02', points: 6, matches: 3, wins: 2, losses: 1, roundDiff: 8 },
      { position: 3, team: 'Time demonstração 03', points: 3, matches: 3, wins: 1, losses: 2, roundDiff: -7 },
      { position: 4, team: 'Time demonstração 04', points: 0, matches: 3, wins: 0, losses: 3, roundDiff: -23 }
    ] },
    { name: 'Grupo B', teams: [
      { position: 1, team: 'Time demonstração 05', points: 9, matches: 3, wins: 3, losses: 0, roundDiff: 18 },
      { position: 2, team: 'Time demonstração 06', points: 6, matches: 3, wins: 2, losses: 1, roundDiff: 4 },
      { position: 3, team: 'Time demonstração 07', points: 3, matches: 3, wins: 1, losses: 2, roundDiff: -5 },
      { position: 4, team: 'Time demonstração 08', points: 0, matches: 3, wins: 0, losses: 3, roundDiff: -17 }
    ] }
  ];
  const DEMO_MATCHES = [
    { round: 'Semifinal 1', teamA: 'Time demonstração 01', scoreA: 2, teamB: 'Time demonstração 06', scoreB: 1, map: 'Mirage' },
    { round: 'Semifinal 2', teamA: 'Time demonstração 05', scoreA: 2, teamB: 'Time demonstração 02', scoreB: 0, map: 'Inferno' },
    { round: 'Final', teamA: 'Time demonstração 01', scoreA: 2, teamB: 'Time demonstração 05', scoreB: 1, map: 'Ancient' }
  ];

  function seasonHref(path, seasonKey) {
    return seasonKey ? `${path}${path.includes('?') ? '&' : '?'}season=${encodeURIComponent(seasonKey)}` : path;
  }

  function text(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : '';
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function numberCell(value, integer = false, minimum = null) {
    const valid = typeof value === 'number' && Number.isFinite(value) && (!integer || Number.isInteger(value)) && (minimum === null || value >= minimum);
    return valid
      ? escapeHtml(value)
      : '<span class="cj-hub-pending-value">Pendente</span>';
  }

  function renderGroupTable(name, rows) {
    if (!Array.isArray(rows)) return '';
    const teams = rows.filter(row => row && typeof row === 'object' && text(row.team));
    if (!teams.length) return '';

    return `
      <article class="gaming-card">
        <h2 class="cj-hub-card-title">${escapeHtml(name)}</h2>
        <div class="table-container">
          <table class="cj-hub-data-table">
            <thead><tr>
              <th scope="col">#</th><th scope="col">Equipe</th><th scope="col">Pts</th>
              <th scope="col">J</th><th scope="col">V</th><th scope="col">D</th><th scope="col">RD</th>
            </tr></thead>
            <tbody>${teams.map(team => `
              <tr>
                <td>${numberCell(team.position, true, 1)}</td>
                <th scope="row">${escapeHtml(text(team.team))}</th>
                <td>${numberCell(team.points, true, 0)}</td>
                <td>${numberCell(team.matches, true, 0)}</td>
                <td>${numberCell(team.wins, true, 0)}</td>
                <td>${numberCell(team.losses, true, 0)}</td>
                <td>${numberCell(team.roundDiff, true)}</td>
              </tr>
            `).join('')}</tbody>
          </table>
        </div>
      </article>
    `;
  }

  function renderDemoPreview() {
    const stats = [
      ['08', 'equipes de exemplo'],
      ['02', 'grupos de exemplo'],
      ['12', 'partidas de exemplo']
    ].map(([value, label]) => '<div><strong>' + value + '</strong><span>' + label + '</span></div>').join('');
    const matches = DEMO_MATCHES.map(match => (
      '<article class="cj6-demo-match">' +
        '<div><span>' + escapeHtml(match.round) + '</span><small>Mock</small></div>' +
        '<p><strong>' + escapeHtml(match.teamA) + '</strong><b>' + numberCell(match.scoreA) + '</b></p>' +
        '<p><strong>' + escapeHtml(match.teamB) + '</strong><b>' + numberCell(match.scoreB) + '</b></p>' +
        '<small>Mapa de exemplo · ' + escapeHtml(match.map) + '</small>' +
      '</article>'
    )).join('');
    return '<div class="cj6-demo-stats" role="group" aria-label="Indicadores de demonstração">' + stats + '</div>' +
      '<div class="cj6-demo-grid">' +
        DEMO_GROUPS.map(group => renderGroupTable(group.name, group.teams)).join('') +
        '<section class="gaming-card cj6-demo-matches" aria-labelledby="cj6-demo-matches-title">' +
          '<h2 class="cj-hub-card-title" id="cj6-demo-matches-title">Confrontos de exemplo</h2>' + matches +
        '</section>' +
      '</div>';
  }

  function renderMatch(match, fallbackRound) {
    if (!match || typeof match !== 'object') return '';
    const teamA = match.teamA;
    const teamB = match.teamB;
    const nameA = text(typeof teamA === 'string' ? teamA : teamA?.name);
    const nameB = text(typeof teamB === 'string' ? teamB : teamB?.name);
    if (!nameA || !nameB) return '';

    const scoreA = typeof teamA === 'object' ? teamA.score : match.teamAScore;
    const scoreB = typeof teamB === 'object' ? teamB.score : match.teamBScore;
    const hasScoreA = Number.isInteger(scoreA) && scoreA >= 0;
    const hasScoreB = Number.isInteger(scoreB) && scoreB >= 0;
    const mapNames = [text(match.map), text(match.mapName)];
    if (Array.isArray(match.maps)) {
      match.maps.forEach(map => mapNames.push(text(typeof map === 'string' ? map : map?.name || map?.map)));
    }
    const maps = [...new Set(mapNames.filter(Boolean))];
    const round = text(match.round) || fallbackRound;

    return `
      <article class="gaming-card">
        <h3 class="cj-hub-card-title">${escapeHtml(round)}</h3>
        <p class="cj-hub-copy">
          ${escapeHtml(nameA)} <span>${hasScoreA ? escapeHtml(scoreA) : '<span class="cj-hub-pending-value">Pendente</span>'}</span>
          — ${escapeHtml(nameB)} <span>${hasScoreB ? escapeHtml(scoreB) : '<span class="cj-hub-pending-value">Pendente</span>'}</span>
        </p>
        ${maps.length ? `<p class="cj-hub-copy">Mapas: ${maps.map(escapeHtml).join(', ')}</p>` : ''}
      </article>
    `;
  }

  function renderPlayoffs(playoffs, bracket) {
    if (!playoffs || typeof playoffs !== 'object') return '';
    const cards = [];
    const champion = text(playoffs.champion) || text(bracket?.champion);
    const runnerUp = text(playoffs.runnerUp) || text(playoffs.viceChampion) || text(bracket?.runnerUp) || text(bracket?.viceChampion);
    if (champion || runnerUp) {
      cards.push(`
        <article class="gaming-card">
          <h2 class="cj-hub-card-title">Resultado da competição</h2>
          ${champion ? `<p class="cj-hub-copy">Campeão: <strong>${escapeHtml(champion)}</strong></p>` : ''}
          ${runnerUp ? `<p class="cj-hub-copy">Vice-campeão: <strong>${escapeHtml(runnerUp)}</strong></p>` : ''}
        </article>
      `);
    }

    ['upperBracket', 'lowerBracket', 'matches'].forEach(key => {
      if (Array.isArray(playoffs[key])) {
        playoffs[key].forEach((match, index) => {
          const card = renderMatch(match, `${key === 'matches' ? 'Confronto' : 'Playoffs'} ${index + 1}`);
          if (card) cards.push(card);
        });
      }
    });
    const finalCard = renderMatch(playoffs.grandFinal, 'Final');
    if (finalCard) cards.push(finalCard);
    return cards.join('');
  }

  function responseView(response, error) {
    const bracket = response?.bracket || response?.data?.bracket || response?.data?.data || response?.data || null;
    const source = response?.source;
    const cachedSource = response?.cachedSource;
    const season = response?.season || bracket?.season;
    const pendingSource = response?.status === 'pending_source' || bracket?.status === 'pending_source';
    const trusted = !error && response?.success !== false && season === SEASON && !pendingSource && (
      source === 'network' || (source === 'cache' && cachedSource === 'network')
    );
    const groups = trusted ? response?.groups || bracket?.groups : null;
    const playoffs = trusted ? response?.playoffs || bracket?.playoffs : null;
    const sections = [
      renderGroupTable('Grupo A', groups?.groupA),
      renderGroupTable('Grupo B', groups?.groupB),
      renderPlayoffs(playoffs, bracket)
    ].filter(Boolean).join('');

    let provenance = 'Origem não confirmada';
    if (source === 'network') provenance = 'Origem: API (network)';
    if (source === 'cache' && cachedSource === 'network') provenance = 'Origem: cache da API';
    if (source === 'mock_fallback') provenance = 'Origem: fallback local (não oficial)';
    if (source === 'cache' && cachedSource === 'mock_fallback') provenance = 'Origem: cache de amostra (não oficial)';

    let message = 'A consulta não retornou dados oficiais verificáveis para esta temporada.';
    if (error) message = 'Não foi possível consultar a fonte do torneio. Os dados permanecem pendentes.';
    else if (!response) message = 'A API do torneio não está disponível. Os dados permanecem pendentes.';
    else if (season !== SEASON) message = 'A resposta não corresponde à temporada CJ6; nenhum dado foi exibido.';
    else if (pendingSource) message = 'A fonte oficial do torneio ainda está pendente.';
    else if (source === 'mock_fallback' || cachedSource === 'mock_fallback') message = 'A resposta de contingência local não tem valor oficial; nenhum dado dela foi exibido.';
    else if (source === 'cache' && cachedSource !== 'network') message = 'A origem deste cache não foi confirmada; os dados foram ocultados.';
    else if (sections) message = 'Exibindo somente campos presentes em uma resposta verificável. Campos ausentes continuam pendentes.';

    return { provenance, message, sections, mockPreview: !sections };
  }

  function renderPage(container, view, seasonKey, season) {
    if (view.mockPreview) {
      const isActive = season?.status === 'active';
      const status = isActive ? 'Em andamento' : 'Finalizada';
      container.innerHTML = [
        '<nav class="portal-breadcrumb" aria-label="Breadcrumb">',
          '<a class="breadcrumb-item" href="' + seasonHref('/?tab=classificacao', seasonKey) + '">Copa Junge</a>',
          '<span class="breadcrumb-separator" aria-hidden="true">/</span>',
          '<span class="breadcrumb-current" aria-current="page">CJ6</span>',
        '</nav>',
        '<header class="competition-page-head competition-page-head-finished">',
          '<div><span class="portal-kicker">Copa Junge · edição 06</span>',
          '<h1 class="font-display">COPA JUNGE 6</h1>',
          '<p>Consulte o histórico da edição ou troque para a CJ7 ativa.</p></div>',
          '<span class="competition-state ' + (isActive ? 'is-active' : 'is-finished') + '">' + status + '</span>',
        '</header>',
        '<nav class="portal-subnav cj6-tools" aria-label="Áreas da CJ6">',
          '<a class="portal-subnav-btn active" aria-current="page" href="' + seasonHref('/?tab=cj6', seasonKey) + '">Visão geral</a>',
          '<a class="portal-subnav-btn" href="' + seasonHref('/?tab=grupos-playoffs', seasonKey) + '">Grupos e playoffs</a>',
          '<a class="portal-subnav-btn" href="' + seasonHref('/?tab=matches', seasonKey) + '">Partidas e clipes</a>',
          '<a class="portal-subnav-btn" href="' + seasonHref('/?tab=cj7', 'COPA_JUNGE_7') + '">Ver agenda da CJ7</a>',
        '</nav>',
        '<section class="cj6-mock-notice" role="note" aria-label="Dados mockados para validação de UX">',
          '<strong>Preview de UX · dados mockados</strong>',
          '<span>' + escapeHtml(view.message) + ' Os nomes, placares e números abaixo são fictícios e não representam o histórico oficial.</span>',
          '<a href="/DADOS_PENDENTES.md">Ver dados pendentes</a>',
        '</section>',
        renderDemoPreview()
      ].join('');
      return;
    }
    container.innerHTML = `
      <nav class="portal-breadcrumb" aria-label="Breadcrumb">
        <a class="breadcrumb-item" href="${seasonHref('/?tab=classificacao', seasonKey)}">Copa Junge</a>
        <span class="breadcrumb-separator" aria-hidden="true">/</span>
        <span class="breadcrumb-current" aria-current="page">CJ6</span>
      </nav>

      <div class="portal-section-heading">
        <div>
          <span class="portal-kicker">Temporada ${SEASON}</span>
          <h1 class="font-display">COPA JUNGE 6 (CJ6)</h1>
          <p>Registros do torneio aparecem somente quando a resposta tem origem e temporada verificáveis.</p>
        </div>
        <nav class="portal-subnav" aria-label="Áreas da CJ6">
          <a class="portal-subnav-btn active" aria-current="page" href="${seasonHref('/?tab=cj6', seasonKey)}">Visão geral</a>
          <a class="portal-subnav-btn" href="${seasonHref('/?tab=grupos-playoffs', seasonKey)}">Grupos e playoffs</a>
          <a class="portal-subnav-btn" href="${seasonHref('/?tab=matches', seasonKey)}">Partidas e clipes</a>
        </nav>
      </div>

      <section class="card cj-hub-pending" role="status" aria-live="polite">
        <div class="cj-hub-card-header">
          <h2 class="cj-hub-card-title">Estado dos dados</h2>
          <span class="cj-hub-card-badge cj-hub-provenance">${escapeHtml(view.provenance)}</span>
        </div>
        <p class="cj-hub-copy">${escapeHtml(view.message)}</p>
        <p class="cj-hub-copy">Inventário e próximos passos: <a href="/DADOS_PENDENTES.md">DADOS_PENDENTES.md</a>.</p>
      </section>

      ${view.sections ? `<section class="cj-hub-grid" aria-label="Dados do torneio">${view.sections}</section>` : ''}
    `;
  }

  async function renderInto(container, seasonKey, season) {
    if (!container) return;
    const request = ++renderRequest;
    renderPage(container, { provenance: 'Consultando fonte', message: 'Verificando os dados da temporada CJ6…', sections: '' }, seasonKey, season);

    let response = null;
    let error = false;
    try {
      const api = typeof window !== 'undefined' ? window.CJApi?.api : null;
      if (!api || typeof api.getTournamentBracket !== 'function') throw new Error('API indisponível');
      response = await api.getTournamentBracket(SEASON);
    } catch (exception) {
      if (request !== renderRequest) return;
      error = true;
      console.warn('Falha ao carregar dados do torneio CJ6:', exception);
    }

    if (request === renderRequest) renderPage(container, responseView(response, error), seasonKey, season);
  }

  return { renderInto };
}));
