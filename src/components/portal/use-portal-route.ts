'use client';

/**
 * Rota atual para o header: pathname via Next e query/hash via snapshot do URL.
 * Assim o static export inclui a geometria completa do header no HTML inicial.
 */

import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

export interface PortalRoute {
  pathname: string;
  search: URLSearchParams;
  hash: string;
}

const getBrowserUrl = () => `${window.location.search}\n${window.location.hash}`;
const getServerUrl = () => '\n';
const subscribeUrl = (onChange: () => void) => {
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  window.addEventListener('popstate', onChange);
  window.addEventListener('hashchange', onChange);
  navigation?.addEventListener('currententrychange', onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener('hashchange', onChange);
    navigation?.removeEventListener('currententrychange', onChange);
  };
};

export function usePortalRoute(): PortalRoute {
  const pathname = usePathname() ?? '/';
  const [search, hash] = useSyncExternalStore(subscribeUrl, getBrowserUrl, getServerUrl).split('\n');
  return {
    pathname,
    search: new URLSearchParams(search),
    hash,
  };
}
