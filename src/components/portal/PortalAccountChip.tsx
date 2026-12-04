'use client';

/**
 * Autenticação da barra de utilidades — porta fiel de syncAccountNavigation +
 * initializeTeamShortcuts adjacentes (modules/portal-header.js):
 *   - botão "Entrar" (#auth-nav-btn) emite cj7:auth-request {mode:'login'}
 *     (o modal de login em si fica fora do escopo do header);
 *   - chip da conta (#user-nav-chip / .portal-user-chip.portal-menu.portal-account-menu)
 *     com sessão localStorage no formato do legado, foto local do atleta quando
 *     o Steam ID corresponde ao catálogo e avatar Steam validado como fallback;
 *   - menu da conta com roving keys (ArrowUp/Down/Home/End), "Minha conta"
 *     (/conta) e "Sair" (limpa sessão + emite eventos + foca "Entrar");
 *   - slot de notificações legado (#portal-notifications-slot) omitido (stub).
 */

/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { UserRound, X } from 'lucide-react';
import { PortalMenu } from './portal-menu';
import { PortalIcon } from './PortalIcon';
import { signOutPortalSession, type PortalSession } from './portal-session';
import { isRouteActive, routeLinkHref, PORTAL_SEASONS } from './portal-data';
import { playerPhoto } from '@/lib/player-photo';

export interface PortalAccountChipProps {
  booted: boolean;
  signedIn: boolean;
  session: PortalSession | null;
  seasonKey: string;
  pathname: string;
  authButtonRef: RefObject<HTMLButtonElement | null>;
}

export function PortalAccountChip({
  booted,
  signedIn,
  session,
  seasonKey,
  pathname,
  authButtonRef,
}: PortalAccountChipProps) {
  const user = session?.user;
  const metadata = user?.user_metadata ?? {};
  const displayName = String(metadata.username || user?.email?.split('@')[0] || 'Conta').trim();
  const initial = (displayName.charAt(0) || 'C').toLocaleUpperCase('pt-BR');

  const steamAvatar = typeof metadata.steam_avatar_url === 'string' ? metadata.steam_avatar_url : '';
  let validSteamAvatar = false;
  if (steamAvatar && signedIn) {
    try {
      const url = new URL(steamAvatar);
      validSteamAvatar = url.protocol === 'https:' && !url.username && !url.password && url.hostname.endsWith('.steamstatic.com');
    } catch { /* avatar inválido permanece oculto */ }
  }
  const steamId = 'steam_id' in metadata ? metadata.steam_id : undefined;
  const avatarUrl = signedIn ? playerPhoto({ steamId }, validSteamAvatar ? steamAvatar : '') : '';
  const validAvatar = Boolean(avatarUrl);
  const [avatarLoadedUrl, setAvatarLoadedUrl] = useState('');
  const avatarLoaded = Boolean(avatarUrl && avatarLoadedUrl === avatarUrl);

  const accountHref = booted ? routeLinkHref('/conta', seasonKey, PORTAL_SEASONS) : '/conta';

  return (
    <PortalMenu
      panelId="portal-account-panel"
      rootId="user-nav-chip"
      rootStyle={{ display: signedIn ? 'inline-flex' : 'none' }}
      menuClassName="portal-user-chip portal-account-menu"
      toggleId="portal-account-toggle"
      toggleClassName="portal-account-toggle"
      toggleAriaLabel="Abrir menu da conta"
      panelClassName="portal-account-panel"
      panelRole="group"
      panelAriaLabel="Menu da conta"
      chevron="none"
      rovingFocus
      restoreFocusOnOutsideClose
      active={booted && isRouteActive('/conta', pathname)}
      toggleLabel={(
        <>
          {validAvatar && (
            <img
              key={avatarUrl}
              className="portal-account-avatar"
              alt=""
              width={32}
              height={32}
              src={avatarUrl}
              hidden={!avatarLoaded}
              onLoad={() => setAvatarLoadedUrl(avatarUrl)}
              onError={() => setAvatarLoadedUrl('')}
            />
          )}
          <span className="portal-account-initial" aria-hidden="true" hidden={avatarLoaded}>
            {signedIn ? initial : ''}
          </span>
        </>
      )}
      afterPanel={<span id="user-nav-email" hidden>{signedIn ? displayName : ''}</span>}
    >
      <div className="portal-account-identity">
        <strong className="portal-account-name">{signedIn ? displayName : ''}</strong>
        <span className="portal-account-email">{signedIn ? user?.email || '' : ''}</span>
      </div>
      <Link
        className="portal-menu-item portal-control-icon"
        data-portal-route="/conta"
        href={accountHref}
        prefetch={false}
        aria-current={booted && isRouteActive('/conta', pathname) ? 'page' : undefined}
      >
        <PortalIcon icon={UserRound} />Minha conta
      </Link>
      <div className="portal-account-separator" role="separator" />
      <button
        className="portal-menu-item portal-account-signout"
        type="button"
        onClick={() => {
          void signOutPortalSession();
          authButtonRef.current?.focus();
        }}
      >
        <PortalIcon icon={X} />Sair
      </button>
    </PortalMenu>
  );
}
