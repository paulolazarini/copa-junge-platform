"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { usePortalSession } from "@/components/portal/portal-session";
import { usePortalRoute } from "@/components/portal/use-portal-route";
import { PORTAL_SEASONS, SEASON_STORAGE_KEY, resolvePortalState } from "@/components/portal/portal-data";
import { CJ7_SPONSORS, FOOTER_GROUPS, shouldShowCJ7Sponsors, type FooterIcon, type FooterLink, type Sponsor } from "./footer-data";

const HIDDEN_ROUTES = new Set(["/v", "/enquete", "/polls"]);

function FooterIconMask({ name }: { name: FooterIcon }) {
  const url = `url(/assets/icons8/${name}.png)`;
  return <span aria-hidden="true" className="cj-footer__icon" style={{ WebkitMaskImage: url, maskImage: url }} />;
}

function subscribeSeason(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("cj7:season-selected", cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener("cj7:season-selected", cb); };
}
const readSeason = () => { try { return localStorage.getItem(SEASON_STORAGE_KEY) || ""; } catch { return ""; } };
const noop = () => () => {};

function normalize(p: string) { return p.replace(/\/+$/, "") || "/"; }

function LinkRow({ link, current }: { link: FooterLink; current: boolean }) {
  return (
    <li>
      <Link href={link.href} prefetch={false} className="cj-footer__link" aria-current={current ? "page" : undefined}>
        <FooterIconMask name={link.icon} />
        <span className="cj-footer__link-text">
          <span className="cj-footer__link-name">{link.label}</span>
          <span className="cj-footer__link-desc">{link.description}</span>
        </span>
      </Link>
    </li>
  );
}

function SponsorLogo({ sponsor }: { sponsor: Sponsor }) {
  const [failed, setFailed] = useState(false);
  const img = failed
    ? <span className="cj-footer__sponsor-fallback">{sponsor.name}</span>
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={sponsor.src} alt={sponsor.url ? `${sponsor.alt}, site do patrocinador` : sponsor.alt} width={sponsor.width} height={sponsor.height} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
  if (!sponsor.url) return <li className="cj-footer__sponsor">{img}</li>;
  return (
    <li className="cj-footer__sponsor">
      <a href={sponsor.url} target="_blank" rel="noopener sponsored">{img}<span className="sr-only"> (abre em nova aba)</span></a>
    </li>
  );
}

export function SiteFooter() {
  const pathname = normalize(usePathname() ?? "/");
  const first = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  if (HIDDEN_ROUTES.has(first)) return null;
  return <SiteFooterInner pathname={pathname} />;
}

function SiteFooterInner({ pathname }: { pathname: string }) {
  const route = usePortalRoute();

  if (
    (pathname === "/rewind" || pathname === "/wrapped") &&
    (route.search.get("view") === "share" || route.search.get("share") === "1" || route.search.get("share") === "card")
  ) {
    return null;
  }

  const session = usePortalSession();
  const booted = useSyncExternalStore(noop, () => true, () => false);
  const stored = useSyncExternalStore(subscribeSeason, readSeason, () => "");
  const seasonKey = booted
    ? resolvePortalState({ seasons: PORTAL_SEASONS, pathname: route.pathname, search: route.search, hash: route.hash, storedSeason: stored }).seasonKey
    : "";
  const season = PORTAL_SEASONS.find((s) => s.key === seasonKey) ?? null;
  const showSponsors = shouldShowCJ7Sponsors(season);
  const signedIn = Boolean(session?.access_token && session.user);
  const username = session?.user?.user_metadata?.username;
  const year = new Date().getFullYear();

  const cta = signedIn ? (
    <Link href="/conta" prefetch={false} className="cj-footer__account" data-testid="footer-account">
      {username ? <>Olá, @{username} · </> : null}Minha conta <span aria-hidden="true">→</span>
    </Link>
  ) : (
    <button type="button" className="cj-btn-primary cj-footer__cta" data-testid="footer-login" onClick={() => void requestLogin(undefined, "login")}>
      Entrar na Conta
    </button>
  );

  return (
    <footer className="cj-site-footer" data-testid="site-footer">
      <div className="cj-footer__inner">
        <div className="cj-footer__brand">
          <div>
            <p className="cj-footer__logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/CJL-logo-color-s1.png" alt="" width={40} height={40} />
              <span>COPA JUNGE</span>
            </p>
            <p className="cj-footer__tagline">Campeonato amador de CS2 com fantasy, pick&apos;em, rifas e votação ao vivo.</p>
          </div>
          {cta}
        </div>

        <nav aria-label="Mapa do site" className="cj-footer__nav cj-footer__nav--desktop" data-testid="footer-nav-desktop">
          {FOOTER_GROUPS.map((g) => (
            <div key={g.id} className="cj-footer__group">
              <h2 className="cj-footer__group-title">{g.title}</h2>
              <ul>{g.links.map((l) => <LinkRow key={l.href} link={l} current={booted && normalize(l.href) === pathname} />)}</ul>
            </div>
          ))}
        </nav>

        <nav aria-label="Mapa do site" className="cj-footer__nav cj-footer__nav--mobile" data-testid="footer-nav-mobile">
          <Accordion type="multiple">
            {FOOTER_GROUPS.map((g) => (
              <AccordionItem key={g.id} value={g.id} className="cj-footer__acc-item">
                <AccordionTrigger className="cj-footer__acc-trigger">
                  <span>{g.title}</span>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="cj-footer__chevron"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                </AccordionTrigger>
                <AccordionContent className="cj-footer__acc-content">
                  <ul>{g.links.map((l) => <LinkRow key={l.href} link={l} current={booted && normalize(l.href) === pathname} />)}</ul>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </nav>

        {showSponsors ? (
          <section aria-labelledby="cj7-sponsors-title" className="cj-footer__sponsors" data-testid="footer-sponsors">
            <h2 id="cj7-sponsors-title">Patrocinadores <span>· Copa Junge 7</span></h2>
            <ul aria-label="Patrocinadores da Copa Junge 7">
              {CJ7_SPONSORS.map((s) => <SponsorLogo key={s.name} sponsor={s} />)}
            </ul>
          </section>
        ) : null}

        <p className="cj-footer__legal">© {year} Copa Junge · CJ League</p>
      </div>
    </footer>
  );
}
