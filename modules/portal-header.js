import './auth-recovery-route.js';
import './auth-modal.js';
import {historyEditionIdFromSeasonKey, portalSeasonLabel, portalSeasonDestination, portalSeasonTab} from './portal-editions.mjs';
export {historyEditionIdFromSeasonKey} from './portal-editions.mjs';
import {CJ_LEAGUE_PUBLIC_ENABLED, isPublicSeason, publicPortalTab, initializePublicCompetitionVisibility} from './competition-visibility.mjs';
import {CJ7_TEAMS} from './pickem-core.mjs';
import {isAdminSession, verifyAdminSession} from './admin-access.js';
import {readSession, monitorSession, signOutSession} from '../services/auth-session.js';
import {getEditions} from '../services/copa-history.js';
import {initPortalNotifications} from './portal-notifications.js';
import {syncCJ7Sponsors} from './cj7-sponsors.mjs';
import {createIconElement} from './icons.js';
import {CJ7_PINNED_SLUGS} from './cj7-pinned-routes.mjs';

export const PORTAL_SECTION_ICONS = Object.freeze({
  community:'messages-square', times:'shield', pickem:'target', stats:'chart-column',
  pastola:'/assets/icons/pastola-cartola.png', apostuca:'/assets/icons/pastuca-vs-pastuca.png', rifas:'ticket',
});

export const PORTAL_TABS = Object.freeze([
  'ranking', 'destaques', 'global-stats', 'grupos-playoffs', 'matches',
  'pickem', 'draft', 'community', 'times',
]);
const PORTAL_HUB_TABS = new Set(['cj7', 'cj6']);
const CJ7_TABS = new Set(CJ7_PINNED_SLUGS);
const SEASON_STORAGE_KEY = 'cj_selected_season';
const AUTH_STORAGE_KEY = 'cj7_supabase_auth_session';
const LEAGUE_TABS = new Set(['ranking', 'destaques', 'global-stats']);
const isPlayerDirectoryRoute = pathname => /^\/player(?:\/|$)/.test(pathname || '');
const CJ7_PATHS = [
  '/scout', '/ranking-oficial', '/draft', '/simulador', '/fantasy', '/pickem', '/apostuca', '/rifas', '/times', '/stats', '/rating-leo',
  '/antes-compartilhamento.html', '/original.html', '/preferencias.html', '/conta', '/historico',
];

// Shared insertion keeps the Stats entry identical across all canonical headers.
function ensureStatsNavigation() {
  const group = document.querySelector('.portal-nav-group-tournament');
  if (!group || group.querySelector('[data-portal-route="/stats"]')) return;
  const link = document.createElement('a');
  link.className = 'portal-tab';
  link.dataset.portalRoute = '/stats';
  link.href = '/stats?season=COPA_JUNGE_7';
  link.textContent = 'Stats';
  const matches = group.querySelector('[data-portal-tab="matches"]');
  if (matches) matches.after(link); else group.append(link);
}

function syncAccountNavigation() {
  const button = document.getElementById('auth-nav-btn');
  const chip = document.getElementById('user-nav-chip');
  const name = document.getElementById('user-nav-email');
  if (!button || !chip || !name) return;
  if (!document.getElementById('portal-notifications-slot')) {
    const slot = document.createElement('div');
    slot.id = 'portal-notifications-slot';
    chip.before(slot);
  }
  initPortalNotifications({slot:document.getElementById('portal-notifications-slot')});
  if (!chip.querySelector('#portal-account-toggle')) {
    name.remove();
    chip.className = 'portal-user-chip portal-menu portal-account-menu';
    chip.innerHTML = `<button id="portal-account-toggle" class="portal-menu-toggle portal-account-toggle" type="button" aria-label="Abrir menu da conta" aria-expanded="false" aria-controls="portal-account-panel">
      <img class="portal-account-avatar" alt="" width="32" height="32" hidden>
      <span class="portal-account-initial" aria-hidden="true"></span>
    </button>
    <div id="portal-account-panel" class="portal-menu-panel portal-account-panel" role="group" aria-label="Menu da conta" hidden>
      <div class="portal-account-identity"><strong class="portal-account-name"></strong><span class="portal-account-email"></span></div>
      <a class="portal-menu-item" href="/conta">Minha conta</a>
      <div class="portal-account-separator" role="separator"></div>
      <button class="portal-menu-item portal-account-signout" type="button">Sair</button>
    </div>`;
    name.hidden = true;
    chip.append(name);
    addPortalIcon(chip.querySelector('a'), 'user-round');
    chip.querySelector('.portal-account-signout').addEventListener('click', () => {
      setMenuOpen(chip, false);
      void signOutSession();
      button.focus();
    });
    chip.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      setMenuOpen(chip, true);
      const items = [...chip.querySelectorAll('.portal-menu-item')];
      const current = items.indexOf(document.activeElement);
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowUp' ? (current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length)
          : (current + 1) % items.length;
      items[index]?.focus();
    });
    initializeMenus();
  }
  chip.removeAttribute('style');
  const session = readSession();
  const user = session?.user;
  const signedIn = Boolean(session?.access_token && user);
  const identityChanged = chip.dataset.accountId !== (user?.id || '');
  const restoreFocus = chip.contains(document.activeElement) && (!signedIn || identityChanged);
  if (!signedIn || identityChanged) setMenuOpen(chip, false);
  chip.dataset.accountId = user?.id || '';
  button.style.display = signedIn ? 'none' : '';
  chip.style.display = signedIn ? 'inline-flex' : 'none';
  const metadata = user?.user_metadata || {};
  const displayName = String(metadata.username || user?.email?.split('@')[0] || 'Conta').trim();
  chip.querySelector('.portal-account-name').textContent = signedIn ? displayName : '';
  chip.querySelector('.portal-account-email').textContent = signedIn ? user.email || '' : '';
  name.textContent = signedIn ? displayName : '';
  const initial = chip.querySelector('.portal-account-initial');
  initial.textContent = signedIn ? (displayName[0] || 'C').toLocaleUpperCase('pt-BR') : '';
  initial.hidden = false;
  const avatar = chip.querySelector('.portal-account-avatar');
  const avatarUrl = metadata.steam_avatar_url;
  let validAvatar = false;
  try {
    const url = new URL(avatarUrl);
    validAvatar = signedIn && url.protocol === 'https:' && !url.username && !url.password && url.hostname.endsWith('.steamstatic.com');
  } catch {}
  avatar.hidden = true;
  avatar.onload = () => {
    if (chip.dataset.accountId !== user?.id || avatar.getAttribute('src') !== avatarUrl) return;
    avatar.hidden = false;
    initial.hidden = true;
  };
  avatar.onerror = () => { avatar.hidden = true; initial.hidden = false; };
  if (!validAvatar) avatar.removeAttribute('src');
  else if (avatar.getAttribute('src') === avatarUrl && avatar.complete && avatar.naturalWidth > 0) {
    avatar.hidden = false;
    initial.hidden = true;
  } else if (avatar.getAttribute('src') !== avatarUrl) avatar.src = avatarUrl;
  if (restoreFocus) (signedIn ? chip.querySelector('#portal-account-toggle') : button).focus();
}

let adminNavigationRequest = 0;

async function syncAdminNavigation() {
  const header = document.querySelector('.portal-header');
  if (!header) return;
  const request = ++adminNavigationRequest;
  header.dataset.adminAuthorized = 'false';
  const session = readSession();
  if (!isAdminSession(session)) return;
  if (await verifyAdminSession(session) && request === adminNavigationRequest) {
    header.dataset.adminAuthorized = 'true';
  }
}

let activeLoadingCount = 0;
let loadingStopTimer = null;

export function ensurePortalLoadingBar() {
  if (typeof document === 'undefined') return null;
  const header = document.querySelector('.portal-header');
  if (!header) return null;
  let bar = header.querySelector('.portal-loading-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'portal-loading-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<span></span>';
    header.appendChild(bar);
  }
  return bar;
}

export const CJPortalLoading = {
  start(label = '') {
    if (typeof document === 'undefined') return;
    if (loadingStopTimer) {
      clearTimeout(loadingStopTimer);
      loadingStopTimer = null;
    }
    activeLoadingCount++;
    const header = document.querySelector('.portal-header');
    if (header) {
      ensurePortalLoadingBar();
      header.classList.add('is-loading');
    }
    const main = document.querySelector('main') || document.querySelector('.portal-main') || document.querySelector('.shell');
    if (main) {
      main.setAttribute('aria-busy', 'true');
    }
    document.body?.classList.add('is-fetching');
    if (label && typeof window !== 'undefined' && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent('cj7:loading-start', { detail: { label } }));
    }
  },
  stop() {
    if (typeof document === 'undefined') return;
    activeLoadingCount = Math.max(0, activeLoadingCount - 1);
    if (activeLoadingCount === 0) {
      if (loadingStopTimer) clearTimeout(loadingStopTimer);
      loadingStopTimer = setTimeout(() => {
        if (activeLoadingCount === 0) {
          const header = document.querySelector('.portal-header');
          if (header) {
            header.classList.remove('is-loading');
          }
          const main = document.querySelector('main') || document.querySelector('.portal-main') || document.querySelector('.shell');
          if (main) {
            main.removeAttribute('aria-busy');
          }
          document.body?.classList.remove('is-fetching');
          if (typeof window !== 'undefined' && window.dispatchEvent) {
            window.dispatchEvent(new CustomEvent('cj7:loading-stop'));
          }
        }
      }, 160);
    }
  },
  async wrap(promise, label = '') {
    this.start(label);
    try {
      return await promise;
    } finally {
      this.stop();
    }
  }
};

if (typeof window !== 'undefined') {
  window.CJPortalLoading = CJPortalLoading;
  ensurePortalLoadingBar();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => ensurePortalLoadingBar());
  }
  monitorSession();
  syncAdminNavigation();
  window.addEventListener('storage', event => {
    if (event.key === AUTH_STORAGE_KEY || event.key === null) {
      syncAccountNavigation();
      syncAdminNavigation();
    }
  });
  window.addEventListener('cj7:account-updated', () => {
    syncAccountNavigation();
    syncAdminNavigation();
  });
}

export function normalizePortalTab(tab) {
  return publicPortalTab(PORTAL_TABS.includes(tab) || PORTAL_HUB_TABS.has(tab) ? tab : 'ranking');
}

export function resolvePortalSeason(seasons, urlSeason, storedSeason) {
  const valid = key => seasons.some(season => season.key === key);
  if (valid(urlSeason)) return urlSeason;
  if (valid(storedSeason)) return storedSeason;
  return seasons.find(season => season.status === 'active')?.key || seasons[0]?.key || '';
}

export function mergePortalSeasonsWithHistory(seasons = [], editions = []) {
  const merged = new Map(seasons.map(season => [season.key, {...season}]));
  for (const edition of editions) {
    const number = Number(edition.order);
    if (!Number.isInteger(number) || number < 1 || number > 7) continue;
    const key = `COPA_JUNGE_${number}`;
    const existing = merged.get(key) || {};
    merged.set(key, {
      ...existing,
      key,
      name: edition.name,
      description: existing.description || 'Edição disponível no arquivo histórico oficial.',
      status: ['ongoing','active'].includes(edition.status) ? 'active' : edition.status === 'upcoming' ? 'upcoming' : 'finished',
      order: 9 - number,
      type: 'tournament',
      historyEditionId: edition.id
    });
  }
  return [...merged.values()].sort((a, b) => a.order - b.order);
}

export function historySeasonKeyFromEditionId(editionId) {
  const match = /^cj([1-7])$/i.exec(editionId || '');
  return match ? `COPA_JUNGE_${match[1]}` : '';
}

export function reflectPortalSeasonSelection(season) {
  if (typeof document === 'undefined' || !season?.key) return;
  const select = document.getElementById('portal-season');
  if (select) select.value = season.key;
  setSeasonStatus(season);
}

export function portalTabHref(href, tab, season, origin, seasons = []) {
  const url = new URL(href, origin);
  const normalizedTab = normalizePortalTab(tab);
  const selected = seasons.find(item => item.key === season);
  const context = LEAGUE_TABS.has(normalizedTab) ? 'league' : 'tournament';
  const tabSeason = normalizedTab === 'cj6' ? 'COPA_JUNGE_6'
    : CJ7_TABS.has(normalizedTab) ? 'COPA_JUNGE_7'
      : selected && seasonContext(selected) === context ? season
        : seasonForContext(seasons, context)?.key || season;
  url.pathname = '/';
  url.searchParams.set('tab', normalizedTab);
  if (tabSeason) url.searchParams.set('season', tabSeason);
  else url.searchParams.delete('season');
  return `${url.pathname}${url.search}${url.hash}`;
}

function isDashboardPage() {
  return Boolean(document.getElementById('portal-ranking'));
}

function isCj7Page(pathname = location.pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return CJ7_PATHS.some(route => path === route || path.startsWith(`${route}/`));
}

function setMenuOpen(menu, open) {
  const trigger = menu.querySelector('.portal-menu-toggle');
  const panel = document.getElementById(trigger?.getAttribute('aria-controls'));
  if (!trigger || !panel) return;
  const editionMenu = menu.classList.contains('portal-edition-menu');
  const inlineEditionMenu = editionMenu && window.matchMedia('(max-width: 900px)').matches;
  if (editionMenu && typeof panel.showPopover === 'function') {
    if (inlineEditionMenu) {
      if (panel.matches(':popover-open')) panel.hidePopover();
      panel.removeAttribute('popover');
      panel.style.removeProperty('left');
      panel.style.removeProperty('top');
    } else panel.setAttribute('popover', 'manual');
  }
  if (open) window.dispatchEvent(new CustomEvent('cj7:portal-panel-open', {detail: {id: panel.id}}));
  trigger.setAttribute('aria-expanded', String(open));
  if (panel.hasAttribute('popover') && typeof panel.showPopover === 'function') {
    if (open) {
      panel.hidden = false;
      if (!panel.matches(':popover-open')) panel.showPopover();
    } else {
      if (panel.matches(':popover-open')) panel.hidePopover();
      panel.hidden = true;
    }
  } else panel.hidden = !open;
  if (open && menu.classList.contains('portal-nav-menu') && !inlineEditionMenu) {
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth || 240;
    panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    panel.style.top = `${rect.bottom}px`;
  }
  menu.classList.toggle('is-open', open);
}

function setMobileNavigationOpen(header, button, open) {
  if (!header || !button) return;
  header.classList.toggle('is-mobile-nav-open', open);
  button.setAttribute('aria-expanded', String(open));
  const state = button.querySelector('.portal-mobile-nav-state');
  if (state) state.textContent = open ? 'Fechar' : 'Abrir';
  if (!open) {
    header.querySelectorAll('.portal-nav .portal-menu').forEach(menu => setMenuOpen(menu, false));
  }
}

function ensureMobileNavigationControl() {
  const header = document.querySelector('.portal-header');
  const nav = header?.querySelector('.portal-nav');
  const bar = header?.querySelector('.portal-bar');
  if (!header || !nav || !bar) return null;

  if (!nav.id) nav.id = 'portal-primary-navigation';
  let button = header.querySelector('.portal-mobile-nav-toggle');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'portal-mobile-nav-toggle shell';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', nav.id);
    button.innerHTML = '<span class="portal-mobile-nav-label">Navegação do portal</span><span class="portal-mobile-nav-state">Abrir</span><span class="portal-mobile-nav-glyph" aria-hidden="true"><i></i><i></i><i></i></span>';
    bar.after(button);
    button.addEventListener('click', () => {
      setMobileNavigationOpen(header, button, button.getAttribute('aria-expanded') !== 'true');
    });
  }

  if (header.dataset.mobileNavKeyboardBound !== 'true') {
    header.dataset.mobileNavKeyboardBound = 'true';
    header.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !header.classList.contains('is-mobile-nav-open')) return;
      if (event.target.closest?.('.portal-menu.is-open')) return;
      event.preventDefault();
      event.stopPropagation();
      setMobileNavigationOpen(header, button, false);
      button.focus();
    });
    const desktopQuery = window.matchMedia('(min-width: 901px)');
    const closeAtDesktop = () => {
      if (!desktopQuery.matches) return;
      const focusWasInside = header.classList.contains('is-mobile-nav-open') || header.contains(document.activeElement);
      setMobileNavigationOpen(header, button, false);
      if (focusWasInside) queueMicrotask(() => header.querySelector('.portal-brand')?.focus());
    };
    desktopQuery.addEventListener?.('change', closeAtDesktop);
    window.addEventListener('resize', closeAtDesktop);
    closeAtDesktop();
  }
  return button;
}

function addPortalIcon(element, name) {
  if (!element || element.querySelector(':scope > .cj-icon')) return;
  const icon = createIconElement(name);
  element.prepend(icon);
  element.classList.add('portal-control-icon');
}

function decoratePortalIcons() {
  const tabIcons = {
    ranking: 'trophy',
    matches: 'swords',
    'grupos-playoffs': 'git-branch',
    pickem: PORTAL_SECTION_ICONS.pickem,
    draft: 'users-round',
    times: PORTAL_SECTION_ICONS.times,
  };
  document.querySelectorAll('.portal-header [data-portal-tab]').forEach(link => {
    const icon = tabIcons[link.dataset.portalTab];
    if (icon) addPortalIcon(link, icon);
  });
  const routeIcons = {
    '/stats': PORTAL_SECTION_ICONS.stats,
    '/fantasy': PORTAL_SECTION_ICONS.pastola,
    '/apostuca': PORTAL_SECTION_ICONS.apostuca,
    '/rifas': PORTAL_SECTION_ICONS.rifas,
    '/player': 'user-round',
    '/historico': 'rotate-ccw-clock',
  };
  document.querySelectorAll('.portal-header a[href]').forEach(link => {
    const route = link.dataset.portalRoute || new URL(link.href, location.origin).pathname;
    const icon = Object.entries(routeIcons).find(([prefix]) => route === prefix || route?.startsWith(`${prefix}/`))?.[1];
    if (icon) addPortalIcon(link, icon);
  });
  const community = document.getElementById('portal-community-menu')?.closest('.portal-menu')?.querySelector('.portal-menu-toggle');
  addPortalIcon(community, PORTAL_SECTION_ICONS.community);
}

function initializeTeamShortcuts() {
  const group = document.querySelector('.portal-nav-group-tournament');
  const link = group?.querySelector('[data-portal-tab="times"]');
  if (!group || !link || link.parentElement.classList.contains('portal-team-menu')) return;

  const menu = document.createElement('div');
  menu.className = 'portal-menu portal-nav-menu portal-team-menu';
  const toggle = document.createElement('button');
  toggle.className = 'portal-menu-toggle portal-team-menu-toggle portal-tab';
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Abrir atalhos para os times da Copa Junge');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'portal-team-shortcuts');
  toggle.dataset.portalTab = link.dataset.portalTab;
  toggle.dataset.portalRoute = link.dataset.portalRoute;
  toggle.append('Times');
  const chevron = document.createElement('span');
  chevron.setAttribute('aria-hidden', 'true');
  toggle.append(chevron);
  const panel = document.createElement('div');
  panel.className = 'portal-menu-panel portal-team-shortcuts';
  panel.id = 'portal-team-shortcuts';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Times da Copa Junge');
  const supportsPopover = typeof panel.showPopover === 'function';
  if (supportsPopover) panel.setAttribute('popover', 'manual');
  panel.hidden = true;

  const allTeams = document.createElement('a');
  allTeams.className = 'portal-menu-item portal-team-shortcut';
  allTeams.href = link.href;
  allTeams.dataset.portalTab = link.dataset.portalTab;
  allTeams.dataset.portalRoute = link.dataset.portalRoute;
  allTeams.textContent = 'Todos os times';
  panel.append(allTeams);

  CJ7_TEAMS.forEach(team => {
    const shortcut = document.createElement('a');
    shortcut.className = 'portal-menu-item portal-team-shortcut';
    shortcut.href = `/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7`;
    shortcut.dataset.portalRoute = `/times/${team.id}`;
    shortcut.innerHTML = `${team.logo ? `<img src="${team.logo}" alt="" class="portal-menu-team-logo" width="18" height="18" loading="lazy"> ` : ''}<span>${team.name}</span>`;
    panel.append(shortcut);
  });

  link.after(menu);
  link.remove();
  menu.append(toggle, panel);
}

let portalMenuEventsBound = false;

function ensureApostucaNavigation() {
  const menu = document.getElementById('portal-community-menu');
  if (!menu || menu.querySelector('[data-portal-route="/apostuca"]')) return;
  const link = document.createElement('a');
  link.className = 'portal-menu-item';
  link.dataset.portalRoute = '/apostuca';
  link.href = '/apostuca?season=COPA_JUNGE_7';
  link.textContent = 'Apostuca';
  menu.querySelector('[data-portal-route="/fantasy"]')?.after(link);
}

function ensureRafflesNavigation() {
  const menu = document.getElementById('portal-community-menu');
  if (!menu || menu.querySelector('[data-portal-route="/rifas"]')) return;
  const link = document.createElement('a');
  link.className = 'portal-menu-item';
  link.dataset.portalRoute = '/rifas';
  link.href = '/rifas';
  link.textContent = 'Rifas';
  const apostuca = menu.querySelector('[data-portal-route="/apostuca"]');
  if (apostuca) apostuca.after(link); else menu.append(link);
}

function ensureSupportNavigation() {
  const menu = document.getElementById('portal-more-menu');
  if (!menu || menu.querySelector('[data-portal-route="/suporte"]')) return;
  const link = document.createElement('a');
  link.className = 'portal-menu-item';
  link.dataset.portalRoute = '/suporte';
  link.href = '/suporte';
  link.textContent = 'Suporte';
  const profileLink = menu.querySelector('[data-portal-route="/player"]');
  if (profileLink) profileLink.after(link); else menu.append(link);
}

function initializeMenus() {
  const menus = [...document.querySelectorAll('.portal-menu')];
  menus.forEach(menu => {
    const trigger = menu.querySelector('.portal-menu-toggle');
    const panel = document.getElementById(trigger?.getAttribute('aria-controls'));
    if (!trigger || !panel || menu.dataset.menuBound === 'true') return;
    menu.dataset.menuBound = 'true';
    if (menu.classList.contains('portal-nav-menu')) {
      if (typeof panel.showPopover === 'function') {
        panel.setAttribute('popover', 'manual');
      }
      panel.hidden = true;
      menu.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') setMenuOpen(menu, true);
      });
      menu.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        if (!menu.contains(event.relatedTarget) && !panel.contains(document.activeElement)) setMenuOpen(menu, false);
      });
      window.addEventListener('resize', () => {
        if (trigger.getAttribute('aria-expanded') === 'true') setMenuOpen(menu, true);
      });
      window.addEventListener('scroll', () => setMenuOpen(menu, false), {passive: true});
    }
    trigger.addEventListener('click', () => {
      if (menu.classList.contains('portal-nav-menu')
        && trigger.getAttribute('aria-expanded') === 'true'
        && window.matchMedia('(hover: hover)').matches
        && menu.matches(':hover')) return;
      const open = trigger.getAttribute('aria-expanded') !== 'true';
      document.querySelectorAll('.portal-menu').forEach(other => { if (other !== menu) setMenuOpen(other, false); });
      setMenuOpen(menu, open);
    });
    panel.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      queueMicrotask(() => {
        setMenuOpen(menu, false);
        if (isDashboardPage() && link.dataset.portalTab) trigger.focus();
      });
    });
  });
  if (portalMenuEventsBound) return;
  portalMenuEventsBound = true;
  window.addEventListener('cj7:portal-panel-open', event => {
    document.querySelectorAll('.portal-menu').forEach(menu => {
      if (menu.querySelector('.portal-menu-toggle')?.getAttribute('aria-controls') !== event.detail?.id) setMenuOpen(menu, false);
    });
  });
  document.addEventListener('click', event => {
    if (event.target.closest?.('.portal-menu')) return;
    document.querySelectorAll('.portal-menu').forEach(menu => {
      const restoreFocus = menu.classList.contains('portal-account-menu') && menu.classList.contains('is-open') && menu.contains(document.activeElement);
      setMenuOpen(menu, false);
      if (restoreFocus) menu.querySelector('.portal-menu-toggle')?.focus();
    });
  });
  document.addEventListener('focusin', event => {
    const focusedMenu = event.target.closest?.('.portal-menu');
    document.querySelectorAll('.portal-menu').forEach(menu => { if (menu !== focusedMenu) setMenuOpen(menu, false); });
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const header = document.querySelector('.portal-header');
    const mobileButton = header?.querySelector('.portal-mobile-nav-toggle');
    const menu = event.target.closest?.('.portal-menu') || document.querySelector('.portal-menu.is-open');
    if (menu?.classList.contains('is-open')) {
      event.preventDefault();
      setMenuOpen(menu, false);
      menu.querySelector('.portal-menu-toggle')?.focus();
      return;
    }
    if (header?.classList.contains('is-mobile-nav-open')) {
      event.preventDefault();
      setMobileNavigationOpen(header, mobileButton, false);
      mobileButton?.focus();
    }
  });
}

export function markPortalTab(tab) {
  const activeTab = normalizePortalTab(tab);
  document.querySelectorAll('.portal-header [data-portal-tab]').forEach(link => {
    if (link.dataset.portalTab === activeTab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelectorAll('.portal-menu').forEach(menu => {
    menu.classList.toggle('is-active', Boolean(menu.querySelector('[aria-current="page"]')));
  });
}

function markCurrentPage() {
  if (isDashboardPage()) {
    markPortalTab(new URL(location.href).searchParams.get('tab'));
    return;
  }
  const path = location.pathname.replace(/\/+$/, '') || '/';
  document.querySelectorAll('.portal-menu-item, .portal-nav [data-portal-route]').forEach(link => {
    const targetPath = (link.dataset.portalRoute || new URL(link.href, location.origin).pathname).replace(/\/+$/, '') || '/';
    const active = targetPath === path || path.startsWith(`${targetPath}/`);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelectorAll('.portal-menu').forEach(menu => {
    menu.classList.toggle('is-active', Boolean(menu.querySelector('[aria-current="page"]')));
  });
}

function syncPortalLinks(season, seasons = []) {
  const pickemLink = document.querySelector('.portal-header [data-portal-tab="pickem"]');
  if (pickemLink) {
    pickemLink.hidden = season !== 'COPA_JUNGE_7';
    const icon = pickemLink.querySelector(':scope > .cj-icon');
    pickemLink.replaceChildren(...(icon ? [icon] : []), document.createTextNode('Pick’ems'));
  }
  document.querySelectorAll('.portal-header a[href]').forEach(link => {
    const href = link.getAttribute('href');
    if (link.dataset.portalTab) {
      link.setAttribute('href', portalTabHref(href, link.dataset.portalTab, season, location.origin, seasons));
      return;
    }
    const url = new URL(href, location.origin);
    const linkSeason = /^\/(?:apostuca|stats)(?:\/|$)/.test(url.pathname) ? 'COPA_JUNGE_7'
      : isCj7Page(url.pathname) ? seasonForContext(seasons, 'tournament')?.key : season;
    if (linkSeason) url.searchParams.set('season', linkSeason);
    else url.searchParams.delete('season');
    link.setAttribute('href', `${url.pathname}${url.search}${url.hash}`);
  });
}

function seasonContext(season) {
  return season?.type === 'tournament' ? 'tournament' : 'league';
}

function seasonTab(season) {
  if (season?.key === 'COPA_JUNGE_7') return 'cj7';
  return season?.type === 'tournament' ? 'grupos-playoffs' : 'ranking';
}

function seasonForContext(seasons, context) {
  const matches = seasons.filter(season => seasonContext(season) === context);
  return matches.find(season => season.status === 'active') || matches[0] || null;
}

function ensureEditionSelectors(seasons, select) {
  const nativeLabel = select.closest('label');
  if (nativeLabel) nativeLabel.hidden = true;
  document.querySelector('.portal-season-control')?.classList.add('has-edition-selector');
  const otherTrigger = document.querySelector('[aria-controls="portal-cj7-menu"]');
  if (otherTrigger) {
    const text = [...otherTrigger.childNodes].find(node => node.nodeType === 3 && node.textContent.trim());
    if (text) text.textContent = 'Outros ';
  }
  for (const context of CJ_LEAGUE_PUBLIC_ENABLED ? ['league', 'tournament'] : ['tournament']) {
    const label = document.querySelector(`.portal-nav-label-${context}`);
    if (!label || label.closest('.portal-edition-menu')) continue;
    const menu = document.createElement('div');
    menu.className = 'portal-menu portal-nav-menu portal-edition-menu';
    menu.dataset.editionContext = context;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `portal-menu-toggle portal-edition-toggle portal-nav-label portal-nav-label-${context}`;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `portal-editions-${context}`);
    trigger.innerHTML = '<span class="portal-edition-name"></span><span aria-hidden="true"></span>';
    const panel = document.createElement('div');
    panel.id = `portal-editions-${context}`;
    panel.className = 'portal-menu-panel portal-edition-panel';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', context === 'league' ? 'Temporadas da CJ League' : 'Edições da Copa Junge');
    panel.hidden = true;
    for (const season of seasons.filter(item => seasonContext(item) === context)) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'portal-menu-item portal-edition-option';
      option.dataset.seasonKey = season.key;
      option.textContent = portalSeasonLabel(season);
      option.addEventListener('click', () => {
        setMenuOpen(menu, false);
        trigger.focus();
        if (select.value === season.key) return;
        if (isDashboardPage() && !historyEditionIdFromSeasonKey(season.key)) {
          const url = new URL(location.href);
          url.searchParams.set('season', season.key);
          url.searchParams.set('tab', portalSeasonTab(season, url.searchParams.get('tab')));
          history.pushState(history.state, '', url);
        }
        select.value = season.key;
        select.dispatchEvent(new Event('change', {bubbles:true}));
      });
      panel.append(option);
    }
    label.replaceWith(menu);
    menu.append(trigger, panel);
    menu.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      setMenuOpen(menu, true);
      const options = [...panel.querySelectorAll('button')];
      const current = options.indexOf(document.activeElement);
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : event.key === 'ArrowUp' ? (current < 0 ? options.length - 1 : (current - 1 + options.length) % options.length)
          : (current + 1) % options.length;
      options[index]?.focus();
    });
  }
  initializeMenus();
}

function syncEditionSelectors(season) {
  document.querySelectorAll('.portal-edition-menu').forEach(menu => {
    const context = menu.dataset.editionContext;
    const option = menu.querySelector(`[data-season-key="${season.key}"]`) || menu.querySelector('[data-season-key]');
    const name = menu.querySelector('.portal-edition-name');
    if (name && option) name.textContent = option.textContent;
    menu.querySelector('.portal-edition-toggle')?.setAttribute('aria-label', `${context === 'league' ? 'Selecionar temporada' : 'Selecionar edição'}: ${name?.textContent || ''}`);
    menu.querySelectorAll('[data-season-key]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.seasonKey === season.key)));
  });
}

function setSeasonStatus(season) {
  syncEditionSelectors(season);
  syncCJ7Sponsors(season);
  const status = document.getElementById('portal-season-status');
  const context = seasonContext(season);
  const header = document.querySelector('.portal-header');
  if (header) header.dataset.competitionType = context;
  if (status) {
    status.textContent = season.status === 'active' ? 'Em andamento' : season.status === 'upcoming' ? 'Não iniciada' : 'Finalizada';
    status.classList.toggle('season-active', season.status === 'active');
    status.classList.toggle('season-finished', season.status !== 'active');
  }
  const seasonLabel = document.querySelector('.portal-season-control .sr-only');
  if (seasonLabel) seasonLabel.textContent = context === 'tournament' ? 'Edição' : 'Temporada';
  document.querySelectorAll('[data-competition-context]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.competitionContext === context));
  });
}

function setInitialCompetitionContext() {
  initializePublicCompetitionVisibility();
  const header = document.querySelector('.portal-header');
  if (!header) return;
  const playerDirectoryRoute = isPlayerDirectoryRoute(location.pathname);
  const params = new URL(location.href).searchParams;
  const requestedTab = normalizePortalTab(params.get('tab') || (isCj7Page() ? 'cj7' : params.has('s') || location.hash.startsWith('#s=') ? 'draft' : 'grupos-playoffs'));
  let storedSeason = '';
  try { storedSeason = localStorage.getItem(SEASON_STORAGE_KEY) || ''; } catch {}
  const pinnedCJ7 = isCj7Page() || CJ7_TABS.has(requestedTab);
  const pinnedSeason = requestedTab === 'cj6' ? 'COPA_JUNGE_6' : pinnedCJ7 ? 'COPA_JUNGE_7' : '';
  const seasonKey = params.get('season') || pinnedSeason || storedSeason;
  const context = !CJ_LEAGUE_PUBLIC_ENABLED ? 'tournament' : playerDirectoryRoute
    ? (seasonKey.startsWith('COPA_JUNGE_') || !seasonKey ? 'tournament' : 'league')
    : pinnedCJ7 || PORTAL_HUB_TABS.has(requestedTab)
    || (params.has('tab') ? !LEAGUE_TABS.has(requestedTab) : params.has('season') ? params.get('season').startsWith('COPA_JUNGE_') : true)
    ? 'tournament'
    : 'league';
  header.dataset.competitionType = context;
  const pickemLink = header.querySelector('[data-portal-tab="pickem"]');
  if (pickemLink && seasonKey) pickemLink.hidden = seasonKey !== 'COPA_JUNGE_7';
  document.querySelectorAll('[data-competition-context]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.competitionContext === context));
  });
}

function populateSeasonSelect(select, seasons) {
  select.replaceChildren();
  for (const [type, label] of [['league', 'CJ League · temporadas'], ['tournament', 'Copa Junge · edições']]) {
    const groupSeasons = seasons.filter(season => seasonContext(season) === type);
    if (!groupSeasons.length) continue;
    const group = document.createElement('optgroup');
    group.label = label;
    groupSeasons.forEach(season => {
      const option = document.createElement('option');
      option.value = season.key;
      const statusLabel = season.status === 'active' ? 'Em andamento' : season.status === 'upcoming' ? 'Não iniciada' : 'Finalizada';
      option.textContent = `${season.name} · ${statusLabel}`;
      group.append(option);
    });
    select.append(group);
  }
}

function initializeCompetitionSwitcher(seasons, select) {
  document.querySelectorAll('[data-competition-context]').forEach(button => {
    const context = button.dataset.competitionContext;
    button.disabled = !seasonForContext(seasons, context);
    if (button.dataset.contextSwitcherBound === 'true') return;
    button.dataset.contextSwitcherBound = 'true';
    button.addEventListener('click', () => {
      const season = seasonForContext(seasons, context);
      if (!season) return;
      if (isDashboardPage()) {
        if (select.value !== season.key) {
          const url = new URL(location.href);
          url.searchParams.set('season', season.key);
          url.searchParams.set('tab', seasonTab(season));
          history.pushState(history.state, '', url);
        }
        select.value = season.key;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        window.CJDashboard?.activateTab(seasonTab(season));
        return;
      }
      const url = portalSeasonDestination(location.href, season);
      location.assign(url);
    });
  });
}

export async function initializePortalHeader(availableSeasons) {
  ensurePortalLoadingBar();
  ensureStatsNavigation();
  syncAccountNavigation();
  setInitialCompetitionContext();
  ensureApostucaNavigation();
  ensureRafflesNavigation();
  ensureSupportNavigation();
  initializeMenus();
  initializeTeamShortcuts();
  ensureMobileNavigationControl();
  decoratePortalIcons();
  const select = document.getElementById('portal-season');
  if (!select) return '';

  let seasons = availableSeasons;
  if (!Array.isArray(seasons)) {
    try {
      const {default: api} = await import('../services/api.js');
      const response = await api.getSeasons();
      seasons = Object.entries(response.data?.seasons || {})
        .map(([key, value]) => ({...value, key}))
        .sort((a, b) => a.order - b.order);
    } catch {
      seasons = [];
    }
  }
  try {
    seasons = mergePortalSeasonsWithHistory(seasons, await getEditions());
  } catch {}
  seasons = seasons.filter(isPublicSeason);

  if (!seasons.length) {
    syncCJ7Sponsors(null);
    select.disabled = true;
    if (document.getElementById('portal-season-status')) document.getElementById('portal-season-status').textContent = 'Indisponível';
    document.querySelectorAll('[data-competition-context]').forEach(button => { button.disabled = true; });
    const url = new URL(location.href);
    if (url.searchParams.has('season')) {
      url.searchParams.delete('season');
      history.replaceState(history.state, '', url);
    }
    syncPortalLinks('', seasons);
    markCurrentPage();
    return '';
  }

  let storedSeason = '';
  try { storedSeason = localStorage.getItem(SEASON_STORAGE_KEY) || ''; } catch {}
  const playerDirectoryRoute = isPlayerDirectoryRoute(location.pathname);
  const params = new URL(location.href).searchParams;
  const urlSeason = seasons.find(item => item.key === params.get('season'));
  const fallbackTab = urlSeason && seasonContext(urlSeason) === 'league' ? 'ranking' : 'grupos-playoffs';
  const requestedTab = params.get('tab') || (isCj7Page() ? 'cj7' : params.has('s') || location.hash.startsWith('#s=') ? 'draft' : fallbackTab);
  const tabSeason = requestedTab === 'cj6' ? 'COPA_JUNGE_6'
    : CJ7_TABS.has(requestedTab) ? 'COPA_JUNGE_7' : '';
  const normalizedTab = normalizePortalTab(requestedTab);
  const context = playerDirectoryRoute && !params.has('tab')
    ? seasonContext(urlSeason || seasons.find(item => item.key === storedSeason) || seasonForContext(seasons, 'tournament'))
    : LEAGUE_TABS.has(normalizedTab) ? 'league' : 'tournament';
  const historyEdition = location.pathname.replace(/\/+$/, '') === '/historico'
    ? historySeasonKeyFromEditionId(params.get('ed') || (params.get('season')?.match(/^COPA_JUNGE_([1-7])$/) ? `cj${params.get('season').match(/^COPA_JUNGE_([1-7])$/)[1]}` : !params.has('ed') ? 'cj6' : '')) : '';
  const requestedSeason = historyEdition || tabSeason || params.get('season') || (playerDirectoryRoute ? storedSeason : '');
  const requestedSeasonData = seasons.find(item => item.key === requestedSeason);
  const contextualSeason = requestedSeasonData && seasonContext(requestedSeasonData) === context
    ? requestedSeason : seasonForContext(seasons, context)?.key;
  const seasonKey = resolvePortalSeason(seasons, contextualSeason || requestedSeason, storedSeason);
  const season = seasons.find(item => item.key === seasonKey);
  populateSeasonSelect(select, seasons);
  ensureEditionSelectors(seasons, select);
  select.value = seasonKey;
  select.disabled = false;
  initializeCompetitionSwitcher(seasons, select);
  setSeasonStatus(season);
  try { localStorage.setItem(SEASON_STORAGE_KEY, seasonKey); } catch {}

  const url = new URL(location.href);
  if (!playerDirectoryRoute && url.searchParams.get('season') !== seasonKey) {
    url.searchParams.set('season', seasonKey);
    history.replaceState(history.state, '', url);
  }
  syncPortalLinks(seasonKey, seasons);
  markCurrentPage();

  select.addEventListener('change', () => {
    const selectedSeason = seasons.find(item => item.key === select.value);
    if (!selectedSeason) return;
    try { localStorage.setItem(SEASON_STORAGE_KEY, selectedSeason.key); } catch {}
    setSeasonStatus(selectedSeason);
    if (playerDirectoryRoute) {
      const currentUrl = new URL(location.href);
      currentUrl.searchParams.delete('season');
      history.replaceState(history.state, '', currentUrl);
      syncPortalLinks(selectedSeason.key, seasons);
      return;
    }
    const historicalEditionId = historyEditionIdFromSeasonKey(selectedSeason.key);
    if (historicalEditionId) {
      const historyUrl = portalSeasonDestination(location.href, selectedSeason);
      location.assign(historyUrl);
      return;
    }
    if (isDashboardPage()) {
      const currentUrl = new URL(location.href);
      currentUrl.searchParams.set('season', selectedSeason.key);
      history.replaceState(history.state, '', currentUrl);
      syncPortalLinks(selectedSeason.key, seasons);
    } else {
      const dashboardUrl = portalSeasonDestination(location.href, selectedSeason);
      location.assign(dashboardUrl);
    }
  });

  if (isDashboardPage() && select.dataset.editionHistoryBound !== 'true') {
    select.dataset.editionHistoryBound = 'true';
    window.addEventListener('popstate', () => {
      initializePublicCompetitionVisibility();
      const url = new URL(location.href);
      const restored = seasons.find(item => item.key === url.searchParams.get('season'));
      if (!restored) return;
      const tab = portalSeasonTab(restored, url.searchParams.get('tab'));
      select.value = restored.key;
      select.dispatchEvent(new Event('change', {bubbles:true}));
      window.CJDashboard?.activateTab(tab);
    });
  }
  // BFCache restores the departing document's DOM, including a selection made
  // immediately before navigation. Restore this route's resolved edition only.
  if (!isDashboardPage() && !playerDirectoryRoute && select.dataset.editionPageShowBound !== 'true') {
    select.dataset.editionPageShowBound = 'true';
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      document.querySelectorAll('.portal-edition-menu').forEach(menu => setMenuOpen(menu, false));
      const restoredUrl = new URL(location.href);
      const historicalRoute = /^\/historico(?:\/|$)/.test(restoredUrl.pathname);
      const historicalKey = historicalRoute ? historySeasonKeyFromEditionId(restoredUrl.searchParams.get('ed'))
        || restoredUrl.searchParams.get('season') : '';
      const restoredSeason = seasons.find(item => item.key === historicalKey && seasonContext(item) === 'tournament') || season;
      select.value = restoredSeason.key;
      setSeasonStatus(restoredSeason);
      syncPortalLinks(restoredSeason.key, seasons);
      markCurrentPage();
      try { localStorage.setItem(SEASON_STORAGE_KEY, restoredSeason.key); } catch {}
    });
  }
  return seasonKey;
}

if (typeof document !== 'undefined') {
  ensureStatsNavigation();
  syncAccountNavigation();
  setInitialCompetitionContext();
  initializeTeamShortcuts();
  ensureApostucaNavigation();
  ensureRafflesNavigation();
  ensureSupportNavigation();
  initializeMenus();
  ensureMobileNavigationControl();
  decoratePortalIcons();
  if (!document.getElementById('portal-ranking') && !document.getElementById('fantasy-main')) {
    void initializePortalHeader();
  }
}
