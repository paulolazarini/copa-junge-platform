"use client";

import { useEffect, useRef } from "react";
import "@/styles/redesign/legacy-base.css";

// Páginas com CSS de redesign dedicado (src/styles/redesign/*.css) não recebem a camada base.
const DEDICATED_REDESIGN = new Set(["rifas", "conta", "v", "fantasy"]);

export interface LegacyScript { src?: string; inline?: string; type?: string }
export interface LegacyPage {
  source: string;
  title: string;
  bodyClass: string;
  styles: string[];
  inlineStyles: string[];
  body: string;
  scripts: LegacyScript[];
}

type LegacyWindow = Window & { __cjLegacyBooted?: Record<string, number>; __cjLateReadyPatched?: boolean };

/**
 * Scripts legados registram `DOMContentLoaded` (e `load`) esperando rodar antes do
 * evento; montados pelo Next eles chegam depois, e o callback nunca dispararia
 * (ex.: historico.js, match.html). Este patch chama esses listeners tardios em
 * seguida, como o navegador faria numa página estática.
 */
function installLateReadyPatch(w: LegacyWindow) {
  if (w.__cjLateReadyPatched) return;
  w.__cjLateReadyPatched = true;
  const patch = (target: Document | Window, type: string, isReady: () => boolean) => {
    const original = target.addEventListener.bind(target);
    target.addEventListener = ((name: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) => {
      original(name, listener as EventListenerOrEventListenerObject, options);
      if (name === type && listener && isReady()) {
        setTimeout(() => {
          const event = new Event(type);
          if (typeof listener === "function") listener.call(target, event);
          else listener.handleEvent(event);
        }, 0);
      }
    }) as typeof target.addEventListener;
  };
  patch(document, "DOMContentLoaded", () => document.readyState !== "loading");
  patch(window, "DOMContentLoaded", () => document.readyState !== "loading");
  patch(window, "load", () => document.readyState === "complete");
}

/**
 * Mounts a legacy (main) page verbatim: same markup, CSS and ES modules, so the
 * route keeps the real behaviour (Supabase client/RLS, RPCs, Storage, /api/*).
 * ES modules execute once per document, so re-entering a legacy route through
 * client navigation forces a full document load.
 */
export function LegacyMount({ id, page }: { id: string; page: LegacyPage }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const w = window as LegacyWindow;
    const booted = (w.__cjLegacyBooted ??= {});
    const prev = booted[id];
    // Strict-mode double effect in dev re-runs within ms; real re-entry reloads.
    if (prev && Date.now() - prev > 1500) {
      window.location.reload();
      return;
    }
    if (prev) return;
    booted[id] = Date.now();
    installLateReadyPatch(w);

    const classes = page.bodyClass.split(/\s+/).filter(Boolean);
    document.body.classList.add(...classes);
    const host = ref.current;
    let cancelled = false;
    (async () => {
      for (const s of page.scripts) {
        if (cancelled || !host) return;
        const el = document.createElement("script");
        if (s.type) el.type = s.type;
        if (s.src) {
          el.src = s.src;
          const done = new Promise<void>((resolve) => {
            el.onload = () => resolve();
            el.onerror = () => resolve();
          });
          host.appendChild(el);
          await done;
        } else {
          el.textContent = s.inline ?? "";
          host.appendChild(el);
        }
      }
      if (document.readyState !== "loading") {
        document.dispatchEvent(new Event("cj7:legacy-mounted"));
      }
    })();
    return () => {
      cancelled = true;
      document.body.classList.remove(...classes);
    };
  }, [id, page]);

  return (
    <>
      {page.styles.map((href) => (
        <link key={href} rel="stylesheet" href={href} precedence="legacy" />
      ))}
      {page.inlineStyles.map((css, i) => (
        <style key={i} href={`${id}-legacy-${i}`} precedence="legacy">{css}</style>
      ))}
      <div ref={ref} className="cj-legacy-page" data-legacy-id={id} data-ds={DEDICATED_REDESIGN.has(id) ? undefined : "v2"} data-legacy-source={page.source} dangerouslySetInnerHTML={{ __html: page.body }} />
    </>
  );
}
