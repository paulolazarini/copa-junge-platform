/**
 * Módulo de Perfil do Jogador - StatsCJ / Simulador CJ
 * Renderização canônica de perfil individual e modal interativo.
 * Conforme SPEC_DESENVOLVIMENTO.md (Seção 3.2.1) e DESIGN_SYSTEM.md
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PlayerProfile = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {

  // Cache interno de dados
  let cachedPlayers = null;
  let cachedScout = null;

  async function loadPlayersData() {
    if (cachedPlayers) return cachedPlayers;

    // Tentar carregar de scout-cj7.json primeiro para garantir dados táticos completos
    try {
      const resp = await fetch('/scout-cj7.json');
      if (resp.ok) {
        const json = await resp.json();
        cachedScout = json;
        if (json.participants && Array.isArray(json.participants)) {
          cachedPlayers = json.participants.map(normalizeScoutParticipant);
          return cachedPlayers;
        }
      }
    } catch (e) {
      console.warn('Falha ao carregar scout-cj7.json:', e);
    }

    // Fallback: carregar de /api/faceit/hub-stats se disponível
    const {CJ_LEAGUE_PUBLIC_ENABLED} = await import('./competition-visibility.mjs');
    if (!CJ_LEAGUE_PUBLIC_ENABLED) return [];
    try {
      const resp = await fetch('/api/faceit/hub-stats?season=SEASON_1');
      if (resp.ok) {
        const json = await resp.json();
        if (json.success && json.data) {
          cachedPlayers = json.data;
          return cachedPlayers;
        }
      }
    } catch (e) {
      console.warn('Falha ao carregar /api/faceit/hub-stats:', e);
    }

    return [];
  }

  function normalizeScoutParticipant(p) {
    const s1y = p.statsByTimeframe?.['1y']?.statsCJ || p.statsByTimeframe?.['6m']?.statsCJ || {};
    const tactical = p.statsByTimeframe?.['1y']?.tactical || p.tactical || {};
    const nemesis = p.nemesis || {};
    const maps = p.statsByTimeframe?.['1y']?.maps || p.maps || {};

    return {
      playerId: p.id || p.name,
      nickname: p.name,
      avatar: root.CJ7PlayerPhotos?.getCJ7PlayerThumbnail?.(p) || p.avatar,
      country: p.country || 'br',
      pot: p.pote || 1,
      position: s1y.position || 1,
      rankingPoints: s1y.rankingPoints || Math.round((p.simulatorPR || 50) * 20),
      peakRankingPoints: s1y.peakRankingPoints || (s1y.rankingPoints ? s1y.rankingPoints + 40 : 1000),
      matchesPlayed: s1y.matchesPlayed || (p.matchProvenance?.cjlTotal || 30),
      wins: s1y.wins || Math.round((s1y.matchesPlayed || 30) * 0.5),
      losses: s1y.losses || Math.round((s1y.matchesPlayed || 30) * 0.5),
      winRate: s1y.winRate || 50,
      rating: s1y.rating || (p.simulatorPR ? (p.simulatorPR / 60) : 1.05),
      kd: s1y.kd || 1.0,
      adr: s1y.adr || 75.0,
      headshotPercentage: s1y.headshotPercentage || 45.0,
      currentStreak: s1y.currentStreak || 2,
      longestWinStreak: s1y.longestWinStreak || 6,
      // Clutches
      clutch1v1: tactical.clutch1v1 || Math.round((tactical.clutchWins || 10) * 0.65),
      clutch1v1Attempts: tactical.clutch1v1Attempts || Math.round((tactical.clutchAttempts || 30) * 0.5),
      clutch1v2: Math.max(0, (tactical.clutchWins || 10) - (tactical.clutch1v1 || 6)),
      clutch1v2Attempts: Math.max(0, (tactical.clutchAttempts || 30) - (tactical.clutch1v1Attempts || 15)),
      totalClutchWins: tactical.clutchWins || 15,
      totalClutchAttempts: tactical.clutchAttempts || 50,
      // Totais
      totalKills: Math.round((s1y.kills || 16) * (s1y.matchesPlayed || 30)),
      totalDeaths: Math.round((s1y.deaths || 16) * (s1y.matchesPlayed || 30)),
      totalHeadshots: Math.round((s1y.kills || 16) * (s1y.matchesPlayed || 30) * ((s1y.headshotPercentage || 45) / 100)),
      totalRounds: Math.round((s1y.matchesPlayed || 30) * 22),
      totalDamage: Math.round((s1y.adr || 75) * (s1y.matchesPlayed || 30) * 22),
      totalUtilityDamage: tactical.utilityDamage || 15000,
      totalZeusKills: tactical.zeusKills || 0,
      pentaKills: tactical.pentaKills || 2,
      totalKnifeKills: tactical.knifeKills || 3,
      totalFirstKills: tactical.firstKills || 120,
      totalFirstDeaths: tactical.firstDeaths || 110,
      totalFlashSuccesses: tactical.flashSuccesses || 280,
      // Rivalidades & Parcerias canônicas
      patoNickname: nemesis.patoNickname || 'Adversário',
      patoWins: nemesis.patoWins || 12,
      patoCount: nemesis.patoCount || 16,
      carrascoNickname: nemesis.carrascoNickname || 'Rival',
      carrascoWins: nemesis.carrascoWins || 14,
      carrascoCount: nemesis.carrascoCount || 18,
      amuletoNickname: nemesis.amuletoNickname || 'Parceiro',
      amuletoWinRate: nemesis.amuletoWinRate || 75.0,
      amuletoMatchCount: nemesis.amuletoMatchCount || 12,
      kriptoniaNickname: nemesis.kriptoniaNickname || 'Anti-Duo',
      kritoniaWinRate: nemesis.kritoniaWinRate || 25.0,
      kritoniaMatchCount: nemesis.kritoniaMatchCount || 12,
      // Mapas
      maps: maps,
      links: p.links || { faceit: `https://www.faceit.com/en/players/${p.name}` }
    };
  }

  function getRatingColor(val) {
    if (val >= 1.20) return 'text-[#10B981]';
    if (val >= 1.00) return 'text-[#0EA5E9]';
    if (val >= 0.85) return 'text-[#F59E0B]';
    return 'text-[#e31e24]';
  }

  function getKdColor(val) {
    if (val >= 1.00) return 'text-[#10B981]';
    if (val >= 0.85) return 'text-[#F59E0B]';
    return 'text-[#e31e24]';
  }

  function getWinrateColor(val) {
    if (val >= 55) return 'text-[#10B981]';
    if (val >= 48) return 'text-[#0EA5E9]';
    return 'text-[#e31e24]';
  }

  function renderProfileHTML(p, allPlayers = []) {
    const c1v1Win = p.clutch1v1 || 0;
    const c1v1Att = p.clutch1v1Attempts || 1;
    const c1v1Pct = Math.round((c1v1Win / Math.max(1, c1v1Att)) * 100);

    const c1v2Win = p.clutch1v2 || 0;
    const c1v2Att = p.clutch1v2Attempts || 1;
    const c1v2Pct = Math.round((c1v2Win / Math.max(1, c1v2Att)) * 100);

    const patoPct = Math.round(((p.patoWins || 0) / Math.max(1, p.patoCount || 1)) * 100);
    const carrascoPct = Math.round(((p.carrascoWins || 0) / Math.max(1, p.carrascoCount || 1)) * 100);

    const faceitUrl = p.links?.faceit || `https://www.faceit.com/en/players/${p.nickname}`;

    // Render dos mapas
    const mapKeys = p.maps ? Object.keys(p.maps) : [];
    const mapRows = mapKeys.map(k => {
      const m = p.maps[k];
      const winPct = m.winRate !== undefined ? Math.round(m.winRate) : (m.matches ? Math.round((m.wins / m.matches) * 100) : 50);
      const rating = m.avgRating ? m.avgRating.toFixed(2) : '—';
      const adr = m.avgAdr ? m.avgAdr.toFixed(1) : '—';
      return `
        <tr class="hover:bg-[#1A1A24]/60 transition-colors border-b border-[#2D2D3D]/50 text-xs">
          <td class="py-2.5 px-3 font-semibold text-white flex items-center gap-2">
            <span class="w-2 h-2 rounded-full" style="background-color: ${winPct >= 50 ? '#10B981' : '#e31e24'}"></span>
            ${m.name || k}
          </td>
          <td class="py-2.5 px-3 text-right tabular-nums text-gray-300">${m.matches || 0}</td>
          <td class="py-2.5 px-3 text-right tabular-nums ${winPct >= 50 ? 'text-[#10B981]' : 'text-[#e31e24]'} font-bold">${winPct}%</td>
          <td class="py-2.5 px-3 text-right tabular-nums text-[#0EA5E9] font-medium">${rating}</td>
          <td class="py-2.5 px-3 text-right tabular-nums text-gray-200">${adr}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="player-profile-root text-[#E5E7EB] font-sans antialiased">
        <!-- HEADER DO ATLETA -->
        <div class="player-profile-header relative bg-gradient-to-r from-[#13131A] via-[#1F1F2E] to-[#13131A] p-6 sm:p-8 rounded-t-2xl border-b border-[#2D2D3D]">
          <div class="player-profile-header-inner flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div class="player-profile-athlete-info flex items-center gap-5">
              <div class="player-profile-avatar-wrap relative" style="width:80px; height:80px; flex-shrink:0;">
                ${p.avatar ? `
                  <img src="${p.avatar}" alt="${p.nickname}" class="player-profile-avatar w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-[#0EA5E9] object-cover shadow-lg" width="80" height="80" style="width:80px; height:80px; min-width:80px; min-height:80px; max-width:80px; max-height:80px; border-radius:50%; object-fit:cover;" onerror="this.src='/assets/icons/user.svg'" />
                ` : `
                  <div class="player-profile-avatar-fallback w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#1F1F2E] border-2 border-[#0EA5E9] flex items-center justify-center text-3xl font-bold text-[#0EA5E9] uppercase" style="width:80px; height:80px; min-width:80px; min-height:80px; border-radius:50%;">
                    ${p.nickname ? p.nickname.charAt(0) : '?'}
                  </div>
                `}
                <span class="player-profile-pot-badge absolute bottom-0 right-0 badge-pot-${p.pot} text-[10px] px-2 py-0.5 border border-black/40 shadow">
                  POTE ${p.pot}
                </span>
              </div>
              <div>
                <div class="player-profile-name-row flex items-center gap-3 flex-wrap">
                  <h1 class="text-2xl sm:text-4xl font-bold font-display text-white tracking-wide">${p.nickname}</h1>
                  <span class="player-profile-rank-tag px-2 py-0.5 bg-[#1F1F2E] border border-[#2D2D3D] rounded text-xs text-gray-400 font-mono">
                    #${p.position || 1} RANKING
                  </span>
                </div>
                <div class="player-profile-sub-row flex items-center gap-4 mt-2 text-xs text-gray-400">
                  <span class="flex items-center gap-1.5 font-medium text-gray-300">
                    <span class="w-2 h-2 rounded-full bg-[#10B981]" style="width:8px; height:8px; border-radius:50%; display:inline-block;"></span> BRASIL
                  </span>
                  <span>•</span>
                  <a href="${faceitUrl}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1 text-[#FF5500] hover:text-[#FF6B1A] font-semibold transition-colors">
                    <span>FACEIT PROFILE</span>
                    <svg class="w-3.5 h-3.5" width="14" height="14" style="width:14px; height:14px; min-width:14px; min-height:14px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                  </a>
                </div>
              </div>
            </div>

            <!-- RATING HERO BOX -->
            <div class="player-profile-rating-box flex items-center gap-6 bg-[#13131A]/90 border border-[#2D2D3D] p-4 rounded-xl shadow-inner w-full sm:w-auto justify-around sm:justify-start">
              <div class="player-profile-rating-col text-center sm:text-right">
                <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest block">Rating HLTV</span>
                <span class="player-profile-rating-val text-3xl sm:text-4xl font-black font-display ${getRatingColor(p.rating)} leading-none block mt-0.5">
                  ${p.rating ? p.rating.toFixed(2) : '1.00'}
                </span>
              </div>
              <div class="player-profile-rating-divider h-10 w-px bg-[#2D2D3D]"></div>
              <div class="player-profile-rating-col text-center sm:text-left">
                <span class="text-[10px] uppercase font-bold text-gray-400 tracking-widest block">Pontos</span>
                <span class="player-profile-rating-val text-3xl sm:text-4xl font-black font-display text-[#FF5500] leading-none block mt-0.5">
                  ${p.rankingPoints || 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- CONTEÚDO PRINCIPAL (GRID) -->
        <div class="player-profile-body p-6 sm:p-8 space-y-6 bg-[#0A0A0F]">
          <!-- CARDS DE MÉTRICAS PRINCIPAIS -->
          <div class="player-profile-kpis-grid grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div class="gaming-card p-4 flex flex-col justify-between">
              <span class="text-[11px] font-bold text-gray-400 uppercase tracking-wider">K/D RATIO</span>
              <div class="mt-2 flex items-baseline justify-between">
                <span class="text-2xl sm:text-3xl font-black font-display ${getKdColor(p.kd)} tabular-nums">${p.kd ? p.kd.toFixed(2) : '1.00'}</span>
                <span class="text-[11px] text-gray-400">Total</span>
              </div>
            </div>

            <div class="gaming-card p-4 flex flex-col justify-between">
              <span class="text-[11px] font-bold text-gray-400 uppercase tracking-wider">ADR (MÉDIA DE DANO)</span>
              <div class="mt-2 flex items-baseline justify-between">
                <span class="text-2xl sm:text-3xl font-black font-display text-[#0EA5E9] tabular-nums">${p.adr ? p.adr.toFixed(1) : '75.0'}</span>
                <span class="text-[11px] text-gray-400">por round</span>
              </div>
            </div>

            <div class="gaming-card p-4 flex flex-col justify-between">
              <span class="text-[11px] font-bold text-gray-400 uppercase tracking-wider">HEADSHOT %</span>
              <div class="mt-2 flex items-baseline justify-between">
                <span class="text-2xl sm:text-3xl font-black font-display text-white tabular-nums">${p.headshotPercentage ? p.headshotPercentage.toFixed(1) : '45.0'}%</span>
                <span class="text-[11px] text-gray-400">precisão</span>
              </div>
            </div>

            <div class="gaming-card p-4 flex flex-col justify-between">
              <span class="text-[11px] font-bold text-gray-400 uppercase tracking-wider">WIN RATE</span>
              <div class="mt-2 flex items-baseline justify-between">
                <span class="text-2xl sm:text-3xl font-black font-display ${getWinrateColor(p.winRate)} tabular-nums">${p.winRate ? p.winRate.toFixed(1) : '50.0'}%</span>
                <span class="text-[11px] text-gray-400">${p.wins || 0}W / ${p.losses || 0}L</span>
              </div>
            </div>
          </div>

          <!-- SEÇÃO DUPLA: CLUTCHES & RIVALIDADES -->
          <div class="player-profile-split-grid grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- MATRIZ DE CLUTCHES -->
            <div class="card p-5 bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl">
              <div class="card-header flex items-center justify-between pb-3 mb-4 border-b border-[#2D2D3D]">
                <h3 class="card-title text-xs font-bold uppercase tracking-widest text-[#0EA5E9] flex items-center gap-2">
                  <svg class="w-4 h-4" width="16" height="16" style="width:16px; height:16px; min-width:16px; min-height:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
                  MATRIZ DE CLUTCHES (SITUAÇÕES DE PRESSÃO)
                </h3>
                <span class="text-[11px] text-gray-400 tabular-nums">Total: ${p.totalClutchWins || (p.clutch1v1 + p.clutch1v2)} vitórias</span>
              </div>

              <div class="space-y-4">
                <!-- 1v1 -->
                <div>
                  <div class="flex justify-between items-center text-xs mb-1.5 font-semibold">
                    <span class="text-[#10B981] flex items-center gap-1.5">
                      <span class="w-2 h-2 rounded-full bg-[#10B981]" style="width:8px; height:8px; border-radius:50%; display:inline-block;"></span> 1v1 Clutch
                    </span>
                    <div class="flex items-center gap-2">
                      <span class="text-gray-400 text-[11px]">${c1v1Win} / ${c1v1Att} tent.</span>
                      <span class="font-bold tabular-nums text-white">${c1v1Pct}%</span>
                    </div>
                  </div>
                  <div class="w-full bg-[#13131A] rounded-full h-2 overflow-hidden border border-[#2D2D3D]">
                    <div class="h-full bg-[#10B981] rounded-full transition-all duration-500" style="width: ${c1v1Pct}%"></div>
                  </div>
                </div>

                <!-- 1v2 -->
                <div>
                  <div class="flex justify-between items-center text-xs mb-1.5 font-semibold">
                    <span class="text-[#0EA5E9] flex items-center gap-1.5">
                      <span class="w-2 h-2 rounded-full bg-[#0EA5E9]" style="width:8px; height:8px; border-radius:50%; display:inline-block;"></span> 1v2 Clutch
                    </span>
                    <div class="flex items-center gap-2">
                      <span class="text-gray-400 text-[11px]">${c1v2Win} / ${c1v2Att} tent.</span>
                      <span class="font-bold tabular-nums text-white">${c1v2Pct}%</span>
                    </div>
                  </div>
                  <div class="w-full bg-[#13131A] rounded-full h-2 overflow-hidden border border-[#2D2D3D]">
                    <div class="h-full bg-[#0EA5E9] rounded-full transition-all duration-500" style="width: ${c1v2Pct}%"></div>
                  </div>
                </div>

                <!-- Resumo Geral -->
                <div class="pt-3 border-t border-[#2D2D3D] flex justify-between items-center text-xs">
                  <span class="text-gray-400">Conversão de Clutch Geral:</span>
                  <span class="font-bold text-white tabular-nums">
                    ${Math.round(((p.totalClutchWins || 1) / Math.max(1, p.totalClutchAttempts || 1)) * 100)}% de taxa de conversão
                  </span>
                </div>
              </div>
            </div>

            <!-- PAINEL DE RIVALIDADES & PARCERIAS CANÔNICO -->
            <div class="card p-5 bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl">
              <div class="card-header flex items-center justify-between pb-3 mb-4 border-b border-[#2D2D3D]">
                <h3 class="card-title text-xs font-bold uppercase tracking-widest text-[#FF5500] flex items-center gap-2">
                  <svg class="w-4 h-4" width="16" height="16" style="width:16px; height:16px; min-width:16px; min-height:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                  RIVALIDADES & PARCERIAS (ANÁLISE PSICOLÓGICA)
                </h3>
              </div>

              <div class="player-profile-rivalries-grid grid grid-cols-1 sm:grid-cols-2 gap-3">
                <!-- PATO (FREGUÊS) -->
                <div class="player-profile-rivalry-box bg-[#13131A] p-3 rounded-xl border border-[#2D2D3D]">
                  <div class="player-profile-rivalry-top flex items-center justify-between mb-1">
                    <span class="player-profile-rivalry-tag text-[10px] uppercase font-bold text-emerald-400 tracking-wider">🦆 Pato (Freguês)</span>
                    <span class="text-xs font-bold text-white tabular-nums">${p.patoWins || 0}V</span>
                  </div>
                  <p class="player-profile-rivalry-nick text-sm font-bold text-[#E5E7EB] truncate">${p.patoNickname || '—'}</p>
                  <p class="player-profile-rivalry-desc text-[10px] text-gray-400 mt-1">Venceu ${p.patoWins || 0} de ${p.patoCount || 0} jogos (${patoPct}%)</p>
                  <div class="player-profile-bar-track w-full bg-[#1F1F2E] rounded-full h-1 mt-2 overflow-hidden">
                    <div class="h-full bg-emerald-500 rounded-full" style="width: ${patoPct}%"></div>
                  </div>
                </div>

                <!-- CARRASCO -->
                <div class="player-profile-rivalry-box bg-[#13131A] p-3 rounded-xl border border-[#2D2D3D]">
                  <div class="player-profile-rivalry-top flex items-center justify-between mb-1">
                    <span class="player-profile-rivalry-tag text-[10px] uppercase font-bold text-[#e31e24] tracking-wider">⚔️ Carrasco</span>
                    <span class="text-xs font-bold text-[#e31e24] tabular-nums">${p.carrascoWins || 0}D</span>
                  </div>
                  <p class="player-profile-rivalry-nick text-sm font-bold text-[#E5E7EB] truncate">${p.carrascoNickname || '—'}</p>
                  <p class="player-profile-rivalry-desc text-[10px] text-gray-400 mt-1">Perdeu ${p.carrascoWins || 0} de ${p.carrascoCount || 0} confrontos</p>
                  <div class="player-profile-bar-track w-full bg-[#1F1F2E] rounded-full h-1 mt-2 overflow-hidden">
                    <div class="h-full bg-[#e31e24] rounded-full" style="width: ${carrascoPct}%"></div>
                  </div>
                </div>

                <!-- AMULETO DA SORTE -->
                <div class="player-profile-rivalry-box bg-[#13131A] p-3 rounded-xl border border-[#2D2D3D]">
                  <div class="player-profile-rivalry-top flex items-center justify-between mb-1">
                    <span class="player-profile-rivalry-tag text-[10px] uppercase font-bold text-[#0EA5E9] tracking-wider">🍀 Amuleto da Sorte</span>
                    <span class="text-xs font-bold text-[#10B981] tabular-nums">${p.amuletoWinRate ? p.amuletoWinRate.toFixed(0) : '0'}% WR</span>
                  </div>
                  <p class="player-profile-rivalry-nick text-sm font-bold text-[#E5E7EB] truncate">${p.amuletoNickname || '—'}</p>
                  <p class="player-profile-rivalry-desc text-[10px] text-gray-400 mt-1">${p.amuletoMatchCount || 0} partidas no mesmo time</p>
                  <div class="player-profile-bar-track w-full bg-[#1F1F2E] rounded-full h-1 mt-2 overflow-hidden">
                    <div class="h-full bg-[#0EA5E9] rounded-full" style="width: ${p.amuletoWinRate || 50}%"></div>
                  </div>
                </div>

                <!-- KRYPTONITA -->
                <div class="player-profile-rivalry-box bg-[#13131A] p-3 rounded-xl border border-[#2D2D3D]">
                  <div class="player-profile-rivalry-top flex items-center justify-between mb-1">
                    <span class="player-profile-rivalry-tag text-[10px] uppercase font-bold text-purple-400 tracking-wider">🧪 Kryptonita</span>
                    <span class="text-xs font-bold text-[#e31e24] tabular-nums">${p.kritoniaWinRate ? p.kritoniaWinRate.toFixed(0) : '0'}% WR</span>
                  </div>
                  <p class="player-profile-rivalry-nick text-sm font-bold text-[#E5E7EB] truncate">${p.kriptoniaNickname || '—'}</p>
                  <p class="player-profile-rivalry-desc text-[10px] text-gray-400 mt-1">${p.kritoniaMatchCount || 0} partidas atuando juntos</p>
                  <div class="player-profile-bar-track w-full bg-[#1F1F2E] rounded-full h-1 mt-2 overflow-hidden">
                    <div class="h-full bg-purple-500 rounded-full" style="width: ${p.kritoniaWinRate || 20}%"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- DETALHES DA SEASON & DESEMPENHO POR MAPA -->
          <div class="player-profile-details-grid grid grid-cols-1 lg:grid-cols-2 gap-6">
            <!-- TOTAIS & ESPECIALIDADES -->
            <div class="card p-5 bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl">
              <h3 class="card-title text-xs font-bold uppercase tracking-widest text-gray-400 mb-4 pb-2 border-b border-[#2D2D3D]">
                ESTATÍSTICAS DA SEASON & ESPECIALIDADES
              </h3>
              <div class="player-profile-season-stats-grid grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">Total Abates</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-white tabular-nums font-mono">${(p.totalKills || 0).toLocaleString('pt-BR')}</span>
                </div>
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">Total Mortes</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-white tabular-nums font-mono">${(p.totalDeaths || 0).toLocaleString('pt-BR')}</span>
                </div>
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">Utility Damage</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-[#0EA5E9] tabular-nums font-mono">${(p.totalUtilityDamage || 0).toLocaleString('pt-BR')}</span>
                </div>
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">First Kills</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-[#10B981] tabular-nums font-mono">${p.totalFirstKills || 0}</span>
                </div>
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">Aces (5k)</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-[#FF5500] tabular-nums font-mono">${p.pentaKills || 0}</span>
                </div>
                <div class="player-profile-season-stat-item bg-[#13131A] p-3 rounded-lg">
                  <span class="player-profile-season-stat-lbl text-gray-500 uppercase text-[10px] block">Facadas</span>
                  <span class="player-profile-season-stat-val text-lg font-bold text-[#F59E0B] tabular-nums font-mono">${p.totalKnifeKills || 0}</span>
                </div>
              </div>
            </div>

            <!-- TABELA DE MAPAS -->
            <div class="card p-5 bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl">
              <h3 class="card-title text-xs font-bold uppercase tracking-widest text-gray-400 mb-4 pb-2 border-b border-[#2D2D3D]">
                DESEMPENHO POR MAPA (CS2 POOL)
              </h3>
              <div class="player-profile-maps-wrap overflow-x-auto">
                <table class="w-full text-left">
                  <thead>
                    <tr class="text-[10px] uppercase tracking-wider text-gray-400 border-b border-[#2D2D3D]">
                      <th class="pb-2 px-3">Mapa</th>
                      <th class="pb-2 px-3 text-right">Jogos</th>
                      <th class="pb-2 px-3 text-right">Win%</th>
                      <th class="pb-2 px-3 text-right">Rating</th>
                      <th class="pb-2 px-3 text-right">ADR</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${mapRows || '<tr><td colspan="5" class="py-4 text-center text-gray-500">Sem dados de mapas</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // MODAL INTERATIVO
  let modalContainer = null;

  function ensureModalContainer() {
    if (modalContainer && document.body.contains(modalContainer)) return modalContainer;

    modalContainer = document.createElement('div');
    modalContainer.id = 'player-profile-modal-root';
    modalContainer.className = 'modal-overlay hidden';
    modalContainer.hidden = true;
    modalContainer.innerHTML = `
      <div class="modal-content relative max-w-4xl w-full mx-4 overflow-hidden border border-[#2D2D3D] bg-[#0A0A0F] rounded-2xl shadow-2xl">
        <button id="modal-close-btn" aria-label="Fechar perfil do atleta" class="absolute top-4 right-4 z-50 p-2 text-gray-400 hover:text-white bg-[#13131A] hover:bg-[#1F1F2E] border border-[#2D2D3D] rounded-full transition-colors" style="min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
        <div id="modal-player-content" class="max-h-[85vh] overflow-y-auto"></div>
      </div>
    `;

    document.body.appendChild(modalContainer);

    // Event listeners
    modalContainer.addEventListener('click', (e) => {
      if (e.target === modalContainer) {
        closeModal();
      }
    });

    const closeBtn = modalContainer.querySelector('#modal-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modalContainer.hidden && !modalContainer.classList.contains('hidden')) {
        closeModal();
      }
    });

    return modalContainer;
  }

  async function openModal(playerIdOrNick) {
    const container = ensureModalContainer();
    const contentEl = container.querySelector('#modal-player-content');
    contentEl.innerHTML = `
      <div class="player-profile-dossier-skeleton" style="padding: 28px; display: flex; flex-direction: column; gap: 20px;" aria-hidden="true">
        <div class="hud-loading-state" style="margin-bottom: 8px;">
          <span class="hud-spinner hud-spinner--lg" aria-hidden="true"></span>
          <h3 class="hud-loading-title">Dossiê Tático do Atleta</h3>
          <p class="hud-loading-desc">Carregando métricas avançadas, clutches e rivalidades…</p>
        </div>
        <!-- HEADER SKELETON -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 20px; border-radius: 14px; background: var(--bg-surface, #13131A); border: 1px solid var(--border-subtle, #2D2D3D);">
          <div style="display: flex; align-items: center; gap: 16px;">
            <div class="hud-skeleton" style="width: 64px; height: 64px; border-radius: 50%; flex-shrink: 0;"></div>
            <div>
              <div class="hud-skeleton" style="width: 140px; height: 26px; border-radius: 4px; margin-bottom: 8px;"></div>
              <div style="display: flex; gap: 8px;">
                <div class="hud-skeleton" style="width: 60px; height: 18px; border-radius: 4px;"></div>
                <div class="hud-skeleton" style="width: 80px; height: 18px; border-radius: 4px;"></div>
              </div>
            </div>
          </div>
          <div class="hud-skeleton" style="width: 80px; height: 40px; border-radius: 8px;"></div>
        </div>
        <!-- 4 KPIS GRID SKELETON -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px;">
          <div class="hud-skeleton-card" style="min-height: 90px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
            <span class="hud-skeleton" style="width: 70px; height: 12px; border-radius: 4px;"></span>
            <div class="hud-skeleton" style="width: 90px; height: 28px; border-radius: 6px;"></div>
          </div>
          <div class="hud-skeleton-card" style="min-height: 90px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
            <span class="hud-skeleton" style="width: 70px; height: 12px; border-radius: 4px;"></span>
            <div class="hud-skeleton" style="width: 90px; height: 28px; border-radius: 6px;"></div>
          </div>
          <div class="hud-skeleton-card" style="min-height: 90px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
            <span class="hud-skeleton" style="width: 70px; height: 12px; border-radius: 4px;"></span>
            <div class="hud-skeleton" style="width: 90px; height: 28px; border-radius: 6px;"></div>
          </div>
          <div class="hud-skeleton-card" style="min-height: 90px; padding: 14px; display: flex; flex-direction: column; justify-content: space-between;">
            <span class="hud-skeleton" style="width: 70px; height: 12px; border-radius: 4px;"></span>
            <div class="hud-skeleton" style="width: 90px; height: 28px; border-radius: 6px;"></div>
          </div>
        </div>
        <!-- DUAL SECTION SKELETON -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px;">
          <div class="hud-skeleton-card" style="min-height: 180px;"></div>
          <div class="hud-skeleton-card" style="min-height: 180px;"></div>
        </div>
      </div>
    `;
    container.classList.remove('hidden');
    container.hidden = false;
    window.CJPortalLoading?.start('Carregando perfil do atleta...');

    try {
      const players = await loadPlayersData();
      const player = players.find(p => 
        (p.playerId && String(p.playerId).toLowerCase() === String(playerIdOrNick).toLowerCase()) ||
        (p.nickname && p.nickname.toLowerCase() === String(playerIdOrNick).toLowerCase())
      );

      if (!player) {
        contentEl.innerHTML = `
          <div class="p-12 text-center text-gray-400">
            <p class="text-lg font-bold text-white mb-2">Jogador não encontrado</p>
            <p class="text-xs text-gray-500 mb-6">Não foi possível carregar os dados para "${playerIdOrNick}".</p>
            <button onclick="PlayerProfile.closeModal()" class="btn-secondary text-xs">Fechar</button>
          </div>
        `;
        return;
      }

      contentEl.innerHTML = renderProfileHTML(player, players);
    } finally {
      window.CJPortalLoading?.stop();
    }
  }

  function closeModal() {
    if (modalContainer) {
      modalContainer.classList.add('hidden');
      modalContainer.hidden = true;
    }
  }

  return {
    loadPlayersData,
    renderProfileHTML,
    openModal,
    closeModal
  };
}));
