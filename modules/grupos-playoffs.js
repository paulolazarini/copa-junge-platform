/**
 * modules/grupos-playoffs.js
 * 
 * Módulo para a Aba 'Grupos & Playoffs' da Copa Junge.
 * Conforme SPEC_DESENVOLVIMENTO.md (Seção 3.1.5) e DESIGN_SYSTEM.md.
 * 
 * Recursos:
 * - Fase de Grupos (Grupo A e Grupo B) com pontos, vitórias, derrotas, saldo de rounds (RD),
 *   gols/rounds pró e contra, zona de classificação (Semifinais, Quartas, Eliminados) e logos oficiais de assets/teams/.
 * - Lista de partidas da fase de grupos com placares por mapa e links diretos para a Match Room da FACEIT.
 * - Árvore Interativa de Playoffs (Bracket de Esports): Quartas de Final, Semifinais e Grande Final (MD1/MD3)
 *   com placares por mapas, indicação de vencedor, status da série e links para a FACEIT.
 * - Efeito interativo de trilha de equipe: hover sobre uma equipe destaca seu trajeto por toda a árvore de playoffs.
 * - Modal interativo de detalhes da partida com parciais de rounds por mapa e link FACEIT.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GruposPlayoffs = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {

  // Estado de cada edição; tabelas sem fonte oficial são previews explicitamente mockados.
  const TOURNAMENT_DATA = {
    copajunge5: {
      name: "Copa Junge 5",
      editionLabel: "Copa Junge 5 · Dados pendentes",
      status: "Finalizada",
      statusType: "finished",
      format: "Dados verificáveis desta edição ainda não estão disponíveis no portal",
      preview: true
    },
    copajunge7: {
      name: "Copa Junge 7",
      editionLabel: "Copa Junge 7 · Fase de grupos",
      status: "Em andamento",
      statusType: "active",
      format: "Fase de grupos em turno único (MD2) com 6 equipes + playoffs",
      preview: true
    },
    copajunge6: {
      name: "Copa Junge 6",
      editionLabel: "CJ6 • Preview de UX",
      status: "Finalizada",
      statusType: "finished",
      format: "Fase de Grupos + Playoffs Eliminação Simples MD3",
      preview: true
    }
  };

  const CJ7_TEAMS_FALLBACK = [
    { id: 'jubalecsttv', name: 'NATUS VINTCHERE', captain: 'JubalecsTTV', logo: '/assets/teams/cj7/natus-vintchere.png' },
    { id: 'iagolas', name: 'GNUS GLADIATORS', captain: 'iAgoLas', logo: '/assets/teams/cj7/gnus-gladiators.png' },
    { id: 'imb4', name: 'SEMXOCAH', captain: 'imb4', logo: '/assets/teams/cj7/semxocah.png' },
    { id: 'daftzera', name: 'REFLUXO', captain: 'daftzera', logo: '/assets/teams/cj7/refluxo.png' },
    { id: 'lbasqueira', name: 'PINA', captain: 'LBasqueira', logo: '/assets/teams/cj7/pina.png' },
    { id: 'umone1', name: 'LUMINOIA', captain: 'umone1', logo: '/assets/teams/cj7/luminoia.png' },
  ];

  const mapLabels = {
    de_ancient: 'Ancient',
    de_anubis: 'Anubis',
    de_cache: 'Cache',
    de_dust2: 'Dust II',
    de_inferno: 'Inferno',
    de_mirage: 'Mirage',
    de_nuke: 'Nuke'
  };

  let activeView = 'all'; // 'all' | 'groups' | 'playoffs'
  let activeGroupFilter = 'all'; // 'all' | 'A' | 'B'
  let currentSeasonKey = 'copajunge7';
  let hoveredTeamId = null;
  let cj7PreviewRosters = null;
  let cj7PreviewRostersPromise = null;
  let historicalEditionProvider = null;
  let historicalView = null;
  let historicalRenderToken = 0;

  function historicalEditionId(seasonKey) {
    const cleanKey = String(seasonKey || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanKey === 'COPAJUNGE5' || cleanKey === 'CJ5') return 'cj5';
    if (cleanKey === 'COPAJUNGE6' || cleanKey === 'CJ6') return 'cj6';
    return '';
  }

  function escapeHTML(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function getTournament(seasonKey) {
    if (!seasonKey) return TOURNAMENT_DATA.copajunge7;
    const cleanKey = String(seasonKey).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (TOURNAMENT_DATA[cleanKey]) return TOURNAMENT_DATA[cleanKey];
    if (cleanKey.includes('6') || cleanKey.includes('cj6')) return TOURNAMENT_DATA.copajunge6;
    if (cleanKey.includes('5') || cleanKey.includes('cj5')) return TOURNAMENT_DATA.copajunge5;
    return {
      name: 'Temporada indisponível',
      editionLabel: 'Copa Junge · temporada não identificada',
      status: 'Indisponível',
      statusType: 'finished',
      format: 'Não foi possível identificar os dados desta edição',
      preview: true
    };
  }

  function renderPendingTournamentHTML(data) {
    return `
      <div class="gp-root gp-preview-root">
        <header class="competition-page-head competition-page-head-finished">
          <div><span class="portal-kicker">${escapeHTML(data.editionLabel)}</span><h1 class="font-display">${escapeHTML(data.name)}</h1><p>${escapeHTML(data.format)}.</p></div>
          <span class="competition-state is-finished">${escapeHTML(data.status)}</span>
        </header>
        <aside class="gp-preview-note" role="note">
          <div><strong>Dados oficiais pendentes</strong><span>Nenhuma classificação, partida ou resultado desta edição foi verificado para exibição.</span></div>
        </aside>
      </div>
    `;
  }

  // Estilos dedicados e encapsulados do Módulo
  function injectStyles() {
    if (document.getElementById('grupos-playoffs-styles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'grupos-playoffs-styles';
    styleEl.textContent = `
      .gp-root {
        display: flex;
        flex-direction: column;
        gap: 32px;
        margin-bottom: 50px;
      }
      
      /* HERO HEADER */
      .gp-hero {
        background: linear-gradient(135deg, rgba(19, 19, 26, 0.95), rgba(31, 31, 46, 0.85));
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 20px;
        padding: 28px 32px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        position: relative;
        overflow: hidden;
      }
      .gp-hero::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        width: 4px;
        height: 100%;
        background: linear-gradient(180deg, var(--color-faceit-orange, #FF5500), var(--color-hud-cyan, #0EA5E9));
      }
      .gp-hero-content {
        max-width: 680px;
      }
      .gp-badges-row {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 8px;
        flex-wrap: wrap;
      }
      .gp-badge {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        padding: 4px 10px;
        border-radius: 999px;
      }
      .gp-badge-active {
        background: rgba(16, 185, 129, 0.15);
        color: #10B981;
        border: 1px solid rgba(16, 185, 129, 0.35);
      }
      .gp-badge-finished {
        background: rgba(156, 163, 175, 0.15);
        color: #9CA3AF;
        border: 1px solid rgba(156, 163, 175, 0.35);
      }
      .gp-badge-type {
        background: rgba(255, 85, 0, 0.12);
        color: #FF5500;
        border: 1px solid rgba(255, 85, 0, 0.3);
      }
      .gp-hero-title {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: clamp(32px, 4vw, 44px);
        font-weight: 900;
        letter-spacing: 0.05em;
        line-height: 1.1;
        color: #FFFFFF;
        margin: 4px 0 8px;
        text-transform: uppercase;
      }
      .gp-hero-desc {
        color: var(--text-secondary, #9CA3AF);
        font-size: 13px;
        line-height: 1.5;
      }
      
      /* CHAMPION CARD */
      .gp-champ-card {
        background: linear-gradient(145deg, rgba(255, 85, 0, 0.12), rgba(19, 19, 26, 0.9));
        border: 1px solid rgba(255, 85, 0, 0.35);
        border-radius: 16px;
        padding: 16px 20px;
        display: flex;
        align-items: center;
        gap: 16px;
        box-shadow: 0 8px 24px rgba(255, 85, 0, 0.15);
        flex-shrink: 0;
      }
      .gp-champ-trophy {
        font-size: 32px;
        line-height: 1;
        filter: drop-shadow(0 0 10px rgba(255, 215, 0, 0.6));
      }
      .gp-champ-logo {
        width: 48px;
        height: 48px;
        object-fit: contain;
        filter: drop-shadow(0 4px 8px rgba(0,0,0,0.5));
      }
      .gp-champ-info {
        display: flex;
        flex-direction: column;
      }
      .gp-champ-kicker {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        color: #FF5500;
        letter-spacing: 0.1em;
      }
      .gp-champ-name {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 22px;
        color: #FFFFFF;
        letter-spacing: 0.05em;
        line-height: 1.2;
      }
      .gp-champ-score {
        font-size: 11px;
        color: var(--text-secondary, #9CA3AF);
      }
      
      /* CONTROLS & SUB-TABS */
      .gp-controls-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        border-bottom: 1px solid var(--border-subtle, #2D2D3D);
        padding-bottom: 16px;
      }
      .gp-subtabs {
        display: inline-flex;
        background: var(--bg-surface, #13131A);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 10px;
        padding: 4px;
        gap: 4px;
      }
      .gp-subtab-btn {
        padding: 8px 16px;
        border-radius: 7px;
        font-size: 12px;
        font-weight: 700;
        color: var(--text-secondary, #9CA3AF);
        background: transparent;
        border: none;
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .gp-subtab-btn:hover {
        color: #FFFFFF;
      }
      .gp-subtab-btn.active {
        background: var(--bg-card, #1F1F2E);
        color: var(--color-hud-cyan, #0EA5E9);
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      }
      
      .gp-group-pills {
        display: flex;
        gap: 6px;
      }
      .gp-group-pill {
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 700;
        background: transparent;
        border: 1px solid var(--border-subtle, #2D2D3D);
        color: var(--text-secondary, #9CA3AF);
        cursor: pointer;
        transition: all 0.15s;
      }
      .gp-group-pill.active {
        background: rgba(14, 165, 233, 0.15);
        color: var(--color-hud-cyan, #0EA5E9);
        border-color: var(--color-hud-cyan, #0EA5E9);
      }
      
      /* SECTION HEADINGS */
      .gp-sec-title {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 18px;
      }
      .gp-sec-title h3 {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 26px;
        color: #FFFFFF;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .gp-sec-title small {
        font-size: 11px;
        color: var(--text-secondary, #9CA3AF);
        font-family: var(--font-sans, 'Inter'), sans-serif;
        font-weight: 400;
      }
      
      /* GROUPS GRID */
      .gp-groups-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 24px;
      }
      @media (max-width: 900px) {
        .gp-groups-grid {
          grid-template-columns: 1fr;
        }
      }
      
      .gp-group-card {
        background: var(--bg-surface, #13131A);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 16px;
        padding: 20px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.3);
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .gp-group-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid var(--border-subtle, #2D2D3D);
        padding-bottom: 12px;
      }
      .gp-group-name {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 22px;
        color: #FFFFFF;
        letter-spacing: 0.05em;
      }
      .gp-group-subtitle {
        font-size: 11px;
        color: var(--text-secondary, #9CA3AF);
      }
      
      /* TABLE STYLING */
      .gp-table-wrap {
        overflow-x: auto;
      }
      .gp-table {
        width: 100%;
        border-collapse: collapse;
        text-align: left;
        font-size: 12px;
      }
      .gp-table th {
        color: var(--text-secondary, #9CA3AF);
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        padding: 8px 10px;
        border-bottom: 1px solid var(--border-subtle, #2D2D3D);
      }
      .gp-table th.num, .gp-table td.num {
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      .gp-table td {
        padding: 10px 10px;
        border-bottom: 1px solid rgba(45, 45, 61, 0.5);
        color: #FFFFFF;
      }
      .gp-table tr:hover {
        background: rgba(255, 255, 255, 0.03);
      }
      
      .gp-team-cell {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .gp-team-logo {
        width: 26px;
        height: 26px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .gp-team-name-box {
        display: flex;
        flex-direction: column;
      }
      .gp-team-title {
        font-weight: 700;
        font-size: 13px;
        color: #FFFFFF;
      }
      .gp-team-captain {
        font-size: 10px;
        color: var(--text-secondary, #9CA3AF);
      }
      
      .gp-pos-badge {
        width: 20px;
        height: 20px;
        border-radius: 4px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 800;
        background: var(--bg-card, #1F1F2E);
        color: var(--text-secondary, #9CA3AF);
      }
      .gp-pos-1 {
        background: rgba(255, 85, 0, 0.2);
        color: #FF5500;
        border: 1px solid rgba(255, 85, 0, 0.4);
      }
      .gp-pos-2, .gp-pos-3 {
        background: rgba(14, 165, 233, 0.15);
        color: #0EA5E9;
        border: 1px solid rgba(14, 165, 233, 0.3);
      }
      
      .gp-points-cell {
        font-weight: 800;
        font-size: 14px;
        color: var(--color-faceit-orange, #FF5500);
      }
      .gp-rd-positive {
        color: #10B981;
        font-weight: 700;
      }
      .gp-rd-negative {
        color: #EF4444;
        font-weight: 700;
      }
      
      .gp-form-dots {
        display: flex;
        gap: 4px;
        justify-content: center;
      }
      .gp-form-dot {
        width: 14px;
        height: 14px;
        border-radius: 3px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 8px;
        font-weight: 900;
      }
      .gp-form-w {
        background: #10B981;
        color: #0A0A0F;
      }
      .gp-form-l {
        background: #EF4444;
        color: #FFFFFF;
      }
      
      .gp-zone-legend {
        display: flex;
        align-items: center;
        gap: 16px;
        font-size: 10px;
        color: var(--text-secondary, #9CA3AF);
        padding-top: 8px;
        border-top: 1px solid rgba(45, 45, 61, 0.5);
        flex-wrap: wrap;
      }
      .gp-legend-item {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .gp-legend-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
      }
      .gp-dot-semi { background: #FF5500; }
      .gp-dot-qf { background: #0EA5E9; }
      .gp-dot-out { background: #4B5563; }
      
      /* MATCHES ACCORDION */
      .gp-group-matches {
        margin-top: 10px;
        border-top: 1px dashed var(--border-subtle, #2D2D3D);
        padding-top: 12px;
      }
      .gp-matches-toggle {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: transparent;
        border: none;
        color: var(--text-secondary, #9CA3AF);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        padding: 4px 0;
      }
      .gp-matches-toggle:hover {
        color: #FFFFFF;
      }
      .gp-match-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 8px;
        margin-top: 10px;
      }
      .gp-match-mini-card {
        background: var(--bg-card, #1F1F2E);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 8px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        transition: border-color 0.15s ease, transform 0.15s ease;
      }
      .gp-match-mini-card:hover {
        border-color: var(--color-hud-cyan, #0EA5E9);
        transform: translateY(-1px);
      }
      .gp-match-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 10px;
        color: var(--text-secondary, #9CA3AF);
      }
      .gp-match-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12px;
      }
      .gp-match-team {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
      }
      .gp-match-team img {
        width: 18px;
        height: 18px;
        object-fit: contain;
      }
      .gp-match-score {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 16px;
        font-weight: 700;
      }
      .gp-faceit-link {
        font-size: 10px;
        font-weight: 700;
        color: var(--color-faceit-orange, #FF5500);
        display: inline-flex;
        align-items: center;
        gap: 4px;
        text-decoration: none;
        margin-top: 2px;
      }
      .gp-faceit-link:hover {
        text-decoration: underline;
      }
      
      /* PLAYOFFS BRACKET */
      .gp-bracket-container {
        background: var(--bg-surface, #13131A);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 20px;
        padding: 28px 24px;
        overflow-x: auto;
        box-shadow: 0 4px 20px rgba(0,0,0,0.4);
      }
      .gp-bracket {
        display: grid;
        grid-template-columns: repeat(3, minmax(280px, 1fr));
        gap: 32px;
        min-width: 900px;
        align-items: center;
      }
      
      .gp-bracket-col {
        display: flex;
        flex-direction: column;
        gap: 28px;
      }
      .gp-col-header {
        text-align: center;
        border-bottom: 2px solid var(--border-subtle, #2D2D3D);
        padding-bottom: 10px;
      }
      .gp-col-header h4 {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 20px;
        color: #FFFFFF;
        letter-spacing: 0.05em;
        margin: 0;
        text-transform: uppercase;
      }
      .gp-col-header span {
        font-size: 10px;
        font-weight: 700;
        color: var(--color-hud-cyan, #0EA5E9);
        text-transform: uppercase;
        letter-spacing: 0.1em;
      }
      
      .gp-match-card {
        background: var(--bg-card, #1F1F2E);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 12px;
        overflow: hidden;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        cursor: pointer;
      }
      .gp-match-card:hover {
        border-color: var(--color-hud-cyan, #0EA5E9);
        box-shadow: 0 8px 24px rgba(0,0,0,0.6), 0 0 15px rgba(14, 165, 233, 0.15);
        transform: translateY(-2px);
      }
      .gp-match-card.is-final {
        border-color: rgba(255, 85, 0, 0.5);
        box-shadow: 0 0 20px rgba(255, 85, 0, 0.15);
      }
      .gp-match-card.is-final:hover {
        border-color: #FF5500;
        box-shadow: 0 0 30px rgba(255, 85, 0, 0.3);
      }
      
      /* TEAM HIGHLIGHT HOVER EFFECT */
      .gp-match-card.team-highlighted {
        border-color: #FF5500 !important;
        box-shadow: 0 0 18px rgba(255, 85, 0, 0.4) !important;
      }
      
      .gp-match-header {
        background: rgba(10, 10, 15, 0.6);
        border-bottom: 1px solid rgba(45, 45, 61, 0.6);
        padding: 8px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 10px;
        color: var(--text-secondary, #9CA3AF);
      }
      .gp-match-code {
        font-weight: 800;
        color: var(--color-hud-cyan, #0EA5E9);
        text-transform: uppercase;
      }
      .gp-match-card.is-final .gp-match-code {
        color: #FF5500;
      }
      .gp-match-status-badge {
        padding: 2px 6px;
        border-radius: 4px;
        background: rgba(16, 185, 129, 0.15);
        color: #10B981;
        font-weight: 700;
      }
      
      .gp-match-body {
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .gp-match-team-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 8px;
        border-radius: 6px;
        transition: background 0.15s ease;
      }
      .gp-match-team-row.winner {
        background: rgba(255, 85, 0, 0.1);
        border-left: 3px solid var(--color-faceit-orange, #FF5500);
      }
      .gp-match-team-row.team-active {
        background: rgba(255, 85, 0, 0.18);
      }
      .gp-match-team-info {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .gp-match-team-logo {
        width: 24px;
        height: 24px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .gp-match-team-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .gp-match-team-title {
        font-size: 13px;
        font-weight: 700;
        color: #FFFFFF;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .gp-match-team-row.winner .gp-match-team-title {
        color: #FF5500;
      }
      .gp-match-team-seed {
        font-size: 9px;
        color: var(--text-secondary, #9CA3AF);
      }
      
      .gp-series-score {
        font-family: var(--font-display, 'Bebas Neue'), sans-serif;
        font-size: 20px;
        font-weight: 800;
        color: #FFFFFF;
        padding-left: 12px;
      }
      .gp-match-team-row.winner .gp-series-score {
        color: #FF5500;
      }
      
      .gp-match-footer {
        background: rgba(10, 10, 15, 0.4);
        border-top: 1px solid rgba(45, 45, 61, 0.4);
        padding: 6px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 10px;
        color: var(--text-secondary, #9CA3AF);
      }
      .gp-maps-pills {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
      }
      .gp-map-mini-pill {
        padding: 1px 5px;
        border-radius: 3px;
        background: rgba(255,255,255,0.06);
        font-size: 9px;
        font-weight: 600;
      }
      .gp-map-mini-pill.ot {
        color: #F59E0B;
        border: 1px solid rgba(245, 158, 11, 0.4);
      }
      
      /* MATCH DETAILS MODAL */
      .gp-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.8);
        backdrop-filter: blur(8px);
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .gp-modal-card {
        background: var(--bg-surface, #13131A);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 20px;
        max-width: 520px;
        width: 100%;
        padding: 24px;
        box-shadow: 0 20px 40px rgba(0,0,0,0.8);
        position: relative;
        animation: gpModalFadeIn 0.2s ease-out;
      }
      @keyframes gpModalFadeIn {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      .gp-modal-close {
        position: absolute;
        top: 16px;
        right: 16px;
        background: none;
        border: none;
        color: var(--text-secondary, #9CA3AF);
        font-size: 20px;
        cursor: pointer;
        padding: 4px;
        line-height: 1;
      }
      .gp-modal-close:hover {
        color: #FFFFFF;
      }

      .gp-history { gap: 18px; }
      .gp-history-hero, .gp-history-panel {
        background: var(--bg-surface, #13131A);
        border: 1px solid var(--border-subtle, #2D2D3D);
        border-radius: 16px;
        padding: 20px;
      }
      .gp-history-hero {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(280px, 0.8fr);
        align-items: center;
        gap: 20px;
        border-left: 3px solid var(--color-faceit-orange, #FF5500);
      }
      .gp-history-hero h1 { margin: 4px 0 8px; font: 700 clamp(26px, 4vw, 38px)/1.1 var(--font-display, 'Bebas Neue'), sans-serif; color: #fff; }
      .gp-history-hero p, .gp-history-section-head p { margin: 0; color: var(--text-secondary, #9CA3AF); }
      .gp-history-source { display: inline-block; margin-top: 12px; color: var(--text-secondary, #9CA3AF); font-size: 12px; }
      .gp-history-champions { display: grid; grid-template-columns: 1fr 1fr auto; align-items: center; gap: 10px; }
      .gp-history-champions article, .gp-history-counts article, .gp-history-leader {
        display: flex; flex-direction: column; gap: 5px; min-width: 0;
        background: rgba(10, 10, 15, 0.55); border: 1px solid var(--border-subtle, #2D2D3D); border-radius: 12px; padding: 12px;
      }
      .gp-history-champions small, .gp-history-counts span, .gp-history-leader > span { color: var(--text-secondary, #9CA3AF); font-size: 11px; }
      .gp-history-champions strong { color: #fff; overflow-wrap: anywhere; }
      .gp-history-champions article:first-child strong { color: var(--color-faceit-orange, #FF5500); }
      .gp-history-final-score { color: #fff; font: 700 24px var(--font-display, 'Bebas Neue'), sans-serif; white-space: nowrap; }
      .gp-history-counts, .gp-history-leaders { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .gp-history-counts strong { color: #fff; font-size: 18px; }
      .gp-history-standings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
      .gp-history-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
      .gp-history-section-head h2 { margin: 0; color: #fff; font-size: 17px; }
      .gp-history-section-head > span, .gp-history-section-head > a { color: var(--text-secondary, #9CA3AF); font-size: 12px; }
      .gp-history-section-head a, .gp-history-player-table a, .gp-history-link { color: var(--color-hud-cyan, #0EA5E9); text-decoration: none; }
      .gp-history-section-head a:hover, .gp-history-player-table a:hover, .gp-history-link:hover { text-decoration: underline; }
      .gp-history-leader strong { color: #fff; overflow-wrap: anywhere; }
      .gp-history-leader b { color: var(--color-faceit-orange, #FF5500); font-size: 18px; }
      .gp-history-table-scroll { max-width: 100%; overflow-x: auto; overscroll-behavior-inline: contain; border: 1px solid var(--border-subtle, #2D2D3D); border-radius: 10px; }
      .gp-history-table { width: 100%; border-collapse: collapse; min-width: 640px; font-size: 12px; }
      .gp-history-player-table { min-width: 1180px; }
      .gp-history-table th, .gp-history-table td { padding: 9px 10px; border-bottom: 1px solid rgba(45, 45, 61, 0.7); text-align: right; white-space: nowrap; color: #D1D5DB; }
      .gp-history-table thead th { color: var(--text-secondary, #9CA3AF); font-size: 10px; text-transform: uppercase; letter-spacing: .06em; background: rgba(10, 10, 15, 0.65); }
      .gp-history-table th:first-child, .gp-history-table td:first-child { text-align: center; }
      .gp-history-table th[scope="row"] { text-align: left; color: #fff; }
      .gp-history-table th[scope="row"] img { width: 20px; height: 20px; object-fit: contain; vertical-align: middle; margin-right: 7px; }
      .gp-history-player-table th, .gp-history-player-table td { text-align: right; }
      .gp-history-player-table td:nth-child(2), .gp-history-player-table td:nth-child(3) { text-align: left; }
      .gp-history-match-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .gp-history-match { min-width: 0; background: rgba(10, 10, 15, 0.55); border: 1px solid var(--border-subtle, #2D2D3D); border-radius: 12px; padding: 12px; }
      .gp-history-match-top, .gp-history-links { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
      .gp-history-match-top { color: var(--text-secondary, #9CA3AF); font-size: 11px; }
      .gp-history-score { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; margin: 12px 0; color: #fff; }
      .gp-history-score strong:last-child { text-align: right; }
      .gp-history-score b { color: var(--color-faceit-orange, #FF5500); font-size: 17px; white-space: nowrap; }
      .gp-history-maps, .gp-history-links { display: flex; flex-wrap: wrap; gap: 7px; }
      .gp-history-map { border-radius: 6px; background: rgba(255,255,255,.06); padding: 4px 7px; color: #D1D5DB; font-size: 11px; }
      .gp-history-links { justify-content: flex-start; margin-top: 10px; }
      .gp-history-link { font-size: 11px; }
      .gp-history-caveat { display: block; margin-top: 8px; color: #FBBF24; line-height: 1.4; }
      .gp-history-awards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; margin: 0; padding: 0; list-style: none; }
      .gp-history-awards li { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 9px 0; border-bottom: 1px solid var(--border-subtle, #2D2D3D); }
      .gp-history-awards li strong { color: #fff; }
      .gp-history-awards li span { color: var(--text-secondary, #9CA3AF); font-size: 12px; }
      .gp-history-awards li b { grid-row: span 2; color: var(--color-faceit-orange, #FF5500); font-size: 12px; }
      @media (max-width: 760px) {
        .gp-history-hero { grid-template-columns: 1fr; }
        .gp-history-champions { grid-template-columns: 1fr 1fr; }
        .gp-history-final-score { grid-column: 1 / -1; text-align: center; }
        .gp-history-standings { grid-template-columns: 1fr; }
        .gp-history-counts, .gp-history-leaders { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .gp-history-match-grid, .gp-history-awards { grid-template-columns: 1fr; }
        .gp-history-panel, .gp-history-hero { padding: 15px; }
      }
    `;
    document.head.appendChild(styleEl);
  }

  const CJ6_PREVIEW_GROUPS = [
    { name: 'Grupo A', teams: [['Demonstração 01', 9, 3, 3, 0, '+20'], ['Demonstração 02', 6, 3, 2, 1, '+6'], ['Demonstração 03', 3, 3, 1, 2, '−8'], ['Demonstração 04', 0, 3, 0, 3, '−18']] },
    { name: 'Grupo B', teams: [['Demonstração 05', 9, 3, 3, 0, '+17'], ['Demonstração 06', 6, 3, 2, 1, '+5'], ['Demonstração 07', 3, 3, 1, 2, '−7'], ['Demonstração 08', 0, 3, 0, 3, '−15']] }
  ];

  function renderPreviewControls(classificationLabel, showGroupFilter = false) {
    return `
      <div class="gp-preview-controls">
        <div class="gp-preview-tabs" role="group" aria-label="Visualizações da competição">
          <button type="button" aria-pressed="${activeView === 'all'}" onclick="window.GruposPlayoffs.setView('all')">Visão completa</button>
          <button type="button" aria-pressed="${activeView === 'groups'}" onclick="window.GruposPlayoffs.setView('groups')">${classificationLabel}</button>
          <button type="button" aria-pressed="${activeView === 'playoffs'}" onclick="window.GruposPlayoffs.setView('playoffs')">Playoffs</button>
        </div>
        ${showGroupFilter && activeView !== 'playoffs' ? `
          <div class="gp-preview-filters" role="group" aria-label="Filtrar grupos">
            <button type="button" aria-pressed="${activeGroupFilter === 'all'}" onclick="window.GruposPlayoffs.setGroupFilter('all')">Ambos os grupos</button>
            <button type="button" aria-pressed="${activeGroupFilter === 'A'}" onclick="window.GruposPlayoffs.setGroupFilter('A')">Grupo A</button>
            <button type="button" aria-pressed="${activeGroupFilter === 'B'}" onclick="window.GruposPlayoffs.setGroupFilter('B')">Grupo B</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderCJ6PreviewHTML(data) {
    const isGroupsView = activeView === 'all' || activeView === 'groups';
    const isPlayoffsView = activeView === 'all' || activeView === 'playoffs';
    const groups = CJ6_PREVIEW_GROUPS.filter(group => activeGroupFilter === 'all' || activeGroupFilter === group.name.slice(-1)).map(group => `
      <section class="gp-preview-panel" aria-labelledby="cj6-${group.name.toLowerCase().replace(' ', '-')}-title">
        <header class="portal-section-heading"><div><h2 id="cj6-${group.name.toLowerCase().replace(' ', '-')}-title">${group.name}</h2><p>Classificação fictícia</p></div></header>
        <div class="gp-preview-table-scroll" role="region" aria-label="Tabela fictícia ${group.name}; role horizontalmente para ver todas as colunas" tabindex="0">
          <table class="gp-preview-table"><caption class="sr-only">Classificação de demonstração do ${group.name}</caption>
            <thead><tr><th scope="col">#</th><th scope="col">Equipe de demonstração</th><th scope="col">Pts</th><th scope="col">J</th><th scope="col">V</th><th scope="col">D</th><th scope="col">RD</th></tr></thead>
            <tbody>${group.teams.map((team, index) => `<tr><td>${index + 1}</td><th scope="row">${team[0]}</th><td>${team[1]}</td><td>${team[2]}</td><td>${team[3]}</td><td>${team[4]}</td><td>${team[5]}</td></tr>`).join('')}</tbody>
          </table>
        </div>
      </section>
    `).join('');
    return `
      <div class="gp-root gp-preview-root">
        <header class="competition-page-head competition-page-head-finished">
          <div><span class="portal-kicker">${escapeHTML(data.editionLabel)}</span><h1 class="font-display">Fase de Grupos &amp; Playoffs</h1><p>${escapeHTML(data.format)}.</p></div>
          <span class="competition-state is-finished">${escapeHTML(data.status)}</span>
        </header>
        <aside class="gp-preview-note" role="note">
          <div><strong>Preview de UX · dados mockados</strong><span>Tabelas e confrontos fictícios para validar a interface. A fonte oficial da CJ6 ainda está pendente.</span></div>
          <a href="/DADOS_PENDENTES.md">Ver dados pendentes</a>
        </aside>
        ${renderPreviewControls('Fase de grupos', true)}
        ${isGroupsView ? `<div class="gp-preview-groups">${groups}</div>` : ''}
        ${isPlayoffsView ? `<section class="gp-preview-panel" aria-labelledby="cj6-preview-playoffs-title">
          <header class="portal-section-heading"><div><h2 id="cj6-preview-playoffs-title">Playoffs de demonstração</h2><p>Chaveamento fictício · sem resultado oficial associado</p></div><span>Exemplo visual</span></header>
          <div class="gp-preview-bracket" role="group" aria-label="Chaveamento fictício da CJ6">
            <article><span>Semifinal 1</span><strong>1º Grupo A <i>VS</i> 2º Grupo B</strong><small>Resultado ilustrativo · 2–1</small></article>
            <article><span>Semifinal 2</span><strong>1º Grupo B <i>VS</i> 2º Grupo A</strong><small>Resultado ilustrativo · 2–0</small></article>
            <article class="is-final"><span>Final</span><strong>Vencedor da semi 1 <i>VS</i> Vencedor da semi 2</strong><small>Partida de exemplo · MD3</small></article>
          </div>
        </section>` : ''}
      </div>
    `;
  }

  function cj7CaptainKey(team) {
    return String(team?.captain || '').trim().toLocaleLowerCase('pt-BR');
  }

  function loadCJ7PreviewRosters(teams) {
    if (cj7PreviewRosters) return Promise.resolve(cj7PreviewRosters);
    if (cj7PreviewRostersPromise) return cj7PreviewRostersPromise;

    cj7PreviewRostersPromise = fetch('/data/fantasy-cj7-v3.json', {cache: 'force-cache'})
      .then(response => {
        if (!response.ok) throw new Error('Não foi possível carregar os elencos da CJ7.');
        return response.json();
      })
      .then(dataset => {
        if (dataset?.version !== 'cj7-economy-v3' || !Array.isArray(dataset.players)) {
          throw new Error('A fonte de elencos não corresponde à CJ7.');
        }
        const rosters = new Map();
        dataset.players.forEach(player => {
          const captain = String(player?.draft_team || player?.captain || '').trim().toLocaleLowerCase('pt-BR');
          const nickname = String(player?.nickname || player?.player_key || '').trim();
          if (!captain || !nickname) return;
          const roster = rosters.get(captain) || [];
          if (!roster.includes(nickname)) roster.push(nickname);
          rosters.set(captain, roster);
        });
        if (!teams.every(team => rosters.get(cj7CaptainKey(team))?.length === 5)) {
          throw new Error('A fonte da CJ7 não contém cinco jogadores para todas as equipes.');
        }
        cj7PreviewRosters = rosters;
        return rosters;
      })
      .catch(() => {
        cj7PreviewRostersPromise = null;
        return null;
      });

    return cj7PreviewRostersPromise;
  }

  function renderCJ7PreviewHTML(data, rosters = cj7PreviewRosters) {
    const isGroupsView = activeView === 'all' || activeView === 'groups';
    const isPlayoffsView = activeView === 'all' || activeView === 'playoffs';
    const teams = (globalThis.CJ7Hub?.teams?.length ? globalThis.CJ7Hub.teams : CJ7_TEAMS_FALLBACK)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', {sensitivity: 'base'}));
    const matchRegistry = globalThis.CJ7MatchResults;
    const standingsCalculator = globalThis.CJ7Standings;
    const fixtures = globalThis.CJ7Hub?.groupMatches || [];
    const standings = matchRegistry && standingsCalculator && fixtures.length
      ? standingsCalculator.buildStandings(teams, fixtures, matchRegistry.matches)
      : null;
    const firstRound = standingsCalculator?.roundProgress(
      fixtures,
      matchRegistry?.matches || [],
      1,
      matchRegistry?.officiallyClosedRounds || [],
    );
    const roundProgressText = firstRound?.state === 'closed'
      ? 'Rodada 1 encerrada oficialmente.'
      : firstRound?.state === 'pending-official-closure'
        ? `Rodada 1: ${firstRound.completed}/${firstRound.total} confrontos registrados · fechamento oficial pendente.`
        : firstRound?.state === 'partial'
          ? `Rodada 1 em apuração parcial: ${firstRound.completed}/${firstRound.total} confrontos concluídos.`
          : 'Aguardando os primeiros resultados oficiais.';
    const teamById = new Map(teams.map(team => [team.id, team]));
    return `
      <div class="gp-root gp-preview-root">
        <header class="competition-page-head competition-page-head-cup">
          <div>
            <span class="portal-kicker">${escapeHTML(data.editionLabel)}</span>
            <h1 class="font-display">Classificação &amp; Playoffs</h1>
            <p>${escapeHTML(data.format)}.</p>
          </div>
          <span class="competition-state is-active">${escapeHTML(data.status)}</span>
        </header>

        <aside class="gp-preview-note" role="note">
          <div><strong>Classificação parcial</strong><span>${escapeHTML(roundProgressText)} Cada mapa vencido vale 1 ponto; empate em MD2 vale 1 ponto para cada equipe. As posições são provisórias enquanto houver jogos pendentes. Desempate oficial: número de vitórias, confronto direto, saldo de rounds (RD), Facadas/Zews e sorteio; se os empatados não se enfrentaram, pula-se o confronto direto.</span></div>
          <a href="/?tab=cj7&amp;season=COPA_JUNGE_7">Ver agenda oficial</a>
        </aside>

        ${renderPreviewControls('Classificação')}
        ${isGroupsView ? `<section class="gp-preview-panel" aria-labelledby="cj7-preview-table-title">
          <header class="portal-section-heading"><div><h2 id="cj7-preview-table-title">Classificação da CJ7</h2><p>Todos contra todos · 6 equipes · 5 rodadas em MD2 · top 4 avançam aos playoffs</p></div><span>${standings ? `${firstRound?.state === 'closed' ? 'R1 encerrada oficialmente' : 'Parcial'} · ${standings.completedMatchCount}/15 jogos${firstRound ? ` · R1 ${firstRound.completed}/${firstRound.total}` : ''}` : 'Classificação indisponível'}</span></header>
          <div class="gp-preview-table-scroll" role="region" aria-label="Classificação da CJ7; role horizontalmente para ver todas as colunas" tabindex="0">
            <table class="gp-preview-table cj7-standings-table">
              <caption class="sr-only">Classificação parcial da CJ7 calculada pelos confrontos completos registrados. Posições e desempates continuam provisórios até o encerramento oficial da fase.</caption>
              <thead><tr><th scope="col">Pos.</th><th scope="col">Time</th><th scope="col">J</th><th scope="col">V</th><th scope="col">E</th><th scope="col">D</th><th scope="col">Pts</th><th scope="col">RD</th><th scope="col">Forma</th></tr></thead>
              <tbody>${standings ? standings.rows.map(row => {
                const team = teamById.get(row.id) || row;
                return `<tr class="gp-preview-row-clickable" data-team-href="/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7" tabindex="0" role="link" aria-label="Ver detalhes da equipe ${escapeHTML(team.name)}; posição parcial ${escapeHTML(row.positionLabel)}">
                <td class="gp-preview-position" aria-label="Posição parcial ${escapeHTML(row.positionLabel)}">${escapeHTML(row.positionLabel)}</td>
                <th class="gp-preview-team-cell" scope="row">
                  <span class="gp-preview-team-content">
                    ${team.logo ? `<img class="gp-preview-team-logo" src="${escapeHTML(team.logo)}" alt="${escapeHTML(team.name)}" width="36" height="36" loading="lazy">` : `<span class="gp-preview-team-logo" role="img" aria-label="Logo">${escapeHTML(team.name?.slice(0, 2)?.toUpperCase() || 'LOGO')}</span>`}
                    <span class="gp-preview-team-name">
                      <a href="/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7" class="gp-preview-team-link"><strong>${escapeHTML(team.name)}</strong></a>
                      <small>Capitão: ${escapeHTML(team.captain || team.name)}</small>
                      ${rosters?.get(cj7CaptainKey(team))?.length === 5
                        ? `<small class="gp-preview-team-roster">Jogadores: ${rosters.get(cj7CaptainKey(team)).map(escapeHTML).join(' · ')}</small>`
                        : ''}
                    </span>
                  </span>
                </th>
                <td>${row.played}</td><td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td><td>${row.points}</td><td>${row.roundDiff > 0 ? `+${row.roundDiff}` : row.roundDiff}</td><td>${row.form.length ? row.form.join(' · ') : '—'}</td>
              </tr>`;
              }).join('') : `<tr><td colspan="9">Os dados de resultados não estão disponíveis; a tabela não exibirá zeros de fallback.</td></tr>`}</tbody>
            </table>
          </div>
        </section>` : ''}

        ${isPlayoffsView ? `<section class="gp-preview-panel" aria-labelledby="cj7-preview-playoffs-title">
          <header class="portal-section-heading"><div><h2 id="cj7-preview-playoffs-title">Playoffs</h2><p>Formato previsto: séries em MD3 · os classificados e cruzamentos dependem da classificação final.</p></div><span>4 vagas · MD3</span></header>
          <div class="gp-preview-bracket" role="group" aria-label="Chaveamento ilustrativo dos playoffs">
            <article><span>Semifinal 1 · MD3</span><strong>2º colocado <i>VS</i> 3º colocado</strong><small>29 nov · 19h</small></article>
            <article><span>Semifinal 2 · MD3</span><strong>1º colocado <i>VS</i> 4º colocado</strong><small>30 nov · 21h</small></article>
            <article class="is-final"><span>Final · MD3</span><strong>Vencedor da semi 1 <i>VS</i> Vencedor da semi 2</strong><small>06 dez · 21h</small></article>
          </div>
        </section>` : ''}
      </div>
    `;
  }

  // RENDERIZADOR PRINCIPAL DO HTML
  function renderHTML(data) {
    const isGroupsView = activeView === 'all' || activeView === 'groups';
    const isPlayoffsView = activeView === 'all' || activeView === 'playoffs';
    const groupA = data.groups?.A;
    const groupB = data.groups?.B;

    return `
      <div class="gp-root">
        <!-- 1. HERO HEADER DO TORNEIO -->
        <div class="gp-hero">
          <div class="gp-hero-content">
            <div class="gp-badges-row">
              <span class="gp-badge gp-badge-type">${escapeHTML(data.editionLabel)}</span>
              <span class="gp-badge ${data.statusType === 'active' ? 'gp-badge-active' : 'gp-badge-finished'}">
                ● ${escapeHTML(data.status)}
              </span>
              <span class="text-xs text-gray-500">•</span>
              <span class="text-xs text-gray-400">${data.preview ? 'Dados de demonstração' : 'Torneio Oficial Copa Junge'}</span>
            </div>
            <h1 class="gp-hero-title">Fase de Grupos &amp; Árvore de Playoffs</h1>
            <p class="gp-hero-desc">
              ${escapeHTML(data.format)}. Acompanhe a corrida pelas sementes de playoffs, os duelos diretos de classificação e a consagração do grande campeão.
            </p>
          </div>

          <!-- CARD DO CAMPEÃO OU DESTAQUE -->
          ${data.champion ? `
            <div class="gp-champ-card">
              <div class="gp-champ-trophy">🏆</div>
              <img class="gp-champ-logo" src="${escapeHTML(data.champion.logo)}" alt="${escapeHTML(data.champion.name)}" onerror="this.src='assets/icons/user.svg'">
              <div class="gp-champ-info">
                <span class="gp-champ-kicker">${escapeHTML(data.champion.title)}</span>
                <strong class="gp-champ-name">${escapeHTML(data.champion.name)}</strong>
                <span class="gp-champ-score">Capitão: <a href="/player/${encodeURIComponent(data.champion.captain)}" onclick="if(window.PlayerProfile){event.preventDefault();window.PlayerProfile.openModal('${escapeHTML(data.champion.captain)}');}" class="hover:underline text-amber-400 font-bold cursor-pointer">${escapeHTML(data.champion.captain)}</a> • ${escapeHTML(data.champion.score)}</span>
              </div>
            </div>
          ` : ''}
        </div>

        ${data.preview ? `
          <aside class="gp-preview-note" role="note">
            <div><strong>Preview de UX · dados mockados</strong><span>Tabelas e confrontos fictícios para validar a interface. A fonte oficial da CJ6 ainda está pendente.</span></div>
            <a href="/DADOS_PENDENTES.md">Ver dados pendentes</a>
          </aside>
        ` : ''}

        <!-- 2. BARRA DE CONTROLES E SUB-ABAS -->
        <div class="gp-controls-bar">
          <div class="gp-subtabs" role="tablist">
            <button type="button" class="gp-subtab-btn ${activeView === 'all' ? 'active' : ''}" onclick="window.GruposPlayoffs.setView('all')">
              Visão Completa
            </button>
            <button type="button" class="gp-subtab-btn ${activeView === 'groups' ? 'active' : ''}" onclick="window.GruposPlayoffs.setView('groups')">
              Fase de Grupos (A e B)
            </button>
            <button type="button" class="gp-subtab-btn ${activeView === 'playoffs' ? 'active' : ''}" onclick="window.GruposPlayoffs.setView('playoffs')">
              Árvore de Playoffs (Bracket)
            </button>
          </div>

          ${isGroupsView ? `
            <div class="gp-group-pills">
              <button type="button" class="gp-group-pill ${activeGroupFilter === 'all' ? 'active' : ''}" onclick="window.GruposPlayoffs.setGroupFilter('all')">
                Ambos os Grupos
              </button>
              <button type="button" class="gp-group-pill ${activeGroupFilter === 'A' ? 'active' : ''}" onclick="window.GruposPlayoffs.setGroupFilter('A')">
                Apenas Grupo A
              </button>
              <button type="button" class="gp-group-pill ${activeGroupFilter === 'B' ? 'active' : ''}" onclick="window.GruposPlayoffs.setGroupFilter('B')">
                Apenas Grupo B
              </button>
            </div>
          ` : ''}
        </div>

        <!-- 3. SEÇÃO FASE DE GRUPOS -->
        ${isGroupsView ? `
          <section id="gp-groups-section">
            <div class="gp-sec-title">
              <h3>Tabelas de Classificação dos Grupos</h3>
              <small>Critérios de desempate: Pontos > Número de Vitórias > Confronto Direto (se os empatados se enfrentaram) > Saldo de Rounds (RD) > Facadas/Zews > Sorteio</small>
            </div>

            <div class="gp-groups-grid">
              ${(activeGroupFilter === 'all' || activeGroupFilter === 'A') && groupA ? renderGroupCard(groupA, 'A') : ''}
              ${(activeGroupFilter === 'all' || activeGroupFilter === 'B') && groupB ? renderGroupCard(groupB, 'B') : ''}
            </div>
          </section>
        ` : ''}

        <!-- 4. SEÇÃO ÁRVORE DE PLAYOFFS (BRACKET) -->
        ${isPlayoffsView ? `
          <section id="gp-playoffs-section">
            <div class="gp-sec-title">
              <h3>Árvore de Playoffs • Chaveamento Interativo</h3>
              <small>Passe o cursor sobre qualquer time para destacar sua campanha pela chave • Clique na partida para detalhes</small>
            </div>

            <div class="gp-bracket-container">
              <div class="gp-bracket">
                ${data.playoffs?.rounds.map((round, rIndex) => `
                  <div class="gp-bracket-col">
                    <div class="gp-col-header">
                      <h4>${escapeHTML(round.name)}</h4>
                      <span>${escapeHTML(round.format)}</span>
                    </div>

                    ${round.matches.map(match => renderMatchCard(match, round.stage === 'GF')).join('')}
                  </div>
                `).join('')}
              </div>
            </div>
          </section>
        ` : ''}
      </div>
    `;
  }

  function renderGroupCard(group, groupLetter) {
    return `
      <div class="gp-group-card">
        <div class="gp-group-head">
          <div>
            <h4 class="gp-group-name">${escapeHTML(group.name)}</h4>
            <span class="gp-group-subtitle">4 equipes • Top 1 avança à Semifinal, Top 2 e 3 às Quartas</span>
          </div>
          <span class="gp-badge gp-badge-type">Grupo ${groupLetter}</span>
        </div>

        <div class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th style="width: 30px;">#</th>
                <th>Equipe</th>
                <th class="num" title="Pontos">P</th>
                <th class="num" title="Jogos Disputados">J</th>
                <th class="num" title="Vitórias">V</th>
                <th class="num" title="Derrotas">D</th>
                <th class="num" title="Rounds Ganhos">RW</th>
                <th class="num" title="Rounds Perdidos">RL</th>
                <th class="num" title="Saldo de Rounds">RD</th>
                <th class="num" title="Histórico de Forma">Forma</th>
              </tr>
            </thead>
            <tbody>
              ${group.teams.map((t, idx) => {
                const pos = idx + 1;
                const posClass = pos === 1 ? 'gp-pos-1' : (pos === 2 || pos === 3) ? 'gp-pos-2' : '';
                const rdClass = t.roundDiff > 0 ? 'gp-rd-positive' : (t.roundDiff < 0 ? 'gp-rd-negative' : '');
                const rdStr = t.roundDiff > 0 ? `+${t.roundDiff}` : `${t.roundDiff}`;

                return `
                  <tr>
                    <td><span class="gp-pos-badge ${posClass}">${pos}</span></td>
                    <td>
                      <div class="gp-team-cell">
                        <img class="gp-team-logo" src="${escapeHTML(t.logo)}" alt="${escapeHTML(t.name)}" onerror="this.src='assets/icons/user.svg'">
                        <div class="gp-team-name-box">
                          <span class="gp-team-title">${escapeHTML(t.name)}</span>
                          <span class="gp-team-captain">Capitão: <a href="/player/${encodeURIComponent(t.captain)}" onclick="if(window.PlayerProfile){event.preventDefault();window.PlayerProfile.openModal('${escapeHTML(t.captain)}');}" class="hover:underline text-cyan-400 font-semibold cursor-pointer">${escapeHTML(t.captain)}</a></span>
                        </div>
                      </div>
                    </td>
                    <td class="num gp-points-cell">${t.points}</td>
                    <td class="num">${t.played}</td>
                    <td class="num font-bold text-emerald-400">${t.won}</td>
                    <td class="num text-red-400">${t.lost}</td>
                    <td class="num">${t.roundsWon}</td>
                    <td class="num">${t.roundsLost}</td>
                    <td class="num ${rdClass}">${rdStr}</td>
                    <td class="num">
                      <div class="gp-form-dots">
                        ${(t.form || []).map(f => `<span class="gp-form-dot ${f === 'W' ? 'gp-form-w' : 'gp-form-l'}">${f}</span>`).join('')}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="gp-zone-legend">
          <div class="gp-legend-item"><span class="gp-legend-dot gp-dot-semi"></span> Top 1: Semifinal (Seed 1)</div>
          <div class="gp-legend-item"><span class="gp-legend-dot gp-dot-qf"></span> Top 2-3: Quartas de Final</div>
          <div class="gp-legend-item"><span class="gp-legend-dot gp-dot-out"></span> Top 4: Eliminado</div>
        </div>

        <!-- LISTA EXPANSÍVEL DE PARTIDAS DO GRUPO -->
        ${group.matches && group.matches.length > 0 ? `
          <div class="gp-group-matches">
            <button type="button" class="gp-matches-toggle" onclick="this.nextElementSibling.classList.toggle('hidden')">
              <span>▶ Ver confrontos diretos (${group.matches.length} partidas)</span>
              <span>Abrir / Fechar</span>
            </button>
            <div class="gp-match-list hidden">
              ${group.matches.map(m => `
                <div class="gp-match-mini-card">
                  <div class="gp-match-meta">
                    <span>${escapeHTML(m.round)} • ${escapeHTML(mapLabels[m.map] || m.map)}</span>
                    <span class="text-emerald-400 font-bold">${escapeHTML(m.status)}</span>
                  </div>
                  <div class="gp-match-row">
                    <div class="gp-match-team">
                      <img src="${escapeHTML(m.teamA.logo)}" alt="">
                      <span>${escapeHTML(m.teamA.name)}</span>
                    </div>
                    <span class="gp-match-score">${m.teamA.score}</span>
                  </div>
                  <div class="gp-match-row">
                    <div class="gp-match-team">
                      <img src="${escapeHTML(m.teamB.logo)}" alt="">
                      <span>${escapeHTML(m.teamB.name)}</span>
                    </div>
                    <span class="gp-match-score">${m.teamB.score}</span>
                  </div>
                  <a href="${escapeHTML(m.faceitUrl)}" target="_blank" rel="noopener noreferrer" class="gp-faceit-link">
                    Match Room FACEIT ↗
                  </a>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderMatchCard(match, isFinal = false) {
    const isHovered = hoveredTeamId && (match.teamA?.id === hoveredTeamId || match.teamB?.id === hoveredTeamId);

    return `
      <div class="gp-match-card ${isFinal ? 'is-final' : ''} ${isHovered ? 'team-highlighted' : ''}" 
           data-match-id="${escapeHTML(match.id)}"
           onclick="window.GruposPlayoffs.openMatchModal('${escapeHTML(match.id)}')">
        
        <div class="gp-match-header">
          <span class="gp-match-code">${escapeHTML(match.code)} • ${escapeHTML(match.format)}</span>
          <span class="gp-match-status-badge">${escapeHTML(match.status)}</span>
        </div>

        <div class="gp-match-body">
          <!-- TIME A -->
          <div class="gp-match-team-row ${match.teamA?.isWinner ? 'winner' : ''} ${hoveredTeamId === match.teamA?.id ? 'team-active' : ''}"
               onmouseenter="window.GruposPlayoffs.setHoveredTeam('${escapeHTML(match.teamA?.id)}', event)"
               onmouseleave="window.GruposPlayoffs.clearHoveredTeam(event)">
            <div class="gp-match-team-info">
              <img class="gp-match-team-logo" src="${escapeHTML(match.teamA?.logo)}" alt="${escapeHTML(match.teamA?.name)}" onerror="this.src='assets/icons/user.svg'">
              <div class="gp-match-team-text">
                <span class="gp-match-team-title">${escapeHTML(match.teamA?.name)}</span>
                <span class="gp-match-team-seed">${escapeHTML(match.teamA?.seed || '')}</span>
              </div>
            </div>
            <span class="gp-series-score">${match.teamA?.seriesScore ?? 0}</span>
          </div>

          <!-- TIME B -->
          <div class="gp-match-team-row ${match.teamB?.isWinner ? 'winner' : ''} ${hoveredTeamId === match.teamB?.id ? 'team-active' : ''}"
               onmouseenter="window.GruposPlayoffs.setHoveredTeam('${escapeHTML(match.teamB?.id)}', event)"
               onmouseleave="window.GruposPlayoffs.clearHoveredTeam(event)">
            <div class="gp-match-team-info">
              <img class="gp-match-team-logo" src="${escapeHTML(match.teamB?.logo)}" alt="${escapeHTML(match.teamB?.name)}" onerror="this.src='assets/icons/user.svg'">
              <div class="gp-match-team-text">
                <span class="gp-match-team-title">${escapeHTML(match.teamB?.name)}</span>
                <span class="gp-match-team-seed">${escapeHTML(match.teamB?.seed || '')}</span>
              </div>
            </div>
            <span class="gp-series-score">${match.teamB?.seriesScore ?? 0}</span>
          </div>
        </div>

        <div class="gp-match-footer">
          <div class="gp-maps-pills">
            ${(match.maps || []).map(m => `
              <span class="gp-map-mini-pill ${m.ot ? 'ot' : ''}" title="${m.scoreA}-${m.scoreB}">
                ${escapeHTML(mapLabels[m.map] || m.map)}: ${m.scoreA}-${m.scoreB}
              </span>
            `).join('')}
          </div>
          <a href="${escapeHTML(match.faceitUrl)}" target="_blank" rel="noopener noreferrer" class="gp-faceit-link" onclick="event.stopPropagation()">
            FACEIT ↗
          </a>
        </div>
      </div>
    `;
  }

  // MODAL DE DETALHES DO CONFRONTO
  function showMatchModal(match) {
    let existing = document.getElementById('gp-match-modal-container');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'gp-match-modal-container';
    backdrop.className = 'gp-modal-backdrop';
    backdrop.onclick = e => {
      if (e.target === backdrop) backdrop.remove();
    };

    backdrop.innerHTML = `
      <div class="gp-modal-card">
        <button type="button" class="gp-modal-close" onclick="document.getElementById('gp-match-modal-container').remove()">&times;</button>
        
        <div class="flex items-center gap-2 mb-3">
          <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FF5500]/20 text-[#FF5500] border border-[#FF5500]/30 uppercase">
            ${escapeHTML(match.code)} • ${escapeHTML(match.format)}
          </span>
          <span class="text-xs text-gray-500">•</span>
          <span class="text-xs text-gray-400">${escapeHTML(match.date || 'Playoffs')}</span>
        </div>

        <h3 class="font-display text-2xl text-white uppercase tracking-wide mb-4">
          Detalhes da Série MD3
        </h3>

        <!-- PLACAR CENTRAL -->
        <div class="grid grid-cols-2 gap-4 bg-[#1F1F2E] p-4 rounded-xl border border-[#2D2D3D] mb-5">
          <div class="flex items-center gap-3">
            <img src="${escapeHTML(match.teamA?.logo)}" alt="" class="w-10 h-10 object-contain">
            <div>
              <strong class="text-white text-sm block">${escapeHTML(match.teamA?.name)}</strong>
              <span class="text-xs text-gray-400">${escapeHTML(match.teamA?.seed || '')}</span>
            </div>
            <span class="font-display text-3xl font-bold ml-auto ${match.teamA?.isWinner ? 'text-[#FF5500]' : 'text-white'}">
              ${match.teamA?.seriesScore ?? 0}
            </span>
          </div>

          <div class="flex items-center gap-3 pl-4 border-l border-[#2D2D3D]">
            <span class="font-display text-3xl font-bold mr-auto ${match.teamB?.isWinner ? 'text-[#FF5500]' : 'text-white'}">
              ${match.teamB?.seriesScore ?? 0}
            </span>
            <div class="text-right">
              <strong class="text-white text-sm block">${escapeHTML(match.teamB?.name)}</strong>
              <span class="text-xs text-gray-400">${escapeHTML(match.teamB?.seed || '')}</span>
            </div>
            <img src="${escapeHTML(match.teamB?.logo)}" alt="" class="w-10 h-10 object-contain">
          </div>
        </div>

        <!-- PARCIAIS DE MAPAS -->
        <div class="mb-5">
          <h4 class="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Mapas Disputados</h4>
          <div class="space-y-2">
            ${(match.maps || []).map((m, idx) => `
              <div class="flex items-center justify-between p-2.5 rounded-lg bg-[#0A0A0F] border border-[#2D2D3D] text-xs">
                <span class="font-bold text-gray-300">Mapa ${idx + 1}: ${escapeHTML(mapLabels[m.map] || m.map)}</span>
                <span class="font-display text-base font-bold text-white">
                  ${m.scoreA} : ${m.scoreB} ${m.ot ? '<span class="text-[10px] text-amber-400 font-sans ml-1">(OT)</span>' : ''}
                </span>
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${m.winner === 'A' ? 'bg-[#FF5500]/20 text-[#FF5500]' : 'bg-[#0EA5E9]/20 text-[#0EA5E9]'}">
                  Vitória ${m.winner === 'A' ? escapeHTML(match.teamA?.name) : escapeHTML(match.teamB?.name)}
                </span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- AÇÃO FACEIT -->
        <div class="flex items-center justify-between pt-3 border-t border-[#2D2D3D]">
          <span class="text-xs text-gray-400">Dados auditados pela FACEIT Match Engine</span>
          <a href="${escapeHTML(match.faceitUrl)}" target="_blank" rel="noopener noreferrer" 
             class="btn btn-primary" style="padding: 8px 16px; font-size: 12px; font-weight: 700; text-decoration: none;">
            Abrir Sala FACEIT ↗
          </a>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
  }

  // ESTADO GLOBAL DO MÓDULO E CONTROLES PÚBLICOS
  let activeContainer = null;

  function render(containerEl) {
    if (!containerEl) return;
    injectStyles();
    const editionId = historicalEditionId(currentSeasonKey);
    if (editionId) {
      if (historicalView?.edition?.id === editionId && historicalView.html) {
        containerEl.innerHTML = historicalView.html;
      } else {
        containerEl.innerHTML = renderStandingsSkeletonHTML();
      }
      return;
    }
    const data = getTournament(currentSeasonKey);
    const isCJ7Preview = data.name === 'Copa Junge 7';
    containerEl.innerHTML = isCJ7Preview ? renderCJ7PreviewHTML(data)
      : data.preview ? renderPendingTournamentHTML(data) : renderHTML(data);

    if (isCJ7Preview && !cj7PreviewRosters) {
      const requestedSeasonKey = currentSeasonKey;
      const teams = globalThis.CJ7Hub?.teams?.length ? globalThis.CJ7Hub.teams : CJ7_TEAMS_FALLBACK;
      loadCJ7PreviewRosters(teams).then(rosters => {
        if (!rosters || !containerEl.isConnected || containerEl !== activeContainer || currentSeasonKey !== requestedSeasonKey) return;
        render(containerEl);
      });
    }

    containerEl.querySelectorAll('.gp-preview-row-clickable').forEach(row => {
      row.addEventListener('click', event => {
        if (event.target.closest('a')) return;
        const href = row.dataset.teamHref;
        if (href) location.assign(href);
      });
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          const href = row.dataset.teamHref;
          if (href) location.assign(href);
        }
      });
    });
  }

  function setView(view) {
    activeView = view;
    if (activeContainer) render(activeContainer);
  }

  function setGroupFilter(filter) {
    activeGroupFilter = filter;
    if (activeContainer) render(activeContainer);
  }

  function setHoveredTeam(teamId, event) {
    if (event) event.stopPropagation();
    hoveredTeamId = teamId;
    document.querySelectorAll('.gp-match-card').forEach(card => {
      const isPresent = card.innerHTML.includes(teamId);
      card.classList.toggle('team-highlighted', isPresent);
    });
  }

  function clearHoveredTeam(event) {
    if (event) event.stopPropagation();
    hoveredTeamId = null;
    document.querySelectorAll('.gp-match-card').forEach(card => {
      card.classList.remove('team-highlighted');
    });
  }

  function openMatchModal(matchId) {
    const data = getTournament(currentSeasonKey);
    let found = null;
    if (data.playoffs?.rounds) {
      for (const round of data.playoffs.rounds) {
        found = round.matches.find(m => m.id === matchId);
        if (found) break;
      }
    }
    if (!found && data.groups) {
      for (const g of Object.values(data.groups)) {
        found = g.matches?.find(m => m.id === matchId);
        if (found) break;
      }
    }
    if (found) {
      showMatchModal(found);
    }
  }

  function renderStandingsSkeletonHTML() {
    return `
      <div class="gp-root gp-preview-root">
        <div class="hud-loading-state" style="margin-bottom: 24px;">
          <span class="hud-spinner hud-spinner--lg" aria-hidden="true"></span>
          <h3 class="hud-loading-title">Carregando classificação e confrontos</h3>
          <p class="hud-loading-desc">Atualizando chaveamentos e estatísticas da edição…</p>
        </div>
        <section class="gp-preview-panel" aria-hidden="true">
          <div style="display: flex; flex-direction: column; gap: 10px;">
            ${Array.from({length: 6}, () => `
              <div class="hud-skeleton" style="height: 52px; border-radius: 8px;"></div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  function renderInto(containerEl, seasonKey, options = {}) {
    activeContainer = containerEl;
    if (seasonKey) currentSeasonKey = seasonKey;
    const requestedSeasonKey = currentSeasonKey;
    const requestToken = ++historicalRenderToken;
    historicalView = null;
    if (options && options.loading) {
      injectStyles();
      containerEl.innerHTML = renderStandingsSkeletonHTML();
      return;
    }
    const editionId = historicalEditionId(currentSeasonKey);
    if (editionId) {
      injectStyles();
      containerEl.innerHTML = renderStandingsSkeletonHTML();
      if (typeof historicalEditionProvider !== 'function') {
        containerEl.innerHTML = `<div class="gp-root gp-preview-root"><aside class="gp-preview-note" role="status"><div><strong>Histórico indisponível</strong><span>Não foi possível carregar a fonte compartilhada desta edição.</span></div></aside></div>`;
        return;
      }
      Promise.resolve(historicalEditionProvider(requestedSeasonKey)).then(view => {
        if (requestToken !== historicalRenderToken || containerEl !== activeContainer || currentSeasonKey !== requestedSeasonKey) return;
        if (view?.edition?.id !== editionId || typeof view.html !== 'string') throw new Error('A fonte histórica não corresponde à temporada selecionada.');
        historicalView = view;
        render(containerEl);
      }).catch(error => {
        if (requestToken !== historicalRenderToken || containerEl !== activeContainer) return;
        console.error('[GruposPlayoffs] Histórico indisponível:', error);
        containerEl.innerHTML = `<div class="gp-root gp-preview-root"><aside class="gp-preview-note" role="alert"><div><strong>Não foi possível carregar ${editionId.toUpperCase()}</strong><span>Atualize a página para tentar carregar novamente a classificação e as estatísticas históricas.</span></div></aside></div>`;
      });
      return;
    }
    render(containerEl);
  }

  function setEditionDataProvider(provider) {
    historicalEditionProvider = typeof provider === 'function' ? provider : null;
  }

  return {
    renderInto,
    setEditionDataProvider,
    setView,
    setGroupFilter,
    setHoveredTeam,
    clearHoveredTeam,
    openMatchModal,
    getTournamentData: getTournament
  };
}));
