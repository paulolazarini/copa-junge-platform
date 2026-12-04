// Reversible public visibility switch. League services, data and mocks remain intact.
export const CJ_LEAGUE_PUBLIC_ENABLED = false;
const leagueTabs = new Set(['ranking', 'destaques', 'global-stats']);
export const isPublicSeason = season => CJ_LEAGUE_PUBLIC_ENABLED || (season?.type === 'tournament' && !/^SEASON_/.test(season.key || ''));
export const publicPortalTab = tab => !CJ_LEAGUE_PUBLIC_ENABLED && leagueTabs.has(tab) ? 'cj7' : tab;

export function publicCompetitionUrl(href) {
  const url = new URL(href);
  if (!CJ_LEAGUE_PUBLIC_ENABLED && (leagueTabs.has(url.searchParams.get('tab')) || ['ranking','destaques','clips'].includes(url.searchParams.get('view')) || /^SEASON_/.test(url.searchParams.get('season') || ''))) {
    if (['ranking','destaques','clips'].includes(url.searchParams.get('view'))) url.searchParams.delete('view');
    url.searchParams.set('tab', 'cj7');
    url.searchParams.set('season', 'COPA_JUNGE_7');
  }
  return url;
}

export function initializePublicCompetitionVisibility() {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.cjLeaguePublicEnabled = String(CJ_LEAGUE_PUBLIC_ENABLED);
  if (!CJ_LEAGUE_PUBLIC_ENABLED) {
    if (document.title === 'CJ League · Dashboard & Copa Junge') document.title = 'Copa Junge · Portal competitivo';
    document.querySelectorAll('a[href]').forEach(link => {
      if (link.textContent.trim() !== 'CJ League') return;
      const target = new URL(link.getAttribute('href'), location.origin);
      if (!leagueTabs.has(target.searchParams.get('tab'))) return;
      link.textContent = 'Copa Junge';
      link.setAttribute('href', '/?tab=cj7&season=COPA_JUNGE_7');
    });
  }
  const url = publicCompetitionUrl(location.href);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}
