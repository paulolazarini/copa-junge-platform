"use client";

import { useEffect } from "react";
import { tabRoute } from "@/lib/tab-routes";

/**
 * Módulos legados (header, breadcrumbs do pickem.js) ainda geram links "/?tab=X".
 * A Home não tem mais abas: reescrevemos para a rota equivalente.
 */
export function TabLinkFixer() {
  useEffect(() => {
    const fix = (a: HTMLAnchorElement) => {
      const raw = a.getAttribute("href") || "";
      if (!/^\/?\?(.*&)?tab=/.test(raw) && !raw.startsWith("/?tab=")) return;
      const url = new URL(raw, window.location.origin);
      const next = tabRoute(url.searchParams.get("tab"), url.searchParams, url.hash);
      if (next !== raw) a.setAttribute("href", next);
    };
    // Sem MutationObserver: reescrever hrefs durante renders legados com View
    // Transitions aborta as transições. Corrigimos no momento da interação.
    const onPointer = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/?"]') as HTMLAnchorElement | null;
      if (a) fix(a);
    };
    const opts = { capture: true } as const;
    for (const ev of ["pointerdown", "focusin", "click", "auxclick"]) document.addEventListener(ev, onPointer, opts);
    return () => { for (const ev of ["pointerdown", "focusin", "click", "auxclick"]) document.removeEventListener(ev, onPointer, opts); };
  }, []);
  return null;
}
