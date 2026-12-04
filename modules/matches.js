/**
 * Módulo Aba 'Partidas & Clipes' - StatsCJ / Simulador CJ
 * Conforme SPEC_DESENVOLVIMENTO.md (Seção 3.1.6) e DESIGN_SYSTEM.md:
 * - Linha do tempo dos confrontos recentes com placar, mapas, logos dos times e links para a sala FACEIT
 * - Seção de highlights com galeria de clipes Allstar.gg e modal player de vídeo
 * - Integração com match.html (/match/[id])
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define(['./services/api.js'], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../services/api.js'));
  } else {
    root.MatchesClips = factory(root.CJApi ? root.CJApi.api : (root.api || window.api));
  }
}(typeof self !== 'undefined' ? self : this, function (apiClient) {

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const mapDisplayNames = {
    de_ancient: 'Ancient',
    de_anubis: 'Anubis',
    de_dust2: 'Dust II',
    de_inferno: 'Inferno',
    de_mirage: 'Mirage',
    de_nuke: 'Nuke',
    de_overpass: 'Overpass',
    Ancient: 'Ancient',
    Anubis: 'Anubis',
    'Dust II': 'Dust II',
    Inferno: 'Inferno',
    Mirage: 'Mirage',
    Nuke: 'Nuke',
    Overpass: 'Overpass'
  };

  const teamLogoMap = {
    'team_LEON1D4S': '/assets/teams/lau-hud.png',
    'team_Jubale': '/assets/teams/barcelona-hud.png',
    'team_daftzera': '/assets/teams/cisseille-hud.png',
    'team_dhigo92': '/assets/teams/olympcaios-hud.png',
    'team_A': '/assets/teams/lau-hud.png',
    'team_B': '/assets/teams/barcelona-hud.png',
    'LEON1D4S': '/assets/teams/lau-hud.png',
    'Jubale': '/assets/teams/barcelona-hud.png',
    'daftzera': '/assets/teams/cisseille-hud.png',
    'dhigo92': '/assets/teams/olympcaios-hud.png',
    'La U': '/assets/teams/lau-hud.png',
    'Barcelona': '/assets/teams/barcelona-hud.png',
    'Cisseille': '/assets/teams/cisseille-hud.png',
    'Olympcaios': '/assets/teams/olympcaios-hud.png',
    'Jubentus': '/assets/teams/jubentus-hud.png',
    'Pynarol': '/assets/teams/pynarol-hud.png',
    'Qarabagre': '/assets/teams/qarabagre-hud.png',
    'Shakhtar': '/assets/teams/shakhtar-hud.png'
  };

  function formatMapName(mapName) {
    if (!mapName) return 'Competitivo';
    const clean = mapName.trim();
    if (mapDisplayNames[clean]) return mapDisplayNames[clean];
    const stripped = clean.replace(/^(de_|cs_)/i, '');
    return stripped.charAt(0).toUpperCase() + stripped.slice(1);
  }

  function getMapAsset(mapName) {
    if (!mapName) return '/assets/og-image.png';
    const clean = mapName.toLowerCase().trim();
    const key = clean.startsWith('de_') ? clean : `de_${clean}`;
    if (['de_ancient', 'de_anubis', 'de_cache', 'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke'].includes(key)) {
      return `/assets/maps/bgs/${key}.jpg`;
    }
    return '/assets/og-image.png';
  }

  function getTeamLogo(teamName) {
    if (!teamName) return null;
    return teamLogoMap[teamName] || null;
  }

  function formatDate(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp * 1000);
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  // Galeria de Clipes em destaque da liga
  const DEFAULT_LEAGUE_HIGHLIGHTS = [
    {
      id: "6a3e23e3cd9c784334b19df5",
      clipUrl: "https://allstar.gg/iframe?clip=6a3e23e3cd9c784334b19df5&known=false&platform=COPAJUNGE&useCase=BP",
      clipTitle: "Ancient M4A4 4K at Match Point",
      status: "Processed",
      useCase: "POTG",
      nickname: "dhigo92",
      map: "Ancient",
      killCount: 4,
      clipLength: 23,
      thumbUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/thumb.jpg",
      matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    },
    {
      id: "7b4f34f4de0d895445c20ef6",
      clipUrl: "https://allstar.gg/iframe?clip=7b4f34f4de0d895445c20ef6&known=false&platform=COPAJUNGE&useCase=BP",
      clipTitle: "1v3 Clutch Defuse Ancient",
      status: "Processed",
      useCase: "BP",
      nickname: "LEON1D4S",
      map: "Ancient",
      killCount: 3,
      clipLength: 20,
      thumbUrl: "https://media2.allstar.gg/clips/7b4f34f4de0d895445c20ef6/thumb.jpg",
      matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb"
    },
    {
      id: "8c5a45a5ef1e906556d31fa7",
      clipUrl: "https://allstar.gg/iframe?clip=8c5a45a5ef1e906556d31fa7&known=false&platform=COPAJUNGE&useCase=BP",
      clipTitle: "Deagle Ace Eco Round Mirage",
      status: "Processed",
      useCase: "BP",
      nickname: "daftzera",
      map: "Mirage",
      killCount: 5,
      clipLength: 26,
      thumbUrl: "https://media2.allstar.gg/clips/8c5a45a5ef1e906556d31fa7/thumb.jpg",
      matchId: "1-6e879dc3-182a-43ae-b1ba-38ef23f70bff"
    },
    {
      id: "9d6b56b6fa2f017667e42ab8",
      clipUrl: "https://allstar.gg/iframe?clip=9d6b56b6fa2f017667e42ab8&known=false&platform=COPAJUNGE&useCase=BP",
      clipTitle: "AWP Flick Mid Anubis",
      status: "Processed",
      useCase: "POTG",
      nickname: "umone1",
      map: "Anubis",
      killCount: 3,
      clipLength: 18,
      thumbUrl: "https://media2.allstar.gg/clips/9d6b56b6fa2f017667e42ab8/thumb.jpg",
      matchId: "1-6e879dc3-182a-43ae-b1ba-38ef23f70bff"
    }
  ];

  let currentClips = [...DEFAULT_LEAGUE_HIGHLIGHTS];
  let activeModalClip = null;

  function renderClipCard(clip) {
    const isMapHighlight = Boolean(clip.isMapHighlight || clip.useCase === 'MAP_HIGHLIGHT' || clip.type === 'map_highlight');
    const isPOTG = !isMapHighlight && String(clip.useCase || '').toUpperCase() === 'POTG';
    const thumb = clip.thumbUrl || clip.snapshotUrl || '/assets/og-image.png';
    const title = escapeHtml(clip.clipTitle || 'Highlight');
    const player = escapeHtml(clip.nickname || clip.username || 'Jogador');
    const mapName = clip.map ? formatMapName(clip.map) : '';
    const kills = isMapHighlight
      ? (clip.clipsCount ? `${clip.clipsCount} lances` : '')
      : (clip.killCount ? `${clip.killCount}K` : '');
    const duration = clip.clipLength ? `${Math.round(clip.clipLength)}s` : '';

    return `
      <div class="group relative rounded-xl overflow-hidden border border-[#2D2D3D] bg-[#13131A] hover:border-[#FF5500] hover:-translate-y-1 hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col"
           onclick="window.MatchesClips.openVideoModal('${escapeHtml(clip.id)}')">
        <div class="relative aspect-video bg-black/60 overflow-hidden">
          <img src="${thumb}" alt="${title}" loading="lazy" class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
               onerror="this.src='/assets/og-image.png'">
          <div class="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center">
            <div class="w-12 h-12 rounded-full bg-[#FF5500] flex items-center justify-center opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all shadow-lg shadow-[#FF5500]/40">
              <svg class="w-6 h-6 text-black fill-current ml-0.5" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z"/>
              </svg>
            </div>
          </div>
          ${isMapHighlight ? `
            <span class="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#FF5500] text-black shadow">
              🎬 MELHORES MOMENTOS
            </span>
          ` : isPOTG ? `
            <span class="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-[#FF5500] text-black shadow">
              ⭐ Jogada da Partida
            </span>
          ` : clip.eventType ? `
            <span class="absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-black/85 text-[#FF5500] border border-[#FF5500]/40 shadow">
              ${escapeHtml(clip.eventType)}
            </span>
          ` : ''}
          ${kills ? `
            <span class="absolute top-2 right-2 px-2 py-0.5 rounded text-[11px] font-bold bg-black/80 text-white border border-white/10">
              ${kills}
            </span>
          ` : ''}
          <div class="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] text-white/90">
            ${mapName ? `<span class="px-2 py-0.5 rounded bg-black/80 font-medium">${mapName}</span>` : '<span></span>'}
            ${duration ? `<span class="px-1.5 py-0.5 rounded bg-black/80 tabular-nums font-mono">${duration}</span>` : ''}
          </div>
        </div>
        <div class="p-3.5 flex flex-col justify-between flex-1">
          <div>
            <h4 class="font-bold text-sm text-white truncate group-hover:text-[#FF5500] transition-colors" title="${title}">${title}</h4>
            <p class="text-xs text-gray-400 truncate mt-0.5 flex items-center gap-1.5">
              <a href="/player/${encodeURIComponent(clip.nickname || clip.username || 'Jogador')}" onclick="if(window.PlayerProfile){event.preventDefault();event.stopPropagation();window.PlayerProfile.openModal('${escapeHtml(clip.nickname || clip.username || 'Jogador')}');}" class="text-[#0EA5E9] hover:underline font-semibold cursor-pointer">${player}</a>
              ${clip.matchId ? `<span>•</span> <a href="/match/${encodeURIComponent(clip.matchId)}" class="hover:underline text-gray-400" onclick="event.stopPropagation()">Ver Partida</a>` : ''}
            </p>
          </div>
        </div>
      </div>
    `;
  }

  function renderMatchCard(match) {
    const mapObj = (match.maps && match.maps.length > 0) ? match.maps[0] : null;
    const rawMapName = mapObj?.map || 'de_ancient';
    const mapName = formatMapName(rawMapName);
    const mapBg = getMapAsset(rawMapName);
    const scoreA = mapObj ? mapObj.scoreA : (match.scoreA ?? 0);
    const scoreB = mapObj ? mapObj.scoreB : (match.scoreB ?? 0);
    const isWinnerA = scoreA > scoreB;
    const isWinnerB = scoreB > scoreA;
    const logoA = getTeamLogo(match.teamA);
    const logoB = getTeamLogo(match.teamB);
    const isOvertime = (scoreA + scoreB) > 24;
    const matchId = match.matchId || 'match';

    return `
      <article class="group relative block overflow-hidden rounded-2xl border border-[#2D2D3D] bg-[#13131A] hover:border-[#0EA5E9] hover:-translate-y-0.5 hover:shadow-2xl transition-all duration-200">
        <!-- MAP BACKGROUND -->
        <div class="absolute inset-0 z-0">
          <img src="${mapBg}" alt="" class="w-full h-full object-cover opacity-25 group-hover:opacity-40 transition-opacity duration-300" loading="lazy">
          <div class="absolute inset-0 bg-gradient-to-r from-[#0A0A0F]/95 via-[#0A0A0F]/85 to-[#0A0A0F]/95"></div>
        </div>

        <div class="relative z-10 p-4 sm:p-5 flex flex-col gap-3">
          <!-- TOP META -->
          <div class="flex items-center justify-between text-xs text-gray-400 border-b border-white/10 pb-2.5">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[11px] text-gray-300">
                ${mapName}
              </span>
              ${isOvertime ? `
                <span class="px-1.5 py-0.5 rounded bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#F59E0B] text-[10px] font-bold uppercase tracking-wider">
                  OT (Prorrogação)
                </span>
              ` : ''}
            </div>
            <div class="flex items-center gap-3">
              ${match.finishedAt ? `<span class="text-xs text-gray-400 font-medium">${formatDate(match.finishedAt)}</span>` : ''}
              ${match.faceitUrl ? `
                <a href="${escapeHtml(match.faceitUrl)}" target="_blank" rel="noopener noreferrer"
                   class="inline-flex items-center gap-1 text-[#FF5500] hover:underline text-[11px] font-semibold"
                   onclick="event.stopPropagation()">
                  FACEIT
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
                  </svg>
                </a>
              ` : ''}
            </div>
          </div>

          <!-- CONFRONTO & PLACAR -->
          <div class="grid grid-cols-11 items-center gap-2 py-1">
            <!-- TIME A -->
            <div class="col-span-4 flex items-center justify-end gap-2.5 min-w-0">
              <span class="text-base sm:text-lg font-bold truncate text-right ${isWinnerA ? 'text-[#10B981]' : 'text-white'}" title="${escapeHtml(match.teamA)}">
                ${escapeHtml(match.teamA)}
              </span>
              ${logoA ? `<img src="${logoA}" alt="" class="w-7 h-7 object-contain flex-shrink-0" onerror="this.style.display='none'">` : `
                <div class="w-7 h-7 rounded-full bg-[#1F1F2E] border border-white/10 flex items-center justify-center text-xs font-bold text-gray-300 flex-shrink-0">
                  ${match.teamA.charAt(0).toUpperCase()}
                </div>
              `}
            </div>

            <!-- PLACAR CENTRAL -->
            <div class="col-span-3 flex items-center justify-center">
              <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/70 border border-white/10 text-xl sm:text-2xl font-black font-display tracking-wider tabular-nums shadow-inner">
                <span class="${isWinnerA ? 'text-[#10B981]' : 'text-white'}">${scoreA}</span>
                <span class="text-gray-500 font-sans text-sm font-normal">:</span>
                <span class="${isWinnerB ? 'text-[#10B981]' : 'text-white'}">${scoreB}</span>
              </div>
            </div>

            <!-- TIME B -->
            <div class="col-span-4 flex items-center justify-start gap-2.5 min-w-0">
              ${logoB ? `<img src="${logoB}" alt="" class="w-7 h-7 object-contain flex-shrink-0" onerror="this.style.display='none'">` : `
                <div class="w-7 h-7 rounded-full bg-[#1F1F2E] border border-white/10 flex items-center justify-center text-xs font-bold text-gray-300 flex-shrink-0">
                  ${match.teamB.charAt(0).toUpperCase()}
                </div>
              `}
              <span class="text-base sm:text-lg font-bold truncate text-left ${isWinnerB ? 'text-[#10B981]' : 'text-white'}" title="${escapeHtml(match.teamB)}">
                ${escapeHtml(match.teamB)}
              </span>
            </div>
          </div>

          <!-- FOOTER COM AÇÕES -->
          <div class="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
            <span class="text-gray-400">Sala Competitiva Copa Junge</span>
            <div class="flex items-center gap-2">
              ${match.mapHighlights?.length ? `
                <a href="${match.mapHighlights[0].videoUrl || '#'}" target="_blank" rel="noopener noreferrer" class="btn btn-hud text-xs py-1 px-2.5 inline-flex items-center gap-1.5 font-bold" style="border-color:rgba(255,85,0,0.5); color:#FF5500;" onclick="event.stopPropagation()">
                  <span>🎬 Melhores Momentos</span>
                </a>
              ` : ''}
              <a href="/match/${encodeURIComponent(matchId)}" class="btn btn-hud text-xs py-1 px-3 inline-flex items-center gap-1.5 font-bold">
                <span>Detalhes da Sala</span>
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderMatchesClipsHTML(matches = [], clips = [], preview = false) {
    currentClips = clips && clips.length > 0 ? clips : DEFAULT_LEAGUE_HIGHLIGHTS;

    const matchesListHTML = matches.length > 0
      ? matches.map(renderMatchCard).join('')
      : `
        <div class="rounded-2xl border border-[#2D2D3D] bg-[#13131A] py-16 text-center text-gray-400">
          <p class="text-lg font-bold text-white mb-1">Nenhum confronto registrado</p>
          <p class="text-xs">Os resultados desta temporada ainda não foram sincronizados.</p>
        </div>
      `;

    const clipsGalleryHTML = currentClips.map(renderClipCard).join('');

    return `
      <div class="matches-clips-root space-y-12">
        <!-- HEADER DA SEÇÃO -->
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#2D2D3D]">
          <div>
            <div class="flex items-center gap-2 mb-2">
              <span class="px-2.5 py-1 rounded bg-[#0EA5E9]/10 border border-[#0EA5E9]/30 text-[#0EA5E9] text-xs font-bold uppercase tracking-widest">
                Central de Confrontos
              </span>
              <span class="text-xs text-gray-500">•</span>
              <span class="text-xs text-gray-400">Partidas &amp; Highlights</span>
            </div>
            <h2 class="text-3xl sm:text-4xl font-black font-display uppercase tracking-wide text-white">
              ${preview ? 'Prévia de Partidas &amp; Clipes' : 'Histórico de Partidas &amp; Clipes Allstar'}
            </h2>
            <p class="text-sm text-gray-400 mt-1 max-w-2xl">
              ${preview ? 'Parte do conteúdo é amostra de demonstração ou não tem vínculo verificado com esta temporada.' : 'Linha do tempo oficial com resultados dos confrontos, placares de prorrogação e galeria com os melhores momentos da comunidade.'}
            </p>
          </div>
          <div class="flex items-center gap-2 text-xs text-gray-400">
            <span class="px-3 py-1.5 rounded-lg bg-[#1F1F2E] border border-[#2D2D3D]">
              <strong class="text-white">${matches.length}</strong> partidas
            </span>
            <span class="px-3 py-1.5 rounded-lg bg-[#1F1F2E] border border-[#2D2D3D]">
              <strong class="text-[#FF5500]">${currentClips.length}</strong> clipes
            </span>
          </div>
        </div>
        ${preview ? '<aside class="portal-feedback" role="note"><strong>Preview de UX · dados sem confirmação.</strong> As amostras não têm valor oficial nem representam necessariamente a temporada selecionada.</aside>' : ''}

        <!-- SEÇÃO 1: GALERIA DE HIGHLIGHTS ALLSTAR.GG -->
        <section aria-labelledby="highlights-heading" class="space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <span class="text-2xl">🎬</span>
              <div>
                <h3 id="highlights-heading" class="text-xl font-bold font-display uppercase tracking-wider text-white">
                  ${preview ? 'Clipes de referência' : 'Melhores Clipes &amp; POTG da Liga'}
                </h3>
                <p class="text-xs text-gray-400">Powered by Allstar.gg Clip Engine</p>
              </div>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            ${clipsGalleryHTML}
          </div>
        </section>

        <!-- SEÇÃO 2: LINHA DO TEMPO DE CONFRONTOS RECENTES -->
        <section aria-labelledby="matches-timeline-heading" class="space-y-4">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <span class="text-2xl">🎯</span>
              <div>
                <h3 id="matches-timeline-heading" class="text-xl font-bold font-display uppercase tracking-wider text-white">
                  Linha do Tempo dos Confrontos Recentes
                </h3>
                <p class="text-xs text-gray-400">${preview ? 'Resultados da amostra não são dados oficiais desta temporada.' : 'Partidas disputadas nos servidores oficiais da FACEIT'}</p>
              </div>
            </div>
          </div>
          <div class="space-y-4">
            ${matchesListHTML}
          </div>
        </section>

        <!-- MODAL DE PLAYER DE VÍDEO -->
        <div id="clip-video-modal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 transition-opacity duration-200" style="display:none;" onclick="window.MatchesClips.closeVideoModal()">
          <div class="relative w-full max-w-4xl rounded-2xl overflow-hidden border border-[#2D2D3D] bg-[#13131A] shadow-2xl" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between px-5 py-3.5 border-b border-[#2D2D3D] bg-[#1F1F2E]/60">
              <div class="min-w-0 pr-4">
                <p id="modal-clip-title" class="font-bold text-sm text-white truncate"></p>
                <p id="modal-clip-meta" class="text-xs text-gray-400 truncate mt-0.5"></p>
              </div>
              <button onclick="window.MatchesClips.closeVideoModal()" class="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors" aria-label="Fechar vídeo">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div class="aspect-video bg-black flex items-center justify-center">
              <iframe id="modal-clip-iframe" allow="clipboard-write; autoplay; fullscreen" allowfullscreen class="w-full h-full border-0"></iframe>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCJ6PreviewHTML() {
    const examples = [
      { round: 'Rodada de exemplo 1', teamA: 'Time demonstração 01', scoreA: 13, teamB: 'Time demonstração 02', scoreB: 9, map: 'Mirage' },
      { round: 'Rodada de exemplo 2', teamA: 'Time demonstração 03', scoreA: 11, teamB: 'Time demonstração 04', scoreB: 13, map: 'Ancient' },
      { round: 'Playoff de exemplo', teamA: 'Time demonstração 01', scoreA: 2, teamB: 'Time demonstração 03', scoreB: 1, map: 'MD3' }
    ];
    return `
      <div class="matches-clips-root space-y-6">
        <header class="competition-page-head competition-page-head-finished">
          <div><span class="portal-kicker">Copa Junge · edição 06</span><h1 class="font-display">Partidas &amp; Clipes CJ6</h1><p>Prévia visual para o histórico do torneio finalizado.</p></div>
          <span class="competition-state is-finished">Finalizada</span>
        </header>
        <aside class="cj6-mock-notice" role="note">
          <strong>Preview de UX · dados mockados</strong>
          <span>Placar, times e mapa abaixo são fictícios. A fonte oficial da CJ6 ainda está pendente.</span>
          <a href="/DADOS_PENDENTES.md">Ver dados pendentes</a>
        </aside>
        <section class="cj6-demo-matches" aria-labelledby="cj6-match-preview-title">
          <h2 id="cj6-match-preview-title">Resultados de demonstração</h2>
          ${examples.map(match => `
            <article class="cj6-demo-match">
              <div><span>${escapeHtml(match.round)}</span><small>Exemplo fictício</small></div>
              <p><strong>${escapeHtml(match.teamA)}</strong><b>${match.scoreA}</b></p>
              <p><strong>${escapeHtml(match.teamB)}</strong><b>${match.scoreB}</b></p>
              <small>Mapa de exemplo · ${escapeHtml(match.map)}</small>
            </article>
          `).join('')}
        </section>
        <section class="gp-preview-panel" aria-labelledby="cj6-clips-preview-title">
          <header class="portal-section-heading"><div><h2 id="cj6-clips-preview-title">Clipes da edição</h2><p>Nenhum clipe tem vínculo CJ6 verificável.</p></div></header>
          <p class="cj-hub-copy">Clipes entram aqui quando houver uma fonte oficial ligada às partidas desta edição.</p>
        </section>
      </div>
    `;
  }

  function openVideoModal(clipId) {
    const clip = currentClips.find(c => c.id === clipId);
    if (!clip) return;
    activeModalClip = clip;

    const modal = document.getElementById('clip-video-modal');
    const titleEl = document.getElementById('modal-clip-title');
    const metaEl = document.getElementById('modal-clip-meta');
    const iframeEl = document.getElementById('modal-clip-iframe');

    if (modal && titleEl && metaEl && iframeEl) {
      titleEl.textContent = clip.clipTitle || 'Highlight';
      metaEl.textContent = `${clip.nickname || clip.username || 'Jogador'}${clip.map ? ' • ' + formatMapName(clip.map) : ''}${clip.killCount ? ' • ' + clip.killCount + 'K' : ''}`;
      
      const isIndividual = !clip.isMapHighlight && clip.useCase !== 'MAP_HIGHLIGHT';
      const startSec = Math.floor(clip.startTime ?? clip.startSeconds ?? 0);
      const clipLen = clip.clipLength ? Math.ceil(clip.clipLength) : 25;
      const endSec = Math.ceil(clip.endTime ?? clip.endSeconds ?? (startSec + clipLen));

      const vid = clip.youtubeVideoId || clip.videoId;
      let url = clip.clipUrl || '';
      if (clip.driveFileId) {
        const driveTime = startSec > 0 ? `?t=${startSec}` : '';
        url = `https://drive.google.com/file/d/${clip.driveFileId}/preview${driveTime}`;
      } else if (vid) {
        let params = 'autoplay=1&rel=0&modestbranding=1';
        if (isIndividual) {
          params += `&start=${Math.max(0, startSec)}`;
          if (endSec > startSec) params += `&end=${endSec}`;
        } else if (startSec > 0) {
          params += `&start=${startSec}`;
        }
        url = `https://www.youtube-nocookie.com/embed/${vid}?${params}`;
      } else if (url && (url.includes('youtube.com') || url.includes('youtu.be'))) {
        const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
        if (ytMatch) {
          const urlTime = url.match(/[?&]t=(\d+)/);
          const s = startSec > 0 ? startSec : (urlTime ? Number(urlTime[1]) : 0);
          let params = 'autoplay=1&rel=0&modestbranding=1';
          if (isIndividual && s >= 0) {
            params += `&start=${s}`;
            if (endSec > s) params += `&end=${endSec}`;
          } else if (s > 0) {
            params += `&start=${s}`;
          }
          url = `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?${params}`;
        }
      } else if (url) {
        if (!url.includes('autoplay=true')) {
          url += (url.includes('?') ? '&' : '?') + 'autoplay=true';
        }
      } else if (clip.id && /^[a-f0-9]{24}$/i.test(clip.id)) {
        url = `https://allstar.gg/iframe?clip=${clip.id}&known=false&platform=COPAJUNGE&autoplay=true`;
      }
      iframeEl.src = url;
      modal.style.display = 'flex';
    }
  }

  function closeVideoModal() {
    const modal = document.getElementById('clip-video-modal');
    const iframeEl = document.getElementById('modal-clip-iframe');
    if (iframeEl) iframeEl.src = '';
    if (modal) modal.style.display = 'none';
    activeModalClip = null;
  }

  // Tecla Escape para fechar modal
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeVideoModal();
    });
  }

  async function renderInto(containerEl, seasonKey = 'SEASON_2') {
    if (!containerEl) return;
    if (String(seasonKey).toUpperCase() === 'COPA_JUNGE_5') {
      containerEl.innerHTML = `
        <div class="matches-clips-root space-y-6">
          <header class="competition-page-head competition-page-head-finished">
            <div><span class="portal-kicker">Copa Junge · edição 05</span><h1 class="font-display">Partidas &amp; Clipes CJ5</h1><p>Nenhum dado verificável desta edição está disponível no portal.</p></div>
            <span class="competition-state is-finished">Finalizada</span>
          </header>
          <section class="card" role="status"><h2>Dados oficiais pendentes</h2><p>Resultados e clipes não serão exibidos sem uma fonte confirmada para a CJ5.</p></section>
        </div>
      `;
      return;
    }
    if (String(seasonKey).toUpperCase() === 'COPA_JUNGE_6') {
      containerEl.innerHTML = renderCJ6PreviewHTML();
      return;
    }
    if (String(seasonKey).toUpperCase() === 'COPA_JUNGE_7' && typeof window !== 'undefined' && window.CJ7Hub?.renderMatchesInto) {
      window.CJ7Hub.renderMatchesInto(containerEl);
      return;
    }
    containerEl.innerHTML = `
      <div class="hud-loading-state" style="margin-bottom: 24px;">
        <span class="hud-spinner hud-spinner--lg" aria-hidden="true"></span>
        <h3 class="hud-loading-title">Carregando partidas e clipes</h3>
        <p class="hud-loading-desc">Buscando resultados oficiais e melhores jogadas da temporada…</p>
      </div>
      <div style="display: flex; flex-direction: column; gap: 12px;">
        ${Array.from({length: 4}, () => `
          <article class="gaming-card hud-skeleton" style="min-height: 110px; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between;" aria-hidden="true">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 8px;">
              <span class="hud-skeleton" style="width: 70px; height: 16px; border-radius: 4px;"></span>
              <span class="hud-skeleton" style="width: 90px; height: 14px; border-radius: 4px;"></span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 0;">
              <div style="display: flex; align-items: center; gap: 8px; flex: 1; justify-content: flex-end;">
                <span class="hud-skeleton" style="width: 90px; height: 18px; border-radius: 4px;"></span>
                <span class="hud-skeleton" style="width: 28px; height: 28px; border-radius: 50%;"></span>
              </div>
              <div style="margin: 0 16px;">
                <span class="hud-skeleton" style="width: 64px; height: 32px; border-radius: 8px; display: inline-block;"></span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px; flex: 1; justify-content: flex-start;">
                <span class="hud-skeleton" style="width: 28px; height: 28px; border-radius: 50%;"></span>
                <span class="hud-skeleton" style="width: 90px; height: 18px; border-radius: 4px;"></span>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    try {
      const client = apiClient || (window.CJApi ? window.CJApi.api : null);
      let matches = [];
      let clips = [];
      let preview = false;

      if (client) {
        const [matchRes, clipsRes] = await Promise.allSettled([
          client.getMatchResults(seasonKey),
          client.getClipsMatches(seasonKey)
        ]);

        if (matchRes.status === 'fulfilled' && matchRes.value?.matches) {
          matches = matchRes.value.matches;
          preview ||= matches.length > 0 && !isVerifiedSource(matchRes.value);
        }
        if (clipsRes.status === 'fulfilled' && clipsRes.value?.matches) {
          const allClips = clipsRes.value.matches.flatMap(m => m.clips || []);
          if (allClips.length > 0) {
            clips = allClips;
            preview ||= !isVerifiedSource(clipsRes.value);
          }
        }
      }

      // Se nenhum clip retornado pela API, utiliza o acervo canônico Allstar.gg
      if (!clips || clips.length === 0) {
        clips = DEFAULT_LEAGUE_HIGHLIGHTS;
        preview = true;
      }

      containerEl.innerHTML = renderMatchesClipsHTML(matches, clips, preview);
    } catch (err) {
      console.error('Erro ao renderizar Partidas & Clipes:', err);
      window.Sentry?.captureException?.(err);
      containerEl.innerHTML = `
        <div class="p-12 text-center text-gray-400">
          <p class="text-lg font-bold text-white mb-2">Erro ao carregar dados</p>
          <p class="text-xs">Não foi possível carregar a lista de confrontos. Tente sincronizar novamente.</p>
        </div>
      `;
    }
  }

  function isVerifiedSource(result) {
    return result?.source === 'network' || (result?.source === 'cache' && result.cachedSource === 'network');
  }

  return {
    renderMatchesClipsHTML,
    renderInto,
    openVideoModal,
    closeVideoModal,
    DEFAULT_LEAGUE_HIGHLIGHTS
  };
}));
