'use client';

/**
 * Navegação contextual (nav.portal-nav) — porta fiel do header legado:
 *   - grupos CJ League (ranking|destaques|global-stats) e Copa Junge
 *     (grupos-playoffs|matches + Stats → /stats?season=COPA_JUNGE_7);
 *   - menus Comunidade (Pastola, Pick’ems, Apostuca, Rifas), Times (atalhos
 *     /times/{id}?season=COPA_JUNGE_7 com a MESMA fonte CJ7_TEAMS do legado) e
 *     Outros/CJ7 (Hub CJ7, Drafter, Simulador, Scout CJ7, Power Ranking);
 *   - seletores de edição (portal-edition-menu) substituem os labels do grupo
 *     conforme ensureEditionSelectors; slugs pickem/draft/community/times pinam
 *     COPA_JUNGE_7 e cj6 pinam COPA_JUNGE_6 (regra 2.2 do AGENTS.md);
 *   - grupo CJ League permanece no DOM e é ocultado fail-closed pelo CSS
 *     enquanto CJ_LEAGUE_PUBLIC_ENABLED=false;
 *   - aria-current por rota/tab idêntico ao markCurrentPage/markPortalTab.
 */

import { tabRoute } from '@/lib/tab-routes';
import Link from 'next/link';
import { ChartColumn, GitBranch, MessagesSquare, Shield, Swords, Target, Trophy } from 'lucide-react';
import { PortalMenu } from './portal-menu';
import { PortalApostucaIcon, PortalIcon, PortalPastucaIcon, PortalTicketIcon } from './PortalIcon';
import {
  CJ7_TEAMS,
  CJ_LEAGUE_PUBLIC_ENABLED,
  type CompetitionContext,
  type PortalSeason,
  isDashboardPath,
  isRouteActive,
  normalizePortalTab,
  portalSeasonLabel,
  portalSeasonTab,
  portalTabHref,
  routeLinkHref,
  seasonContext,
} from './portal-data';

export interface PortalNavProps {
  booted: boolean;
  seasons: readonly PortalSeason[];
  seasonKey: string;
  pathname: string;
  search: URLSearchParams;
  onSeasonSelect: (season: PortalSeason, options?: { tab?: string }) => void;
}

export function PortalNav({
  booted,
  seasons,
  seasonKey,
  pathname,
  search,
  onSeasonSelect,
}: PortalNavProps) {
  const isDashboard = isDashboardPath(pathname);
  const activeTab = normalizePortalTab(search.get('tab'));
  // Abas viraram rotas: ativo quando o pathname bate com a rota da aba (âncoras da Home não marcam).
  const tabActive = (tab: string) => {
    if (!booted) return false;
    const route = tabRoute(tab).split(/[?#]/)[0];
    if (route === '/') return isDashboard && tab === activeTab && !search.get('tab');
    return isRouteActive(route, pathname);
  };
  const routeActive = (path: string) => booted && !isDashboard && isRouteActive(path, pathname);

  const pinnedTabHref = (tab: string) => portalTabHref(tab, seasonKey, seasons);
  const tabHref = (tab: string) => (booted ? portalTabHref(tab, seasonKey, seasons) : tabRoute(tab));
  const linkHref = (path: string) => (booted ? routeLinkHref(path, seasonKey, seasons) : path);

  const leagueSeasons = seasons.filter(season => seasonContext(season) === 'league');
  const tournamentSeasons = seasons.filter(season => seasonContext(season) === 'tournament');

  const editionMenu = (editionContext: CompetitionContext) => {
    const contextSeasons = editionContext === 'league' ? leagueSeasons : tournamentSeasons;
    const current = contextSeasons.find(season => season.key === seasonKey) ?? contextSeasons[0] ?? null;
    const label = portalSeasonLabel(current);
    return (
      <PortalMenu
        panelId={`portal-editions-${editionContext}`}
        menuClassName="portal-nav-menu portal-edition-menu"
        toggleClassName={`portal-edition-toggle portal-nav-label portal-nav-label-${editionContext}`}
        toggleLabel={<span className="portal-edition-name">{label}</span>}
        toggleAriaLabel={`${editionContext === 'league' ? 'Selecionar temporada' : 'Selecionar edição'}: ${label}`}
        chevron="css"
        panelClassName="portal-edition-panel"
        panelRole="group"
        panelAriaLabel={editionContext === 'league' ? 'Temporadas da CJ League' : 'Edições da Copa Junge'}
        hoverOpen
        fixedPanel
        rovingFocus
      >
        {contextSeasons.map(season => (
          <button
            key={season.key}
            type="button"
            className="portal-menu-item portal-edition-option"
            data-season-key={season.key}
            aria-pressed={seasonKey === season.key ? 'true' : 'false'}
            onClick={() => onSeasonSelect(season, { tab: portalSeasonTab(season, search.get('tab')) })}
          >
            {portalSeasonLabel(season)}
          </button>
        ))}
      </PortalMenu>
    );
  };

  return (
    <nav className="shell portal-nav" id="portal-primary-navigation" aria-label="Áreas da competição">
      <div className="portal-nav-group portal-nav-group-league" role="group" aria-label="CJ League">
        {CJ_LEAGUE_PUBLIC_ENABLED && booted
          ? editionMenu('league')
          : <span className="portal-nav-label portal-nav-label-league" aria-hidden="true">CJ League</span>}
        <Link
          className="portal-tab portal-control-icon"
          data-portal-tab="ranking"
          href={tabHref('ranking')}
          aria-current={tabActive('ranking') ? 'page' : undefined}
        >
          <PortalIcon icon={Trophy} />Ranking
        </Link>
        <Link
          className="portal-tab"
          data-portal-tab="destaques"
          href={tabHref('destaques')}
          aria-current={tabActive('destaques') ? 'page' : undefined}
        >
          Destaques
        </Link>
        <Link
          className="portal-tab"
          data-portal-tab="global-stats"
          href={tabHref('global-stats')}
          aria-current={tabActive('global-stats') ? 'page' : undefined}
        >
          Stats Globais
        </Link>
      </div>
      <span className="portal-nav-divider" aria-hidden="true" />
      <div className="portal-nav-group portal-nav-group-tournament" role="group" aria-label="Copa Junge">
        {booted
          ? editionMenu('tournament')
          : <span className="portal-nav-label portal-nav-label-tournament" aria-hidden="true">Copa Junge</span>}
        <Link
          className="portal-tab portal-control-icon"
          data-portal-tab="grupos-playoffs"
          href={tabHref('grupos-playoffs')}
          aria-current={tabActive('grupos-playoffs') ? 'page' : undefined}
        >
          <PortalIcon icon={GitBranch} />Classificação &amp; Playoffs
        </Link>
        <Link
          className="portal-tab portal-control-icon"
          data-portal-tab="matches"
          href={tabHref('matches')}
          aria-current={tabActive('matches') ? 'page' : undefined}
        >
          <PortalIcon icon={Swords} />Partidas &amp; Clipes
        </Link>
        <Link
          className="portal-tab portal-control-icon"
          data-portal-route="/stats"
          href="/stats?season=COPA_JUNGE_7"
          prefetch={false}
          aria-current={routeActive('/stats') ? 'page' : undefined}
        >
          <PortalIcon icon={ChartColumn} />Stats
        </Link>
        <Link
          className="portal-tab portal-control-icon"
          data-portal-route="/rating-leo"
          href="/rating-leo"
          prefetch={false}
          aria-current={routeActive('/rating-leo') ? 'page' : undefined}
        >
          <PortalIcon icon={ChartColumn} />Rating Léo
        </Link>
        <Link
          className="portal-tab portal-control-icon"
          data-portal-tab="pickem"
          data-portal-route="/pickem"
          href={pinnedTabHref('pickem')}
          aria-current={tabActive('pickem') ? 'page' : undefined}
        >
          <PortalIcon icon={Target} />Pick’em
        </Link>
        <PortalMenu
          panelId="portal-community-menu"
          menuClassName="portal-nav-menu"
          toggleClassName="portal-control-icon"
          toggleLabel={<><PortalIcon icon={MessagesSquare} />Comunidade</>}
          chevron="css"
          hoverOpen
          fixedPanel
          active={routeActive('/fantasy') || routeActive('/apostuca') || routeActive('/rifas') || tabActive('pickem')}
        >
          <Link
            className="portal-menu-item portal-control-icon"
            data-portal-route="/fantasy"
            href={linkHref('/fantasy')}
            prefetch={false}
            aria-current={routeActive('/fantasy') ? 'page' : undefined}
          >
            <PortalPastucaIcon />Pastola
          </Link>
          <Link
            className="portal-menu-item portal-control-icon"
            data-portal-tab="pickem"
            href={pinnedTabHref('pickem')}
            hidden={booted && seasonKey !== 'COPA_JUNGE_7'}
            aria-current={tabActive('pickem') ? 'page' : undefined}
          >
            <PortalIcon icon={Target} />Pick’ems
          </Link>
          <Link
            className="portal-menu-item portal-control-icon"
            data-portal-route="/apostuca"
            href={linkHref('/apostuca')}
            prefetch={false}
            aria-current={routeActive('/apostuca') ? 'page' : undefined}
          >
            <PortalApostucaIcon />Apostuca
          </Link>
          <Link
            className="portal-menu-item portal-control-icon"
            data-portal-route="/rifas"
            href={linkHref('/rifas')}
            prefetch={false}
            aria-current={routeActive('/rifas') ? 'page' : undefined}
          >
            <PortalTicketIcon />Rifas
          </Link>
        </PortalMenu>
        {booted ? (
          <PortalMenu
            panelId="portal-team-shortcuts"
            menuClassName="portal-nav-menu portal-team-menu"
            toggleClassName="portal-team-menu-toggle portal-tab portal-control-icon"
            toggleLabel={<><PortalIcon icon={Shield} />Times</>}
            toggleAriaLabel="Abrir atalhos para os times da Copa Junge"
            toggleAriaCurrent={tabActive('times') ? 'page' : undefined}
            toggleDataTab="times"
            toggleDataRoute="/times"
            chevron="css"
            panelClassName="portal-team-shortcuts"
            panelRole="group"
            panelAriaLabel="Times da Copa Junge"
            hoverOpen
            fixedPanel
            active={tabActive('times') || CJ7_TEAMS.some(team => routeActive(`/times/${team.id}`))}
          >
            <Link
              className="portal-menu-item portal-team-shortcut"
              data-portal-tab="times"
              data-portal-route="/times"
              href={pinnedTabHref('times')}
              aria-current={tabActive('times') ? 'page' : undefined}
            >
              Todos os times
            </Link>
            {CJ7_TEAMS.map(team => (
              <Link
                key={team.id}
                className="portal-menu-item portal-team-shortcut"
                data-portal-route={`/times/${team.id}`}
                href={`/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7`}
                prefetch={false}
                aria-current={routeActive(`/times/${team.id}`) ? 'page' : undefined}
              >
                {team.logo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={team.logo} alt="" className="portal-menu-team-logo" width={18} height={18} loading="lazy" />
                ) : null}
                <span>{team.name}</span>
              </Link>
            ))}
          </PortalMenu>
        ) : (
          <Link
            className="portal-tab portal-control-icon"
            data-portal-tab="times"
            href={pinnedTabHref('times')}
          >
            <PortalIcon icon={Shield} />Times
          </Link>
        )}
        <PortalMenu
          panelId="portal-cj7-menu"
          menuClassName="portal-nav-menu"
          toggleLabel="Outros"
          chevron="css"
          hoverOpen
          fixedPanel
          active={tabActive('cj7') || tabActive('draft') || routeActive('/scout') || routeActive('/ranking-oficial') || routeActive('/simulador')}
        >
          <Link
            className="portal-menu-item"
            data-portal-tab="cj7"
            href={pinnedTabHref('cj7')}
            aria-current={tabActive('cj7') ? 'page' : undefined}
          >
            Hub CJ7
          </Link>
          <Link
            className="portal-menu-item"
            data-portal-tab="draft"
            href="/draft"
            aria-current={tabActive('draft') || routeActive('/draft') ? 'page' : undefined}
          >
            Drafter
          </Link>
          <Link
            className="portal-menu-item"
            data-portal-route="/simulador"
            href={linkHref('/simulador')}
            prefetch={false}
            aria-current={routeActive('/simulador') ? 'page' : undefined}
          >
            Simulador
          </Link>
          <Link
            className="portal-menu-item"
            data-portal-route="/scout"
            href={linkHref('/scout')}
            prefetch={false}
            aria-current={routeActive('/scout') ? 'page' : undefined}
          >
            Scout CJ7
          </Link>
          <Link
            className="portal-menu-item"
            data-portal-route="/ranking-oficial"
            href={linkHref('/ranking-oficial')}
            prefetch={false}
            aria-current={routeActive('/ranking-oficial') ? 'page' : undefined}
          >
            Power Ranking
          </Link>
        </PortalMenu>
      </div>
    </nav>
  );
}
