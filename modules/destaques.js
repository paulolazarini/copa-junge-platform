/**
 * Módulo Aba Destaques (Season Awards) - StatsCJ / Simulador CJ
 * Grid gamificado de cartões de premiações e recordistas da temporada.
 * Conforme SPEC_DESENVOLVIMENTO.md (Seção 3.1.3) e DESIGN_SYSTEM.md
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Destaques = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function calculateAwards(players) {
    if (!players || players.length === 0) return [];

    const normalized = players.map(p => {
      if (p.statsByTimeframe) {
        const s = p.statsByTimeframe['1y']?.statsCJ || p.statsByTimeframe['6m']?.statsCJ || {};
        const tac = p.statsByTimeframe['1y']?.tactical || p.tactical || {};
        return {
          ...p,
          nickname: p.name || p.nickname,
          adr: s.adr || p.adr || 0,
          kd: s.kd || p.kd || 0,
          headshotPercentage: s.headshotPercentage || p.headshotPercentage || 0,
          matchesPlayed: s.matchesPlayed || p.matchesPlayed || 0,
          wins: s.wins || p.wins || 0,
          losses: s.losses || p.losses || 0,
          totalKills: s.kills ? Math.round(s.kills * (s.matchesPlayed || 1)) : (p.totalKills || 0),
          totalDamage: s.adr ? Math.round(s.adr * (s.matchesPlayed || 1) * 22) : (p.totalDamage || 0),
          totalHeadshots: s.kills ? Math.round(s.kills * (s.matchesPlayed || 1) * ((s.headshotPercentage || 40) / 100)) : (p.totalHeadshots || 0),
          clutch1v1: tac.clutch1v1 || 0,
          clutch1v2: tac.clutch1v2 || 0,
          totalClutchWins: tac.clutchWins || 0,
          totalKnifeKills: tac.knifeKills || 0,
          pentaKills: tac.pentaKills || 0,
          totalUtilityDamage: tac.utilityDamage || 0,
          totalFlashSuccesses: tac.flashSuccesses || 0
        };
      }
      return p;
    });

    const active = normalized.filter(p => (p.matchesPlayed || 0) >= 3);
    const pool = active.length > 0 ? active : normalized;

    // 1. Artilheiro (Mais Kills totais & Maior K/D)
    const artilheiro = pool.reduce((best, p) => {
      const kills = p.totalKills || ((p.kills || 15) * (p.matchesPlayed || 1));
      const bestKills = best.totalKills || ((best.kills || 15) * (best.matchesPlayed || 1));
      return kills > bestKills ? p : best;
    }, pool[0]);

    // 2. Mestre do Dano (Maior ADR)
    const mestreDano = pool.reduce((best, p) => (p.adr || 0) > (best.adr || 0) ? p : best, pool[0]);

    // 3. Headshot King (Maior HS%)
    const hsKing = pool.reduce((best, p) => (p.headshotPercentage || 0) > (best.headshotPercentage || 0) ? p : best, pool[0]);

    // 4. Clutch Master (Mais conversões 1v1 + 1v2)
    const clutchMaster = pool.reduce((best, p) => {
      const cWins = (p.clutch1v1 || 0) + (p.clutch1v2 || 0) + (p.totalClutchWins || 0);
      const bestWins = (best.clutch1v1 || 0) + (best.clutch1v2 || 0) + (best.totalClutchWins || 0);
      return cWins > bestWins ? p : best;
    }, pool[0]);

    // 5. Faca de Ouro (Mais abates de faca)
    const facaOuro = pool.reduce((best, p) => (p.totalKnifeKills || 0) > (best.totalKnifeKills || 0) ? p : best, pool[0]);

    // 6. Ace Master (Mais 5k / rounds solo eliminando time adversário)
    const aceMaster = pool.reduce((best, p) => (p.pentaKills || 0) > (best.pentaKills || 0) ? p : best, pool[0]);

    // 7. Guerreiro da Season (Mais partidas disputadas)
    const guerreiro = pool.reduce((best, p) => (p.matchesPlayed || 0) > (best.matchesPlayed || 0) ? p : best, pool[0]);

    // 8. Mago Utilitário (Maior dano de utilitárias)
    const utilityKing = pool.reduce((best, p) => (p.totalUtilityDamage || 0) > (best.totalUtilityDamage || 0) ? p : best, pool[0]);

    // 9. Flash Master (Mais flashes com sucesso)
    const flashMaster = pool.reduce((best, p) => (p.totalFlashSuccesses || 0) > (best.totalFlashSuccesses || 0) ? p : best, pool[0]);

    return [
      {
        id: 'artilheiro',
        title: 'Artilheiro da Temporada',
        category: 'ELIMINAÇÕES & EFICIÊNCIA',
        icon: '🎯',
        knifeImg: '/assets/knives/1st.png',
        player: artilheiro,
        mainMetric: (artilheiro.totalKills || 0).toLocaleString('pt-BR'),
        mainLabel: 'ABATES TOTAIS',
        subMetric: `K/D ${artilheiro.kd ? artilheiro.kd.toFixed(2) : '1.00'}`,
        colorTheme: '#FF5500',
        badge: 'Top Fragger',
        description: 'Maior poder de fogo e capacidade letal absoluta na liga.'
      },
      {
        id: 'mestre-dano',
        title: 'Mestre do Dano',
        category: 'IMPACTO CONSTANTE',
        icon: '💥',
        knifeImg: null,
        player: mestreDano,
        mainMetric: `${mestreDano.adr ? mestreDano.adr.toFixed(1) : '0.0'}`,
        mainLabel: 'MÉDIA ADR / ROUND',
        subMetric: `${(mestreDano.totalDamage || 0).toLocaleString('pt-BR')} dano total`,
        colorTheme: '#0EA5E9',
        badge: 'Heavy Hitter',
        description: 'Maior pressão de dano exercida sobre o adversário a cada round jogado.'
      },
      {
        id: 'hs-king',
        title: 'Headshot King',
        category: 'MIRA CIRÚRGICA',
        icon: '👑',
        knifeImg: null,
        player: hsKing,
        mainMetric: `${hsKing.headshotPercentage ? hsKing.headshotPercentage.toFixed(1) : '0.0'}%`,
        mainLabel: 'TAXA DE TIRO NA CABEÇA',
        subMetric: `${(hsKing.totalHeadshots || 0).toLocaleString('pt-BR')} headshots`,
        colorTheme: '#F59E0B',
        badge: 'One Tap Master',
        description: 'A mira mais precisa e implacável da competição.'
      },
      {
        id: 'clutch-master',
        title: 'Clutch Master',
        category: 'FRIEZA SOB PRESSÃO',
        icon: '🛡️',
        knifeImg: '/assets/knives/2nd.png',
        player: clutchMaster,
        mainMetric: `${(clutchMaster.clutch1v1 || 0) + (clutchMaster.clutch1v2 || 0)}`,
        mainLabel: 'CLUTCHES 1v1 & 1v2 VENCIDOS',
        subMetric: `${clutchMaster.clutch1v1 || 0} (1v1) / ${clutchMaster.clutch1v2 || 0} (1v2)`,
        colorTheme: '#10B981',
        badge: 'Ice in Veins',
        description: 'Especialista em reverter situações de desvantagem numérica nos momentos decisivos.'
      },
      {
        id: 'faca-ouro',
        title: 'Faca de Ouro',
        category: 'HUMILHAÇÃO COMPETITIVA',
        icon: '🔪',
        knifeImg: '/assets/knives/1st.png',
        player: facaOuro,
        mainMetric: `${facaOuro.totalKnifeKills || 0}`,
        mainLabel: 'ABATES DE FACA',
        subMetric: 'Finalizações no corpo a corpo',
        colorTheme: '#F59E0B',
        badge: 'Ninja Assassin',
        description: 'Maior número de eliminações com a arma branca para delírio da torcida.'
      },
      {
        id: 'ace-master',
        title: 'Ace Master',
        category: 'EXERMÍNIO COMPLETO',
        icon: '⭐',
        knifeImg: null,
        player: aceMaster,
        mainMetric: `${aceMaster.pentaKills || 0}`,
        mainLabel: 'ACES (5 KILLS NO ROUND)',
        subMetric: 'Rounds solo limpando o servidor',
        colorTheme: '#e31e24',
        badge: 'Round Eraser',
        description: 'Mais rounds eliminando todos os 5 oponentes sozinho.'
      },
      {
        id: 'guerreiro',
        title: 'Guerreiro da Season',
        category: 'DEDICAÇÃO & RESILIÊNCIA',
        icon: '⚔️',
        knifeImg: null,
        player: guerreiro,
        mainMetric: `${guerreiro.matchesPlayed || 0}`,
        mainLabel: 'PARTIDAS DISPUTADAS',
        subMetric: `${guerreiro.wins || 0} Vitórias / ${guerreiro.losses || 0} Derrotas`,
        colorTheme: '#A855F7',
        badge: 'Presença Total',
        description: 'O atleta mais incansável nos servidores da CJ League.'
      },
      {
        id: 'utility-king',
        title: 'Mago das Granadas',
        category: 'SUPORTE ESTRATÉGICO',
        icon: '💣',
        knifeImg: null,
        player: utilityKing,
        mainMetric: `${(utilityKing.totalUtilityDamage || 0).toLocaleString('pt-BR')}`,
        mainLabel: 'DANO DE UTILITÁRIAS',
        subMetric: `${Math.round((utilityKing.totalUtilityDamage || 0) / Math.max(1, utilityKing.matchesPlayed || 1))} dano / jogo`,
        colorTheme: '#0EA5E9',
        badge: 'HE Grenadier',
        description: 'Maior estrago causado através de granadas explosivas e molotovs.'
      },
      {
        id: 'flash-master',
        title: 'Rei da Flashbang',
        category: 'CONTROLE DE VISÃO',
        icon: '⚡',
        knifeImg: null,
        player: flashMaster,
        mainMetric: `${(flashMaster.totalFlashSuccesses || 0).toLocaleString('pt-BR')}`,
        mainLabel: 'INIMIGOS CEGADOS',
        subMetric: `${((flashMaster.totalFlashSuccesses || 0) / Math.max(1, flashMaster.matchesPlayed || 1)).toFixed(1)} cegos / jogo`,
        colorTheme: '#FF5500',
        badge: 'Blindside Expert',
        description: 'Domínio absoluto do tempo e posicionamento de flashbangs.'
      }
    ];
  }

  function renderDestaquesHTML(awards, options = {}) {
    const seasonName = escapeHtml(options.seasonName || 'Temporada');
    if (options.loading) {
      const skeletonCards = Array.from({length: 6}, () => `
        <div class="gaming-card is-skeleton relative overflow-hidden bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl p-6 flex flex-col justify-between" style="min-height: 300px;" aria-hidden="true">
          <div class="absolute top-0 left-0 right-0 h-1" style="background: rgba(255,255,255,0.1);"></div>
          <div>
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="hud-skeleton" style="width: 100px; height: 16px; border-radius: 4px;"></span>
              <span class="hud-skeleton" style="width: 80px; height: 16px; border-radius: 9999px;"></span>
            </div>
            <div class="hud-skeleton" style="width: 140px; height: 24px; border-radius: 4px; margin-bottom: 8px;"></div>
            <div class="hud-skeleton" style="width: 100%; height: 14px; border-radius: 4px; margin-bottom: 20px;"></div>
          </div>
          <div class="bg-[#13131A] p-4 rounded-xl border border-[#2D2D3D] mb-5">
            <div class="flex items-center gap-3">
              <div class="hud-skeleton" style="width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0;"></div>
              <div style="flex: 1;">
                <div class="hud-skeleton" style="width: 100px; height: 16px; border-radius: 4px; margin-bottom: 6px;"></div>
                <div class="hud-skeleton" style="width: 60px; height: 12px; border-radius: 4px;"></div>
              </div>
            </div>
          </div>
          <div class="pt-2 border-t border-[#2D2D3D] flex items-end justify-between">
            <div>
              <div class="hud-skeleton" style="width: 80px; height: 12px; border-radius: 4px; margin-bottom: 6px;"></div>
              <div class="hud-skeleton" style="width: 90px; height: 28px; border-radius: 6px;"></div>
            </div>
            <div class="hud-skeleton" style="width: 70px; height: 16px; border-radius: 4px;"></div>
          </div>
        </div>
      `).join('');

      return `
        <div class="destaques-root">
          <div class="mb-8">
            <div class="flex items-center gap-3 mb-2">
              <span class="px-2.5 py-1 rounded bg-[#FF5500]/10 border border-[#FF5500]/30 text-[#FF5500] text-xs font-bold uppercase tracking-widest">
                ${seasonName} · Season Awards
              </span>
              <span class="text-xs text-gray-500">•</span>
              <span class="text-xs text-gray-400">Hall da Fama Competitivo</span>
            </div>
            <h2 class="text-3xl sm:text-4xl font-black font-display uppercase tracking-wide text-white">
              Destaques Individuais da CJ League
            </h2>
            <p class="text-sm text-gray-400 mt-1 max-w-3xl">
              Carregando recordistas e destaques estatísticos da temporada…
            </p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            ${skeletonCards}
          </div>
        </div>
      `;
    }
    if (!awards || awards.length === 0) {
      return `
        <div class="card p-12 text-center text-gray-400">
          <p class="text-lg font-bold text-white mb-2">Sem dados de prêmios</p>
          <p class="text-xs text-gray-500">Aguardando mais partidas para apuração dos recordistas da temporada.</p>
        </div>
      `;
    }

    const cardsHTML = awards.map(award => {
      const p = award.player;
      const photo = root.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(p);
      const avatar = photo?.src || p.avatar;
      return `
        <div class="gaming-card relative overflow-hidden bg-[#1F1F2E] border border-[#2D2D3D] rounded-2xl p-6 flex flex-col justify-between group hover:border-[#0EA5E9]/50 transition-all duration-300">
          <!-- TOP ACCENT BAR -->
          <div class="absolute top-0 left-0 right-0 h-1" style="background-color: ${award.colorTheme}"></div>

          <!-- HEADER DO CARD -->
          <div>
            <div class="flex items-center justify-between gap-2 mb-3">
              <span class="text-[10px] font-bold tracking-widest uppercase text-gray-400 flex items-center gap-1.5">
                <span>${award.icon}</span> ${award.category}
              </span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#2D2D3D] bg-[#13131A] text-gray-300">
                ${award.badge}
              </span>
            </div>

            <h3 class="text-xl font-bold font-display text-white tracking-wide uppercase mb-1">
              ${award.title}
            </h3>
            <p class="text-xs text-gray-400 leading-relaxed mb-5">
              ${award.description}
            </p>
          </div>

          <!-- DADOS DO ATLETA LÍDER -->
          <div class="bg-[#13131A] p-4 rounded-xl border border-[#2D2D3D] mb-5">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div class="relative flex-shrink-0">
                  ${avatar ? `
                    <img src="${escapeHtml(avatar)}" ${photo?`srcset="${escapeHtml(photo.srcSet)}" sizes="48px"`:''} alt="${escapeHtml(p.nickname)}" width="48" height="48" loading="lazy" decoding="async" class="w-12 h-12 rounded-full border border-[#2D2D3D] object-cover group-hover:border-[#0EA5E9] transition-colors" onerror="this.onerror=null;this.src='/assets/icons/user.svg'" />
                  ` : `
                    <div class="w-12 h-12 rounded-full bg-[#1F1F2E] border border-[#2D2D3D] flex items-center justify-center font-bold text-lg text-white">
                      ${p.nickname ? p.nickname.charAt(0) : '?'}
                    </div>
                  `}
                  <span class="absolute -bottom-1 -right-1 badge-pot-${p.pot || 1} text-[9px] px-1.5 py-0.2 font-bold shadow">
                    P${p.pot || 1}
                  </span>
                </div>
                <div class="min-w-0">
                  <h4 class="font-bold text-white text-base truncate">
                    ${p.nickname}
                  </h4>
                  <span class="text-[11px] text-gray-400">#${p.position || 1} na temporada</span>
                </div>
              </div>

              ${award.knifeImg ? `
                <img src="${award.knifeImg}" alt="Troféu Faca" class="w-10 h-10 object-contain flex-shrink-0 opacity-90 group-hover:scale-110 transition-transform" />
              ` : ''}
            </div>
          </div>

          <!-- MÉTRICA DE DESTAQUE -->
          <div class="pt-2 border-t border-[#2D2D3D] flex items-end justify-between">
            <div>
              <span class="text-[10px] uppercase font-bold text-gray-400 tracking-wider block mb-0.5">${award.mainLabel}</span>
              <span class="text-3xl font-black font-display tracking-tight tabular-nums" style="color: ${award.colorTheme}">
                ${award.mainMetric}
              </span>
            </div>
            <div class="text-right">
              <span class="text-xs text-gray-400 tabular-nums block">${award.subMetric}</span>
              <button onclick="if(window.PlayerProfile) window.PlayerProfile.openModal('${p.nickname}')" class="text-[11px] text-[#0EA5E9] hover:underline font-semibold mt-1 inline-flex items-center gap-1">
                Ver perfil →
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="destaques-root">
        <!-- CABEÇALHO DA ABA -->
        <div class="mb-8">
          <div class="flex items-center gap-3 mb-2">
            <span class="px-2.5 py-1 rounded bg-[#FF5500]/10 border border-[#FF5500]/30 text-[#FF5500] text-xs font-bold uppercase tracking-widest">
              ${seasonName} · Season Awards
            </span>
            <span class="text-xs text-gray-500">•</span>
            <span class="text-xs text-gray-400">Hall da Fama Competitivo</span>
          </div>
          <h2 class="text-3xl sm:text-4xl font-black font-display uppercase tracking-wide text-white">
            Destaques Individuais da CJ League
          </h2>
          <p class="text-sm text-gray-400 mt-1 max-w-3xl">
            ${options.demo ? 'Prévia com dados de demonstração; as métricas não representam uma classificação oficial.' : 'Líderes da temporada em métricas de alto impacto, precisão cirúrgica e maestria tática nos servidores de CS2.'}
          </p>
        </div>

        <!-- GRID DE CARDS GAMIFICADOS -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          ${cardsHTML}
        </div>
      </div>
    `;
  }

  async function renderInto(containerEl, playersOverride, options = {}) {
    if (!containerEl) return;
    if (options.loading) {
      containerEl.innerHTML = renderDestaquesHTML([], options);
      return;
    }
    containerEl.innerHTML = renderDestaquesHTML([], {...options, loading: true});

    let players = Array.isArray(playersOverride) ? playersOverride : [];
    if (!Array.isArray(playersOverride) && window.PlayerProfile) {
      players = await window.PlayerProfile.loadPlayersData();
    } else if (!Array.isArray(playersOverride)) {
      try {
        const resp = await fetch('/scout-cj7.json');
        const json = await resp.json();
        players = json.participants || [];
      } catch (e) {
        console.warn('Erro ao carregar dados para Destaques:', e);
      }
    }

    const awards = calculateAwards(players);
    containerEl.innerHTML = renderDestaquesHTML(awards, options);
  }

  return {
    calculateAwards,
    renderDestaquesHTML,
    renderInto
  };
}));
