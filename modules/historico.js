// modules/historico.js
// Controlador Interativo do Módulo de Histórico das Copas (Hall of Fame & Arquivo CJ)

import {
  getEditions,
  getEdition,
  getEditionTeamsWithStats,
  getEditionPlayers,
  getHallOfFame,
  getMatchStats
} from '../services/copa-history.js';
import {historySeasonKeyFromEditionId, initializePortalHeader, reflectPortalSeasonSelection} from './portal-header.js';

let currentEditionId = 'cj6';
let currentTab = 'visao-geral';
let currentSortKey = 'rating';
let currentSortDir = 'desc';
let currentSearch = '';
let currentPotFilter = 'all';
let currentTeamFilter = 'all';

/**
 * Inicializa a página e seus ouvintes de evento.
 */
export async function initHistorico() {
  const container = document.getElementById('history-app');
  if (!container) return;

  // Extrair parâmetros da URL se presentes (?ed=cjN / ?ed=hall-of-fame)
  const urlParams = new URLSearchParams(window.location.search);
  const edParam = urlParams.get('ed');
  const tabParam = urlParams.get('tab');
  const seasonMatch = /^COPA_JUNGE_([1-7])$/.exec(urlParams.get('season') || '');

  if (edParam) {
    currentEditionId = edParam.toLowerCase();
  } else if (seasonMatch) {
    currentEditionId = `cj${seasonMatch[1]}`;
  }
  if (tabParam) {
    currentTab = tabParam.toLowerCase();
  }

  await initializePortalHeader();
  await renderApp();

  // Histórico de navegação popstate
  window.addEventListener('popstate', async () => {
    const p = new URLSearchParams(window.location.search);
    const seasonMatch = /^COPA_JUNGE_([1-7])$/.exec(p.get('season') || '');
    const ed = p.get('ed') || (seasonMatch ? `cj${seasonMatch[1]}` : 'cj6');
    const tab = p.get('tab') || 'visao-geral';
    if (ed !== currentEditionId || tab !== currentTab) {
      currentEditionId = ed;
      currentTab = tab;
      await renderApp();
    }
  });
}

/**
 * Atualiza URL sem recarregar a página
 */
function updateURL(ed, tab) {
  const url = new URL(window.location);
  url.searchParams.set('ed', ed);
  const seasonKey = historySeasonKeyFromEditionId(ed);
  if (seasonKey) url.searchParams.set('season', seasonKey);
  if (tab && tab !== 'visao-geral') {
    url.searchParams.set('tab', tab);
  } else {
    url.searchParams.delete('tab');
  }
  window.history.pushState({}, '', url);
}

/**
 * Renderização central da página
 */
export async function renderApp() {
  const container = document.getElementById('history-app');
  if (!container) return;

  window.CJPortalLoading?.start('Carregando arquivo histórico…');

  container.innerHTML = `
    <div class="shell history-container" aria-busy="true">
      <div id="history-switcher-slot">
        <div style="display:flex; gap:8px; margin-bottom:1.5rem; flex-wrap:wrap;">
          <div class="hud-skeleton" style="width:110px; height:40px; border-radius:8px;"></div>
          <div class="hud-skeleton" style="width:110px; height:40px; border-radius:8px;"></div>
          <div class="hud-skeleton" style="width:110px; height:40px; border-radius:8px;"></div>
          <div class="hud-skeleton" style="width:130px; height:40px; border-radius:8px;"></div>
        </div>
      </div>
      <div id="history-hero-slot">
        <div class="history-hero is-skeleton" style="display:flex; flex-direction:column; gap:1.25rem; padding:2rem 1.5rem; background:var(--bg-surface, #13131A); border:1px solid var(--border-subtle, rgba(255,255,255,0.08)); border-radius:12px; margin-bottom:2rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:16px;">
            <div style="display:flex; flex-direction:column; gap:8px;">
              <div class="hud-skeleton" style="width:140px; height:16px; border-radius:4px;"></div>
              <div class="hud-skeleton" style="width:260px; height:36px; border-radius:6px;"></div>
            </div>
            <div class="hud-skeleton" style="width:100px; height:32px; border-radius:20px;"></div>
          </div>
          <div class="history-podium-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:16px; margin-top:1rem;">
            <div class="history-podium-card is-skeleton" style="min-height:220px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:1.5rem; background:rgba(255,255,255,0.02); border:1px solid var(--border-subtle, rgba(255,255,255,0.06)); border-radius:10px;">
              <div class="hud-skeleton" style="width:48px; height:48px; border-radius:50%;"></div>
              <div class="hud-skeleton" style="width:130px; height:22px; border-radius:4px;"></div>
              <div class="hud-skeleton" style="width:90px; height:14px; border-radius:4px;"></div>
            </div>
            <div class="history-podium-card is-skeleton" style="min-height:240px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:1.5rem; background:rgba(255,255,255,0.03); border:1px solid rgba(245,158,11,0.2); border-radius:10px;">
              <div class="hud-skeleton" style="width:64px; height:64px; border-radius:50%;"></div>
              <div class="hud-skeleton" style="width:160px; height:28px; border-radius:4px;"></div>
              <div class="hud-skeleton" style="width:110px; height:16px; border-radius:4px;"></div>
            </div>
            <div class="history-podium-card is-skeleton" style="min-height:220px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:1.5rem; background:rgba(255,255,255,0.02); border:1px solid var(--border-subtle, rgba(255,255,255,0.06)); border-radius:10px;">
              <div class="hud-skeleton" style="width:48px; height:48px; border-radius:50%;"></div>
              <div class="hud-skeleton" style="width:130px; height:22px; border-radius:4px;"></div>
              <div class="hud-skeleton" style="width:90px; height:14px; border-radius:4px;"></div>
            </div>
          </div>
        </div>
      </div>
      <div id="history-tabs-slot">
        <div style="display:flex; gap:8px; margin-bottom:1.5rem;">
          <div class="hud-skeleton" style="width:90px; height:36px; border-radius:6px;"></div>
          <div class="hud-skeleton" style="width:90px; height:36px; border-radius:6px;"></div>
          <div class="hud-skeleton" style="width:90px; height:36px; border-radius:6px;"></div>
          <div class="hud-skeleton" style="width:110px; height:36px; border-radius:6px;"></div>
        </div>
      </div>
      <div id="history-content-slot" aria-busy="true">
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:1.25rem;">
          <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:60px; height:32px;"></div></div>
          <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:60px; height:32px;"></div></div>
          <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:120px; height:32px;"></div></div>
        </div>
      </div>
    </div>
    <div id="history-modal-container"></div>
  `;

  try {
    const editions = await getEditions();
    renderSwitcher(editions);

    if (currentEditionId === 'hall-of-fame') {
      await renderHallOfFameView();
      return;
    }

    const edition = await getEdition(currentEditionId);
    renderHero(edition);
    renderTabs(edition);
    await renderTabContent(edition);
  } finally {
    const historyContainer = container.querySelector('.history-container');
    if (historyContainer) historyContainer.removeAttribute('aria-busy');
    window.CJPortalLoading?.stop();
  }
}

/**
 * Renderiza o Edition Switcher no topo
 */
function renderSwitcher(editions) {
  const slot = document.getElementById('history-switcher-slot');
  if (!slot) return;

  const editionItems = [
    ...editions.map(ed => ({
      id: ed.id,
      name: ed.name,
      badgeText: ed.identityStatus === 'unconfirmed' ? 'Arquivo parcial' : ed.status === 'finished' ? 'Finalizada' : ed.status === 'upcoming' ? 'Não iniciada' : 'Em Andamento',
      badgeClass: ed.identityStatus === 'unconfirmed' ? 'provisional' : ed.status === 'finished' ? 'finished' : ed.status === 'upcoming' ? 'upcoming' : 'ongoing',
      icon: ed.identityStatus === 'unconfirmed' ? '📺' : (ed.status === 'finished' ? '🏆' : ed.status === 'upcoming' ? '📅' : '⚡')
    })),
    {
      id: 'hall-of-fame',
      name: 'Hall of Fame Geral',
      badgeText: 'Galeria',
      badgeClass: 'hof',
      icon: '👑'
    }
  ];

  slot.innerHTML = `
    <nav class="history-switcher-wrapper" aria-label="Seletor de Edição da Copa Junge">
      ${editionItems.map(item => `
        <button
          type="button"
          class="history-edition-btn ${currentEditionId === item.id ? 'is-active' : ''}"
          data-edition-target="${item.id}"
        >
          <span class="edition-name">
            <span aria-hidden="true">${item.icon}</span>
            <strong>${item.name}</strong>
          </span>
          <span class="edition-badge ${item.badgeClass}">${item.badgeText}</span>
        </button>
      `).join('')}
    </nav>
  `;

  slot.querySelectorAll('[data-edition-target]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const target = btn.dataset.editionTarget;
      if (target === currentEditionId) return;
      currentEditionId = target;
      currentTab = 'visao-geral';
      updateURL(currentEditionId, currentTab);
      const seasonKey = historySeasonKeyFromEditionId(target);
      const edition = editions.find(item => item.id === target);
      if (seasonKey && edition) reflectPortalSeasonSelection({key: seasonKey, type: 'tournament', status: edition.status});
      await renderApp();
    });
  });
}

/**
 * Renderiza o Hero Banner da Edição selecionada
 */
function renderHero(edition) {
  const slot = document.getElementById('history-hero-slot');
  if (!slot) return;

  if (edition.identityStatus === 'unconfirmed') {
    slot.innerHTML = `
      <section class="history-hero-section history-provisional-hero">
        <div class="history-hero-header">
          <div class="history-edition-kicker">
            <span class="edition-badge provisional">Arquivo parcial</span>
            <span>Arquivo parcial de transmissões</span>
          </div>
          <h1 class="history-edition-title font-display">${edition.name}</h1>
          <p class="history-edition-desc">
            Os vídeos nomeiam confrontos da Copa Junge de 2025. Esta lista mantém os candidatos separados e exibe apenas resultados de mapa confirmados visualmente.
          </p>
          <details class="history-evidence-details">
            <summary>Fontes, dúvidas e limitações</summary>
            <p>A edição e as fases oficiais não foram confirmadas para todos os registros. Sem evidência completa, o placar da série, a chave e as estatísticas não são atribuídos.</p>
          </details>
        </div>
      </section>
    `;
    return;
  }

  if (edition.status === 'ongoing' || edition.status === 'upcoming') {
    const isUpcoming = edition.status === 'upcoming';
    slot.innerHTML = `
      <section class="history-hero-section">
        <div class="history-hero-header">
          <div class="history-edition-kicker">
            <span class="edition-badge ${isUpcoming ? 'upcoming' : 'ongoing'}">${isUpcoming ? 'Edição não iniciada' : 'Edição em andamento'}</span>
            <span>Copa Junge Oficial</span>
          </div>
          <h1 class="history-edition-title">${edition.name}</h1>
          <p class="history-edition-desc">
            ${isUpcoming ? 'A Copa Junge 7 ainda não começou. Consulte os elencos definidos e os confrontos agendados; resultados e transmissões ainda não estão disponíveis.' : 'A Copa Junge está em andamento. Consulte os elencos, confrontos disputados e atualizações da competição.'}
          </p>
        </div>

        <div class="history-awards-grid" style="border-top:none; padding-top:0;">
          <div class="history-award-card">
            <div class="award-icon-box">👥</div>
            <div class="award-details">
              <span class="award-title">Equipes Participantes</span>
              <span class="award-player">6 Times Homologados</span>
              <span class="award-stat">30 Atletas na Disputa</span>
            </div>
          </div>
          <div class="history-award-card">
            <div class="award-icon-box">📅</div>
            <div class="award-details">
              <span class="award-title">Rodadas Oficiais</span>
              <span class="award-player">4 Rodadas Suíço</span>
              <span class="award-stat">Início em 18 de Outubro</span>
            </div>
          </div>
          <div class="history-award-card">
            <div class="award-icon-box">🎯</div>
            <div class="award-details">
              <span class="award-title">Formato</span>
              <span class="award-player">Confrontos MD2</span>
              <span class="award-stat">Playoffs MD3 com Prorrogação</span>
            </div>
          </div>
        </div>
      </section>
    `;
    return;
  }

  const meta = edition.metadata || {};
  const champ = meta.champion || {};
  const runner = meta.runnerUp || {};
  const third = meta.thirdPlace || {};
  const mvp = meta.mvp || {};
  const awards = meta.awards || [];

  slot.innerHTML = `
    <section class="history-hero-section">
      <div class="history-hero-header">
        <div class="history-edition-kicker">
          <span class="edition-badge finished">Edição Finalizada · ${edition.date || 'Arquivo'}</span>
          <span>${edition.format || 'Torneio'}</span>
        </div>
        <h1 class="history-edition-title font-display">${edition.name} · Galeria dos Campeões</h1>
        <p class="history-edition-desc">
          ${edition.metadata?.overviewDescription || 'Arquivo histórico da edição com as informações disponíveis nas fontes consultadas.'}
        </p>
      </div>

      <!-- PÓDIO OFICIAL COM TROFÉUS / FACAS CANÔNICAS -->
      <div class="history-podium-grid ${third.teamName ? '' : 'history-podium-grid-two'}">
        <!-- 2º Lugar - Prata -->
        <div class="history-podium-card rank-2">
          <img class="podium-knife-icon podium-runnerup-medal" src="/assets/awards/bagre-runner-up-silver-medal.png" alt="Medalha de bagre prateada do vice-campeão" width="1254" height="1254" decoding="async" loading="lazy">
          <span class="podium-rank-tag">2º LUGAR · VICE-CAMPEÃO</span>
          ${runner.logo ? `<img class="podium-team-logo" src="${runner.logo}" alt="${runner.teamName}">` : ''}
          <h2 class="podium-team-name font-display">${runner.teamName || '—'}</h2>
          <span class="podium-team-cap">Capitão: <strong>${runner.captain || '—'}</strong></span>
          ${runner.lineup ? `
            <div class="champion-lineup-row">
              ${runner.lineup.map(nick => `<span class="champion-player-pill">${nick}</span>`).join('')}
            </div>
          ` : ''}
        </div>

        <!-- 1º Lugar - Ouro (Campeão) -->
        <div class="history-podium-card rank-1">
          <img class="podium-knife-icon podium-champion-trophy" src="/assets/awards/bagre-champion-trophy.png" alt="Troféu dourado em forma de bagre para o time campeão" width="1254" height="1254" decoding="async" loading="lazy">
          <span class="podium-rank-tag">🏆 GRANDE CAMPEÃO</span>
          ${champ.logo ? `<img class="podium-team-logo" src="${champ.logo}" alt="${champ.teamName}" style="width:72px; height:72px;">` : ''}
          <h2 class="podium-team-name font-display" style="font-size:36px; color:var(--gold-text);">${champ.teamName || '—'}</h2>
          <span class="podium-team-cap" style="font-size:13px;">Capitão: <strong style="color:var(--gold-text);">${champ.captain || '—'}</strong></span>
          ${champ.lineup ? `
            <div class="champion-lineup-row">
              ${champ.lineup.map(nick => `
                <span class="champion-player-pill" style="border-color:var(--gold-border); background:rgba(245,158,11,0.08);">
                  ⭐ ${nick}
                </span>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- 3º Lugar - Bronze -->
        ${third.teamName ? `
          <div class="history-podium-card rank-3">
            <img class="podium-knife-icon podium-third-medal" src="/assets/awards/bagre-runner-up-silver-medal.png" alt="Medalha de bagre de bronze do 3º colocado" width="1254" height="1254" decoding="async" loading="lazy">
            <span class="podium-rank-tag">3º LUGAR · BRONZE</span>
            ${third.logo ? `<img class="podium-team-logo" src="${third.logo}" alt="${third.teamName}">` : ''}
            <h2 class="podium-team-name font-display">${third.teamName}</h2>
            <span class="podium-team-cap">Capitão: <strong>${third.captain || '—'}</strong></span>
          </div>
        ` : ''}
      </div>

      <!-- DESTAQUES E AWARDS DA COPA -->
      ${awards.length > 0 ? `
        <div class="history-awards-grid">
          ${awards.map(a => `
            <div class="history-award-card">
              <div class="award-icon-box">
                ${a.icon === 'crown' ? '👑' : a.icon === 'crosshair' ? '🎯' : a.icon === 'flame' ? '🔥' : a.icon === 'shield' ? '🛡️' : '⭐'}
              </div>
              <div class="award-details">
                <span class="award-title">${a.title}</span>
                <span class="award-player">${a.player}${a.team ? ` <span style="font-size:11px; color:var(--text-secondary); font-weight:normal;">(${a.team})</span>` : ''}</span>
                <span class="award-stat">${a.stat}</span>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </section>
  `;
}

/**
 * Renderiza as abas da edição
 */
function renderTabs(edition) {
  const slot = document.getElementById('history-tabs-slot');
  if (!slot) return;

  if (edition.identityStatus === 'unconfirmed') {
    slot.innerHTML = `
      <nav class="history-nav-tabs" role="tablist" aria-label="Arquivo parcial de transmissões">
        <button type="button" id="history-tab-candidates" role="tab" aria-selected="true" aria-controls="history-content-slot" tabindex="0" class="history-tab-btn is-active" aria-current="page">
          <span>Transmissões identificadas</span>
          <span class="history-tab-count">${edition.matches?.length || 0}</span>
        </button>
      </nav>
    `;
    return;
  }

  const hasSchedule = edition.status === 'ongoing' || edition.status === 'upcoming';
  const tabs = [
    { id: 'visao-geral', label: 'Visão Geral & Pódio', count: null },
    { id: 'times', label: 'Times & Formações', count: edition.teams?.length || 0 },
    { id: 'partidas', label: hasSchedule ? 'Confrontos Agendados' : 'Partidas & Chaveamento', count: edition.matches?.length || 0 },
    { id: 'leaderboard', label: 'Estatísticas dos Atletas', count: edition.spreadsheetStats?.recordCount || edition.players?.length || 0 }
  ];

  slot.innerHTML = `
    <nav class="history-nav-tabs" role="tablist" aria-label="Navegação da Edição">
      ${tabs.map(t => `
        <button
          type="button"
          class="history-tab-btn ${currentTab === t.id ? 'is-active' : ''}"
          role="tab"
          id="history-tab-${t.id}"
          aria-controls="history-content-slot"
          aria-selected="${currentTab === t.id ? 'true' : 'false'}"
          tabindex="${currentTab === t.id ? '0' : '-1'}"
          data-tab-target="${t.id}"
        >
          <span>${t.label}</span>
          ${t.count !== null && t.count > 0 ? `<span class="history-tab-count">${t.count}</span>` : ''}
        </button>
      `).join('')}
    </nav>
  `;

  const tabButtons = [...slot.querySelectorAll('[data-tab-target]')];
  tabButtons.forEach((btn, index) => {
    btn.addEventListener('click', async () => {
      currentTab = btn.dataset.tabTarget;
      updateURL(currentEditionId, currentTab);
      renderTabs(edition);
      await renderTabContent(edition);
      slot.querySelector('[role="tab"][aria-selected="true"]')?.focus();
    });
    btn.addEventListener('keydown', event => {
      const targetIndex = event.key === 'ArrowRight' ? (index + 1) % tabButtons.length
        : event.key === 'ArrowLeft' ? (index + tabButtons.length - 1) % tabButtons.length
          : event.key === 'Home' ? 0
            : event.key === 'End' ? tabButtons.length - 1 : -1;
      if (targetIndex < 0) return;
      event.preventDefault();
      tabButtons[targetIndex]?.click();
    });
  });
}

/**
 * Renderiza o conteúdo da aba selecionada
 */
async function renderTabContent(edition) {
  const slot = document.getElementById('history-content-slot');
  if (!slot) return;
  slot.setAttribute('role', 'tabpanel');
  slot.setAttribute('tabindex', '0');
  slot.setAttribute('aria-busy', 'true');
  window.CJPortalLoading?.start(`Carregando ${currentTab}…`);

  slot.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:1.5rem;">
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:1.25rem;">
        <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:60px; height:32px;"></div></div>
        <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:60px; height:32px;"></div></div>
        <div class="pr-summary-card"><div class="hud-skeleton" style="width:120px; height:14px; margin-bottom:8px;"></div><div class="hud-skeleton" style="width:120px; height:32px;"></div></div>
      </div>
      <div class="hud-loading-state" style="padding:1.5rem 0;">
        <span class="hud-spinner hud-spinner--lg" aria-hidden="true"></span>
        <p style="color:var(--text-secondary); font-size:13px; margin-top:8px;">Atualizando dados…</p>
      </div>
    </div>
  `;

  try {
    if (edition.identityStatus === 'unconfirmed') {
      slot.setAttribute('aria-labelledby', 'history-tab-candidates');
      await renderMatchesTab(edition, slot);
      return;
    }

    slot.setAttribute('aria-labelledby', `history-tab-${currentTab}`);

    switch (currentTab) {
      case 'times':
        await renderTeamsTab(edition, slot);
        break;
      case 'partidas':
        await renderMatchesTab(edition, slot);
        break;
      case 'leaderboard':
        await renderLeaderboardTab(edition, slot);
        break;
      case 'visao-geral':
      default:
        await renderOverviewTab(edition, slot);
        break;
    }
  } finally {
    slot.removeAttribute('aria-busy');
    window.CJPortalLoading?.stop();
  }
}

/**
 * Aba: Visão Geral (detalhes rápidos do torneio)
 */
async function renderOverviewTab(edition, slot) {
  const teams = await getEditionTeamsWithStats(edition.id);
  const champ = edition.metadata?.champion;
  const participantCount = edition.players?.length || teams.reduce((total, team) => total + (team.players?.length || 0), 0);

  slot.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:2rem;">
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:1.25rem;">
        <div class="pr-summary-card">
          <span class="label">${edition.status === 'upcoming' ? 'Confrontos Agendados' : 'Confrontos no Histórico'}</span>
          <span class="val tabular-nums">${edition.matches?.length || 0}</span>
          <span class="pr-summary-sub">${edition.status === 'upcoming' ? 'Agenda publicada antes do início da edição' : 'Registros disponíveis nesta edição'}</span>
        </div>
        <div class="pr-summary-card">
          <span class="label">Atletas Identificados</span>
          <span class="val tabular-nums">${participantCount || '—'}</span>
          <span class="pr-summary-sub">${participantCount ? `Listados em ${teams.length} equipes` : 'Contagem indisponível na fonte'}</span>
        </div>
        <div class="pr-summary-card">
          <span class="label">Time Campeão</span>
          <span class="val" style="color:var(--gold-text); font-size:1.75rem;">${champ ? champ.teamName : 'Em disputa'}</span>
          <span class="pr-summary-sub">${champ ? (champ.captain ? `Capitaneado por ${champ.captain}` : 'Título documentado pela fonte oficial') : 'A definir nos playoffs'}</span>
        </div>
      </div>

      <div>
        <h3 class="section-subheading">Lineups das Equipes (${teams.length})</h3>
        <div class="history-teams-grid">
          ${teams.slice(0, 4).map(team => renderTeamMiniCard(team)).join('')}
        </div>
        ${teams.length > 4 ? `
          <div style="margin-top:1.5rem; text-align:center;">
            <button type="button" class="btn btn-secondary" onclick="document.querySelector('[data-tab-target=\\'times\\']')?.click()">
              Ver Todos os ${teams.length} Times e Formações →
            </button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

/**
 * Aba: Times & Formações
 */
async function renderTeamsTab(edition, slot) {
  const teams = await getEditionTeamsWithStats(edition.id);

  slot.innerHTML = `
    <div>
      <div style="margin-bottom:1.5rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <h3 class="section-subheading" style="margin:0;">Elencos Oficiais & Desempenho Agregado</h3>
        <span style="font-size:12px; color:var(--text-secondary);">${teams.length} equipes participantes</span>
      </div>

      <div class="history-teams-grid">
        ${teams.map(team => `
          <div class="history-team-card">
            <div class="team-card-header">
              ${team.logo ? `<img class="team-card-logo" src="${team.logo}" alt="${team.name}" onerror="this.style.display='none'">` : ''}
              <div class="team-card-info">
                <h4 class="team-card-name font-display">${team.name}</h4>
                <div class="team-card-meta">
                  <span>Capitão: <strong>${team.captain || '—'}</strong></span>
                  ${team.pr ? `<span>· PR: <strong>${team.pr}</strong></span>` : ''}
                  ${team.stats?.matches > 0 ? `<span>· ${team.stats.wins}V - ${team.stats.losses}D (${team.stats.winRate}%)</span>` : ''}
                </div>
              </div>
            </div>

            <div class="team-card-roster">
              ${team.roster.map(p => `
                <div class="team-roster-row" onclick="if(window.PlayerProfile)window.PlayerProfile.openModal('${p.nickname}')">
                  <div class="roster-player-name">
                    ${p.pot ? `<span class="badge-pot-${p.pot}">P${p.pot}</span>` : ''}
                    <span>${p.nickname}</span>
                    ${p.isCaptain ? '<span title="Capitão" style="color:var(--color-faceit-orange); font-size:11px;">(C)</span>' : ''}
                  </div>
                  <div class="roster-player-stats">
                    ${p.matchesPlayed > 0 ? `
                      <span>${p.wins || 0}V/${p.losses || 0}D</span>
                      <span>K/D: ${p.kd || '—'}</span>
                      <span class="roster-rating">${p.rating || '—'}</span>
                    ` : edition.metadata?.individualStatsUnavailableReason ? '<span style="color:var(--text-secondary); font-size:11px;">Dados individuais não publicados</span>' : '<span style="color:var(--text-secondary); font-size:11px;">Pós-Draft</span>'}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderTeamMiniCard(team) {
  return `
    <div class="history-team-card" style="padding:1.25rem;">
      <div class="team-card-header" style="border:none; padding-bottom:4px;">
        ${team.logo ? `<img class="team-card-logo" src="${team.logo}" alt="${team.name}" style="width:36px; height:36px;">` : ''}
        <div class="team-card-info">
          <h4 class="team-card-name font-display" style="font-size:20px;">${team.name}</h4>
          <span style="font-size:11px; color:var(--text-secondary);">Capitão: ${team.captain || '—'}</span>
        </div>
      </div>
      <div class="champion-lineup-row" style="justify-content:flex-start;">
        ${team.roster.map(p => `<span class="champion-player-pill" style="font-size:11px;">${p.nickname}</span>`).join('')}
      </div>
    </div>
  `;
}

/**
 * Aba: Partidas & Chaveamento
 */
async function renderMatchesTab(edition, slot) {
  if (edition.identityStatus === 'unconfirmed') {
    const matches = edition.matches || [];
    slot.innerHTML = `
      <section class="history-provisional-note" role="note">
        <strong>Arquivo parcial de transmissões</strong>
        <p>Equipes e datas vêm dos títulos e horários públicos das transmissões. A atribuição das fases permanece limitada às evidências disponíveis; resultados de mapa aparecem apenas quando confirmados visualmente.</p>
      </section>
      <section class="history-provisional-matches">
        <h3 class="section-subheading">Confrontos encontrados nos VODs (${matches.length})</h3>
        <div class="history-provisional-grid">
          ${renderMatchesList(matches, 'all')}
        </div>
      </section>
    `;
    return;
  }

  if (edition.status === 'ongoing' || edition.status === 'upcoming') {
    // Exibir partidas agendadas da CJ7
    const matches = edition.matches || [];
    const isUpcoming = edition.status === 'upcoming';
    slot.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:2rem;">
        <div style="background:var(--bg-surface); border:1px solid var(--border-default); border-radius:16px; padding:1.5rem;">
          <h3 class="section-subheading" style="margin-top:0;">Tabela de Rodadas · Copa Junge 7</h3>
          <p style="color:var(--text-secondary); font-size:13px; margin-bottom:1.5rem;">
            ${isUpcoming ? 'A edição ainda não começou. Estes são apenas os confrontos agendados; nenhum resultado ou transmissão foi publicado.' : 'Confrontos e horários publicados para esta edição.'}
          </p>

          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:1rem;">
            ${matches.map(m => `
              <div class="history-match-card" style="cursor:default;">
                <div class="match-header-row">
                  <span>Rodada ${m.round} · ${m.date}</span>
                  <span style="color:var(--color-hud-cyan); font-weight:700;">${m.time}</span>
                </div>
                <div class="match-teams-box">
                  <div class="match-team-row">
                    <span class="match-team-name">${m.teamA}</span>
                    <span class="match-team-score">—</span>
                  </div>
                  <div class="match-team-row">
                    <span class="match-team-name">${m.teamB}</span>
                    <span class="match-team-score">—</span>
                  </div>
                </div>
                <div class="match-maps-footer">
                  <span class="map-pill">Confronto MD2</span>
                  <span class="map-pill" style="color:#10B981;">${Array.isArray(m.youtubeStreams) && m.youtubeStreams.length ? 'Disputado' : 'Agendado'}</span>
                </div>
                ${renderMatchStreams(m.youtubeStreams)}
        ${renderMapHighlightsList(m)}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    return;
  }

  const standings = edition.standings;
  const playoffs = edition.playoffs;
  const matches = edition.matches || [];

  slot.innerHTML = `
    <div class="history-matches-layout">
      <!-- FASE DE GRUPOS / CLASSIFICAÇÃO -->
      <div>
        <h3 class="section-subheading">Classificação da Fase de Grupos</h3>
        ${renderStandingsTables(standings)}
        ${edition.metadata?.standingsNote ? `<p class="history-source-note">${edition.metadata.standingsNote} <a href="${edition.metadata.sourceUrl}" target="_blank" rel="noopener noreferrer">Fonte oficial</a></p>` : ''}
      </div>

      <!-- PLAYOFFS / BRACKET -->
      ${playoffs ? `
        <div>
          <h3 class="section-subheading">Chaveamento dos Playoffs (Mata-Mata)</h3>
          <p style="color:var(--text-secondary); font-size:13px; margin-bottom:1rem;">
            Os placares e mapas refletem os dados disponíveis para esta edição. Estatísticas por round dependem de uma sala identificada.
          </p>
          <div class="history-bracket-tree">
            ${renderBracketColumns(playoffs)}
          </div>
        </div>
      ` : ''}

      <!-- LISTA DE TODOS OS CONFRONTOS -->
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:1rem;">
          <h3 class="section-subheading" style="margin:0;">Histórico de Confrontos (${matches.length})</h3>
          <div style="display:flex; gap:8px;">
            <select id="match-team-filter" class="input history-filter-select" style="min-width:180px;" aria-label="Filtrar confrontos por equipe">
              <option value="all">Todos os times</option>
              ${(edition.teams || []).map(t => `<option value="${t.name}">${t.name}</option>`).join('')}
            </select>
          </div>
        </div>

        <div id="matches-list-grid" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:1rem;">
          ${renderMatchesList(matches, 'all')}
        </div>
      </div>
    </div>
  `;

  // Ouvinte de filtro de partidas
  const filterSelect = document.getElementById('match-team-filter');
  if (filterSelect) {
    filterSelect.addEventListener('change', () => {
      const team = filterSelect.value;
      const grid = document.getElementById('matches-list-grid');
      if (grid) grid.innerHTML = renderMatchesList(matches, team);
      attachMatchClickListeners();
    });
  }

  attachMatchClickListeners();
}

function renderStandingsTables(standings) {
  if (!standings) return '<p class="text-secondary text-sm">Sem tabela de classificação disponível.</p>';

  // Caso 1: Dois grupos (Grupo A e Grupo B - CJ6)
  if (standings.groupA && standings.groupB) {
    return `
      <div class="history-group-standings-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:1.5rem;">
        <div>
          <h4 style="font-family:var(--font-display, 'Bebas Neue'); font-size:18px; color:var(--text-secondary); margin-bottom:0.5rem;">GRUPO A</h4>
          <div class="standings-table-wrapper history-table-scroll-region" role="region" aria-label="Classificação do Grupo A. Deslize horizontalmente para ver todas as colunas." tabindex="0">
            <table class="standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Time</th>
                  <th style="text-align:center;">J</th>
                  <th style="text-align:center;">V</th>
                  <th style="text-align:center;">E</th>
                  <th style="text-align:center;">D</th>
                  <th style="text-align:center;">SR</th>
                  <th style="text-align:center;">PTS</th>
                </tr>
              </thead>
              <tbody>
                ${standings.groupA.map(t => `
                  <tr class="${t.qualified === 'upper_semis' ? 'qualify-blue' : t.qualified === 'quarters' ? 'qualify-green' : 'qualify-none'}">
                    <td><strong>${t.position}º</strong></td>
                    <td><strong>${t.team}</strong></td>
                    <td style="text-align:center;">${t.matches}</td>
                    <td style="text-align:center; color:#10B981;">${t.wins}</td>
                    <td style="text-align:center; color:#F59E0B;">${t.draws}</td>
                    <td style="text-align:center; color:#EF4444;">${t.losses}</td>
                    <td style="text-align:center;">${t.roundDiff > 0 ? `+${t.roundDiff}` : t.roundDiff}</td>
                    <td style="text-align:center;"><strong style="color:var(--color-hud-cyan); font-size:15px;">${t.pts}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 style="font-family:var(--font-display, 'Bebas Neue'); font-size:18px; color:var(--text-secondary); margin-bottom:0.5rem;">GRUPO B</h4>
          <div class="standings-table-wrapper history-table-scroll-region" role="region" aria-label="Classificação do Grupo B. Deslize horizontalmente para ver todas as colunas." tabindex="0">
            <table class="standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Time</th>
                  <th style="text-align:center;">J</th>
                  <th style="text-align:center;">V</th>
                  <th style="text-align:center;">E</th>
                  <th style="text-align:center;">D</th>
                  <th style="text-align:center;">SR</th>
                  <th style="text-align:center;">PTS</th>
                </tr>
              </thead>
              <tbody>
                ${standings.groupB.map(t => `
                  <tr class="${t.qualified === 'upper_semis' ? 'qualify-blue' : t.qualified === 'quarters' ? 'qualify-green' : 'qualify-none'}">
                    <td><strong>${t.position}º</strong></td>
                    <td><strong>${t.team}</strong></td>
                    <td style="text-align:center;">${t.matches}</td>
                    <td style="text-align:center; color:#10B981;">${t.wins}</td>
                    <td style="text-align:center; color:#F59E0B;">${t.draws}</td>
                    <td style="text-align:center; color:#EF4444;">${t.losses}</td>
                    <td style="text-align:center;">${t.roundDiff > 0 ? `+${t.roundDiff}` : t.roundDiff}</td>
                    <td style="text-align:center;"><strong style="color:var(--color-hud-cyan); font-size:15px;">${t.pts}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div style="display:flex; gap:16px; flex-wrap:wrap; font-size:12px; color:var(--text-secondary); margin-top:8px;">
        <span style="display:flex; align-items:center; gap:6px;"><span style="width:12px; height:3px; background:var(--color-hud-cyan); border-radius:2px;"></span> 1º Colocado — Classificado direto à Upper Semifinal</span>
        <span style="display:flex; align-items:center; gap:6px;"><span style="width:12px; height:3px; background:#10B981; border-radius:2px;"></span> 2º e 3º Colocados — Quartas de Final</span>
      </div>

      ${standings.tiebreakers ? `
        <div style="margin-top:1.5rem; background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.25); border-radius:12px; padding:1rem 1.25rem;">
          <h5 style="color:#F59E0B; font-weight:700; margin:0 0 0.5rem; font-size:13px;">⚖️ Tiebreakers Disputados:</h5>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${standings.tiebreakers.map(tb => `
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; color:var(--text-primary);">
                <span>${tb.label}: <strong>${tb.teamA}</strong> (${tb.scoreA}) vs <strong>${tb.teamB}</strong> (${tb.scoreB})</span>
                <span class="map-pill">${tb.maps?.map(m => `Score: ${m.scoreA}-${m.scoreB}`).join(', ')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;
  }

  // Caso 2: Tabela única (CJ5)
  if (Array.isArray(standings)) {
    const hasSemifinalQualifiers = standings.some(t => t.qualified === 'semis');
    const hasQuarterfinalQualifiers = standings.some(t => t.qualified === 'quarters');
    return `
      <div class="standings-table-wrapper history-table-scroll-region" role="region" aria-label="Classificação da fase de grupos. Deslize horizontalmente para ver todas as colunas." tabindex="0">
        <table class="standings-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Time</th>
              <th style="text-align:center;">J</th>
              <th style="text-align:center;">V</th>
              <th style="text-align:center;">E</th>
              <th style="text-align:center;">D</th>
              <th style="text-align:center;">SR</th>
              <th style="text-align:center;">PTS</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${standings.map(t => `
              <tr class="${t.qualified === 'semis' ? 'qualify-blue' : t.qualified === 'quarters' ? 'qualify-green' : 'qualify-none'}">
                <td><strong>${t.position}º</strong></td>
                <td><strong>${t.team}</strong></td>
                <td style="text-align:center;">${t.played ?? (t.wins + t.draws + t.losses)}</td>
                <td style="text-align:center; color:#10B981;">${t.wins}</td>
                <td style="text-align:center; color:#F59E0B;">${t.draws}</td>
                <td style="text-align:center; color:#EF4444;">${t.losses}</td>
                <td style="text-align:center;">${t.roundDiff > 0 ? `+${t.roundDiff}` : t.roundDiff}</td>
                <td style="text-align:center;"><strong style="color:var(--color-hud-cyan); font-size:15px;">${t.pts}</strong></td>
                <td>
                  <span class="map-pill" style="font-size:11px;">
                    ${t.qualified === 'semis' ? 'Direto à Semifinal' : t.qualified === 'quarters' ? 'Quartas de Final' : t.qualified ? 'Fase de Grupos' : '—'}
                  </span>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ${hasSemifinalQualifiers || hasQuarterfinalQualifiers ? `
        <div style="display:flex; gap:16px; flex-wrap:wrap; font-size:12px; color:var(--text-secondary); margin-top:8px;">
          ${hasSemifinalQualifiers ? '<span style="display:flex; align-items:center; gap:6px;"><span style="width:12px; height:3px; background:var(--color-hud-cyan); border-radius:2px;"></span> Classificado direto à Semifinal</span>' : ''}
          ${hasQuarterfinalQualifiers ? '<span style="display:flex; align-items:center; gap:6px;"><span style="width:12px; height:3px; background:#10B981; border-radius:2px;"></span> Classificado às Quartas de Final</span>' : ''}
        </div>
      ` : ''}
    `;
  }

  return '';
}

export function renderBracketColumns(playoffs = {}) {
  const asMatches = value => Array.isArray(value) ? value : value ? [value] : [];
  const columns = [];
  const quarterFinals = asMatches(playoffs.quarterFinals);
  const semiFinals = asMatches(playoffs.semiFinals);
  const upperSemiFinals = asMatches(playoffs.upperSemiFinal);
  const lowerSemiFinals = asMatches(playoffs.lowerSemiFinal);

  if (quarterFinals.length) columns.push({ title: 'Quartas de Final', matches: quarterFinals });

  if (upperSemiFinals.length || lowerSemiFinals.length) {
    columns.push({
      title: 'Semifinais (Upper & Lower)',
      matches: [...upperSemiFinals, ...lowerSemiFinals]
    });
  } else if (semiFinals.length) {
    columns.push({ title: 'Semifinais', matches: semiFinals });
  }

  const grandFinals = asMatches(playoffs.grandFinal);
  if (grandFinals.length) columns.push({ title: '🏆 Grande Final', matches: grandFinals, isFinal: true });

  if (!columns.length) {
    return '<p class="text-secondary text-sm">Chaveamento não documentado nesta fonte.</p>';
  }

  return columns.map(column => `
    <div class="history-bracket-column">
      <h4 class="bracket-column-title" ${column.isFinal ? 'style="color:var(--gold-text);"' : ''}>${column.title}</h4>
      ${column.matches.map(match => renderBracketMatchCard(match, column.isFinal)).join('')}
    </div>
  `).join('');
}

function renderBracketMatchCard(match, isFinal = false) {
  if (!match) return '';
  const winnerA = match.scoreA > match.scoreB;
  const winnerB = match.scoreB > match.scoreA;

  return `
    <div class="history-match-card ${isFinal ? 'style="border-color:var(--gold-border); background:rgba(245,158,11,0.05);"' : ''}" data-match-label="${match.label || ''}">
      <div class="match-header-row">
        <span>${match.label || 'Confronto'}</span>
        <span style="color:#10B981;">Finalizado</span>
      </div>
      <div class="match-teams-box">
        <div class="match-team-row ${winnerA ? 'is-winner' : ''}">
          <span class="match-team-name">${winnerA ? '🏆 ' : ''}${match.teamA}</span>
          <span class="match-team-score">${match.scoreA ?? '—'}</span>
        </div>
        <div class="match-team-row ${winnerB ? 'is-winner' : ''}">
          <span class="match-team-name">${winnerB ? '🏆 ' : ''}${match.teamB}</span>
          <span class="match-team-score">${match.scoreB ?? '—'}</span>
        </div>
      </div>
      ${renderSeriesEvidenceNote(match)}
      ${match.maps ? `
        <div class="match-maps-footer">
          ${match.maps.map((mp, i) => `
            <span class="map-pill">${mp.mapName ? mp.mapName.replace('de_', '') : `M${i+1}`}: ${mp.scoreA}-${mp.scoreB}</span>
          `).join('')}
        </div>
      ` : ''}
      ${renderResultSourceNote(match.resultSource)}
      ${renderMatchStreams(match.youtubeStreams)}
    </div>
  `;
}

function renderMapHighlightsList(match) {
  const highlights = Array.isArray(match?.mapHighlights) ? match.mapHighlights : [];
  const mapHighlights = [];
  if (highlights.length) {
    mapHighlights.push(...highlights);
  } else if (Array.isArray(match?.maps)) {
    for (const mp of match.maps) {
      if (mp.highlights) {
        mapHighlights.push({
          mapIndex: mp.mapIndex,
          mapName: mp.mapName || mp.name,
          title: mp.highlights.title,
          clipsCount: mp.highlights.clipsCount,
          videoUrl: mp.highlights.videoUrl || mp.highlights.localVideo
        });
      }
    }
  }
  if (!mapHighlights.length) return '';
  return `
    <div class="match-map-highlights-row" style="margin-top:8px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.06); display:flex; flex-wrap:wrap; gap:8px;">
      ${mapHighlights.map(hl => `
        <a class="history-stream-link is-highlight" href="${hl.videoUrl || '#'}" target="_blank" rel="noopener noreferrer" style="border-color:rgba(255,85,0,0.4); color:#FF5500; font-weight:700;" title="${hl.title || 'Melhores Momentos do Mapa'}">
          🎬 Melhores Momentos · ${(hl.mapName || 'Mapa').replace('de_', '').toUpperCase()}${hl.clipsCount ? ` (${hl.clipsCount} lances)` : ''} ↗
        </a>
      `).join('')}
    </div>
  `;
}

function renderMatchStreams(streams) {
  if (!Array.isArray(streams)) return '';
  const links = streams.flatMap(stream => {
    const videoId = stream?.videoId;
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return [];
    const startSeconds = Number.isSafeInteger(stream.startSeconds) && stream.startSeconds > 0
      ? `&t=${stream.startSeconds}s`
      : '';
    const label = stream.label || 'Assistir transmissão';
    const title = typeof stream.title === 'string' ? stream.title.replace(/[&<>"']/g, '') : 'Transmissão da partida';
    return [`<a class="history-stream-link" href="https://www.youtube.com/watch?v=${videoId}${startSeconds}" target="_blank" rel="noopener noreferrer" aria-label="${label}: ${title}" title="${title}">▶ ${label}</a>`];
  });
  return links.length ? `<div class="history-stream-links">${links.join('')}</div>` : '';
}

function renderResultSourceNote(source) {
  if (source?.type === 'spreadsheet-reconstruction') {
    return `<small class="history-source-note">Resultado reconstruído da planilha: ${source.method || 'somas de MVP por mapa'} ${source.limitations || 'Sem confirmação por placar final explícito ou sala identificada.'}</small>`;
  }
  if (!source?.url) return '';
  const label = source.label || 'Fonte oficial';
  return `<small class="history-source-note">Placar por mapa: <a href="${source.url}" target="_blank" rel="noopener noreferrer">${label}</a></small>`;
}

function renderSeriesEvidenceNote(match) {
  const notes = Array.isArray(match.sourceNotes) ? [...match.sourceNotes] : [];
  if (Number.isFinite(match.drawnMaps) && match.drawnMaps > 0) {
    const mapWord = match.drawnMaps === 1 ? 'mapa empatado' : 'mapas empatados';
    notes.unshift(`Placar da série por mapas vencidos; ${match.drawnMaps} ${mapWord}.`);
  }
  if (!notes.length) return '';
  return `<small class="history-source-note">${notes.join(' ')}</small>`;
}

function renderMatchesList(matches, filterTeam) {
  let list = matches;
  if (filterTeam && filterTeam !== 'all') {
    const t = filterTeam.toLowerCase();
    list = matches.filter(m =>
      (m.teamA && m.teamA.toLowerCase().includes(t)) ||
      (m.teamB && m.teamB.toLowerCase().includes(t))
    );
  }

  if (list.length === 0) {
    return '<p class="text-secondary text-sm" style="grid-column:1/-1;">Nenhuma partida encontrada com o filtro selecionado.</p>';
  }

  return list.map(m => {
    const winnerA = m.scoreA > m.scoreB;
    const winnerB = m.scoreB > m.scoreA;
    return `
      <div class="history-match-card" data-match-id="${m.matchId || ''}">
        <div class="match-header-row">
          <span>${m.label || 'Partida FACEIT'}</span>
          <span style="color:#10B981;">${m.statusLabel || 'Concluída'}</span>
        </div>
        <div class="match-teams-box">
          <div class="match-team-row ${winnerA ? 'is-winner' : ''}">
            <span class="match-team-name">${winnerA ? '✓ ' : ''}${m.teamA}</span>
            <span class="match-team-score">${m.scoreA ?? '—'}</span>
          </div>
          <div class="match-team-row ${winnerB ? 'is-winner' : ''}">
            <span class="match-team-name">${winnerB ? '✓ ' : ''}${m.teamB}</span>
            <span class="match-team-score">${m.scoreB ?? '—'}</span>
          </div>
        </div>
        ${renderSeriesEvidenceNote(m)}
        ${renderCandidateVideoResults(m)}
        ${m.maps ? `
          <div class="match-maps-footer">
            ${m.maps.map((mp, i) => `<span class="map-pill">${mp.mapName ? mp.mapName.replace('de_', '') : `Mapa ${i+1}`}: ${mp.scoreA}-${mp.scoreB}</span>`).join('')}
          </div>
        ` : ''}
        ${renderResultSourceNote(m.resultSource)}
        ${renderMatchStreams(m.youtubeStreams)}
        ${renderMapHighlightsList(m)}
      </div>
    `;
  }).join('');
}

function renderCandidateVideoResults(match) {
  const mapResults = Array.isArray(match.mapResults) ? match.mapResults : [];
  const unknownResults = Array.isArray(match.unknownVideoResults) ? match.unknownVideoResults : [];
  if (!mapResults.length && !unknownResults.length) return '';

  const confirmed = mapResults.filter(result => result.status === 'visually-confirmed').map(result => `
    <div class="candidate-video-result">
      <strong>${result.mapIndex ? `Mapa ${result.mapIndex} · ` : ''}${result.mapName ? result.mapName.replace('de_', '') : 'Mapa'} · Resultado do mapa</strong>
      <span>${match.teamA} ${result.teamAScore}–${result.teamBScore} ${match.teamB}</span>
      <a href="${result.url || `https://www.youtube.com/watch?v=${result.videoId}&t=${result.timestampSeconds}s`}" target="_blank" rel="noopener noreferrer">Ver confirmação visual (${Math.floor(result.timestampSeconds / 60)}:${String(result.timestampSeconds % 60).padStart(2, '0')})</a>
      <small>${result.evidence}</small>
    </div>
  `).join('');

  const unknown = unknownResults.map(result => `
    <div class="candidate-video-result is-unknown">
      <strong>Resultado do mapa desconhecido</strong>
      <span>${result.visibleFinalScore ? `Placar final visível ${result.visibleFinalScore}${result.mapName ? ` em ${result.mapName.replace('de_', '')}` : ''}, sem atribuição confirmada às equipes.` : `${result.visibleIntermediateScore ? `Placar intermediário ${result.visibleIntermediateScore}; ` : ''}o trecho final não confirmou o placar.`}</span>
      <a href="https://www.youtube.com/watch?v=${result.videoId}&t=${result.timestampSeconds}s" target="_blank" rel="noopener noreferrer">Rever trecho (${Math.floor(result.timestampSeconds / 60)}:${String(result.timestampSeconds % 60).padStart(2, '0')})</a>
      <small>${result.evidence}</small>
    </div>
  `).join('');

  return `<div class="candidate-video-results">${confirmed}${unknown}</div>`;
}

function attachMatchClickListeners() {
  document.querySelectorAll('[data-match-id]').forEach(el => {
    el.addEventListener('click', async (event) => {
      if (event.target.closest('a')) return;
      const matchId = el.dataset.matchId;
      if (!matchId) return;
      const stats = await getMatchStats(matchId);
      if (stats) openMatchModal(stats);
    });
  });
}

/**
 * Renderiza os valores extraídos da planilha com os cabeçalhos e a grafia originais.
 */
export function renderSpreadsheetStatsTable(editionName, stats) {
  const escapeCell = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const headers = Array.isArray(stats?.headers) ? stats.headers : [];
  const records = Array.isArray(stats?.records) ? stats.records : [];
  if (!headers.length || !records.length) return '';

  const headerCells = headers.map(header => '<th scope="col">' + escapeCell(header) + '</th>').join('');
  const bodyRows = records.map(record => '<tr>' + headers.map(header => {
    const rawValue = record?.[header];
    if (rawValue === null || rawValue === undefined || rawValue === '') {
      return '<td aria-label="Valor ausente na fonte">—</td>';
    }
    if (header === 'HS%' || header === '%HS') {
      const numericValue = Number(rawValue);
      if (Number.isFinite(numericValue)) {
        const percent = numericValue > 1 ? numericValue : numericValue * 100;
        const formatted = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(percent) + '%';
        const rawText = escapeCell(rawValue);
        return '<td data-raw-value="' + rawText + '" title="Valor original da planilha: ' + rawText + '">' + formatted + '</td>';
      }
    }
    return '<td>' + escapeCell(rawValue) + '</td>';
  }).join('') + '</tr>').join('');
  return '<section class="history-spreadsheet-stats">' +
    '<header><h3 class="section-subheading">Estatísticas individuais · ' + escapeCell(editionName) + '</h3>' +
    '<p>' + records.length + ' registros da aba ' + escapeCell(stats.sourceSheet) + ' de ' + escapeCell(stats.sourceFile) + '. Cabeçalhos, percentuais e valores originais preservados.</p></header>' +
    '<div class="history-table-scroll-region history-player-table-scroll" role="region" aria-label="Estatísticas originais da ' + escapeCell(editionName) + '; deslize horizontalmente para consultar todas as colunas" tabindex="0">' +
    '<table class="history-leaderboard-table history-spreadsheet-table" data-source-sheet="' + escapeCell(stats.sourceSheet) + '">' +
    '<caption class="sr-only">Dados originais da planilha para ' + escapeCell(editionName) + '</caption>' +
    '<thead><tr>' + headerCells + '</tr></thead><tbody>' + bodyRows + '</tbody></table></div></section>';
}

/**
 * Aba: Estatísticas & Leaderboard
 */
async function renderLeaderboardTab(edition, slot) {
  if (edition.spreadsheetStats?.records?.length) {
    slot.innerHTML = renderSpreadsheetStatsTable(edition.name, edition.spreadsheetStats);
    return;
  }

  if (edition.status === 'ongoing' || edition.status === 'upcoming' || !edition.players || edition.players.length === 0) {
    const unavailableReason = edition.metadata?.individualStatsUnavailableReason;
    slot.innerHTML = `
      <div style="background:var(--bg-surface); border:1px solid var(--border-default); border-radius:16px; padding:3rem; text-align:center;">
        <p style="color:var(--text-secondary); font-size:15px; margin:0 0 0.5rem;">${edition.status === 'upcoming' ? 'A edição ainda não começou' : unavailableReason ? 'Estatísticas individuais indisponíveis' : `Estatísticas em processamento para ${edition.name}.`}</p>
        <p style="color:var(--text-secondary); font-size:12px; margin:0;">${unavailableReason || 'As estatísticas individuais serão exibidas após a publicação dos resultados das partidas.'}</p>
      </div>
    `;
    return;
  }

  const teams = edition.teams || [];

  slot.innerHTML = `
    <div>
      <!-- BARRA DE FILTROS E BUSCA -->
      <div class="history-filters-bar">
        <input
          type="text"
          id="leaderboard-search"
          class="history-search-input"
          placeholder="Buscar jogador ou time..."
          value="${currentSearch}"
        >

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <select id="leaderboard-pot-filter" class="input history-filter-select">
            <option value="all" ${currentPotFilter === 'all' ? 'selected' : ''}>Todos os potes</option>
            <option value="1" ${currentPotFilter === '1' ? 'selected' : ''}>Pote 1 (Estrelas)</option>
            <option value="2" ${currentPotFilter === '2' ? 'selected' : ''}>Pote 2</option>
            <option value="3" ${currentPotFilter === '3' ? 'selected' : ''}>Pote 3</option>
            <option value="4" ${currentPotFilter === '4' ? 'selected' : ''}>Pote 4</option>
            <option value="5" ${currentPotFilter === '5' ? 'selected' : ''}>Pote 5</option>
          </select>

          <select id="leaderboard-team-filter" class="input history-filter-select">
            <option value="all" ${currentTeamFilter === 'all' ? 'selected' : ''}>Todos os times</option>
            ${teams.map(t => `<option value="${t.name}" ${currentTeamFilter === t.name ? 'selected' : ''}>${t.name}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- TABELA INTERATIVA DO LEADERBOARD -->
      <div class="history-table-scroll-region history-player-table-scroll" role="region" aria-label="Tabela de estatísticas dos atletas. Deslize horizontalmente para ver todas as colunas." tabindex="0">
        <table class="history-leaderboard-table">
          <thead>
            <tr>
              <th data-sort-key="position" class="${currentSortKey === 'position' ? 'is-sorted' : ''}">#</th>
              <th>Jogador</th>
              <th data-sort-key="pot" class="${currentSortKey === 'pot' ? 'is-sorted' : ''}">Pote</th>
              <th>Time</th>
              <th data-sort-key="matchesPlayed" class="${currentSortKey === 'matchesPlayed' ? 'is-sorted' : ''}">Partidas</th>
              <th data-sort-key="winRate" class="${currentSortKey === 'winRate' ? 'is-sorted' : ''}">Win %</th>
              <th data-sort-key="rating" class="${currentSortKey === 'rating' ? 'is-sorted' : ''}">Rating 2.0 ${currentSortKey === 'rating' ? (currentSortDir === 'desc' ? '▼' : '▲') : ''}</th>
              <th data-sort-key="kd" class="${currentSortKey === 'kd' ? 'is-sorted' : ''}">K/D ${currentSortKey === 'kd' ? (currentSortDir === 'desc' ? '▼' : '▲') : ''}</th>
              <th data-sort-key="adr" class="${currentSortKey === 'adr' ? 'is-sorted' : ''}">ADR ${currentSortKey === 'adr' ? (currentSortDir === 'desc' ? '▼' : '▲') : ''}</th>
              <th data-sort-key="headshotPercentage" class="${currentSortKey === 'headshotPercentage' ? 'is-sorted' : ''}">HS%</th>
              <th data-sort-key="clutchWins" class="${currentSortKey === 'clutchWins' ? 'is-sorted' : ''}">Clutches</th>
            </tr>
          </thead>
          <tbody id="leaderboard-table-body">
            <!-- Populado via renderLeaderboardRows -->
          </tbody>
        </table>
      </div>
    </div>
  `;

  await updateLeaderboardRows(edition.id);

  // Ouvintes de filtros
  const searchInput = document.getElementById('leaderboard-search');
  searchInput?.addEventListener('input', (e) => {
    currentSearch = e.target.value;
    updateLeaderboardRows(edition.id);
  });

  const potSelect = document.getElementById('leaderboard-pot-filter');
  potSelect?.addEventListener('change', (e) => {
    currentPotFilter = e.target.value;
    updateLeaderboardRows(edition.id);
  });

  const teamSelect = document.getElementById('leaderboard-team-filter');
  teamSelect?.addEventListener('change', (e) => {
    currentTeamFilter = e.target.value;
    updateLeaderboardRows(edition.id);
  });

  // Ordenação por colunas
  slot.querySelectorAll('th[data-sort-key]').forEach(th => {
    th.addEventListener('click', async () => {
      const key = th.dataset.sortKey;
      if (currentSortKey === key) {
        currentSortDir = currentSortDir === 'desc' ? 'asc' : 'desc';
      } else {
        currentSortKey = key;
        currentSortDir = 'desc';
      }
      renderLeaderboardTab(edition, slot);
    });
  });
}

async function updateLeaderboardRows(editionId) {
  const tbody = document.getElementById('leaderboard-table-body');
  if (!tbody) return;

  const players = await getEditionPlayers(editionId, {
    search: currentSearch,
    pot: currentPotFilter,
    team: currentTeamFilter,
    sortBy: currentSortKey,
    sortDir: currentSortDir
  });

  if (players.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" style="text-align:center; padding:2rem; color:var(--text-secondary);">
          Nenhum jogador encontrado para os filtros aplicados.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = players.map((p, idx) => `
    <tr onclick="if(window.PlayerProfile)window.PlayerProfile.openModal('${p.nickname}')">
      <td><strong>${idx + 1}º</strong></td>
      <td>
        <div class="player-avatar-cell">
          <img class="player-avatar-img" src="${p.avatar || '/assets/avatar-fallback.png'}" alt="${p.nickname}" onerror="this.src='/assets/avatar-fallback.png'">
          <span style="font-weight:700;">${p.nickname}</span>
        </div>
      </td>
      <td>
        ${p.pot ? `<span class="badge-pot-${p.pot}">Pote ${p.pot}</span>` : '—'}
      </td>
      <td>
        <span style="display:flex; align-items:center; gap:6px;">
          ${p.teamLogo ? `<img src="${p.teamLogo}" alt="" style="width:20px; height:20px; object-fit:contain;">` : ''}
          ${p.teamName || '—'}
        </span>
      </td>
      <td>${p.matchesPlayed || 0} <span style="font-size:11px; color:var(--text-secondary);">(${p.wins || 0}V/${p.losses || 0}D)</span></td>
      <td><span style="color:${(p.winRate || 0) >= 50 ? '#10B981' : '#EF4444'}; font-weight:600;">${p.winRate || 0}%</span></td>
      <td><strong style="color:var(--color-faceit-orange); font-size:14px;">${p.rating || '0.00'}</strong></td>
      <td><strong>${p.kd || '0.00'}</strong></td>
      <td>${p.adr || '0.0'}</td>
      <td>${p.headshotPercentage || 0}%</td>
      <td>${p.clutchWins ? `⭐ ${p.clutchWins}` : '0'}</td>
    </tr>
  `).join('');
}

/**
 * Visão: Hall of Fame Geral
 */
async function renderHallOfFameView() {
  const heroSlot = document.getElementById('history-hero-slot');
  const tabsSlot = document.getElementById('history-tabs-slot');
  const contentSlot = document.getElementById('history-content-slot');
  if (tabsSlot) tabsSlot.innerHTML = '';

  window.CJPortalLoading?.start('Carregando Hall of Fame…');
  if (heroSlot) {
    heroSlot.innerHTML = `
      <section class="hof-hero-banner is-skeleton" style="padding: 2rem 1.5rem; text-align:center;">
        <div class="hud-skeleton" style="width:160px; height:24px; border-radius:20px; margin:0 auto 1rem;"></div>
        <div class="hud-skeleton" style="width:280px; height:48px; border-radius:6px; margin:0 auto 1rem;"></div>
        <div class="hud-skeleton" style="max-width:540px; height:20px; border-radius:4px; margin:0 auto;"></div>
      </section>
    `;
  }
  if (contentSlot) {
    contentSlot.innerHTML = `
      <div class="hud-loading-state" style="padding: 3rem 1rem;">
        <span class="hud-spinner hud-spinner--lg" aria-hidden="true"></span>
        <p style="color:var(--text-secondary); font-size:14px; margin-top:12px;">Carregando galeria dos campeões…</p>
      </div>
    `;
  }

  try {
    const hof = await getHallOfFame();

  if (heroSlot) {
    heroSlot.innerHTML = `
      <section class="hof-hero-banner">
        <span class="edition-badge hof" style="margin-bottom:1rem; display:inline-block;">Galeria Histórica dos Campeões</span>
        <h1 class="history-edition-title font-display" style="font-size:clamp(40px, 6vw, 68px); color:var(--gold-text);">
          Hall of Fame · Copa Junge
        </h1>
        <p class="history-edition-desc" style="margin:0 auto 1.5rem; text-align:center;">
          A história eterna da Copa Junge gravada nos anais dos esports. Todos os times vencedores, capitães campeões, MVPs lendários e o quadro histórico de medalhas.
        </p>
      </section>
    `;
  }

  if (contentSlot) {
    contentSlot.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:3rem;">
        <!-- GALERIA DOS CAMPEÕES -->
        <div>
          <h2 class="section-subheading">Galeria de Troféus das Edições</h2>
          <div class="hof-gallery-grid">
            ${hof.champions.map(c => `
              <div class="hof-champion-card">
                <span class="hof-edition-tag">${c.editionName} (${c.date})</span>
                <img class="hof-award-image" src="/assets/awards/bagre-champion-trophy.png" alt="Troféu dourado em forma de bagre" width="1254" height="1254" decoding="async" loading="lazy">
                ${c.logo ? `<img class="hof-champion-logo" src="${c.logo}" alt="${c.teamName}">` : ''}
                <h3 class="hof-champion-title">${c.teamName}</h3>
                <p style="font-size:12px; color:var(--text-secondary); margin:0 0 1rem;">
                  Capitão Campeão: <strong style="color:var(--gold-text);">${c.captain}</strong>
                </p>
                <div class="champion-lineup-row">
                  ${c.lineup.map(p => `<span class="champion-player-pill">⭐ ${p}</span>`).join('')}
                </div>
                ${c.runnerUpLineup?.length ? `
                  <div class="hof-runnerup-roster">
                    <div class="hof-runnerup-heading">
                      <img src="/assets/awards/bagre-runner-up-silver-medal.png" alt="" width="1254" height="1254" decoding="async" loading="lazy">
                      <strong>Vice · ${c.runnerUp}</strong>
                    </div>
                    <div class="champion-lineup-row">
                      ${c.runnerUpLineup.map(p => `<span class="champion-player-pill">${p}</span>`).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            `).join('')}

            <!-- Card de Próxima Edição (CJ7) -->
            <div class="hof-champion-card" style="border-style:dashed; opacity:0.85;">
              <span class="hof-edition-tag" style="color:var(--color-hud-cyan);">Copa Junge 7 (2026)</span>
              <div style="font-size:48px; margin:0.5rem 0;">🏆</div>
              <h3 class="hof-champion-title" style="color:var(--text-secondary);">A Definir</h3>
              <p style="font-size:12px; color:var(--text-secondary); margin:0 0 1rem;">
                Disputa aberta entre os 6 times pós-draft oficial.
              </p>
              <button type="button" class="btn btn-secondary" onclick="document.querySelector('[data-edition-target=\\'cj7\\']')?.click()">
                Ver Equipes da CJ7 →
              </button>
            </div>
          </div>
        </div>

        <!-- QUADRO HISTÓRICO DE MEDALHAS -->
        <div>
          <h2 class="section-subheading">Quadro Histórico de Medalhas</h2>
          <p id="hof-medals-summary" style="color:var(--text-secondary); font-size:13px; margin-bottom:1rem;">
            Contagens agrupadas pelos aliases confirmados, ordenadas por títulos, vices e nome.
          </p>
          <div class="standings-table-wrapper history-table-scroll-region history-hof-scroll" role="region" aria-label="Quadro histórico de medalhas. Deslize horizontalmente para ver todas as colunas." tabindex="0">
            <table class="hof-medals-table" aria-describedby="hof-medals-summary">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Jogador</th>
                  <th scope="col" style="text-align:center;">🥇 Ouro</th>
                  <th scope="col" style="text-align:center;">🥈 Prata</th>
                  <th scope="col">Títulos como campeão</th>
                  <th scope="col">Finais como vice</th>
                </tr>
              </thead>
              <tbody>
                ${hof.medalTable.map((m, i) => `
                  <tr>
                    <td><strong>${i + 1}º</strong></td>
                    <td>
                      <span style="font-weight:700; cursor:pointer;" onclick="if(window.PlayerProfile)window.PlayerProfile.openModal('${m.nickname}')">
                        ${m.nickname}
                      </span>
                    </td>
                    <td style="text-align:center; color:var(--gold-text); font-weight:700;">${m.gold}</td>
                    <td style="text-align:center; color:var(--silver-text); font-weight:700;">${m.silver}</td>
                    <td>
                      <div style="display:flex; flex-wrap:wrap; gap:6px;">
                        ${m.titles.map(t => `<span class="champion-player-pill" style="font-size:11px;">🏆 ${t}</span>`).join('')}
                      </div>
                    </td>
                    <td>
                      <div style="display:flex; flex-wrap:wrap; gap:6px;">
                        ${(m.silverTitles || []).map(t => `<span class="champion-player-pill hof-silver-title" style="font-size:11px;">🥈 ${t}</span>`).join('')}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- RECORDES HISTÓRICOS -->
        <div>
          <h2 class="section-subheading">Recordes Históricos das Copas</h2>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:1rem;">
            <div class="history-award-card">
              <div class="award-icon-box">⚡</div>
              <div class="award-details">
                <span class="award-title">Maior Rating em Edição</span>
                <span class="award-player">rhandreco</span>
                <span class="award-stat">1.79 Rating (Copa Junge 5)</span>
              </div>
            </div>
            <div class="history-award-card">
              <div class="award-icon-box">💥</div>
              <div class="award-details">
                <span class="award-title">Maior Dano por Round</span>
                <span class="award-player">rhandreco</span>
                <span class="award-stat">114.3 ADR (Copa Junge 5)</span>
              </div>
            </div>
            <div class="history-award-card">
              <div class="award-icon-box">🛡️</div>
              <div class="award-details">
                <span class="award-title">Mais Clutches em Edição</span>
                <span class="award-player">SnalpinhA</span>
                <span class="award-stat">8 Clutches Vencidos (Copa Junge 6)</span>
              </div>
            </div>
            <div class="history-award-card">
              <div class="award-icon-box">👑</div>
              <div class="award-details">
                <span class="award-title">Bicampeão Invicto</span>
                <span class="award-player">rhandreco</span>
                <span class="award-stat">Campeão CJ5 (9G) & CJ6 (Pynarol)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  } finally {
    window.CJPortalLoading?.stop();
  }
}

/**
 * Modal de detalhes e scoreboard da partida
 */
function openMatchModal(stats) {
  const container = document.getElementById('history-modal-container');
  if (!container) return;

  const maps = stats.maps || [];

  container.innerHTML = `
    <div class="history-match-modal-overlay" id="history-match-modal" onclick="if(event.target.id==='history-match-modal')this.remove()">
      <div class="history-match-modal-box">
        <button type="button" class="history-modal-close-btn" onclick="document.getElementById('history-match-modal').remove()">✕</button>

        <div style="margin-bottom:1.5rem; text-align:center;">
          <span style="font-size:11px; font-weight:700; color:var(--color-faceit-orange); text-transform:uppercase; letter-spacing:0.1em;">
            Scoreboard Oficial FACEIT
          </span>
          <h2 class="font-display" style="font-size:32px; color:var(--text-primary); margin:0.25rem 0;">
            ${stats.teamA} (${stats.scoreA}) vs ${stats.teamB} (${stats.scoreB})
          </h2>
          ${stats.faceitUrl ? `
            <a href="${stats.faceitUrl}" target="_blank" rel="noopener noreferrer" style="font-size:12px; color:var(--color-hud-cyan); text-decoration:none;">
              Abrir Match Room na FACEIT ↗
            </a>
          ` : ''}
        </div>

        <div style="display:flex; flex-direction:column; gap:2rem;">
          ${maps.map((mp, mIdx) => `
            <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-default); border-radius:12px; padding:1.25rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.06);">
                <span style="font-family:var(--font-display, 'Bebas Neue'); font-size:20px; color:var(--color-hud-cyan);">
                  Mapa ${mIdx + 1}: ${mp.map ? mp.map.replace('de_', '').toUpperCase() : 'Competitivo'}
                </span>
                <span style="font-family:var(--font-display, 'Bebas Neue'); font-size:22px; color:var(--text-primary);">
                  ${mp.scoreA} — ${mp.scoreB}
                </span>
              </div>

              ${mp.teamA && mp.teamB ? `
                <div style="display:flex; flex-direction:column; gap:1rem;">
                  <!-- Time A -->
                  <div>
                    <h5 style="color:var(--text-secondary); font-size:12px; margin:0 0 6px;">${stats.teamA}</h5>
                    <table style="width:100%; font-size:12px; border-collapse:collapse;">
                      <thead>
                        <tr style="color:var(--text-secondary); border-bottom:1px solid rgba(255,255,255,0.05); text-align:left;">
                          <th style="padding:4px;">Jogador</th>
                          <th style="text-align:center;">K</th>
                          <th style="text-align:center;">D</th>
                          <th style="text-align:center;">A</th>
                          <th style="text-align:center;">K/D</th>
                          <th style="text-align:center;">ADR</th>
                          <th style="text-align:center;">Rating</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${mp.teamA.map(p => `
                          <tr style="border-bottom:1px solid rgba(255,255,255,0.02);">
                            <td style="padding:6px 4px; font-weight:600;">${p.nickname}</td>
                            <td style="text-align:center;">${p.kills}</td>
                            <td style="text-align:center; color:#EF4444;">${p.deaths}</td>
                            <td style="text-align:center;">${p.assists}</td>
                            <td style="text-align:center;">${p.kd}</td>
                            <td style="text-align:center;">${p.adr}</td>
                            <td style="text-align:center; color:var(--color-faceit-orange); font-weight:700;">${p.rating}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>

                  <!-- Time B -->
                  <div>
                    <h5 style="color:var(--text-secondary); font-size:12px; margin:0 0 6px;">${stats.teamB}</h5>
                    <table style="width:100%; font-size:12px; border-collapse:collapse;">
                      <thead>
                        <tr style="color:var(--text-secondary); border-bottom:1px solid rgba(255,255,255,0.05); text-align:left;">
                          <th style="padding:4px;">Jogador</th>
                          <th style="text-align:center;">K</th>
                          <th style="text-align:center;">D</th>
                          <th style="text-align:center;">A</th>
                          <th style="text-align:center;">K/D</th>
                          <th style="text-align:center;">ADR</th>
                          <th style="text-align:center;">Rating</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${mp.teamB.map(p => `
                          <tr style="border-bottom:1px solid rgba(255,255,255,0.02);">
                            <td style="padding:6px 4px; font-weight:600;">${p.nickname}</td>
                            <td style="text-align:center;">${p.kills}</td>
                            <td style="text-align:center; color:#EF4444;">${p.deaths}</td>
                            <td style="text-align:center;">${p.assists}</td>
                            <td style="text-align:center;">${p.kd}</td>
                            <td style="text-align:center;">${p.adr}</td>
                            <td style="text-align:center; color:var(--color-faceit-orange); font-weight:700;">${p.rating}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

// Auto-inicialização caso seja importado diretamente na página
if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    initHistorico();
  });
}
