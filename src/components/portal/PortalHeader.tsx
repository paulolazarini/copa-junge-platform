'use client';
import { usePathname } from 'next/navigation';

/**
 * PortalHeader — porta React/Next (App Router) do header global do portal
 * Copa Junge / CJ League (modules/portal-header.js, 991 linhas).
 *
 * Estrutura DOM idêntica ao legado pós-boot:
 *   header.portal-header[data-competition-type][data-admin-authorized]
 *     > .shell.portal-bar (brand, seletor de contexto, controle de temporada,
 *       nav.portal-utilities com menu "Mais", "Entrar" e chip da conta)
 *     > button.portal-mobile-nav-toggle.shell (drawer mobile)
 *     > nav.shell.portal-nav#portal-primary-navigation (grupos por competição)
 *     > .portal-loading-bar (progressbar)
 *
 * Regras de isolamento (AGENTS.md 2.2) portadas:
 *   - CJ_LEAGUE_PUBLIC_ENABLED=false: CJ League oculto fail-closed via
 *     html[data-cj-league-public-enabled] + publicCompetitionUrl;
 *   - pickem/draft/community/times pinam COPA_JUNGE_7; cj6 pin COPA_JUNGE_6;
 *   - seleção de temporada persiste em localStorage "cj_selected_season"
 *     igual ao legado; sessão em "cj7_supabase_auth_session".
 *
 * Render em duas fases (hidratação segura): "booted" e a temporada persistida
 * vêm de useSyncExternalStore (snapshot de servidor vazio → snapshot de cliente
 * real), espelhando o HTML estático do legado pré-JS (select "Carregando
 * temporadas…", hrefs sem season) e aplicando o estado resolvido pós-boot sem
 * setState síncrono em efeito. seasonKey/contexto são DERIVADOS em render de
 * (rota + temporada persistida + seleção pendente); os efeitos só executam
 * efeitos colaterais (persistir season, sincronizar ?season= no URL).
 */

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { PortalMenu, PortalMenuRegistryContext, createPortalMenuRegistry } from './portal-menu';
import { PortalIcons8Icon } from './PortalIcon';
import { PortalNav } from './PortalNav';
import { PortalSeasonControl } from './PortalSeasonControl';
import { PortalAccountChip } from './PortalAccountChip';
import { PortalNotifications } from './PortalNotifications';
import { usePortalRoute } from './use-portal-route';
import { CJPortalLoading } from './portal-loading';
import { setHistoricalEntryGuard } from './HistoricalEntryBoundary';
import { isAdminSession, usePortalSession, verifyAdminSession } from './portal-session';
import {
  CJ_LEAGUE_PUBLIC_ENABLED,
  PORTAL_SEASONS,
  SEASON_STORAGE_KEY,
  type CompetitionContext,
  type PortalSeason,
  historyEditionIdFromSeasonKey,
  isDashboardPath,
  isPlayerDirectoryRoute,
  isRouteActive,
  portalSeasonDestination,
  portalTabHref,
  publicCompetitionUrl,
  resolvePortalState,
  routeLinkHref,
  seasonContext,
  seasonForContext,
  seasonTab,
} from './portal-data';

export interface PortalHeaderProps {
  /** Temporadas disponíveis; default PORTAL_SEASONS (merge portal-seasons + histórico). */
  seasons?: readonly PortalSeason[];
}

const SEASON_SELECTED_EVENT = 'cj7:season-selected';

const emptySubscribe = () => () => {};
const getSnapshotTrue = () => true;
const getSnapshotFalse = () => false;
const getServerSnapshotEmpty = () => '';

function subscribeStoredSeason(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(SEASON_SELECTED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(SEASON_SELECTED_EVENT, onChange);
  };
}

function getStoredSeason(): string {
  try { return localStorage.getItem(SEASON_STORAGE_KEY) || ''; } catch { return ''; }
}

function mainElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector('main')
    || document.querySelector('.portal-main')
    || document.querySelector('.shell');
}

// Rotas montadas do legado (LegacyMount) renderizam o header legado, do qual os
// módulos reais dependem (ids duplicados quebrariam modules/portal-header.js).
// Rotas que ainda montam o legado (com o header legado). /v fica sem header por spec (parte2 §5: rota mínima, sem nav global).
const LEGACY_MOUNTED_ROUTES = new Set(["/v"]);

export function PortalHeader(props: PortalHeaderProps) {
  const pathname = (usePathname() ?? "/").replace(/\/+$/, "") || "/";
  const first = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  if (LEGACY_MOUNTED_ROUTES.has(first) || first === "/enquete" || first === "/polls") return null;
  return <PortalHeaderInner {...props} />;
}

function PortalHeaderInner({ seasons = PORTAL_SEASONS }: PortalHeaderProps) {
  const router = useRouter();
  const route = usePortalRoute();

  if (
    (route.pathname === '/rewind' || route.pathname === '/wrapped') &&
    (route.search.get('view') === 'share' || route.search.get('share') === '1' || route.search.get('share') === 'card')
  ) {
    return null;
  }

  const session = usePortalSession();
  const registry = useMemo(() => createPortalMenuRegistry(), []);

  const headerRef = useRef<HTMLElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const authButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavOpenRef = useRef(false);

  // Boot (snapshot servidor=false/cliente=true) e temporada persistida.
  const booted = useSyncExternalStore(emptySubscribe, getSnapshotTrue, getSnapshotFalse);
  const storedSeason = useSyncExternalStore(subscribeStoredSeason, getStoredSeason, getServerSnapshotEmpty);
  // Seleção pendente: cobre o gap até router.replace refletir a nova season
  // (o legado usava history.pushState síncrono).
  const [pendingSeason, setPendingSeason] = useState('');
  const [adminAuthorized, setAdminAuthorized] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Estado derivado (porta de resolvePortalState em initializePortalHeader).
  const resolved = booted
    ? resolvePortalState({
      seasons,
      pathname: route.pathname,
      search: route.search,
      hash: route.hash,
      storedSeason,
    })
    : null;
  const pendingData = pendingSeason ? seasons.find(item => item.key === pendingSeason) : null;
  const seasonKey = pendingSeason || resolved?.seasonKey || '';
  const competitionContext: CompetitionContext = pendingData
    ? seasonContext(pendingData)
    : resolved?.context ?? 'tournament';

  const signedIn = Boolean(session?.access_token && session.user);

  useEffect(() => {
    mobileNavOpenRef.current = mobileNavOpen;
  }, [mobileNavOpen]);

  // Boot: flag fail-closed da CJ League (regra 2.2 do AGENTS.md).
  useEffect(() => {
    document.documentElement.dataset.cjLeaguePublicEnabled = String(CJ_LEAGUE_PUBLIC_ENABLED);
  }, []);

  // Persistência + sincronia de URL (porta de initializePortalHeader):
  // enforcement de publicCompetitionUrl, replaceState de season no dashboard,
  // restauração popstate/pageshow via re-resolução em cada mudança de rota.
  const pathname = route.pathname;
  const hash = route.hash;
  const searchString = route.search.toString();
  useEffect(() => {
    if (!booted || !seasonKey) return;
    const search = new URLSearchParams(searchString);
    const currentHash = hash || window.location.hash;
    const current = `${pathname}${search.toString() ? `?${search.toString()}` : ''}${currentHash}`;
    const selectedSeason = seasons.find(item => item.key === seasonKey);
    if (
      selectedSeason
      && historyEditionIdFromSeasonKey(seasonKey)
      && ['/', '/classificacao', '/partidas'].includes(pathname)
    ) {
      setHistoricalEntryGuard(historyEditionIdFromSeasonKey(seasonKey));
      router.replace(portalSeasonDestination(window.location.href, selectedSeason), { scroll: false });
      return;
    }
    setHistoricalEntryGuard(null);
    const fixed = publicCompetitionUrl(current, window.location.origin);
    const fixedHref = `${fixed.pathname}${fixed.search}${fixed.hash}`;
    if (fixedHref !== current) {
      router.replace(fixedHref, { scroll: false });
      return;
    }
    try { localStorage.setItem(SEASON_STORAGE_KEY, seasonKey); } catch { /* storage indisponível */ }
    if (!pendingSeason && !isPlayerDirectoryRoute(pathname) && search.get('season') !== seasonKey) {
      search.set('season', seasonKey);
      router.replace(`${pathname}?${search.toString()}${currentHash}`, { scroll: false });
    }
  }, [booted, seasonKey, pendingSeason, pathname, hash, searchString, router, seasons]);

  // Seleção pendente consumida: URL do dashboard refletiu a nova season (ou a
  // navegação saiu do dashboard) — volta a derivar da URL. A limpeza é adiada
  // por um microtask (react-hooks/set-state-in-effect) e é idempotente: enquanto
  // pendente e URL ainda divergem, o valor derivado já coincide com a seleção.
  useEffect(() => {
    if (!pendingSeason) return;
    if (!isDashboardPath(pathname) || new URLSearchParams(searchString).get('season') === pendingSeason) {
      queueMicrotask(() => setPendingSeason(''));
    }
  }, [pendingSeason, pathname, searchString]);

  // Seleção de temporada (porta unificada dos handlers de change do select,
  // edição e seletor de contexto do legado).
  const selectSeason = (target: PortalSeason | null | undefined, options?: { tab?: string }) => {
    if (!target || target.key === seasonKey) return;
    try { localStorage.setItem(SEASON_STORAGE_KEY, target.key); } catch { /* storage indisponível */ }
    window.dispatchEvent(new Event(SEASON_SELECTED_EVENT));
    const { pathname } = route;
    if (isPlayerDirectoryRoute(pathname)) {
      const search = new URLSearchParams(searchString);
      search.delete('season');
      const query = search.toString();
      router.replace(`${pathname}${query ? `?${query}` : ''}${route.hash}`, { scroll: false });
      return;
    }
    const historical = historyEditionIdFromSeasonKey(target.key);
    if (historical) {
      window.location.assign(portalSeasonDestination(window.location.href, target));
      return;
    }
    if (isDashboardPath(pathname)) {
      setPendingSeason(target.key);
      const search = new URLSearchParams(searchString);
      search.set('season', target.key);
      if (options?.tab) search.set('tab', options.tab);
      router.replace(`/?${search.toString()}${route.hash}`, { scroll: false });
      return;
    }
    window.location.assign(portalSeasonDestination(window.location.href, target));
  };

  // Administração: item Admin visível apenas para sessão admin verificada
  // (porta de syncAdminNavigation / verifyAdminSession).
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!isAdminSession(session)) {
        setAdminAuthorized(false);
        return;
      }
      const authorized = await verifyAdminSession(session);
      if (!cancelled) setAdminAuthorized(authorized);
    };
    void run();
    return () => { cancelled = true; };
  }, [session]);

  // Loading bar (porta de CJPortalLoading): eventos públicos aplicam
  // .is-loading no header, body.is-fetching e main[aria-busy].
  useEffect(() => {
    const onStart = () => {
      setIsLoading(true);
      document.body.classList.add('is-fetching');
      mainElement()?.setAttribute('aria-busy', 'true');
    };
    const onStop = () => {
      setIsLoading(false);
      document.body.classList.remove('is-fetching');
      mainElement()?.removeAttribute('aria-busy');
    };
    window.addEventListener('cj7:loading-start', onStart);
    window.addEventListener('cj7:loading-stop', onStop);
    (window as typeof window & { CJPortalLoading?: typeof CJPortalLoading }).CJPortalLoading = CJPortalLoading;
    return () => {
      window.removeEventListener('cj7:loading-start', onStart);
      window.removeEventListener('cj7:loading-stop', onStop);
      document.body.classList.remove('is-fetching');
    };
  }, []);

  // Listeners globais de menu (porta de initializeMenus): clique fora,
  // focusin, Escape (menu → drawer), scroll fecha menus de navegação e
  // cj7:portal-panel-open fecha os demais (contrato público do legado).
  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('.portal-menu')) return;
      registry.controllers().forEach(controller => {
        const restore = controller.restoreFocusOnOutsideClose
          && controller.isOpen()
          && Boolean(controller.node?.contains(document.activeElement));
        controller.close(restore ? { focusToggle: true } : undefined);
      });
    };
    const onDocumentFocusIn = (event: FocusEvent) => {
      const focused = (event.target as HTMLElement | null)?.closest?.('.portal-menu') ?? null;
      registry.controllers().forEach(controller => {
        if (controller.node !== focused) controller.close();
      });
    };
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const target = event.target as HTMLElement | null;
      const within = target?.closest?.('.portal-menu') ?? null;
      const openController = registry.controllers().find(controller => controller.node === within && controller.isOpen())
        || registry.controllers().find(controller => controller.isOpen());
      if (openController) {
        event.preventDefault();
        openController.close({ focusToggle: true });
        return;
      }
      if (mobileNavOpenRef.current) {
        event.preventDefault();
        setMobileNavOpen(false);
        mobileToggleRef.current?.focus();
      }
    };
    const onWindowScroll = () => {
      registry.controllers().forEach(controller => {
        if (controller.hoverOpen) controller.close();
      });
    };
    const onPanelOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      registry.controllers().forEach(controller => {
        if (controller.panelId !== detail?.id) controller.close();
      });
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('focusin', onDocumentFocusIn);
    document.addEventListener('keydown', onDocumentKeyDown);
    window.addEventListener('scroll', onWindowScroll, { passive: true });
    window.addEventListener('cj7:portal-panel-open', onPanelOpen);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('focusin', onDocumentFocusIn);
      document.removeEventListener('keydown', onDocumentKeyDown);
      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('cj7:portal-panel-open', onPanelOpen);
    };
  }, [registry]);

  // Drawer fecha ao voltar ao header desktop (porta de ensureMobileNavigationControl).
  useEffect(() => {
    const query = window.matchMedia('(min-width: 901px)');
    const onChange = () => {
      if (!query.matches) return;
      const focusWasInside = mobileNavOpenRef.current || Boolean(headerRef.current?.contains(document.activeElement));
      registry.controllers().forEach(controller => controller.close());
      setMobileNavOpen(false);
      if (focusWasInside) queueMicrotask(() => headerRef.current?.querySelector<HTMLAnchorElement>('.portal-brand')?.focus());
    };
    query.addEventListener('change', onChange);
    window.addEventListener('resize', onChange);
    onChange();
    return () => {
      query.removeEventListener('change', onChange);
      window.removeEventListener('resize', onChange);
    };
  }, [registry]);

  const brandHref = booted ? routeLinkHref('/', seasonKey, seasons) : '/';
  const maisRouteActive = (path: string) => booted && !isDashboardPath(route.pathname) && isRouteActive(path, route.pathname);
  const maisTabActive = (tab: string) => booted && tab === 'cj6' && route.pathname.startsWith('/historico') && route.search.get('ed') === 'cj6';
  const linkHref = (path: string) => (booted ? routeLinkHref(path, seasonKey, seasons) : path);

  const headerClassName = `portal-header${isLoading ? ' is-loading' : ''}${mobileNavOpen ? ' is-mobile-nav-open' : ''}`;

  return (
    <PortalMenuRegistryContext.Provider value={registry}>
      <header
        ref={headerRef}
        className={headerClassName}
        data-competition-type={booted ? competitionContext : undefined}
        data-admin-authorized={booted ? (adminAuthorized ? 'true' : 'false') : undefined}
      >
        <div className="shell portal-bar">
          <Link className="portal-brand" href={brandHref} aria-label="Copa Junge · início">
            <img className="portal-logo" src="/assets/CJL-logo-color-s1.png" alt="CJ" width={54} height={54} />
            <span>
              <strong className="font-display">Copa Junge</strong>
              <span className="portal-kicker">A casa dos bagres</span>
            </span>
          </Link>
          {/* Seletor de contexto: só com CJ League pública (a opção Copa Junge está oculta por CSS; sem opções visíveis o contêiner vazio aparecia como um "ponto" ao lado do título). */}
          {CJ_LEAGUE_PUBLIC_ENABLED && (
          <div className="portal-context-switcher" role="group" aria-label="Competição">
              <button
                className="portal-context-option"
                data-competition-context="league"
                type="button"
                aria-pressed={booted ? competitionContext === 'league' : false}
                disabled={!seasonForContext(seasons, 'league')}
                onClick={() => {
                  const target = seasonForContext(seasons, 'league');
                  if (target) selectSeason(target, { tab: seasonTab(target) });
                }}
              >
                CJ League
              </button>
              <button
                className="portal-context-option"
                data-competition-context="tournament"
                type="button"
                aria-pressed={booted ? competitionContext === 'tournament' : false}
                disabled={!seasonForContext(seasons, 'tournament')}
                onClick={() => {
                  const target = seasonForContext(seasons, 'tournament');
                  if (target) selectSeason(target, { tab: seasonTab(target) });
                }}
              >
                Copa Junge
              </button>
            </div>
          )}
          <PortalSeasonControl
            booted={booted}
            seasons={seasons}
            seasonKey={seasonKey}
            context={competitionContext}
            onSelectSeason={selectSeason}
          />
          <Link
            href={linkHref('/rewind')}
            className={`portal-rewind-cta ${route.pathname === '/rewind' || route.pathname === '/wrapped' ? 'is-active' : ''}`}
            aria-label="CJ Rewind · Retrospectiva da Fase de Grupos da Copa Junge 7"
            prefetch={false}
          >
            <Sparkles className="portal-rewind-cta-icon" size={16} aria-hidden="true" />
            <span className="portal-rewind-cta-label">
              <strong className="portal-rewind-cta-title">CJ REWIND</strong>
              <span className="portal-rewind-cta-badge">FASE DE GRUPOS</span>
            </span>
          </Link>
          <nav className="portal-utilities" aria-label="Ferramentas">
            <PortalMenu
              panelId="portal-more-menu"
              chevron="lucide"
              toggleLabel="Mais"
              focusToggleOnTabItemActivate={booted && isDashboardPath(route.pathname)}
              active={
                maisRouteActive('/historico')
                || maisTabActive('cj6')
                || maisRouteActive('/player')
                || maisRouteActive('/suporte')
                || maisRouteActive('/wrapped')
                || maisRouteActive('/rewind')
                || maisRouteActive('/admin')
              }
            >
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-route="/historico"
                href={linkHref('/historico')}
                prefetch={false}
                aria-current={maisRouteActive('/historico') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="time-machine" />Histórico das Copas
              </Link>
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-tab="cj6"
                href={portalTabHref('cj6', seasonKey, seasons)}
                aria-current={maisTabActive('cj6') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="home" />Hub CJ6
              </Link>
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-route="/player"
                href={linkHref('/player')}
                prefetch={false}
                aria-current={maisRouteActive('/player') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="user-male-circle" />Perfil de Jogador
              </Link>
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-route="/suporte"
                href={linkHref('/suporte')}
                prefetch={false}
                aria-current={maisRouteActive('/suporte') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="headset" />Suporte
              </Link>
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-route="/rewind"
                href={linkHref('/rewind')}
                prefetch={false}
                aria-current={maisRouteActive('/rewind') || maisRouteActive('/wrapped') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="gift" />Rewind CJ7
              </Link>
              <Link
                className="portal-menu-item portal-control-icon"
                data-portal-route="/admin"
                href={linkHref('/admin')}
                prefetch={false}
                aria-current={maisRouteActive('/admin') ? 'page' : undefined}
              >
                <PortalIcons8Icon name="administrator-male" />Admin
              </Link>
            </PortalMenu>
            <button
              className="text-button"
              id="auth-nav-btn"
              type="button"
              ref={authButtonRef}
              style={{ display: signedIn ? 'none' : undefined }}
              onClick={() => {
                window.dispatchEvent(new CustomEvent('cj7:auth-request', { detail: { mode: 'login' } }));
              }}
            >
              Entrar
            </button>
            {booted ? (
              <PortalNotifications
                signedIn={signedIn}
                onLoginRequest={() => window.dispatchEvent(new CustomEvent('cj7:auth-request', { detail: { mode: 'login' } }))}
              />
            ) : null}
            <PortalAccountChip
              booted={booted}
              signedIn={signedIn}
              session={session}
              seasonKey={seasonKey}
              pathname={route.pathname}
              authButtonRef={authButtonRef}
            />
          </nav>
        </div>
        <button
          ref={mobileToggleRef}
          className="portal-mobile-nav-toggle shell"
          type="button"
          aria-expanded={mobileNavOpen}
          aria-controls="portal-primary-navigation"
          onClick={() => setMobileNavOpen(open => !open)}
        >
          <span className="portal-mobile-nav-label">Navegação do portal</span>
          <span className="portal-mobile-nav-state">{mobileNavOpen ? 'Fechar' : 'Abrir'}</span>
          <span className="portal-mobile-nav-glyph" aria-hidden="true"><i></i><i></i><i></i></span>
        </button>
        <PortalNav
          booted={booted}
          seasons={seasons}
          seasonKey={seasonKey}
          pathname={route.pathname}
          search={route.search}
          onSeasonSelect={selectSeason}
        />
        <div className="portal-loading-bar" role="progressbar" aria-hidden="true"><span></span></div>
      </header>
    </PortalMenuRegistryContext.Provider>
  );
}

export default PortalHeader;
