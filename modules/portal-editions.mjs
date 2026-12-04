import {CJ_LEAGUE_PUBLIC_ENABLED, publicCompetitionUrl} from './competition-visibility.mjs';

export function portalSeasonLabel(season) {
  const league = /^SEASON_(\d+)$/.exec(season?.key || '');
  return league ? `CJ League ${league[1]}` : season?.name || 'Copa Junge';
}

export function portalSeasonTab(season, requestedTab) {
  if (!CJ_LEAGUE_PUBLIC_ENABLED && season.type !== 'tournament') return 'cj7';
  const leagueTabs = ['ranking', 'destaques', 'global-stats'];
  if (season.type !== 'tournament') return leagueTabs.includes(requestedTab) ? requestedTab : 'ranking';
  if (['grupos-playoffs', 'matches'].includes(requestedTab)) return requestedTab;
  if (season.key === 'COPA_JUNGE_7') return ['cj7', 'times', 'pickem', 'draft', 'community'].includes(requestedTab) ? requestedTab : 'cj7';
  return season.key === 'COPA_JUNGE_6' && requestedTab === 'cj6' ? 'cj6' : 'grupos-playoffs';
}

export function historyEditionIdFromSeasonKey(seasonKey) {
  const match = /^COPA_JUNGE_([1-6])$/.exec(seasonKey || '');
  return match ? `cj${match[1]}` : '';
}

export function portalSeasonDestination(href, season) {
  const url = new URL(href);
  const historical = historyEditionIdFromSeasonKey(season.key);
  url.pathname = historical ? '/historico' : '/';
  url.searchParams.delete('ed');
  url.searchParams.delete('tab');
  if (historical) url.searchParams.set('ed', historical);
  else url.searchParams.set('tab', portalSeasonTab(season));
  url.searchParams.set('season', season.key);
  return publicCompetitionUrl(url.href);
}
