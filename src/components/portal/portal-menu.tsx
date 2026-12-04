'use client';

/**
 * PortalMenu — primitivo de dropdown fiel ao legado (initializeMenus/
 * setMenuOpen do modules/portal-header.js):
 *   - clique alterna; hover (mouse/caneta) abre menus de navegação;
 *   - chevron CSS verbatim rotaciona via aria-expanded (lucide no menu "Mais");
 *   - teclado: Escape fecha e devolve foco (handler global no PortalHeader),
 *     ArrowUp/Down/Home/End percorrem .portal-menu-item (menus com rovingFocus);
 *   - painel fixo sob o trigger com clamp de 8px (menus de navegação, desktop);
 *   - clique em link/botão de item do painel fecha via queueMicrotask (foco
 *     volta ao trigger no dashboard para itens data-portal-tab e nas opções
 *     de edição, como nos handlers legados);
 *   - abertura emite cj7:portal-panel-open (contrato público do legado) e
 *     fecha os demais menus via registro compartilhado do PortalHeader.
 *
 * Nota React Compiler: openRef (espelho de leitura para listeners globais) e
 * o foco do toggle são atualizados apenas em efeitos/callbacks — nunca durante
 * o render (react-hooks/refs).
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';

export interface PortalMenuController {
  panelId: string;
  node: HTMLElement | null;
  hoverOpen: boolean;
  restoreFocusOnOutsideClose: boolean;
  isOpen: () => boolean;
  close: (options?: { focusToggle?: boolean }) => void;
}

export interface PortalMenuRegistry {
  register: (controller: PortalMenuController) => () => void;
  controllers: () => PortalMenuController[];
  closeOthers: (panelId: string) => void;
}

export function createPortalMenuRegistry(): PortalMenuRegistry {
  const controllers = new Map<string, PortalMenuController>();
  return {
    register: controller => {
      controllers.set(controller.panelId, controller);
      return () => { controllers.delete(controller.panelId); };
    },
    controllers: () => [...controllers.values()],
    closeOthers: panelId => {
      controllers.forEach(controller => {
        if (controller.panelId !== panelId) controller.close();
      });
    },
  };
}

export const PortalMenuRegistryContext = createContext<PortalMenuRegistry | null>(null);

const PANEL_OPEN_EVENT = 'cj7:portal-panel-open';

export interface PortalMenuProps {
  panelId: string;
  rootId?: string;
  rootStyle?: CSSProperties;
  menuClassName?: string;
  toggleId?: string;
  toggleClassName?: string;
  toggleLabel: ReactNode;
  toggleAriaLabel?: string;
  toggleAriaCurrent?: 'page';
  toggleDataTab?: string;
  toggleDataRoute?: string;
  chevron?: 'css' | 'lucide' | 'none';
  panelClassName?: string;
  panelAriaLabel?: string;
  panelRole?: string;
  hoverOpen?: boolean;
  fixedPanel?: boolean;
  rovingFocus?: boolean;
  active?: boolean;
  restoreFocusOnOutsideClose?: boolean;
  focusToggleOnTabItemActivate?: boolean;
  afterPanel?: ReactNode;
  children: ReactNode;
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function PortalMenu({
  panelId,
  rootId,
  rootStyle,
  menuClassName,
  toggleId,
  toggleClassName,
  toggleLabel,
  toggleAriaLabel,
  toggleAriaCurrent,
  toggleDataTab,
  toggleDataRoute,
  chevron = 'none',
  panelClassName,
  panelAriaLabel,
  panelRole,
  hoverOpen = false,
  fixedPanel = false,
  rovingFocus = false,
  active = false,
  restoreFocusOnOutsideClose = false,
  focusToggleOnTabItemActivate = false,
  afterPanel,
  children,
}: PortalMenuProps) {
  const registry = useContext(PortalMenuRegistryContext);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(false);
  const [open, setOpen] = useState(false);

  // Espelho de leitura para listeners globais (nunca lido durante o render).
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const positionPanel = useCallback(() => {
    if (!fixedPanel) return;
    const panel = panelRef.current;
    const toggle = toggleRef.current;
    if (!panel || !toggle) return;
    if (window.matchMedia('(max-width: 900px)').matches) {
      panel.style.left = '';
      panel.style.top = '';
      return;
    }
    const rect = toggle.getBoundingClientRect();
    const width = panel.offsetWidth || 240;
    panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    panel.style.top = `${rect.bottom}px`;
  }, [fixedPanel]);

  const setOpenState = useCallback((next: boolean, options?: { focusToggle?: boolean }) => {
    setOpen(next);
    if (next) {
      try {
        window.dispatchEvent(new CustomEvent(PANEL_OPEN_EVENT, { detail: { id: panelId } }));
      } catch { /* noop */ }
      registry?.closeOthers(panelId);
    }
    if (options?.focusToggle) {
      queueMicrotask(() => { toggleRef.current?.focus(); });
    }
  }, [panelId, registry]);

  useEffect(() => {
    const controller: PortalMenuController = {
      panelId,
      node: menuRef.current,
      hoverOpen,
      restoreFocusOnOutsideClose,
      isOpen: () => openRef.current,
      close: options => setOpenState(false, options),
    };
    return registry?.register(controller);
  }, [registry, panelId, hoverOpen, restoreFocusOnOutsideClose, setOpenState]);

  useEffect(() => {
    if (!fixedPanel) return;
    const onResize = () => {
      if (openRef.current) positionPanel();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fixedPanel, positionPanel]);

  useIsomorphicLayoutEffect(() => {
    if (open && fixedPanel) positionPanel();
  }, [open, fixedPanel, positionPanel]);

  const handleToggleClick = () => {
    if (
      hoverOpen
      && open
      && window.matchMedia('(hover: hover)').matches
      && menuRef.current?.matches(':hover')
    ) return;
    setOpenState(!open);
  };

  const handlePointerEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hoverOpen) return;
    if (event.pointerType === 'mouse' || event.pointerType === 'pen') setOpenState(true);
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hoverOpen) return;
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    const related = event.relatedTarget as Node | null;
    if (!menuRef.current?.contains(related) && !panelRef.current?.contains(document.activeElement)) {
      setOpenState(false);
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!rovingFocus) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!open && panelRef.current) panelRef.current.hidden = false;
    setOpenState(true);
    const panel = panelRef.current;
    if (!panel) return;
    const items = [...panel.querySelectorAll<HTMLElement>('.portal-menu-item')];
    if (!items.length) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const index = event.key === 'Home' ? 0
      : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowUp' ? (current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length)
          : (current + 1) % items.length;
    items[index]?.focus();
  };

  const handlePanelClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const interactive = target.closest<HTMLElement>('a, button');
    if (!interactive || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Porta dos handlers legados: links do painel fecham o menu (foco volta ao
    // trigger no dashboard para itens data-portal-tab); opções de edição
    // (button.portal-edition-option) fecham e focam o trigger; demais botões
    // de item (ex.: Sair) apenas fecham.
    const isLink = interactive instanceof HTMLAnchorElement;
    const isEditionOption = interactive.classList.contains('portal-edition-option');
    const focusToggle = isEditionOption
      || (isLink && focusToggleOnTabItemActivate && Boolean(interactive.dataset.portalTab));
    queueMicrotask(() => {
      setOpenState(false, focusToggle ? { focusToggle: true } : undefined);
    });
  };

  return (
    <div
      ref={menuRef}
      id={rootId}
      style={rootStyle}
      className={`portal-menu${active ? ' is-active' : ''}${menuClassName ? ` ${menuClassName}` : ''}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={toggleRef}
        id={toggleId}
        type="button"
        className={`portal-menu-toggle${toggleClassName ? ` ${toggleClassName}` : ''}`}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={toggleAriaLabel}
        aria-current={toggleAriaCurrent}
        data-portal-tab={toggleDataTab}
        data-portal-route={toggleDataRoute}
        onClick={handleToggleClick}
      >
        {toggleLabel}
        {chevron === 'css' && <span aria-hidden="true" />}
        {chevron === 'lucide' && <ChevronDown className="portal-menu-chevron" aria-hidden="true" />}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        className={`portal-menu-panel${panelClassName ? ` ${panelClassName}` : ''}`}
        role={panelRole}
        aria-label={panelAriaLabel}
        hidden={!open}
        onClick={handlePanelClick}
      >
        {children}
      </div>
      {afterPanel}
    </div>
  );
}
