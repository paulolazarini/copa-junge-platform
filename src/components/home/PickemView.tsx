"use client";

import { useEffect, useRef, useState } from "react";
import "@/styles/redesign/pickem.css";

type PickemWindow = Window & {
  Pickem?: { renderInto: (el: HTMLElement) => void };
  CJ7SupabaseConfig?: { url: string; publishableKey: string };
};

// Mesmo client público do legado (index.html → window.CJ7SupabaseConfig); RLS no Supabase.
const SUPABASE_CONFIG = {
  url: "https://ofutztjbepyurgcvhegn.supabase.co",
  publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0",
};

function loadScript(src: string, type?: string) {
  return new Promise<void>((resolve) => {
    if (document.querySelector(`script[data-cj-src="${src}"]`)) return resolve();
    const el = document.createElement("script");
    el.src = src;
    el.dataset.cjSrc = src;
    if (type) el.type = type;
    el.onload = () => resolve();
    el.onerror = () => resolve();
    document.body.appendChild(el);
  });
}

/**
 * Pick'em CJ7 real: monta modules/pickem.js do legado (window.Pickem.renderInto),
 * com as mesmas tabelas/RPCs do Supabase, picks editáveis até o deadline de
 * cada rodada (CJ-009), classificação oficial e PDF — sem estado mockado.
 */
export function PickemView() {
  const ref = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const w0 = window as PickemWindow;
    w0.CJ7SupabaseConfig ??= SUPABASE_CONFIG;
    (async () => {
      await loadScript("/modules/cj7-player-photos.js");
      await loadScript("/modules/pickem.js", "module");
      const w = window as PickemWindow;
      if (cancelled || !ref.current) return;
      if (w.Pickem && ref.current) w.Pickem.renderInto(ref.current);
      else setFailed(true);
    })();
    const rerender = () => {
      const w = window as PickemWindow;
      if (ref.current && w.Pickem) w.Pickem.renderInto(ref.current);
    };
    window.addEventListener("cj7:account-updated", rerender);
    window.addEventListener("cj7:session-ended", rerender);
    return () => {
      cancelled = true;
      window.removeEventListener("cj7:account-updated", rerender);
      window.removeEventListener("cj7:session-ended", rerender);
    };
  }, []);

  return (
    <>
      <link rel="stylesheet" href="/styles/design-system.css" precedence="legacy" />
      <link rel="stylesheet" href="/styles/dashboard.css" precedence="legacy" />
      <section id="portal-pickem" ref={ref} aria-label="Pick'em CJ7" />
      {failed && <p className="text-sm text-ink-muted">Não foi possível carregar o Pick’em. Atualize a página.</p>}
    </>
  );
}
