/**
 * Dados e lógica pura do header global — porta fiel de:
 *   modules/portal-header.js (PORTAL_TABS, normalizePortalTab, resolve/merge de
 *   temporadas, portalTabHref, CJ7_PATHS, chaves de storage)
 *   modules/portal-editions.mjs (portalSeasonLabel/Tab/Destination)
 *   modules/competition-visibility.mjs (CJ_LEAGUE_PUBLIC_ENABLED, isPublicSeason,
 *   publicPortalTab, publicCompetitionUrl)
 *   modules/pickem-core.mjs (CJ7_TEAMS — fonte única de times do legado)
 *   services/copa-history.js (getEditions → edições históricas cj1–cj7)
 */
import { tabRoute } from '@/lib/tab-routes';
import { CJ7_PINNED_SLUGS } from '../../../modules/cj7-pinned-routes.mjs';

import baseSeasonsJson from '../../../data/portal-seasons.json';

export const CJ_LEAGUE_PUBLIC_ENABLED = false;

export const PORTAL_TABS = [
  'ranking', 'destaques', 'global-stats', 'grupos-playoffs', 'matches',
  'pickem', 'draft', 'community', 'times',
] as const;
export type PortalTab = (typeof PORTAL_TABS)[number];

export type CompetitionContext = 'league' | 'tournament';

export interface PortalSeason {
  key: string;
  name: string;
  status: string;
  type: CompetitionContext;
  order: number;
  description?: string;
  historyEditionId?: string;
}

export interface HistoryEdition {
  id: string;
  name: string;
  order: number;
  status: string;
}

export interface CJ7Team {
  id: string;
  name: string;
  captain: string;
  pr: number;
  logo: string;
}

const PORTAL_HUB_TABS: ReadonlySet<string> = new Set(['cj7', 'cj6']);
const CJ7_TABS: ReadonlySet<string> = new Set(CJ7_PINNED_SLUGS);
const LEAGUE_TABS: ReadonlySet<string> = new Set(['ranking', 'destaques', 'global-stats']);
const PORTAL_TAB_SET: ReadonlySet<string> = new Set(PORTAL_TABS);

export const SEASON_STORAGE_KEY = 'cj_selected_season';

const CJ7_PATHS = [
  '/scout', '/ranking-oficial', '/draft', '/simulador', '/fantasy', '/pickem', '/apostuca', '/rifas', '/times', '/stats', '/rating-leo',
  '/rewind', '/wrapped',
  '/antes-compartilhamento.html', '/original.html', '/preferencias.html', '/conta', '/historico',
];

/** Fonte única de times do legado (modules/pickem-core.mjs), verbatim. */
export const CJ7_TEAMS: readonly CJ7Team[] = [
  { id: 'jubalecsttv', name: 'NATUS VINTCHERE', captain: 'JubalecsTTV', pr: 5568, logo: '/assets/teams/cj7/natus-vintchere.png' },
  { id: 'iagolas', name: 'GNUS GLADIATORS', captain: 'iAgoLas', pr: 5544, logo: '/assets/teams/cj7/gnus-gladiators.png' },
  { id: 'imb4', name: 'SEMXOCAH', captain: 'imb4', pr: 5532, logo: '/assets/teams/cj7/semxocah.png' },
  { id: 'daftzera', name: 'REFLUXO', captain: 'daftzera', pr: 5531, logo: '/assets/teams/cj7/refluxo.png' },
  { id: 'lbasqueira', name: 'PINA', captain: 'LBasqueira', pr: 5514, logo: '/assets/teams/cj7/pina.png' },
  { id: 'umone1', name: 'LUMINOIA', captain: 'umone1', pr: 5449, logo: '/assets/teams/cj7/luminoia.png' },
];

const BASE_SEASONS = baseSeasonsJson as PortalSeason[];

/** Edições históricas (services/copa-history.js → data/copa-junge-history.json). */
const HISTORY_EDITIONS: readonly HistoryEdition[] = [
  { id: 'cj1', name: 'Copa Junge 1', order: 1, status: 'finished' },
  { id: 'cj2', name: 'Copa Junge 2', order: 2, status: 'finished' },
  { id: 'cj3', name: 'Copa Junge 3', order: 3, status: 'finished' },
  { id: 'cj4', name: 'Copa Junge 4', order: 4, status: 'finished' },
  { id: 'cj5', name: 'Copa Junge 5', order: 5, status: 'finished' },
  { id: 'cj6', name: 'Copa Junge 6', order: 6, status: 'finished' },
  { id: 'cj7', name: 'Copa Junge 7', order: 7, status: 'ongoing' },
];

export function mergePortalSeasonsWithHistory(
  seasons: readonly PortalSeason[],
  editions: readonly HistoryEdition[],
): PortalSeason[] {
  const merged = new Map<string, PortalSeason>(seasons.map(season => [season.key, { ...season }]));
  for (const edition of editions) {
    const number = Number(edition.order);
    if (!Number.isInteger(number) || number < 1 || number > 7) continue;
    const key = `COPA_JUNGE_${number}`;
    const existing = merged.get(key);
    merged.set(key, {
      ...existing,
      key,
      name: edition.name,
      description: existing?.description || 'Edição disponível no arquivo histórico oficial.',
      status: ['ongoing', 'active'].includes(edition.status) ? 'active' : edition.status === 'upcoming' ? 'upcoming' : 'finished',
      order: 9 - number,
      type: 'tournament',
      historyEditionId: edition.id,
    });
  }
  return [...merged.values()].sort((a, b) => a.order - b.order);
}

export function isPublicSeason(season: PortalSeason): boolean {
  return CJ_LEAGUE_PUBLIC_ENABLED || (season.type === 'tournament' && !/^SEASON_/.test(season.key || ''));
}

export const PORTAL_SEASONS: readonly PortalSeason[] = mergePortalSeasonsWithHistory(
  BASE_SEASONS,
  HISTORY_EDITIONS,
).filter(isPublicSeason);

export function publicPortalTab(tab: string): string {
  return !CJ_LEAGUE_PUBLIC_ENABLED && LEAGUE_TABS.has(tab) ? 'cj7' : tab;
}

export function normalizePortalTab(tab: string | null | undefined): string {
  const requested = tab ?? '';
  const valid = PORTAL_TAB_SET.has(requested) || PORTAL_HUB_TABS.has(requested);
  return publicPortalTab(valid ? requested : 'ranking');
}

export function publicCompetitionUrl(href: string, base?: string): URL {
  const url = new URL(href, base ?? 'https://copa.junge.invalid');
  if (url.searchParams.get('tab') === 'community') {
    return new URL(tabRoute('community', url.searchParams, url.hash), url.origin);
  }
  if (
    !CJ_LEAGUE_PUBLIC_ENABLED
    && (LEAGUE_TABS.has(url.searchParams.get('tab') ?? '')
      || ['ranking', 'destaques', 'clips'].includes(url.searchParams.get('view') ?? '')
      || /^SEASON_/.test(url.searchParams.get('season') ?? ''))
  ) {
    if (['ranking', 'destaques', 'clips'].includes(url.searchParams.get('view') ?? '')) url.searchParams.delete('view');
    url.searchParams.set('tab', 'cj7');
    url.searchParams.set('season', 'COPA_JUNGE_7');
  }
  return url;
}

export function isCj7Path(pathname: string | null | undefined): boolean {
  const path = (pathname || '').replace(/\/+$/, '') || '/';
  return CJ7_PATHS.some(route => path === route || path.startsWith(`${route}/`));
}

export function isPlayerDirectoryRoute(pathname: string | null | undefined): boolean {
  return /^\/player(?:\/|$)/.test(pathname || '');
}

/** Porta de isDashboardPage (#portal-ranking): no app Next o dashboard é a rota "/". */
export function isDashboardPath(pathname: string | null | undefined): boolean {
  return (pathname || '/').replace(/\/+$/, '') === '/';
}

export function seasonContext(season: PortalSeason | null | undefined): CompetitionContext {
  return season?.type === 'tournament' ? 'tournament' : 'league';
}

export function seasonForContext(
  seasons: readonly PortalSeason[],
  context: CompetitionContext,
): PortalSeason | null {
  const matches = seasons.filter(season => seasonContext(season) === context);
  return matches.find(season => season.status === 'active') || matches[0] || null;
}

export function resolvePortalSeason(
  seasons: readonly PortalSeason[],
  urlSeason: string,
  storedSeason: string,
): string {
  const valid = (key: string) => seasons.some(season => season.key === key);
  if (valid(urlSeason)) return urlSeason;
  if (valid(storedSeason)) return storedSeason;
  return seasons.find(season => season.status === 'active')?.key || seasons[0]?.key || '';
}

export function portalSeasonLabel(season: PortalSeason | null | undefined): string {
  const league = /^SEASON_(\d+)$/.exec(season?.key || '');
  return league ? `CJ League ${league[1]}` : season?.name || 'Copa Junge';
}

export function historyEditionIdFromSeasonKey(seasonKey: string | null | undefined): string {
  const match = /^COPA_JUNGE_([1-6])$/.exec(seasonKey || '');
  return match ? `cj${match[1]}` : '';
}

export function historySeasonKeyFromEditionId(editionId: string | null | undefined): string {
  const match = /^cj([1-7])$/i.exec(editionId || '');
  return match ? `COPA_JUNGE_${match[1]}` : '';
}

export function seasonTab(season: PortalSeason): string {
  if (season?.key === 'COPA_JUNGE_7') return 'cj7';
  return season?.type === 'tournament' ? 'grupos-playoffs' : 'ranking';
}

export function portalSeasonTab(season: PortalSeason, requestedTab: string | null | undefined): string {
  if (!CJ_LEAGUE_PUBLIC_ENABLED && season.type !== 'tournament') return 'cj7';
  const requested = requestedTab ?? '';
  const leagueTabs = ['ranking', 'destaques', 'global-stats'];
  if (season.type !== 'tournament') return leagueTabs.includes(requested) ? requested : 'ranking';
  if (['grupos-playoffs', 'matches'].includes(requested)) return requested;
  if (season.key === 'COPA_JUNGE_7') {
    return ['cj7', 'times', 'pickem', 'draft', 'community'].includes(requested) ? requested : 'cj7';
  }
  return season.key === 'COPA_JUNGE_6' && requested === 'cj6' ? 'cj6' : 'grupos-playoffs';
}

export function portalSeasonDestination(href: string, season: PortalSeason): string {
  const url = new URL(href, 'https://copa.junge.invalid');
  const historical = historyEditionIdFromSeasonKey(season.key);
  url.pathname = historical ? '/historico' : '/';
  url.searchParams.delete('ed');
  url.searchParams.delete('tab');
  if (historical) url.searchParams.set('ed', historical);
  else url.searchParams.set('tab', portalSeasonTab(season, null));
  url.searchParams.set('season', season.key);
  const fixed = publicCompetitionUrl(url.href);
  return `${fixed.pathname}${fixed.search}${fixed.hash}`;
}

export function seasonStatusLabel(status: string): string {
  return status === 'active' ? 'Em andamento' : status === 'upcoming' ? 'Não iniciada' : 'Finalizada';
}

export function isRouteActive(targetPath: string, pathname: string): boolean {
  const target = (targetPath || '/').replace(/\/+$/, '') || '/';
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  return target === path || path.startsWith(`${target}/`);
}

/** Porta de portalTabHref: href de tabs do dashboard ("?tab=slug&season=…"). */
export function portalTabHref(tab: string, seasonKey: string, seasons: readonly PortalSeason[]): string {
  const normalizedTab = normalizePortalTab(tab);
  const selected = seasons.find(item => item.key === seasonKey);
  const context = LEAGUE_TABS.has(normalizedTab) ? 'league' : 'tournament';
  const tabSeason = normalizedTab === 'cj6' ? 'COPA_JUNGE_6'
    : CJ7_TABS.has(normalizedTab) ? 'COPA_JUNGE_7'
      : selected && seasonContext(selected) === context ? seasonKey
        : seasonForContext(seasons, context)?.key || seasonKey;
  const search = new URLSearchParams();
  if (tabSeason) search.set('season', tabSeason);
  // Sem abas na Home: cada aba vira rota ou âncora (src/lib/tab-routes.ts).
  return tabRoute(normalizedTab, search);
}

/** Porta de syncPortalLinks para rotas não-tab (season pinned CJ7 em rotas CJ7). */
export function routeLinkHref(path: string, seasonKey: string, seasons: readonly PortalSeason[]): string {
  const url = new URL(path, 'https://copa.junge.invalid');
  const linkSeason = /^\/(?:apostuca|stats)(?:\/|$)/.test(url.pathname) ? 'COPA_JUNGE_7'
    : isCj7Path(url.pathname) ? seasonForContext(seasons, 'tournament')?.key ?? seasonKey
      : seasonKey;
  if (linkSeason) url.searchParams.set('season', linkSeason);
  else url.searchParams.delete('season');
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface PortalRouteState {
  tab: string;
  context: CompetitionContext;
  seasonKey: string;
}

/** Porta da resolução de estado de initializePortalHeader (boot + popstate). */
export function resolvePortalState(input: {
  seasons: readonly PortalSeason[];
  pathname: string;
  search: URLSearchParams;
  hash: string;
  storedSeason: string;
}): PortalRouteState {
  const { seasons, pathname, hash, storedSeason } = input;
  const search = input.search;
  const playerDirectoryRoute = isPlayerDirectoryRoute(pathname);
  const urlSeason = seasons.find(item => item.key === search.get('season')) ?? null;
  const fallbackTab = urlSeason && seasonContext(urlSeason) === 'league' ? 'ranking' : 'grupos-playoffs';
  const requestedTab = search.get('tab')
    || (isCj7Path(pathname) ? 'cj7' : search.has('s') || hash.startsWith('#s=') ? 'draft' : fallbackTab);
  const tabSeason = requestedTab === 'cj6' ? 'COPA_JUNGE_6' : CJ7_TABS.has(requestedTab) ? 'COPA_JUNGE_7' : '';
  const normalizedTab = normalizePortalTab(requestedTab);
  const context: CompetitionContext = playerDirectoryRoute && !search.has('tab')
    ? seasonContext(urlSeason || seasons.find(item => item.key === storedSeason) || seasonForContext(seasons, 'tournament'))
    : LEAGUE_TABS.has(normalizedTab) ? 'league' : 'tournament';
  const seasonParam = search.get('season');
  const seasonMatch = seasonParam?.match(/^COPA_JUNGE_([1-7])$/) ?? null;
  const historyEdition = pathname.replace(/\/+$/, '') === '/historico'
    ? historySeasonKeyFromEditionId(
      search.get('ed')
      || (seasonMatch ? `cj${seasonMatch[1]}` : !search.has('ed') ? 'cj6' : ''),
    )
    : '';
  const requestedSeason = historyEdition || tabSeason || seasonParam || (playerDirectoryRoute ? storedSeason : '');
  const requestedSeasonData = seasons.find(item => item.key === requestedSeason) ?? null;
  const contextualSeason = requestedSeasonData && seasonContext(requestedSeasonData) === context
    ? requestedSeasonData.key
    : seasonForContext(seasons, context)?.key ?? '';
  const seasonKey = resolvePortalSeason(seasons, contextualSeason || requestedSeason, storedSeason);
  return { tab: normalizedTab, context, seasonKey };
}
