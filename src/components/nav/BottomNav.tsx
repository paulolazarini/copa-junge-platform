"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Menu } from "lucide-react";
import { PortalApostucaIcon, PortalTicketIcon } from "@/components/portal/PortalIcon";
import { CjIcon, type CjIconName } from "./CjIcon";

const ITEMS: { id: string; label: string; href: string; icon: CjIconName }[] = [
  { id: "home", label: "Início", href: "/", icon: "home" },
  { id: "pickem", label: "Pick'em", href: "/pickem", icon: "trophy" },
  { id: "pastola", label: "Pastola", href: "/fantasy", icon: "football" },
  { id: "conta", label: "Conta", href: "/conta", icon: "user-male-circle" },
];

// Menu "Mais": rotas que eram abas da Home e demais áreas.
export const MORE_ITEMS: { label: string; href: string; icon?: "rifas" | "apostuca" }[] = [
  { label: "Partidas & clipes", href: "/partidas" },
  { label: "Classificação & playoffs", href: "/classificacao" },
  { label: "Times CJ7", href: "/times" },
  { label: "Drafter", href: "/draft" },
  { label: "Stats", href: "/stats?season=COPA_JUNGE_7" },
  { label: "Rating Léo", href: "/rating-leo" },
  { label: "Rifas", href: "/rifas", icon: "rifas" },
  { label: "Apostuca", href: "/apostuca", icon: "apostuca" },
  { label: "Histórico", href: "/historico" },
];

// Rotas em que a barra atrapalha (votação via QR tem botão sticky próprio; admin é desktop).
const HIDDEN = ["/v", "/admin", "/design-system"];
const noop = () => () => {};

export function BottomNav() {
  const pathname = usePathname() || "/";
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const booted = useSyncExternalStore(noop, () => true, () => false);
  // Route changes must close a menu opened on the previous page.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      queueMicrotask(() => toggleRef.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 681px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches || !open) return;
      const focusWasInside = Boolean(document.activeElement?.closest?.(".cj-bottom-nav, .cj-more-backdrop"));
      setOpen(false);
      if (focusWasInside) queueMicrotask(() => document.querySelector<HTMLElement>(".portal-mobile-nav-toggle, .portal-brand")?.focus());
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [open]);
  if (HIDDEN.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;
  const tab = params.get("tab");
  const moreActive = MORE_ITEMS.some((m) => pathname.startsWith(m.href.split("?")[0]));
  const active =
    !booted ? ""
    : pathname === "/" ? (tab === "pickem" ? "pickem" : "home")
    : pathname.startsWith("/pickem") ? "pickem"
    : pathname.startsWith("/fantasy") ? "pastola"
    : pathname.startsWith("/conta") ? "conta"
    : moreActive ? "mais" : "";

  return (
    <>
      {open ? (
        <div className="cj-more-backdrop" onClick={() => { setOpen(false); queueMicrotask(() => toggleRef.current?.focus()); }}>
          <nav id="cj-more-menu" aria-label="Mais áreas" className="cj-more-menu" onClick={(e) => e.stopPropagation()} data-testid="bottom-more-menu">
            {MORE_ITEMS.map((m) => (
              <Link key={m.href} href={m.href} prefetch={false} className="cj-more-menu__item" onClick={() => setOpen(false)}
                aria-current={booted && pathname.startsWith(m.href.split("?")[0]) ? "page" : undefined}>{m.icon === "rifas" ? <PortalTicketIcon /> : m.icon === "apostuca" ? <PortalApostucaIcon /> : null}{m.label}</Link>
            ))}
          </nav>
        </div>
      ) : null}
      <nav aria-label="Navegação principal" className="cj-bottom-nav">
        {ITEMS.map((item) => {
          const on = active === item.id;
          return (
            <Link key={item.id} href={item.href} aria-current={on ? "page" : undefined} className={`cj-bottom-nav__item${on ? " is-active" : ""}`} prefetch={false}>
              {item.id === "pastola"
              /* eslint-disable-next-line @next/next/no-img-element */
              ? <img src="/assets/icons/pastola-cartola.png" srcSet="/assets/icons/pastola-cartola.png 1x, /assets/icons/pastola-cartola@2x.png 2x, /assets/icons/pastola-cartola@3x.png 3x" alt="" width={28} height={24} className="cj-bottom-nav__pastola" />
              : <CjIcon name={item.icon} size={24} />}
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button ref={toggleRef} type="button" className={`cj-bottom-nav__item${active === "mais" || open ? " is-active" : ""}`} aria-expanded={open} aria-controls="cj-more-menu" onClick={() => setOpen((v) => !v)} data-testid="bottom-more">
          <Menu size={24} aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>
    </>
  );
}
