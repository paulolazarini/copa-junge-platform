"use client";
/**
 * /historico (CJ-010) — Redesign Anti-Slop Canônico da Copa Junge.
 * Conforme protótipo aprovado em design-system/prototypes/historico-redesign.html
 * - .hist-hero / .hist-hero-card com gradiente radial atmosférico
 * - Navegação de 2 níveis: .view-tabs (Edições, Ranking Geral, Hall of Fame) + .edition-rail compacto
 * - .live-dot verde pulsante na CJ7
 * - Palco Campeão/Vice assimétrico (.podium-stage / .hist-podium-stage: 1.35fr / 1fr)
 * - 100% dados reais de data/copa-junge-history.json, services/copa-history.js e src/lib/cj7-live.ts
 * - ZERO emojis em todas as superfícies (apenas vetores esportivos SVG e Icons8 PNGs)
 * - WCAG AA (#D44400 ativo, foco HUD ciano #0EA5E9, min-height 44px)
 * - tabular-nums em todas as métricas numéricas
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Card, Modal, Skel, Select } from "@/components/ui/cj";
import { load, type Any } from "@/lib/legacy/runtime";
import { playerPhoto } from "@/lib/player-photo";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { PotBadge } from "@/components/ui/PotBadge";
import { cj7Standings, type StandingRow } from "@/lib/cj7-live";
import { RankingGeralView } from "./RankingGeralView";

/* --- Ícones Canônicos Vetoriais (Zero Emojis) --- */
function IconTrophy({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function IconCrown({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" />
    </svg>
  );
}

function IconMedal({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="14" r="7" />
      <path d="M8.21 13.89 7 23l5-3 5 3-1.21-9.12" />
      <path d="M14.5 4 12 2 9.5 4" />
      <path d="m17 8 2-4-4.5-2L12 8" />
    </svg>
  );
}

function IconBolt({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function IconCalendar({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
      <line x1="16" x2="16" y1="2" y2="6" />
      <line x1="8" x2="8" y1="2" y2="6" />
      <line x1="3" x2="21" y1="10" y2="10" />
    </svg>
  );
}

function IconUsers({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconTarget({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconTv({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="15" x="2" y="7" rx="2" ry="2" />
      <polyline points="17 2 12 7 7 2" />
    </svg>
  );
}

function IconShield({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function IconFlame({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </svg>
  );
}

function IconStar({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function IconScale({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="M7 21h10" />
      <path d="M12 3v18" />
      <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </svg>
  );
}

function IconCheck({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconPlay({ className = "size-3" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

let svc: Any = null;
const api = async () => (svc ||= await load("/services/copa-history.js"));
const seasonKey = (ed: string) => (/^cj([1-7])$/.exec(ed) ? `COPA_JUNGE_${ed.slice(2)}` : null);
const playerLink = (nick: string) => `/player?id=${encodeURIComponent(nick)}`;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const mapLabel = (n: string | undefined, fb: string) => (n ? n.replace("de_", "") : fb);
const TABS = ["visao-geral", "times", "partidas", "leaderboard"] as const;
const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-3 text-[18px] font-semibold text-white">{children}</h3>;
const Pill = ({ children, gold }: { children: ReactNode; gold?: boolean }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] ${gold ? "border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.08)] text-[#FCD34D]" : "border-[#2D2D3D] text-[#D1D5DB]"}`}>
    {children}
  </span>
);
const Note = ({ children }: { children: ReactNode }) => <small className="block text-[12px] text-[#9CA3AF]">{children}</small>;
const Img = (p: { src: string; alt?: string; size: number; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={p.src} alt={p.alt || ""} width={p.size} height={p.size} loading="lazy" className={`object-contain ${p.className || ""}`} style={{ width: p.size, height: p.size }} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
);

type PrimaryView = "edicoes" | "ranking" | "hof";

function readUrl(): { view: PrimaryView; ed: string; tab: string } {
  if (typeof window === "undefined") return { view: "edicoes", ed: "cj7", tab: "visao-geral" };
  const p = new URLSearchParams(window.location.search);
  const viewParam = p.get("view");
  const edParam = p.get("ed");
  const seasonParam = p.get("season");
  const sm = /^COPA_JUNGE_([1-7])$/.exec(seasonParam || "");

  let view: PrimaryView = "edicoes";
  if (viewParam === "ranking" || viewParam === "ranking-geral" || edParam === "ranking-geral") {
    view = "ranking";
  } else if (viewParam === "hof" || viewParam === "hall-of-fame" || edParam === "hall-of-fame") {
    view = "hof";
  }

  let ed = (edParam || (sm ? `cj${sm[1]}` : "cj7")).toLowerCase();
  if (ed === "hall-of-fame" || ed === "ranking-geral") {
    ed = "cj7";
  }

  return { view, ed, tab: (p.get("tab") || "visao-geral").toLowerCase() };
}

export function HistoryApp() {
  const [view, setView] = useState<PrimaryView>("edicoes");
  const [ed, setEd] = useState<string>("cj7");
  const [tab, setTab] = useState("visao-geral");
  const [editions, setEditions] = useState<Any[] | null>(null);
  const [edition, setEdition] = useState<Any>(null);
  const [hof, setHof] = useState<Any>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    const sync = () => {
      const u = readUrl();
      setView(u.view);
      setEd(u.ed);
      setTab(u.tab);
    };
    sync();
    window.addEventListener("popstate", sync);
    api()
      .then((s) => Promise.all([s.getEditions(), s.getHallOfFame()]))
      .then(([eds, h]) => {
        setEditions(eds);
        setHof(h);
      })
      .catch(() => setErr(true));
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    if (!ed || view !== "edicoes") return;
    let live = true;
    setEdition(null);
    api()
      .then((s) => s.getEdition(ed))
      .then((e) => live && setEdition(e))
      .catch(() => live && setErr(true));
    return () => {
      live = false;
    };
  }, [ed, view]);

  const go = (nextEd: string, nextTab = "visao-geral") => {
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    url.searchParams.set("ed", nextEd);
    const sk = seasonKey(nextEd);
    if (sk) url.searchParams.set("season", sk);
    if (nextTab !== "visao-geral") url.searchParams.set("tab", nextTab);
    else url.searchParams.delete("tab");
    window.history.pushState({}, "", url);
    setView("edicoes");
    setEd(nextEd);
    setTab(nextTab);
  };

  const switchPrimaryView = (v: PrimaryView) => {
    const url = new URL(window.location.href);
    if (v === "edicoes") {
      url.searchParams.delete("view");
      url.searchParams.set("ed", ed || "cj7");
      const sk = seasonKey(ed || "cj7");
      if (sk) url.searchParams.set("season", sk);
    } else {
      url.searchParams.set("view", v);
      url.searchParams.delete("ed");
      url.searchParams.delete("season");
      url.searchParams.delete("tab");
    }
    window.history.pushState({}, "", url);
    setView(v);
  };

  const liveStandings = useMemo(() => {
    try {
      return cj7Standings();
    } catch {
      return { rows: [] };
    }
  }, []);

  return (
    <div id="history-app" className="shell flex flex-col gap-6 pb-32 pt-6" aria-busy={!editions}>
      {/* 1. Hero Editorial (Clean Hierarchy, Zero Clutter) */}
      <section className="hist-hero-card hist-hero">
        <div>
          <div className="hero-kicker">
            <img className="cj-icon-img" src="/assets/icons8/time-machine.png" alt="" aria-hidden="true" />
            <span>MEMÓRIA OFICIAL • COPA JUNGE</span>
          </div>
          <h1 className="hero-title">HISTÓRICO DAS COPAS &amp; HALL OF FAME</h1>
          <p className="hero-sub">
            Registros homologados, elencos oficiais e trajetória dos atletas nas 7 edições da maior competição de Counter-Strike da comunidade.
          </p>
        </div>
        <div className="hero-stats">
          <div>
            <div className="hero-stat-label">Edições</div>
            <div className="hero-stat-val tabular">7</div>
          </div>
          <div>
            <div className="hero-stat-label">Campeões</div>
            <div className="hero-stat-val tabular">{hof?.champions?.length || 6}</div>
          </div>
          <div>
            <div className="hero-stat-label">Período</div>
            <div className="hero-stat-val tabular">2021–26</div>
          </div>
        </div>
      </section>

      {err ? (
        <Card role="alert">
          <h2 className="text-[20px] font-semibold text-white">Arquivo da Copa Junge indisponível</h2>
          <p className="text-[#9CA3AF]">Não foi possível carregar o histórico agora.</p>
          <button type="button" className="btn-secondary mt-3 min-h-11" onClick={() => window.location.reload()}>
            Tentar novamente
          </button>
        </Card>
      ) : (
        <>
          {/* 2. Navegação Canônica em 2 Níveis (WCAG AA #D44400, Foco Ciano #0EA5E9, Min-Height 44px) */}
          <nav className="sub-nav-bar flex-wrap" role="navigation" aria-label="Navegação do Histórico">
            {/* Nível 1: Visões Principais */}
            <div className="view-tabs" role="tablist" aria-label="Visões do Arquivo">
              <button
                type="button"
                role="tab"
                aria-selected={view === "edicoes"}
                onClick={() => switchPrimaryView("edicoes")}
                className={`view-tab sub-tab-btn ${view === "edicoes" ? "active" : ""}`}
              >
                <img className="cj-icon-img" src="/assets/icons8/trophy.png" alt="" aria-hidden="true" />
                <span>Edições (CJ1–CJ7)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "ranking"}
                onClick={() => switchPrimaryView("ranking")}
                className={`view-tab sub-tab-btn ${view === "ranking" ? "active" : ""}`}
              >
                <img className="cj-icon-img" src="/assets/icons8/leaderboard.png" alt="" aria-hidden="true" />
                <span>Ranking Geral</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "hof"}
                onClick={() => switchPrimaryView("hof")}
                className={`view-tab sub-tab-btn ${view === "hof" ? "active" : ""}`}
              >
                <img className="cj-icon-img" src="/assets/icons8/shield.png" alt="" aria-hidden="true" />
                <span>Hall of Fame</span>
              </button>
            </div>

            {/* Nível 2: Seletor Compacto de Edições (Apenas visível na visão Edições) */}
            {view === "edicoes" && (
              <div className="edition-rail" role="tablist" aria-label="Seletor de Edição">
                {["cj7", "cj6", "cj5", "cj4", "cj3", "cj2", "cj1"].map((edId) => {
                  const isActive = ed === edId;
                  const isLive = edId === "cj7";
                  return (
                    <button
                      key={edId}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => go(edId)}
                      className={`ed-btn sub-tab-btn ${isActive ? "active" : ""}`}
                    >
                      {isLive && <span className="live-dot" aria-hidden="true" />}
                      <span>{edId.toUpperCase()}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* 3. Conteúdo da Visão Ativa */}
          {view === "ranking" ? (
            <RankingView hof={hof} onCj7={() => go("cj7")} />
          ) : view === "hof" ? (
            <HallOfFameView hof={hof} onCj7={() => go("cj7")} onRankingGeral={() => switchPrimaryView("ranking")} />
          ) : !edition ? (
            <Skel h={420} />
          ) : (
            <EditionView
              edition={edition}
              tab={tab}
              onTab={(t) => go(edition.id, t)}
              liveQualifiers={liveStandings.rows.slice(0, 4)}
            />
          )}
        </>
      )}
    </div>
  );
}

/* ========================================================================
   Visão da Edição com Palco Assimétrico e Elencos Homologados
   ======================================================================== */
function EditionView({
  edition,
  tab,
  onTab,
  liveQualifiers,
}: {
  edition: Any;
  tab: string;
  onTab: (t: string) => void;
  liveQualifiers: StandingRow[];
}) {
  const isLive = edition.id === "cj7" || edition.status === "ongoing";
  const m = edition.metadata || {};
  const ch = m.champion || {};
  const ru = m.runnerUp || {};
  const th = m.thirdPlace || {};
  const awards: Any[] = m.awards || [];

  const unconfirmed = edition.identityStatus === "unconfirmed";
  const tabs = unconfirmed
    ? [{ id: "candidates", label: "Transmissões identificadas", count: edition.matches?.length || 0 }]
    : [
        { id: "visao-geral", label: "Visão Geral & Pódio", count: null },
        { id: "times", label: "Times & Formações", count: edition.teams?.length || 0 },
        { id: "partidas", label: isLive ? "Confrontos Agendados" : "Partidas & Chaveamento", count: edition.matches?.length || 0 },
        { id: "leaderboard", label: "Estatísticas dos Atletas", count: edition.spreadsheetStats?.recordCount || edition.players?.length || 0 },
      ];
  const active = unconfirmed ? "candidates" : (TABS as readonly string[]).includes(tab) ? tab : "visao-geral";

  const key = (e: React.KeyboardEvent, i: number) => {
    const n = tabs.length;
    const t = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (t < 0) return;
    e.preventDefault();
    onTab(tabs[t].id);
    requestAnimationFrame(() => document.getElementById(`history-tab-${tabs[t].id}`)?.focus());
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho da Edição */}
      <div className="edition-head">
        <h2 className="edition-title">{edition.name}</h2>
        <div className="status-text">
          {isLive ? (
            <>
              <span className="live-dot" aria-hidden="true" />
              <span>Playoffs em Andamento</span>
            </>
          ) : (
            <span>Finalizada • {edition.date || "Arquivo"}</span>
          )}
        </div>
      </div>

      {/* Palco da Edição (Assimétrico: 1.35fr para Campeão e 1fr para Vice) */}
      <div className={`hist-podium-stage podium-stage ${th.teamName ? "has-third" : ""}`}>
        {isLive ? (
          <>
            <article className="podium-card champion hist-podium-slot is-champion">
              <div className="podium-eyebrow">
                <img className="cj-icon-img" src="/assets/icons8/trophy.png" alt="" aria-hidden="true" />
                <span>PLAYOFFS EM ANDAMENTO</span>
              </div>
              <div className="podium-team">PLAYOFFS EM ANDAMENTO</div>
              <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                O campeão e o vice-campeão da Copa Junge 7 serão registrados aqui automaticamente após a homologação da Grande Final.
              </p>
              <div className="hist-podium-crest hidden" />
              <div className="hist-lineup-chips hidden" />
            </article>
            <article className="podium-card hist-podium-slot is-runnerup">
              <div className="podium-eyebrow">CLASSIFICADOS AOS PLAYOFFS</div>
              <div style={{ display: "grid", gap: "8px", marginTop: "4px", fontSize: "14px" }}>
                {liveQualifiers.map((row, idx) => (
                  <div key={row.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{idx + 1}. {row.name}</strong>
                    <span className="tabular" style={{ color: "var(--color-hud-cyan)", fontFamily: "var(--font-mono)" }}>
                      Seed {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </article>
          </>
        ) : (
          <>
            {/* Campeão Oficial */}
            <article className="podium-card champion hist-podium-slot is-champion">
              <div className="podium-eyebrow">
                <img className="cj-icon-img" src="/assets/icons8/trophy.png" alt="" aria-hidden="true" />
                <span>CAMPEÃO OFICIAL</span>
              </div>
              <div className="podium-team">{ch.teamName || "—"}</div>
              <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                {ch.title || (edition.id === "cj6" ? "Grande Final: 2–1 vs Jubentus" : edition.id === "cj5" ? "Grande Final: 2–0 vs Tiltality" : "Campeão Oficial")}
              </div>
              <div className="hist-podium-crest">
                {ch.logo ? <Img src={ch.logo} alt={ch.teamName} size={48} /> : <Img src="/assets/awards/bagre-champion-trophy.png" alt="Troféu Campeão" size={48} />}
              </div>
              <div className="podium-roster hist-lineup-chips">
                {(ch.lineup || []).map((p: string, i: number) => {
                  const isCap = i === 0 || p === ch.captain;
                  return (
                    <span key={p} className={`roster-member ${isCap ? "cap" : ""}`}>
                      {p}
                    </span>
                  );
                })}
              </div>
            </article>

            {/* Vice-Campeão */}
            <article className="podium-card hist-podium-slot is-runnerup">
              <div className="podium-eyebrow">VICE-CAMPEÃO</div>
              <div className="podium-team" style={{ fontSize: "34px" }}>{ru.teamName || "—"}</div>
              <div style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                {ru.title || "Vice-campeão da edição"}
              </div>
              <div className="hist-podium-crest">
                {ru.logo ? <Img src={ru.logo} alt={ru.teamName} size={40} /> : <Img src="/assets/awards/bagre-runner-up-silver-medal.png" alt="Medalha de Vice" size={40} />}
              </div>
              <div className="podium-roster hist-lineup-chips">
                {(ru.lineup || []).map((p: string, i: number) => {
                  const isCap = i === 0 || p === ru.captain;
                  return (
                    <span key={p} className={`roster-member ${isCap ? "cap" : ""}`}>
                      {p}
                    </span>
                  );
                })}
              </div>
            </article>
          </>
        )}
      </div>

      {/* Grid de Awards da Edição (se houver, e.g. CJ5) */}
      {awards.length > 0 && (
        <div className="hist-kpi-grid">
          {awards.map((a: Any) => (
            <div key={a.title} className="hist-kpi-box">
              <div
                className="hist-kpi-icon"
                style={
                  a.icon === "crown"
                    ? { background: "rgba(245, 158, 11, 0.12)", borderColor: "rgba(245, 158, 11, 0.3)", color: "#F59E0B" }
                    : a.icon === "shield"
                    ? { background: "rgba(14, 165, 233, 0.12)", borderColor: "rgba(14, 165, 233, 0.3)", color: "#0EA5E9" }
                    : undefined
                }
              >
                {a.icon === "crown" ? (
                  <IconCrown className="size-5" />
                ) : a.icon === "crosshair" || a.icon === "target" ? (
                  <IconTarget className="size-5" />
                ) : a.icon === "flame" ? (
                  <IconFlame className="size-5" />
                ) : a.icon === "shield" ? (
                  <IconShield className="size-5" />
                ) : (
                  <IconStar className="size-5" />
                )}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">{a.title}</div>
                <div className="mt-0.5 text-[15px] font-bold text-white">
                  {a.player}
                  {a.team && <span className="text-[12px] font-normal text-[#9CA3AF]"> ({a.team})</span>}
                </div>
                <div className="text-[12px] font-semibold text-[#D1D5DB] tabular-nums">{a.stat}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Seção Elencos Homologados */}
      <div className="section-head">
        <h3 className="section-title">ELENCOS HOMOLOGADOS</h3>
        <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
          {edition.teams?.length || 0} equipes registradas
        </span>
      </div>

      <div className="teams-grid hist-teams-grid">
        {(edition.teams || []).map((t: Any, i: number) => {
          const players: string[] = Array.isArray(t.players)
            ? t.players.map((p: Any) => (typeof p === "string" ? p : p.nickname))
            : [];
          const seed = isLive
            ? (i < 4 ? `Seed ${i + 1}` : "Fase de Grupos")
            : t.placement || (i === 0 ? "1º Lugar" : i === 1 ? "2º Lugar" : i === 2 ? "3º Lugar" : "Fase de Grupos");
          return (
            <article key={t.name} className="team-card hist-team-card">
              <div className="team-card-top">
                <div className="team-name">{t.name}</div>
                <span className="team-seed">{seed}</span>
              </div>
              <ul className="lineup-list hist-roster-list">
                {players.map((p) => {
                  const isCap = p === t.captain;
                  return (
                    <li key={p} className={isCap ? "hist-roster-player is-cap" : "hist-roster-player"}>
                      <span>{p}</span>
                      {isCap && <span className="cap-tag">CAP</span>}
                    </li>
                  );
                })}
              </ul>
            </article>
          );
        })}
      </div>

      {/* Sub-navegação para Chaveamento e Estatísticas */}
      <nav role="tablist" aria-label="Detalhes da Edição" className="sub-nav-bar mt-4 overflow-x-auto">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            id={`history-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            aria-controls="history-content-slot"
            tabIndex={active === t.id ? 0 : -1}
            onKeyDown={(e) => key(e, i)}
            onClick={() => !unconfirmed && onTab(t.id)}
            className={`sub-tab-btn ${active === t.id ? "active" : ""}`}
          >
            <span>{t.label}</span>
            {t.count !== null && t.count > 0 && (
              <span className="chip ml-1.5 px-2 py-0.5 text-[11px] tabular-nums">{t.count}</span>
            )}
          </button>
        ))}
      </nav>

      <div id="history-content-slot" role="tabpanel" tabIndex={0} aria-labelledby={`history-tab-${active}`}>
        {unconfirmed || active === "partidas" ? (
          <MatchesTab edition={edition} />
        ) : active === "times" ? (
          <TeamsTab edition={edition} />
        ) : active === "leaderboard" ? (
          <Leaderboard edition={edition} />
        ) : null}
      </div>
    </div>
  );
}

/* ========================================================================
   Visão Ranking Geral: Quadro Histórico de Medalhas + Carreira
   ======================================================================== */
function RankingView({ hof, onCj7 }: { hof: Any; onCj7: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="mb-2 font-display text-[28px] text-white">Quadro Histórico de Medalhas</h2>
        <p className="mb-4 text-[14px] text-[#9CA3AF]">
          Histórico consolidado de títulos e vice-campeonatos por atleta em todas as 7 edições da Copa Junge.
        </p>
        <div role="region" tabIndex={0} aria-label="Quadro de Medalhas" className="overflow-x-auto rounded-2xl bg-[#13131A] border border-[#2D2D3D]">
          <table className="stats-table w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="text-[12px] text-[#9CA3AF] border-b border-[#2D2D3D] bg-[#0A0A0F]/60">
                <th scope="col" className="p-3 text-left">#</th>
                <th scope="col" className="p-3 text-left">Jogador</th>
                <th scope="col" className="p-3 text-center">Ouro</th>
                <th scope="col" className="p-3 text-center">Prata</th>
                <th scope="col" className="p-3 text-left">Títulos</th>
                <th scope="col" className="p-3 text-left">Vices</th>
              </tr>
            </thead>
            <tbody>
              {(hof?.medalTable || []).map((m: Any, i: number) => (
                <tr key={m.nickname} className="border-t border-[#1F1F2E]">
                  <td className="p-3 font-semibold tabular-nums">{i + 1}º</td>
                  <td className="p-3 font-semibold text-white">
                    <a href={playerLink(m.nickname)} className="hover:text-[#FF8A4C]">
                      {m.nickname}
                    </a>
                  </td>
                  <td className="p-3 text-center font-bold text-[#F59E0B] tabular-nums">{m.gold}</td>
                  <td className="p-3 text-center font-bold text-[#CBD5E1] tabular-nums">{m.silver}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {m.titles.map((t: string) => (
                        <span key={t} className="chip chip-yellow whitespace-nowrap">
                          <IconTrophy className="size-3 text-[#F59E0B]" /> {t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(m.silverTitles || []).map((t: string) => (
                        <span key={t} className="chip whitespace-nowrap">
                          <IconMedal className="size-3 text-[#CBD5E1]" /> {t}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <RankingGeralView onCj7={onCj7} />
    </div>
  );
}

/* ========================================================================
   Visão Hall of Fame: Galeria dos Campeões + Recordes Históricos
   ======================================================================== */
function HallOfFameView({
  hof,
  onCj7,
  onRankingGeral,
}: {
  hof: Any;
  onCj7: () => void;
  onRankingGeral: () => void;
}) {
  return (
    <div className="flex flex-col gap-8">
      {/* Galeria dos Campeões Históricos */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[28px] text-white">Galeria dos Campeões Históricos</h2>
            <p className="text-[14px] text-[#9CA3AF]">
              Equipes que gravaram seu nome na taça da Copa Junge desde a primeira edição em 2021.
            </p>
          </div>
          <button type="button" onClick={onRankingGeral} className="btn-secondary min-h-11">
            Ver Quadro de Medalhas Geral →
          </button>
        </div>

        <div className="teams-grid hist-teams-grid">
          {(hof?.champions || []).map((c: Any) => (
            <article key={c.editionId} className="team-card hist-team-card">
              <div className="team-card-top">
                <div className="team-name">{c.teamName}</div>
                <span className="team-seed">{c.editionName || c.editionId?.toUpperCase()}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBlock: "4px" }}>
                {c.logo ? (
                  <Img src={c.logo} alt={c.teamName} size={36} />
                ) : (
                  <Img src="/assets/awards/bagre-champion-trophy.png" alt="Troféu" size={36} />
                )}
                <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                  Capitão: <strong style={{ color: "var(--text-primary)" }}>{c.captain || "—"}</strong>
                </div>
              </div>
              <ul className="lineup-list hist-roster-list">
                {(c.roster || []).map((p: string) => {
                  const isCap = p === c.captain;
                  return (
                    <li key={p} className={isCap ? "hist-roster-player is-cap" : "hist-roster-player"}>
                      <span>{p}</span>
                      {isCap && <span className="cap-tag">CAP</span>}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </div>
      </div>

      {/* Recordes Históricos das Copas */}
      <div>
        <h2 className="mb-3 font-display text-[28px] text-white">Recordes Históricos das Copas</h2>
        <div className="hist-kpi-grid">
          <div className="hist-kpi-box">
            <div className="hist-kpi-icon" style={{ background: "rgba(255, 85, 0, 0.12)", color: "#FF5500" }}>
              <IconBolt className="size-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Maior Rating em Edição</div>
              <div className="mt-0.5 text-[15px] font-bold text-white">rhandreco</div>
              <div className="text-[12px] font-semibold text-[#FF8A4C] tabular-nums">1.79 Rating · Copa Junge 5</div>
            </div>
          </div>

          <div className="hist-kpi-box">
            <div className="hist-kpi-icon" style={{ background: "rgba(239, 68, 68, 0.12)", color: "#EF4444" }}>
              <IconFlame className="size-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Maior Dano por Round</div>
              <div className="mt-0.5 text-[15px] font-bold text-white">rhandreco</div>
              <div className="text-[12px] font-semibold text-[#EF4444] tabular-nums">114.3 ADR · Copa Junge 5</div>
            </div>
          </div>

          <div className="hist-kpi-box">
            <div className="hist-kpi-icon" style={{ background: "rgba(14, 165, 233, 0.12)", color: "#0EA5E9" }}>
              <IconShield className="size-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Mais Clutches em Edição</div>
              <div className="mt-0.5 text-[15px] font-bold text-white">SnalpinhA</div>
              <div className="text-[12px] font-semibold text-[#0EA5E9] tabular-nums">8 Clutches Vencidos · Copa Junge 6</div>
            </div>
          </div>

          <div className="hist-kpi-box">
            <div className="hist-kpi-icon" style={{ background: "rgba(245, 158, 11, 0.12)", color: "#F59E0B" }}>
              <IconCrown className="size-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Bicampeão Invicto</div>
              <div className="mt-0.5 text-[15px] font-bold text-white">rhandreco</div>
              <div className="text-[12px] font-semibold text-[#F59E0B]">Campeão CJ5 (9G) &amp; CJ6 (Pynarol)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================
   Subcomponentes Detalhados de Times, Partidas e Planilhas
   ======================================================================== */
function useTeams(id: string) {
  const [teams, setTeams] = useState<Any[] | null>(null);
  useEffect(() => {
    let live = true;
    api().then((s) => s.getEditionTeamsWithStats(id)).then((t) => live && setTeams(t));
    return () => { live = false; };
  }, [id]);
  return teams;
}

function TeamsTab({ edition }: Any) {
  const teams = useTeams(edition.id);
  if (!teams) return <Skel h={320} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[18px] font-semibold text-white">Elencos Oficiais &amp; Desempenho Agregado</h3>
        <span className="chip tabular-nums">{teams.length} equipes participantes</span>
      </div>

      <div className="hist-teams-grid">
        {teams.map((t: Any, i: number) => (
          <article key={t.name} className="hist-team-card">
            <div className="hist-team-head">
              <div className="hist-team-brand">
                <div className="hist-team-logo">
                  {t.logo ? <Img src={t.logo} alt={t.name} size={30} /> : <div className="size-6 rounded bg-[#2D2D3D]" />}
                </div>
                <div>
                  <h4 className="font-display text-[22px] leading-tight text-white">{t.name}</h4>
                  <div className="flex flex-wrap gap-1 text-[12px] text-[#9CA3AF] tabular-nums">
                    <span>Capitão: <strong className="text-white">{t.captain || "—"}</strong></span>
                    {t.pr ? <span>· PR: <strong className="text-white">{t.pr}</strong></span> : null}
                    {t.stats?.matches > 0 && <span>· {t.stats.wins}V - {t.stats.losses}D ({t.stats.winRate}%)</span>}
                  </div>
                </div>
              </div>
              <span className="chip chip-cyan whitespace-nowrap shrink-0">{i < 4 ? `Seed ${i + 1}` : "Grupos"}</span>
            </div>

            <ul className="hist-roster-list">
              {t.roster.map((p: Any) => {
                const isCap = Boolean(p.isCaptain || p.nickname === t.captain);
                return (
                  <li key={p.nickname}>
                    <a
                      href={playerLink(p.nickname)}
                      className={`hist-roster-player transition-colors hover:bg-[rgba(255,255,255,0.06)] ${isCap ? "is-cap" : ""}`}
                    >
                      <span className="flex items-center gap-2">
                        <PlayerAvatar size={24} nickname={p.nickname} captain={isCap} />
                        <PotBadge pote={p.pot} captain={isCap} />
                        <strong className="text-white">{p.nickname}</strong>
                      </span>
                      <span className="flex items-center gap-2 text-[12px] text-[#9CA3AF] tabular-nums">
                        {p.matchesPlayed > 0 ? (
                          <>
                            <span>{p.wins || 0}V/{p.losses || 0}D</span>
                            <span>K/D: {p.kd || "—"}</span>
                            <span className="font-semibold text-[#FF8A4C]">{p.rating || "—"}</span>
                          </>
                        ) : (
                          <span>{edition.metadata?.individualStatsUnavailableReason ? "Dados não publicados" : "Pós-Draft"}</span>
                        )}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

function Streams({ streams }: { streams: Any }) {
  if (!Array.isArray(streams)) return null;
  const ok = streams.filter((s: Any) => typeof s?.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(s.videoId));
  return ok.length ? (
    <div className="flex flex-wrap gap-2">
      {ok.map((s: Any) => {
        const t = Number.isSafeInteger(s.startSeconds) && s.startSeconds > 0 ? `&t=${s.startSeconds}s` : "";
        const label = s.label || "Assistir transmissão";
        const title = typeof s.title === "string" ? s.title.replace(/[&<>"']/g, "") : "Transmissão da partida";
        return (
          <a
            key={s.videoId + t}
            href={`https://www.youtube.com/watch?v=${s.videoId}${t}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label}: ${title}`}
            title={title}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1F1F2E] px-3 text-[13px] text-white hover:bg-[#2D2D3D]"
          >
            <IconPlay className="size-3 text-white" />
            <span>{label}</span>
          </a>
        );
      })}
    </div>
  ) : null;
}

function SourceNote({ s }: Any) {
  if (s?.type === "spreadsheet-reconstruction") return <Note>Resultado reconstruído da planilha: {s.method || "somas de MVP por mapa"} {s.limitations || "Sem confirmação por placar final explícito ou sala identificada."}</Note>;
  if (!s?.url) return null;
  return <Note>Placar por mapa: <a className="text-[#FF8A4C]" href={s.url} target="_blank" rel="noopener noreferrer">{s.label || "Fonte oficial"}</a></Note>;
}

function Evidence({ m }: Any) {
  const notes = Array.isArray(m.sourceNotes) ? [...m.sourceNotes] : [];
  if (Number.isFinite(m.drawnMaps) && m.drawnMaps > 0) notes.unshift(`Placar da série por mapas vencidos; ${m.drawnMaps} ${m.drawnMaps === 1 ? "mapa empatado" : "mapas empatados"}.`);
  return notes.length ? <Note>{notes.join(" ")}</Note> : null;
}

function Candidates({ m }: Any) {
  const mr = Array.isArray(m.mapResults) ? m.mapResults.filter((r: Any) => r.status === "visually-confirmed") : [], uk = Array.isArray(m.unknownVideoResults) ? m.unknownVideoResults : [];
  if (!mr.length && !uk.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {mr.map((r: Any, i: number) => (
        <div key={`c${i}`} className="flex flex-col gap-0.5 rounded-lg bg-[#0F0F15] p-2 text-[13px]">
          <strong className="text-white">{r.mapIndex ? `Mapa ${r.mapIndex} · ` : ""}{mapLabel(r.mapName, "Mapa")} · Resultado do mapa</strong>
          <span className="tabular-nums">{m.teamA} {r.teamAScore}–{r.teamBScore} {m.teamB}</span>
          <a className="text-[#FF8A4C]" href={r.url || `https://www.youtube.com/watch?v=${r.videoId}&t=${r.timestampSeconds}s`} target="_blank" rel="noopener noreferrer">Ver confirmação visual ({mmss(r.timestampSeconds)})</a>
          <Note>{r.evidence}</Note>
        </div>
      ))}
      {uk.map((r: Any, i: number) => (
        <div key={`u${i}`} className="flex flex-col gap-0.5 rounded-lg bg-[#0F0F15] p-2 text-[13px]">
          <strong className="text-white">Resultado do mapa desconhecido</strong>
          <span>{r.visibleFinalScore ? `Placar final visível ${r.visibleFinalScore}${r.mapName ? ` em ${mapLabel(r.mapName, "")}` : ""}, sem atribuição confirmada às equipes.` : `${r.visibleIntermediateScore ? `Placar intermediário ${r.visibleIntermediateScore}; ` : ""}o trecho final não confirmou o placar.`}</span>
          <a className="text-[#FF8A4C]" href={`https://www.youtube.com/watch?v=${r.videoId}&t=${r.timestampSeconds}s`} target="_blank" rel="noopener noreferrer">Rever trecho ({mmss(r.timestampSeconds)})</a>
          <Note>{r.evidence}</Note>
        </div>
      ))}
    </div>
  );
}

function MatchCard({ m, bracket, isFinal, onOpen }: Any) {
  const wA = m.scoreA > m.scoreB, wB = m.scoreB > m.scoreA, clickable = !bracket && m.matchId;
  const inner = (
    <>
      <div className="flex justify-between text-[12px] text-[#9CA3AF]">
        <span>{m.label || (bracket ? "Confronto" : "Partida FACEIT")}</span>
        <span className="text-[#6EE7B7]">{bracket ? "Finalizado" : m.statusLabel || "Concluída"}</span>
      </div>
      {[[m.teamA, m.scoreA, wA], [m.teamB, m.scoreB, wB]].map(([t, s, w], i) => (
        <div key={i} className={`flex justify-between text-[15px] ${w ? "font-semibold text-white" : "text-[#D1D5DB]"}`}>
          <span className="inline-flex items-center gap-1">
            {w && (bracket ? <IconTrophy className="inline size-3.5 text-[#F59E0B]" /> : <IconCheck className="size-3.5 text-[#10B981]" />)}
            <span>{t}</span>
          </span>
          <span className="font-display text-[20px] tabular-nums">{s ?? "—"}</span>
        </div>
      ))}
      <Evidence m={m} />
      {!bracket && <Candidates m={m} />}
      {m.maps && (
        <div className="flex flex-wrap gap-1.5">
          {m.maps.map((mp: Any, i: number) => (
            <Pill key={i}>{mapLabel(mp.mapName, bracket ? `M${i + 1}` : `Mapa ${i + 1}`)}: {mp.scoreA}-{mp.scoreB}</Pill>
          ))}
        </div>
      )}
      <SourceNote s={m.resultSource} />
      <Streams streams={m.youtubeStreams} />
    </>
  );
  const cls = `history-match-card flex flex-col gap-2 rounded-2xl p-4 text-left ${isFinal ? "bg-[rgba(245,158,11,.05)] shadow-[inset_0_0_0_1px_rgba(245,158,11,.35)]" : "bg-[#13131A]"}`;
  return clickable ? (
    <div data-match-id={m.matchId} className={`${cls} cursor-pointer hover:bg-[#1A1A24]`} onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) onOpen(m.matchId); }}>
      {inner}
    </div>
  ) : (
    <div className={cls} data-match-label={m.label || ""}>{inner}</div>
  );
}

function StandTable({ rows, single }: { rows: Any[]; single?: boolean }) {
  return (
    <div role="region" tabIndex={0} aria-label="Classificação. Deslize horizontalmente para ver todas as colunas." className="overflow-x-auto rounded-2xl bg-[#13131A]">
      <table className="stats-table w-full min-w-[420px] text-[14px]">
        <thead>
          <tr className="text-[12px] text-[#9CA3AF]">
            <th className="p-2 text-left">#</th>
            <th className="text-left">Time</th>
            <th>J</th>
            <th>V</th>
            <th>E</th>
            <th>D</th>
            <th>SR</th>
            <th>PTS</th>
            {single && <th className="text-left">Status</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const q = single ? (t.qualified === "semis" ? "b" : t.qualified === "quarters" ? "g" : "") : t.qualified === "upper_semis" ? "b" : t.qualified === "quarters" ? "g" : "";
            return (
              <tr key={t.team} className={`border-t border-[#1F1F2E] text-center ${q === "b" ? "shadow-[inset_3px_0_0_#22D3EE]" : q === "g" ? "shadow-[inset_3px_0_0_#10B981]" : ""}`}>
                <td className="p-2 text-left font-semibold tabular-nums">{t.position}º</td>
                <td className="text-left font-semibold text-white">{t.team}</td>
                <td className="tabular-nums">{single ? t.played ?? t.wins + t.draws + t.losses : t.matches}</td>
                <td className="text-[#10B981] tabular-nums">{t.wins}</td>
                <td className="text-[#F59E0B] tabular-nums">{t.draws}</td>
                <td className="text-[#EF4444] tabular-nums">{t.losses}</td>
                <td className="tabular-nums">{t.roundDiff !== undefined ? (t.roundDiff > 0 ? `+${t.roundDiff}` : t.roundDiff) : "—"}</td>
                <td className="font-bold text-white tabular-nums">{t.points}</td>
                {single && (
                  <td className="text-left">
                    {t.status ? (
                      <span className={`chip ${t.qualified === "semis" ? "chip-cyan" : t.qualified === "quarters" ? "chip-green" : ""} text-[11px]`}>
                        {t.status}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const Legend = ({ c, children }: { c: string; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="size-2 rounded-full" style={{ background: c }} />
    <span>{children}</span>
  </span>
);

function Standings({ s }: Any) {
  if (!s) return <p className="text-[14px] text-[#9CA3AF]">Sem tabela de classificação disponível.</p>;
  if (s.groupA && s.groupB) {
    return (
      <div className="flex flex-col gap-3">
        <div className="grid gap-4 lg:grid-cols-2">
          {[["GRUPO A", s.groupA], ["GRUPO B", s.groupB]].map(([l, r]) => (
            <div key={l}>
              <h4 className="mb-2 font-display text-[18px] text-[#9CA3AF]">{l}</h4>
              <StandTable rows={r} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-4 text-[12px] text-[#9CA3AF]">
          <Legend c="#22D3EE">1º Colocado — Classificado direto à Upper Semifinal</Legend>
          <Legend c="#10B981">2º e 3º Colocados — Quartas de Final</Legend>
        </div>
        {s.tiebreakers && (
          <div className="rounded-xl border border-[rgba(245,158,11,.25)] bg-[rgba(245,158,11,.06)] p-4">
            <h5 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#F59E0B]">
              <IconScale className="size-4" />
              Tiebreakers Disputados:
            </h5>
            {s.tiebreakers.map((tb: Any) => (
              <div key={tb.label} className="flex flex-wrap justify-between gap-2 text-[13px]">
                <span>{tb.label}: <strong>{tb.teamA}</strong> ({tb.scoreA}) vs <strong>{tb.teamB}</strong> ({tb.scoreB})</span>
                <Pill>{tb.maps?.map((m: Any) => `Score: ${m.scoreA}-${m.scoreB}`).join(", ")}</Pill>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (Array.isArray(s)) {
    const semi = s.some((t: Any) => t.qualified === "semis"), qf = s.some((t: Any) => t.qualified === "quarters");
    return (
      <div className="flex flex-col gap-2">
        <StandTable rows={s} single />
        {(semi || qf) && (
          <div className="flex flex-wrap gap-4 text-[12px] text-[#9CA3AF]">
            {semi && <Legend c="#22D3EE">Classificado direto à Semifinal</Legend>}
            {qf && <Legend c="#10B981">Classificado às Quartas de Final</Legend>}
          </div>
        )}
      </div>
    );
  }
  return null;
}

function Bracket({ p }: Any) {
  const as = (v: Any) => (Array.isArray(v) ? v : v ? [v] : []), cols: Any[] = [];
  const qf = as(p.quarterFinals), sf = as(p.semiFinals), us = as(p.upperSemiFinal), ls = as(p.lowerSemiFinal), gf = as(p.grandFinal);
  if (qf.length) cols.push({ title: "Quartas de Final", matches: qf });
  if (us.length || ls.length) cols.push({ title: "Semifinais (Upper & Lower)", matches: [...us, ...ls] });
  else if (sf.length) cols.push({ title: "Semifinais", matches: sf });
  if (gf.length) cols.push({ title: "Grande Final", matches: gf, isFinal: true });
  if (!cols.length) return <p className="text-[14px] text-[#9CA3AF]">Chaveamento não documentado nesta fonte.</p>;

  return (
    <div className="grid gap-4 md:grid-flow-col md:auto-cols-fr">
      {cols.map((c) => (
        <div key={c.title} className="flex flex-col gap-3">
          <h4 className={`flex items-center gap-1.5 text-[14px] font-semibold ${c.isFinal ? "text-[#FCD34D]" : "text-[#9CA3AF]"}`}>
            {c.isFinal && <IconTrophy className="size-4 text-[#F59E0B]" />}
            {c.title}
          </h4>
          {c.matches.map((m: Any, i: number) => (
            <MatchCard key={i} m={m} bracket isFinal={c.isFinal} />
          ))}
        </div>
      ))}
    </div>
  );
}

function MatchesTab({ edition }: Any) {
  const [team, setTeam] = useState("all");
  const [modal, setModal] = useState<Any>(null);
  const open = useCallback(async (id: string) => {
    const s = await (await api()).getMatchStats(id);
    if (s) setModal(s);
  }, []);
  const matches: Any[] = edition.matches || [];

  const List = (all = false) => {
    const t = all ? "all" : team.toLowerCase();
    const list = t === "all" ? matches : matches.filter((m) => m.teamA?.toLowerCase().includes(t) || m.teamB?.toLowerCase().includes(t));
    return list.length ? (
      list.map((m, i) => <MatchCard key={m.matchId || i} m={m} onOpen={open} />)
    ) : (
      <p className="col-span-full text-[14px] text-[#9CA3AF]">Nenhuma partida encontrada com o filtro selecionado.</p>
    );
  };

  if (edition.identityStatus === "unconfirmed") {
    return (
      <div className="flex flex-col gap-4">
        <section role="note" className="card-surface p-4">
          <strong className="text-white">Arquivo parcial de transmissões</strong>
          <p className="text-[14px] text-[#D1D5DB]">
            Equipes e datas vêm dos títulos e horários públicos das transmissões. A atribuição das fases permanece limitada às evidências disponíveis; resultados de mapa aparecem apenas quando confirmados visualmente.
          </p>
        </section>
        <section>
          <H3>Confrontos encontrados nos VODs ({matches.length})</H3>
          <div className="grid gap-3 md:grid-cols-2">{List(true)}</div>
        </section>
        {modal && <MatchModal s={modal} onClose={() => setModal(null)} />}
      </div>
    );
  }

  if (edition.status === "ongoing" || edition.status === "upcoming") {
    return (
      <Card>
        <H3>Tabela de Rodadas · Copa Junge 7</H3>
        <p className="mb-4 text-[13px] text-[#9CA3AF]">
          {edition.status === "upcoming"
            ? "A edição ainda não começou. Estes são apenas os confrontos agendados; nenhum resultado ou transmissão foi publicado."
            : "Confrontos e horários publicados para esta edição."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((m, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-2xl bg-[#0F0F15] p-4">
              <div className="flex justify-between text-[12px] text-[#9CA3AF]">
                <span>Rodada {m.round} · {m.date}</span>
                <span className="font-semibold text-[#22D3EE] tabular-nums">{m.time}</span>
              </div>
              {[m.teamA, m.teamB].map((t) => (
                <div key={t} className="flex justify-between text-white font-medium">
                  <span>{t}</span>
                  <span>—</span>
                </div>
              ))}
              <div className="flex gap-1.5">
                <Pill>Confronto MD2</Pill>
                <Pill>{Array.isArray(m.youtubeStreams) && m.youtubeStreams.length ? "Disputado" : "Agendado"}</Pill>
              </div>
              <Streams streams={m.youtubeStreams} />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <H3>Classificação da Fase de Grupos</H3>
        <Standings s={edition.standings} />
        {edition.metadata?.standingsNote && (
          <p className="mt-2 text-[12px] text-[#9CA3AF]">
            {edition.metadata.standingsNote}{" "}
            <a className="text-[#FF8A4C]" href={edition.metadata.sourceUrl} target="_blank" rel="noopener noreferrer">
              Fonte oficial
            </a>
          </p>
        )}
      </div>
      {edition.playoffs && (
        <div>
          <H3>Chaveamento dos Playoffs (Mata-Mata)</H3>
          <p className="mb-3 text-[13px] text-[#9CA3AF]">
            Os placares e mapas refletem os dados disponíveis para esta edição. Estatísticas por round dependem de uma sala identificada.
          </p>
          <Bracket p={edition.playoffs} />
        </div>
      )}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[18px] font-semibold text-white">Histórico de Confrontos ({matches.length})</h3>
          <Select
            id="match-team-filter"
            aria-label="Filtrar confrontos por equipe"
            className="select max-w-[240px]"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="all">Todos os times</option>
            {(edition.teams || []).map((t: Any) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </Select>
        </div>
        <div id="matches-list-grid" className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {List()}
        </div>
      </div>
      {modal && <MatchModal s={modal} onClose={() => setModal(null)} />}
    </div>
  );
}

function MatchModal({ s, onClose }: Any) {
  const T = ({ name, rows }: Any) => (
    <div>
      <h5 className="mb-1 text-[12px] text-[#9CA3AF]">{name}</h5>
      <div className="overflow-x-auto">
        <table className="stats-table w-full text-[12px]">
          <thead>
            <tr className="text-[#9CA3AF]">
              <th className="p-1 text-left">Jogador</th>
              <th>K</th>
              <th>D</th>
              <th>A</th>
              <th>K/D</th>
              <th>ADR</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p: Any) => (
              <tr key={p.nickname} className="border-t border-[#1F1F2E] text-center tabular-nums">
                <td className="p-1.5 text-left font-semibold text-white">{p.nickname}</td>
                <td>{p.kills}</td>
                <td className="text-[#EF4444]">{p.deaths}</td>
                <td>{p.assists}</td>
                <td>{p.kd}</td>
                <td>{p.adr}</td>
                <td className="font-semibold text-[#FF8A4C]">{p.rating}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <Modal open title={`${s.teamA} (${s.scoreA}) vs ${s.teamB} (${s.scoreB})`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#FF5500]">Scoreboard Oficial FACEIT</span>
        {s.faceitUrl && (
          <a className="text-[13px] text-[#22D3EE]" href={s.faceitUrl} target="_blank" rel="noopener noreferrer">
            Abrir Match Room na FACEIT ↗
          </a>
        )}
        {(s.maps || []).map((mp: Any, i: number) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl bg-[#0F0F15] p-4">
            <div className="flex justify-between border-b border-[#1F1F2E] pb-2 font-display text-[20px]">
              <span className="text-[#22D3EE]">Mapa {i + 1}: {mp.map ? mp.map.replace("de_", "").toUpperCase() : "Competitivo"}</span>
              <span className="text-white tabular-nums">{mp.scoreA} — {mp.scoreB}</span>
            </div>
            {mp.teamA && mp.teamB && (
              <>
                <T name={s.teamA} rows={mp.teamA} />
                <T name={s.teamB} rows={mp.teamB} />
              </>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}

const SORTABLE: [string, string][] = [
  ["position", "#"],
  ["", "Jogador"],
  ["pot", "Pote"],
  ["", "Time"],
  ["matchesPlayed", "Partidas"],
  ["winRate", "Win %"],
  ["rating", "Rating 2.0"],
  ["kd", "K/D"],
  ["adr", "ADR"],
  ["headshotPercentage", "HS%"],
  ["clutchWins", "Clutches"],
];

function Leaderboard({ edition }: Any) {
  const [f, setF] = useState({ search: "", pot: "all", team: "all", sortBy: "rating", sortDir: "desc" as "asc" | "desc" });
  const [rows, setRows] = useState<Any[] | null>(null);
  const hasPlayers = Boolean(edition.players?.length);
  const ss = edition.spreadsheetStats;
  const hasSpreadsheet = Boolean(ss?.records?.length);
  const [viewMode, setViewMode] = useState<"standard" | "spreadsheet">(
    hasPlayers ? "standard" : "spreadsheet"
  );

  const plain = hasPlayers && viewMode === "standard";

  useEffect(() => {
    if (!plain) return;
    let live = true;
    api().then((s) => s.getEditionPlayers(edition.id, f)).then((r) => live && setRows(r));
    return () => { live = false; };
  }, [edition.id, f, plain]);

  if (viewMode === "spreadsheet" && hasSpreadsheet) {
    const headers: string[] = Array.isArray(ss.headers) ? ss.headers : [];
    if (!headers.length) return null;
    return (
      <section className="flex flex-col gap-3">
        {hasPlayers && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setViewMode("standard")}
              className="chip chip-orange min-h-9 px-3 py-1 text-[12px] font-semibold cursor-pointer"
            >
              ← Ver Estatísticas Oficiais ({edition.players.length} Atletas)
            </button>
          </div>
        )}
        <header>
          <H3>Estatísticas individuais · {edition.name}</H3>
          <p className="text-[13px] text-[#9CA3AF]">
            {ss.records.length} registros da aba {ss.sourceSheet} de {ss.sourceFile}. Cabeçalhos, percentuais e valores originais preservados.
          </p>
        </header>
        <div role="region" tabIndex={0} aria-label={`Estatísticas originais da ${edition.name}; deslize horizontalmente para consultar todas as colunas`} className="overflow-x-auto rounded-2xl bg-[#13131A]">
          <table className="stats-table history-spreadsheet-table w-full text-[13px]" data-source-sheet={ss.sourceSheet}>
            <caption className="sr-only">Dados originais da planilha para {edition.name}</caption>
            <thead>
              <tr className="text-[#9CA3AF]">
                {headers.map((h) => (
                  <th key={h} scope="col" className="whitespace-nowrap p-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ss.records.map((r: Any, i: number) => (
                <tr key={i} className="border-t border-[#1F1F2E] tabular-nums">
                  {headers.map((h) => {
                    const v = r?.[h];
                    if (v === null || v === undefined || v === "") return <td key={h} aria-label="Valor ausente na fonte" className="p-2">—</td>;
                    if ((h === "HS%" || h === "%HS") && Number.isFinite(Number(v))) {
                      const n = Number(v), pc = n > 1 ? n : n * 100;
                      return (
                        <td key={h} data-raw-value={String(v)} title={`Valor original da planilha: ${v}`} className="p-2">
                          {new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(pc)}%
                        </td>
                      );
                    }
                    return <td key={h} className="whitespace-nowrap p-2">{String(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  if (!plain) {
    const why = edition.metadata?.individualStatsUnavailableReason;
    return (
      <Card>
        <H3>Estatísticas individuais não consolidadas</H3>
        <p className="text-[14px] text-[#9CA3AF]">
          {why || "Esta edição preserva apenas os confrontos e tabelas consolidadas; estatísticas individuais dependem da publicação das fontes originais."}
        </p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <H3>Estatísticas Oficiais da Edição ({edition.players?.length || 0} Atletas)</H3>
        {hasSpreadsheet && (
          <button
            type="button"
            onClick={() => setViewMode("spreadsheet")}
            className="chip chip-cyan min-h-9 px-3 py-1 text-[12px] font-semibold cursor-pointer"
          >
            Ver Planilha Original ({ss.records.length} Linhas) →
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Buscar jogador..."
          value={f.search}
          onChange={(e) => setF({ ...f, search: e.target.value })}
          className="input min-h-11 max-w-[240px]"
          aria-label="Buscar jogador"
        />
        <Select
          id="leaderboard-pot-filter"
          aria-label="Filtrar por pote"
          className="select max-w-[160px]"
          value={f.pot}
          onChange={(e) => setF({ ...f, pot: e.target.value })}
        >
          <option value="all">Todos os potes</option>
          <option value="1">Pote 1</option>
          <option value="2">Pote 2</option>
          <option value="3">Pote 3</option>
          <option value="4">Pote 4</option>
          <option value="5">Pote 5</option>
        </Select>
        <Select
          id="leaderboard-team-filter"
          aria-label="Filtrar por equipe"
          className="select max-w-[200px]"
          value={f.team}
          onChange={(e) => setF({ ...f, team: e.target.value })}
        >
          <option value="all">Todas as equipes</option>
          {(edition.teams || []).map((t: Any) => (
            <option key={t.name} value={t.name}>
              {t.name}
            </option>
          ))}
        </Select>
      </div>

      {!rows ? (
        <Skel h={320} />
      ) : (
        <div role="region" tabIndex={0} aria-label="Estatísticas dos jogadores" className="overflow-x-auto rounded-2xl bg-[#13131A]">
          <table className="stats-table w-full min-w-[760px] text-[13px]">
            <thead>
              <tr className="text-[12px] text-[#9CA3AF]">
                {SORTABLE.map(([k, label]) => (
                  <th key={label} className={`p-2 ${k ? "cursor-pointer hover:text-white" : ""}`} onClick={() => k && setF({ ...f, sortBy: k, sortDir: f.sortBy === k && f.sortDir === "desc" ? "asc" : "desc" })}>
                    {label} {f.sortBy === k ? (f.sortDir === "desc" ? "↓" : "↑") : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.nickname} className="border-t border-[#1F1F2E] text-center tabular-nums">
                  <td className="p-2 font-semibold">{i + 1}º</td>
                  <td className="p-2 text-left font-semibold text-white">
                    <a href={playerLink(r.nickname)} className="hover:text-[#FF8A4C]">
                      {r.nickname}
                    </a>
                  </td>
                  <td><PotBadge pote={r.pot} /></td>
                  <td className="text-left text-[#D1D5DB]">{r.team || "—"}</td>
                  <td>{r.matchesPlayed}</td>
                  <td>{r.winRate !== null ? `${r.winRate}%` : "—"}</td>
                  <td className="font-bold text-[#FF8A4C]">{r.rating !== null ? r.rating.toFixed(2) : "—"}</td>
                  <td>{r.kd !== null ? r.kd.toFixed(2) : "—"}</td>
                  <td>{r.adr !== null ? r.adr.toFixed(1) : "—"}</td>
                  <td>{r.headshotPercentage !== null ? `${r.headshotPercentage}%` : "—"}</td>
                  <td>{r.clutchWins ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
