import {sortControlContent} from './modules/table-controls.mjs';
import api from './services/api.js';
import {isPublicSeason, initializePublicCompetitionVisibility} from './modules/competition-visibility.mjs';
import {historyEditionIdFromSeasonKey, initializePortalHeader, markPortalTab, normalizePortalTab} from './modules/portal-header.js';
import {getEdition as getHistoricalEdition} from './services/copa-history.js';
import {renderHistoricalEdition} from './services/copa-history-presentation.js';

const $ = id => document.getElementById(id);
initializePublicCompetitionVisibility();
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const number = (value, digits = 0) => Number.isFinite(Number(value)) && value !== null && value !== undefined
  ? Number(value).toLocaleString('pt-BR', {minimumFractionDigits: digits, maximumFractionDigits: digits}) : '—';
const columns = [
  ['position', '#'], ['nickname', 'Jogador'], ['pot', 'Pote'], ['status', 'Inscrição'],
  ['currentStreak', 'Sequência'], ['rankingPoints', 'Pontos'], ['peakRankingPoints', 'Pico'],
  ['matchesPlayed', 'Partidas'], ['wins', 'Vitórias'], ['losses', 'Derrotas'],
  ['winRate', 'Winrate', 1, '%'], ['kd', 'K/D', 2], ['adr', 'ADR', 1],
  ['headshotPercentage', 'HS', 1, '%'], ['rating', 'Rating', 2]
];
const mapNames = {de_ancient:'Ancient', de_anubis:'Anubis', de_cache:'Cache', de_dust2:'Dust II', de_inferno:'Inferno', de_mirage:'Mirage', de_nuke:'Nuke'};
const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
let seasons = [], seasonKey = '', players = [], hubSource = null, maps = null, schedule = null, currentTab = 'ranking';
let sortKey = 'rankingPoints', sortDirection = -1, requestId = 0;

window.GruposPlayoffs?.setEditionDataProvider(async seasonKey => {
  const editionId = seasonKey === 'COPA_JUNGE_5' ? 'cj5' : seasonKey === 'COPA_JUNGE_6' ? 'cj6' : '';
  if (!editionId) throw new Error(`Temporada histórica não suportada: ${seasonKey}`);
  const edition = await getHistoricalEdition(editionId);
  return {edition, html: renderHistoricalEdition(edition)};
});

function avatar(player) {
  const photo = globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
  let url = photo?.src || '';
  if (!url) {
    try { const parsed = new URL(player.avatar); if (['https:', 'http:'].includes(parsed.protocol)) url = parsed.href; } catch {}
  }
  return `<img class="portal-avatar" src="${escape(url || '/assets/icons/user.svg')}" ${photo?`srcset="${escape(photo.srcSet)}" sizes="36px"`:''} alt="" width="36" height="36" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/assets/icons/user.svg'">`;
}
function pot(player) {
  return player.pot >= 1 && player.pot <= 5 ? `<span class="badge-pot badge-pot-${player.pot}">Pote ${player.pot}</span>` : '—';
}
function playerLink(player) {
  return `<a class="portal-player" href="/player/${encodeURIComponent(player.playerId)}" onclick="if(window.PlayerProfile){event.preventDefault();window.PlayerProfile.openModal('${escape(player.nickname)}');}">${avatar(player)}<span>${escape(player.nickname)}</span></a>`;
}

export function filterAndSort(list, query, selectedPot, regular, key, direction) {
  return list.filter(player => player.nickname.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))
    && (!selectedPot || player.pot === Number(selectedPot)) && (!regular || player.matchesPlayed >= 10))
    .sort((a, b) => {
      const difference = typeof a[key] === 'string' ? a[key].localeCompare(b[key], 'pt-BR') : Number(a[key]) - Number(b[key]);
      return difference * direction || a.position - b.position;
    });
}

function renderRanking(loading = false) {
  if (loading && players.length === 0) {
    $('ranking-count').textContent = 'Carregando classificação…';
    $('ranking-empty').hidden = true;
    $('ranking-table').hidden = false;
    $('ranking-head').innerHTML = columns.map(([key, label]) => `<th scope="col" class="${key === 'nickname' ? '' : 'numeric'}"><button type="button" disabled>${label}</button></th>`).join('');
    $('ranking-body').innerHTML = Array.from({length: 8}, () => `
      <tr class="ranking-skeleton-row" aria-hidden="true">
        ${columns.map(([key]) => {
          if (key === 'nickname') {
            return `<td><div style="display:flex;align-items:center;gap:10px;"><div class="hud-skeleton" style="width:28px;height:28px;border-radius:50%;flex-shrink:0;"></div><div class="hud-skeleton" style="width:110px;height:16px;border-radius:4px;"></div></div></td>`;
          }
          return `<td class="numeric"><div class="hud-skeleton" style="width:36px;height:16px;border-radius:4px;margin-left:auto;"></div></td>`;
        }).join('')}
      </tr>
    `).join('');
    return;
  }
  const filtered = filterAndSort(players, $('ranking-search').value, $('ranking-pot').value, $('ranking-regular').checked, sortKey, sortDirection);
  $('ranking-count').textContent = `${filtered.length} de ${players.length} jogadores`;
  $('ranking-empty').hidden = filtered.length > 0;
  $('ranking-table').hidden = filtered.length === 0;
  $('ranking-head').innerHTML = columns.map(([key, label]) => `<th scope="col" class="${key === 'nickname' ? '' : 'numeric'}" aria-sort="${key === sortKey ? sortDirection === 1 ? 'ascending' : 'descending' : 'none'}"><button class="cj-sort-button" type="button" data-sort="${key}">${sortControlContent(label)}</button></th>`).join('');
  $('ranking-body').innerHTML = filtered.map(player => `<tr>${columns.map(([key, , digits = 0, suffix = '']) => {
    let content = number(player[key], digits) + suffix;
    if (key === 'nickname') content = playerLink(player);
    if (key === 'pot') content = pot(player);
    if (key === 'status') content = player.status === 'paid' || player.paid === true ? '<span class="portal-paid">✓ Pago</span>' : '<span class="portal-pending">Pendente</span>';
    if (key === 'currentStreak') content = `<span class="${player[key] > 0 ? 'stat-positive' : player[key] < 0 ? 'stat-negative' : ''}">${player[key] ? `${number(Math.abs(player[key]))}${player[key] > 0 ? ' V' : ' D'}` : '—'}</span>`;
    return `<td class="${key === 'nickname' ? '' : 'numeric'} ${key === 'rankingPoints' ? 'portal-points' : ''}">${content}</td>`;
  }).join('')}</tr>`).join('');
}

function renderPodium(loading = false) {
  if (loading && players.length === 0) {
    const ranks = ['1st', '2nd', '3rd'];
    $('portal-podium').innerHTML = ranks.map((rankClass, index) => {
      const rankNum = index === 0 ? 1 : index === 1 ? 2 : 3;
      return `<article class="gaming-card portal-podium-card podium-${rankClass} is-skeleton" aria-hidden="true">
        <div class="podium-top">
          <span class="hud-skeleton" style="width:100px;height:14px;border-radius:4px;"></span>
          <span class="podium-rank font-display" style="opacity:0.3;">#${rankNum}</span>
        </div>
        <div class="hud-skeleton" style="width:68px;height:68px;border-radius:50%;margin:12px auto;"></div>
        <div style="display:flex;align-items:center;gap:10px;margin-top:10px;">
          <div class="hud-skeleton" style="width:34px;height:34px;border-radius:50%;flex-shrink:0;"></div>
          <div class="hud-skeleton" style="width:110px;height:18px;border-radius:4px;"></div>
        </div>
        <div class="podium-details" style="margin:12px 0 8px;">
          <span class="hud-skeleton" style="width:55px;height:16px;border-radius:4px;"></span>
          <span class="hud-skeleton" style="width:70px;height:16px;border-radius:4px;"></span>
        </div>
        <div class="podium-score" style="margin-bottom:12px;">
          <span class="hud-skeleton" style="width:80px;height:36px;border-radius:6px;"></span>
        </div>
        <div class="podium-metrics">
          <span class="hud-skeleton" style="width:55px;height:14px;border-radius:4px;"></span>
          <span class="hud-skeleton" style="width:55px;height:14px;border-radius:4px;"></span>
          <span class="hud-skeleton" style="width:55px;height:14px;border-radius:4px;"></span>
        </div>
      </article>`;
    }).join('');
    return;
  }
  const leaders = [...players].sort((a, b) => b.rankingPoints - a.rankingPoints || a.position - b.position).slice(0, 3);
  $('portal-podium').innerHTML = leaders.map((player, index) => `<article class="gaming-card portal-podium-card podium-${['1st','2nd','3rd'][index]}">
    <div class="podium-top"><span class="portal-kicker">${index === 0 ? 'Líder da temporada' : 'No pódio'}</span><span class="podium-rank font-display">#${index + 1}</span></div>
    ${playerLink(player)}<div class="podium-details">${pot(player)}<span>${number(player.matchesPlayed)} partidas</span></div>
    <div class="podium-score"><strong class="font-display tabular-nums">${number(player.rankingPoints)}</strong><span>pontos de ranking</span></div>
    <div class="podium-metrics"><span>K/D <b>${number(player.kd, 2)}</b></span><span>ADR <b>${number(player.adr, 1)}</b></span><span>Winrate <b>${number(player.winRate, 1)}%</b></span></div>
  </article>`).join('');
}

function renderMaps(loading = false) {
  if (loading && !maps) {
    const keys = Object.keys(mapNames);
    $('portal-maps').innerHTML = keys.map(() => `
      <article class="portal-map gaming-card hud-skeleton" style="min-height:190px;display:flex;flex-direction:column;justify-content:space-between;padding:18px;" aria-hidden="true">
        <span class="hud-skeleton" style="width:80px;height:14px;border-radius:4px;"></span>
        <div>
          <div class="hud-skeleton" style="width:100px;height:24px;margin-bottom:8px;border-radius:4px;"></div>
          <div class="hud-skeleton" style="width:48px;height:18px;border-radius:4px;"></div>
        </div>
        <div class="hud-skeleton" style="width:100%;height:6px;border-radius:4px;"></div>
      </article>
    `).join('');
    $('map-summary').textContent = 'Carregando estatísticas dos mapas…';
    return;
  }
  const distribution = maps?.mapDistribution || {};
  // shortcut: historical maps without a local asset use neutral branding; add their official image when downloaded.
  const keys = Object.keys(distribution).length === 7 ? Object.keys(distribution) : Object.keys(mapNames);
  const total = Number(maps?.totalMatches) || Object.values(distribution).reduce((sum, value) => sum + Number(value || 0), 0);
  const counts = keys.map(key => Number(distribution[key]) || 0);
  const maximum = Math.max(...counts), minimum = Math.min(...counts);
  $('portal-maps').innerHTML = keys.map(key => {
    const count = Number(distribution[key]) || 0, percent = total ? count / total * 100 : 0;
    const highlight = maximum > minimum ? count === maximum ? 'Mais jogado' : count === minimum ? 'Menos jogado' : '' : '';
    const image = mapNames[key] ? `assets/maps/${key}.png` : 'assets/og-image.png';
    return `<article class="portal-map gaming-card" style="background-image:linear-gradient(180deg, transparent, var(--bg-canvas)),url('${image}')">
      <span class="portal-map-label ${count === maximum ? 'most-played' : ''}">${highlight || 'Distribuição de picks'}</span>
      <div><h3 class="font-display">${escape(mapNames[key] || key.replace('de_', ''))}</h3><strong class="tabular-nums">${number(percent, 1)}<small>%</small></strong></div>
      <p>${number(count)} partidas</p><div class="portal-map-track"><span style="width:${Math.min(100, percent)}%"></span></div>
    </article>`;
  }).join('');
  $('map-summary').textContent = maps ? `${number(total)} partidas na temporada` : 'Dados dos mapas indisponíveis';
}

function renderHeatmap(loading = false) {
  if (loading && !schedule) {
    $('portal-heatmap').innerHTML = `
      <div class="hud-skeleton" style="grid-column:1 / -1;height:240px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:var(--text-secondary);font-size:13px;" aria-hidden="true">
        <span class="hud-spinner hud-spinner--sm" style="margin-right:8px;"></span> Carregando mapa de calor de horários…
      </div>
    `;
    $('heatmap-summary').textContent = 'Carregando atividade de horários…';
    return;
  }
  const matrix = days.map((day, d) => Array.from({length:24}, (_, h) => Math.max(0, Number(schedule?.heatmap?.[d]?.[h]) || 0)));
  const peak = Math.max(0, ...matrix.flat());
  $('portal-heatmap').innerHTML = `<span aria-hidden="true"></span>${Array.from({length:24}, (_, h) => `<span class="heatmap-hour">${h.toString().padStart(2, '0')}</span>`).join('')}`
    + matrix.map((row, d) => `<span class="heatmap-day">${days[d].slice(0, 3)}</span>${row.map((count, h) => `<button class="heatmap-cell" type="button" style="--heat:${count && peak ? .2 + count / peak * .8 : 0}" aria-label="${days[d]}, ${h}h: ${count} partidas" title="${days[d]}, ${h}h · ${count} partidas"></button>`).join('')}`).join('');
  $('heatmap-summary').textContent = !schedule ? 'Dados dos horários indisponíveis' : peak ? `Horário de maior atividade: ${days[matrix.findIndex(row => row.includes(peak))]}, ${matrix.find(row => row.includes(peak)).indexOf(peak)}h · ${number(peak)} partidas` : 'Nenhuma partida registrada nesta temporada';
}

function activateTab(tab) {
  tab = normalizePortalTab(tab);
  currentTab = tab;
  if ($('portal-ranking')) $('portal-ranking').hidden = tab !== 'ranking';
  if ($('portal-global-stats')) $('portal-global-stats').hidden = tab !== 'global-stats';
  if ($('portal-destaques')) $('portal-destaques').hidden = tab !== 'destaques';
  if ($('portal-grupos-playoffs')) $('portal-grupos-playoffs').hidden = tab !== 'grupos-playoffs';
  if ($('portal-matches')) $('portal-matches').hidden = tab !== 'matches';
  if ($('portal-pickem')) $('portal-pickem').hidden = tab !== 'pickem';
  if ($('portal-cj7')) $('portal-cj7').hidden = tab !== 'cj7';
  if ($('portal-cj6')) $('portal-cj6').hidden = tab !== 'cj6';
  if ($('portal-times')) $('portal-times').hidden = tab !== 'times';
  if ($('portal-heading')) $('portal-heading').hidden = ['draft', 'community', 'destaques', 'pickem', 'grupos-playoffs', 'matches', 'cj7', 'cj6', 'times'].includes(tab);
  if ($('portal-feedback')) $('portal-feedback').hidden = ['draft', 'community', 'pickem', 'grupos-playoffs', 'matches', 'cj7', 'cj6', 'times'].includes(tab);
  if ($('legacy-shell')) $('legacy-shell').hidden = tab !== 'draft' && tab !== 'community';
  markPortalTab(tab);
  if ($('turn-dock')) $('turn-dock').hidden = tab !== 'draft' || $('draft-view').hidden || !document.body.classList.contains('draft-active');

  if (tab === 'destaques' && window.Destaques && $('portal-destaques')) {
    const season = seasons.find(item => item.key === seasonKey);
    window.Destaques.renderInto($('portal-destaques'), players, {seasonName: season?.name, demo: hubSource === 'mock_fallback'});
  }
  if (tab === 'grupos-playoffs' && window.GruposPlayoffs && $('portal-grupos-playoffs')) {
    window.GruposPlayoffs.renderInto($('portal-grupos-playoffs'), seasonKey);
  }
  if (tab === 'matches' && window.MatchesClips && $('portal-matches')) {
    window.MatchesClips.renderInto($('portal-matches'), seasonKey);
  }
  if (tab === 'pickem' && window.Pickem && $('portal-pickem')) {
    window.Pickem.renderInto($('portal-pickem'));
  }
  if (tab === 'cj7' && window.CJ7Hub && $('portal-cj7')) {
    if (seasonKey) window.CJ7Hub.renderInto($('portal-cj7'), seasonKey, seasons.find(season => season.key === seasonKey));
  }
  if (tab === 'cj6' && window.CJ6Hub && $('portal-cj6')) {
    if (seasonKey) window.CJ6Hub.renderInto($('portal-cj6'), seasonKey, seasons.find(season => season.key === seasonKey));
  }
  if (tab === 'times' && window.CJ7Hub && $('portal-times')) {
    window.CJ7Hub.renderTeamsInto($('portal-times'), seasons.find(season => season.key === seasonKey));
  }

  // Update URL search param for deep linking without page reload
  try {
    const url = new URL(window.location);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url);
  } catch {}
}
window.CJDashboard = {showLegacy: view => activateTab(view === 'stats' ? 'community' : 'draft'), activateTab};
window.navigateTo = (tabOrUrl) => {
  if (['ranking', 'destaques', 'global-stats', 'grupos-playoffs', 'matches', 'pickem', 'cj7', 'cj6', 'draft', 'community', 'times'].includes(tabOrUrl)) {
    if (tabOrUrl === 'draft' || tabOrUrl === 'community') {
      window.showView(tabOrUrl === 'draft' ? 'draft' : 'stats');
    } else {
      activateTab(tabOrUrl);
    }
  } else {
    window.location.href = tabOrUrl;
  }
};

function setFeedback(text, error = false) {
  $('portal-feedback').textContent = text;
  $('portal-feedback').classList.toggle('portal-error', error);
}

async function loadSeason(bypassCache = false) {
  if (!isPublicSeason(seasons.find(season => season.key === seasonKey))) return;
  const id = ++requestId, key = seasonKey;
  window.CJPortalLoading?.start('Sincronizando temporada...');
  players = []; hubSource = null; maps = null; schedule = null;
  renderRanking(true); renderPodium(true); renderMaps(true); renderHeatmap(true);
  if (currentTab === 'destaques' && window.Destaques && $('portal-destaques')) {
    window.Destaques.renderInto($('portal-destaques'), [], {seasonName: seasons.find(item => item.key === key)?.name, loading: true});
  }
  if (currentTab === 'grupos-playoffs' && window.GruposPlayoffs && $('portal-grupos-playoffs')) {
    window.GruposPlayoffs.renderInto($('portal-grupos-playoffs'), key, { loading: true });
  }
  if (currentTab === 'matches' && window.MatchesClips && $('portal-matches')) {
    window.MatchesClips.renderInto($('portal-matches'), key);
  }
  $('portal-ranking').setAttribute('aria-busy', 'true');
  $('portal-global-stats').setAttribute('aria-busy', 'true');
  const syncBtn = $('portal-sync');
  if (syncBtn) {
    syncBtn.disabled = true;
    syncBtn.classList.add('is-loading');
    syncBtn.setAttribute('aria-busy', 'true');
    syncBtn.innerHTML = '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span><span>Sincronizando…</span>';
  }
  const season = seasons.find(item => item.key === key);
  const heading = $('portal-heading');
  heading.querySelector('.portal-kicker').textContent = season.type === 'tournament' ? 'Copa Junge' : 'CJ League';
  $('portal-season-name').textContent = season.name;
  heading.querySelector('p').textContent = season.type === 'tournament'
    ? 'Acompanhe a edição, os confrontos e os destaques do torneio.'
    : 'Acompanhe rankings e estatísticas da liga competitiva.';
  setFeedback('Carregando dados da temporada…');
  try { localStorage.setItem('cj_selected_season', key); } catch {}

  try {
    const results = await Promise.allSettled([api.getHubStats(key, {bypassCache}), api.getMapStats(key, {bypassCache}), api.getScheduleStats(key, {bypassCache})]);
    if (id !== requestId) return;
    const [hub, mapResult, scheduleResult] = results;
    if (hub.status === 'fulfilled') {
      players = (hub.value.players || []).filter(Boolean);
      hubSource = hub.value.source;
    }
    if (mapResult.status === 'fulfilled') maps = mapResult.value.data?.data || null;
    if (scheduleResult.status === 'fulfilled') schedule = scheduleResult.value.data?.data || null;
    renderRanking(false); renderPodium(false); renderMaps(false); renderHeatmap(false);
    if (currentTab === 'destaques' && window.Destaques && $('portal-destaques')) {
      window.Destaques.renderInto($('portal-destaques'), players, {seasonName: season.name, demo: hubSource === 'mock_fallback'});
    }
    $('ranking-empty').textContent = hub.status === 'rejected' ? 'Não foi possível carregar a classificação. Tente sincronizar novamente.' : 'Nenhum jogador encontrado. Ajuste a busca ou os filtros.';
    const failed = results.filter(result => result.status === 'rejected').length;
    const demo = results.some(result => result.status === 'fulfilled' && result.value.source === 'mock_fallback');
    const cached = results.some(result => result.status === 'fulfilled' && result.value.source === 'cache');
    setFeedback(failed ? 'Alguns dados estão indisponíveis. Tente sincronizar novamente.' : demo ? 'Modo demonstração · API indisponível. Estes dados são uma amostra, sem valor oficial.' : cached ? 'Dados em cache · podem incluir amostra de demonstração. Sincronize para consultar a API.' : 'Dados da temporada atualizados.', Boolean(failed));
    if (currentTab === 'grupos-playoffs' && window.GruposPlayoffs && $('portal-grupos-playoffs')) {
      window.GruposPlayoffs.renderInto($('portal-grupos-playoffs'), seasonKey);
    }
    if (currentTab === 'matches' && window.MatchesClips && $('portal-matches')) {
      window.MatchesClips.renderInto($('portal-matches'), seasonKey);
    }
    $('portal-updated').textContent = `Consulta: ${new Date().toLocaleString('pt-BR')}`;
  } catch (err) {
    console.error('Erro ao sincronizar temporada:', err);
    setFeedback('Erro ao sincronizar dados da temporada. Tente novamente.', true);
  } finally {
    window.CJPortalLoading?.stop();
    if (syncBtn) {
      syncBtn.disabled = false;
      syncBtn.classList.remove('is-loading');
      syncBtn.removeAttribute('aria-busy');
      syncBtn.textContent = 'Sincronizar';
    }
    $('portal-ranking').setAttribute('aria-busy', 'false');
    $('portal-global-stats').setAttribute('aria-busy', 'false');
  }
}

async function initialize() {
  const urlParams = new URLSearchParams(location.search);
  const tabParam = urlParams.get('tab');
  try {
    const response = await api.getSeasons();
    seasons = Object.entries(response.data?.seasons || {}).map(([key, value]) => ({...value, key})).filter(isPublicSeason).sort((a, b) => a.order - b.order);
    if (!seasons.length) throw new Error('Nenhuma temporada disponível');
    const urlSeason = seasons.find(item => item.key === urlParams.get('season'));
    const fallbackTab = urlSeason?.type === 'league' ? 'ranking' : 'grupos-playoffs';
    const requestedTab = normalizePortalTab(tabParam || (urlParams.has('s') || location.hash.startsWith('#s=') ? 'draft' : fallbackTab));
    seasonKey = await initializePortalHeader(seasons);
    if (!seasonKey) throw new Error('Nenhuma temporada disponível');
    const historicalEditionId = historyEditionIdFromSeasonKey(seasonKey);
    if (historicalEditionId) {
      const historyUrl = new URL('/historico', location.origin);
      historyUrl.searchParams.set('ed', historicalEditionId);
      historyUrl.searchParams.set('season', seasonKey);
      location.replace(historyUrl);
      return;
    }
    if (requestedTab === 'community') window.showView('stats');
    else activateTab(requestedTab);
    await loadSeason();
  } catch {
    setFeedback('Não foi possível carregar as temporadas. Tente sincronizar novamente.', true);
    $('portal-sync').disabled = false;
    $('portal-sync').textContent = 'Tentar novamente';
  }
}

$('portal-season').addEventListener('change', () => {
  const selectedSeason = seasons.find(season => season.key === $('portal-season').value);
  if (!selectedSeason) return;
  const pickemLink = document.querySelector('.portal-header [data-portal-tab="pickem"]');
  if (pickemLink) pickemLink.hidden = selectedSeason.key !== 'COPA_JUNGE_7';
  const previousSeason = seasons.find(season => season.key === seasonKey);
  seasonKey = selectedSeason.key;
  const destinationTab = selectedSeason.key === 'COPA_JUNGE_7' ? 'cj7'
    : selectedSeason.type === 'tournament' ? 'grupos-playoffs' : 'ranking';
  const contextChanged = previousSeason && previousSeason.type !== selectedSeason.type;
  const pinnedEditionChanged = (currentTab === 'community' && selectedSeason.key !== 'COPA_JUNGE_7')
    || (currentTab === 'pickem' && selectedSeason.key !== 'COPA_JUNGE_7')
    || (currentTab === 'draft' && selectedSeason.key !== 'COPA_JUNGE_7')
    || (currentTab === 'times' && selectedSeason.key !== 'COPA_JUNGE_7');
  if (contextChanged || pinnedEditionChanged || currentTab === 'cj7' || currentTab === 'cj6' || currentTab === 'times') {
    if (destinationTab !== currentTab) activateTab(destinationTab);
  }
  loadSeason();
});
$('portal-sync').addEventListener('click', () => seasons.length ? loadSeason(true) : initialize());
['ranking-search', 'ranking-pot', 'ranking-regular'].forEach(id => $(id).addEventListener('input', renderRanking));
$('ranking-head').addEventListener('click', event => {
  const button = event.target.closest('[data-sort]');
  if (!button) return;
  sortDirection = sortKey === button.dataset.sort ? -sortDirection : ['nickname', 'position', 'pot', 'status'].includes(button.dataset.sort) ? 1 : -1;
  sortKey = button.dataset.sort;
  renderRanking();
  $('ranking-head').querySelector(`[data-sort="${sortKey}"]`).focus();
});
document.querySelectorAll('.portal-header a[data-portal-tab][href]').forEach(link => link.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const tab = normalizePortalTab(link.dataset.portalTab);
  const targetSeasonKey = new URL(link.href).searchParams.get('season');
  const targetSeason = seasons.find(season => season.key === targetSeasonKey);
  if (targetSeason && targetSeason.key !== seasonKey) {
    $('portal-season').value = targetSeason.key;
    $('portal-season').dispatchEvent(new Event('change', {bubbles: true}));
  }
  if (tab === 'draft' || tab === 'community') window.showView(tab === 'draft' ? 'draft' : 'stats');
  else activateTab(tab);
}));
document.addEventListener('error', event => {
  if (event.target.matches?.('.portal-avatar') && !event.target.src.endsWith('/assets/icons/user.svg')) event.target.src = 'assets/icons/user.svg';
}, true);
initialize();
