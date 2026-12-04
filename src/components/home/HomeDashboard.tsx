"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CJ7_PLAYOFFS, CJ7_ROUND_LABELS, type Participant } from "@/lib/cj-data";
import { cj7GlobalStats, cj7Matches, cj7Phase, cj7Standings, teamById, type HomeMatch, cj7PlayoffSeries, cj7Finalists } from "@/lib/cj7-live";
import { StandingsTable } from "./StandingsTable";
import { CJ7Ranking } from "./CJ7Ranking";
import { CjIcon } from "@/components/nav/CjIcon";
import { HomeHub } from "./HomeHub";
import { playerPhoto } from "@/lib/player-photo";

const fmtInt = new Intl.NumberFormat("pt-BR");
const MAX_HUB_MATCHES = 3;
const fmtWhen = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d > 0 ? `${pad(d)}d ` : ""}${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}

function Section({ id, title, action, children, className = "" }: { id?: string; title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`card-surface cj-enter flex flex-col gap-4 p-5 sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[24px] leading-7 tracking-[0.5px] text-white sm:text-[26px] sm:leading-8">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function SegTabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F] p-1">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={`min-h-11 flex-1 rounded-lg px-3 text-[13px] font-semibold transition-colors ${value === it.id ? "bg-[#1F1F2E] text-white ring-1 ring-[#FF5500]" : "text-[#9CA3AF] hover:text-white"}`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

function MatchCard({ match }: { match: HomeMatch }) {
  const home = teamById.get(match.home);
  const away = teamById.get(match.away);
  if (!home || !away) return null;
  const s = match.series;
  const homeWon = s ? s.home > s.away : false;
  const awayWon = s ? s.away > s.home : false;
  const href = match.result?.faceitRoomId ? `/match?id=${encodeURIComponent(match.result.faceitRoomId)}` : `/times/${home.id}`;
  const side = (t: typeof home, won: boolean, score: number | undefined) => (
    <div className="flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2">
        <span className="relative size-5 shrink-0"><Image src={t.logo} alt="" fill sizes="20px" className="object-contain" /></span>
        <span className={`truncate text-[14px] ${!s || won ? "font-semibold text-white" : "text-[#9CA3AF]"}`}>{t.name}</span>
      </span>
      {score != null && <span className={`font-display text-[20px] tabular-nums ${won ? "text-white" : "text-[#9CA3AF]"}`}>{score}</span>}
    </div>
  );
  return (
    <Link
      href={href}
      prefetch={false}
      className="flex min-h-[84px] w-[280px] shrink-0 snap-start flex-col justify-center gap-1.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/60 p-3.5 transition-colors hover:border-[#FF5500] lg:w-auto"
    >
      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
        <span>Rodada {match.round} · MD2</span>
        <span className={s ? "font-semibold text-[#10B981]" : "text-[#9CA3AF]"}>
          {s ? match.result?.maps.map((m) => m.name).join(" · ") : fmtWhen.format(new Date(match.scheduledAt))}
        </span>
      </div>
      {side(home, homeWon, s?.home)}
      {side(away, awayWon, s?.away)}
    </Link>
  );
}

export function HomeDashboard({ participants: _participants }: { participants: Participant[] }) {
  const matches = useMemo(() => cj7Matches(), []);
  const stats = useMemo(() => cj7GlobalStats(), []);
  const standings = useMemo(() => cj7Standings(), []);
  const phase = cj7Phase(matches);
  const now = useNow();
  const [groupTab, setGroupTab] = useState<"grupos" | "playoffs">("grupos");
  const [matchTab, setMatchTab] = useState<"proximas" | "resultados">("proximas");

  const upcoming = matches.filter((m) => !m.result).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const results = matches.filter((m) => m.result).sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  const nextGroup = now == null ? upcoming[0] : upcoming.find((m) => new Date(m.scheduledAt).getTime() > now) || upcoming[0];

  // Confrontos reais dos Playoffs com base na classificação oficial (Top 4)
  const seed1 = standings.rows[0];
  const seed2 = standings.rows[1];
  const seed3 = standings.rows[2];
  const seed4 = standings.rows[3];

  const finalists = useMemo(() => cj7Finalists(), []);
  const playoffFixtures = useMemo(() => [
    {
      id: "semifinal1",
      label: CJ7_PLAYOFFS[0].label,
      format: "MD3 Oficial",
      scheduledAt: `${CJ7_PLAYOFFS[0].date}T${CJ7_PLAYOFFS[0].time}:00-03:00`,
      home: seed2 ? { id: seed2.id, name: seed2.name, logo: seed2.logo } : null,
      away: seed3 ? { id: seed3.id, name: seed3.name, logo: seed3.logo } : null,
      fallbackHome: CJ7_PLAYOFFS[0].home,
      fallbackAway: CJ7_PLAYOFFS[0].away,
    },
    {
      id: "semifinal2",
      label: CJ7_PLAYOFFS[1].label,
      format: "MD3 Oficial",
      scheduledAt: `${CJ7_PLAYOFFS[1].date}T${CJ7_PLAYOFFS[1].time}:00-03:00`,
      home: seed1 ? { id: seed1.id, name: seed1.name, logo: seed1.logo } : null,
      away: seed4 ? { id: seed4.id, name: seed4.name, logo: seed4.logo } : null,
      fallbackHome: CJ7_PLAYOFFS[1].home,
      fallbackAway: CJ7_PLAYOFFS[1].away,
    },
    {
      id: "final",
      label: CJ7_PLAYOFFS[2].label,
      format: "MD3 Oficial",
      scheduledAt: `${CJ7_PLAYOFFS[2].date}T${CJ7_PLAYOFFS[2].time}:00-03:00`,
      home: finalists.home ? teamById.get(finalists.home) || null : null,
      away: finalists.away ? teamById.get(finalists.away) || null : null,
      fallbackHome: CJ7_PLAYOFFS[2].home,
      fallbackAway: CJ7_PLAYOFFS[2].away,
    },
  ].map((p) => ({ ...p, series: cj7PlayoffSeries(p.id as "semifinal1" | "semifinal2" | "final") })), [seed1, seed2, seed3, seed4]);
  const pendingPlayoffs = playoffFixtures.filter((p) => !p.series);
  const playoffResults = playoffFixtures.filter((p) => p.series).reverse();

  const nextPlayoff = now == null
    ? pendingPlayoffs[0] || playoffFixtures[0]
    : pendingPlayoffs.find((p) => new Date(p.scheduledAt).getTime() > now) || pendingPlayoffs[0] || playoffFixtures[playoffFixtures.length - 1];

  const heroNext = nextGroup
    ? {
        label: `Rodada ${nextGroup.round} · Fase de Grupos`,
        format: "MD2 Oficial",
        scheduledAt: nextGroup.scheduledAt,
        home: teamById.get(nextGroup.home) || null,
        away: teamById.get(nextGroup.away) || null,
      }
    : nextPlayoff
      ? {
          label: `${nextPlayoff.label} · Playoffs`,
          format: nextPlayoff.format,
          scheduledAt: nextPlayoff.scheduledAt,
          home: nextPlayoff.home,
          away: nextPlayoff.away,
        }
      : null;

  const phaseBadge = nextGroup
    ? `FASE DE GRUPOS · RODADA ${nextGroup.round}`
    : `${phase.toUpperCase()} · ${finalists.home && finalists.away ? "GRANDE FINAL MD3" : "SEMIFINAIS MD3"}`;

  const avgRoundsPerMap = stats.maps > 0 ? (stats.rounds / stats.maps).toFixed(1).replace(".", ",") : "—";
  const killsPerRound = stats.rounds > 0 ? (stats.kills / stats.rounds).toFixed(2).replace(".", ",") : "—";

  const statCards = [
    {
      label: "Partidas Disputadas",
      value: fmtInt.format(stats.matches),
      sub: `${stats.maps} mapas apurados no FACEIT`,
      subClass: "text-[#10B981]",
    },
    {
      label: "Rounds Jogados",
      value: fmtInt.format(stats.rounds),
      sub: `Média de ${avgRoundsPerMap} / mapa`,
      subClass: "text-[#9CA3AF]",
    },
    {
      label: "Kills Confirmadas",
      value: fmtInt.format(stats.kills),
      sub: `${killsPerRound} kills / round`,
      subClass: "text-[#FF5500]",
    },
    {
      label: "Média Geral de ADR",
      value: stats.adr == null ? "—" : stats.adr.toFixed(1).replace(".", ","),
      sub: `Telemetria oficial CJ7 · Até R${stats.lastRound}`,
      subClass: "text-[#0EA5E9]",
    },
  ];

  const leaders = [
    { label: "Top Fragger", p: stats.leaders.kills, tone: "text-[#FF5500]", value: (p: NonNullable<typeof stats.leaders.kills>) => `${p.kills} Kills` },
    { label: "Melhor ADR", p: stats.leaders.adr, tone: "text-[#0EA5E9]", value: (p: NonNullable<typeof stats.leaders.adr>) => `ADR ${p.adr?.toFixed(1).replace(".", ",")}` },
    { label: "Melhor Rating FACEIT", p: stats.leaders.rating, tone: "text-[#10B981]", value: (p: NonNullable<typeof stats.leaders.rating>) => `Rating ${p.rating?.toFixed(2).replace(".", ",")}` },
    { label: "Melhor Headshot %", p: stats.leaders.hsPercent, tone: "text-[#10B981]", value: (p: NonNullable<typeof stats.leaders.hsPercent>) => `${p.hsPercent?.toFixed(1).replace(".", ",")}% HS Ratio` },
    { label: "Melhor K/D", p: stats.leaders.kd, tone: "text-[#0EA5E9]", value: (p: NonNullable<typeof stats.leaders.kd>) => `K/D ${p.kd?.toFixed(2).replace(".", ",")}` },
    { label: "Mais Assistências", p: stats.leaders.assists, tone: "text-[#F59E0B]", value: (p: NonNullable<typeof stats.leaders.assists>) => `${p.assists} Assistências` },
    { label: "Mais MVPs", p: stats.leaders.mvpRounds, tone: "text-[#FF5500]", value: (p: NonNullable<typeof stats.leaders.mvpRounds>) => `${p.mvpRounds} MVPs de rounds` },
  ];

  return (
    <div className="shell flex flex-col gap-6 py-6 lg:gap-7 lg:py-8">
      {/* 1. HERO BANNER MODULAR */}
      <section
        className="cj-enter relative overflow-hidden rounded-2xl border border-[#2D2D3D] p-5 sm:p-8"
        style={{
          background: "radial-gradient(circle at top right, rgba(255, 85, 0, 0.18), transparent 60%), var(--bg-surface, #13131A)",
        }}
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="flex max-w-[720px] flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="chip chip-orange">Copa Junge 7 · 2026</span>
              <span className="chip chip-cyan">{phaseBadge}</span>
            </div>
            <h1 className="font-display text-[34px] leading-[1.05] tracking-[0.5px] text-white sm:text-[44px]">
              O MAIOR CAMPEONATO DE TODOS OS TEMPOS
            </h1>
            <p className="text-[15px] leading-[1.5] text-[#9CA3AF]">
              Portal de inteligência competitiva com telemetria FACEIT em tempo real, fantasy league Pastola, pick&apos;ems e dados analíticos de todos os confrontos.
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link href="/pickem" className="btn-primary w-full sm:w-auto">
                <CjIcon name="trophy" size={16} />
                Fazer meus picks
              </Link>
              <Link href="/fantasy" className="btn-secondary w-full sm:w-auto">
                <CjIcon name="football" size={16} />
                Escalar no Pastola
              </Link>
              <Link href="/classificacao" className="btn-secondary w-full sm:w-auto">
                Ver Classificação
              </Link>
            </div>
          </div>

          {/* Card de Próximo Confronto com Contagem Regressiva Real */}
          {heroNext && heroNext.home && heroNext.away && (
            <div className="min-w-[290px] rounded-xl border border-[#FF5500]/35 bg-[#0A0A0F]/75 p-4 backdrop-blur-md sm:min-w-[320px] sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.5px] text-[#FF5500]">
                  Próximo Confronto · {heroNext.label}
                </span>
                <span className="live-dot" aria-hidden="true" />
              </div>
              <div className="mb-3.5 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="relative size-7 shrink-0">
                    <Image src={heroNext.home.logo} alt="" fill sizes="28px" className="object-contain" />
                  </span>
                  <strong className="truncate text-[14px] text-white">{heroNext.home.name}</strong>
                </div>
                <span className="font-display text-[16px] text-[#6B7280]">VS</span>
                <div className="flex min-w-0 items-center gap-2">
                  <strong className="truncate text-[14px] text-white">{heroNext.away.name}</strong>
                  <span className="relative size-7 shrink-0">
                    <Image src={heroNext.away.logo} alt="" fill sizes="28px" className="object-contain" />
                  </span>
                </div>
              </div>
              <div className="mb-2.5 flex items-center justify-between text-[12px] text-[#9CA3AF]">
                <span>{fmtWhen.format(new Date(heroNext.scheduledAt))}</span>
                <span className="font-semibold text-white">{heroNext.format}</span>
              </div>
              {now != null && new Date(heroNext.scheduledAt).getTime() > now && (
                <div className="flex items-center gap-1.5 rounded-md bg-black/40 px-2.5 py-1.5 text-[12px] text-[#9CA3AF]" aria-live="off">
                  <CjIcon name="clock" size={14} className="text-[#0EA5E9]" />
                  <span>Início em:</span>
                  <strong className="font-mono text-[13px] tabular-nums text-white">
                    {countdown(new Date(heroNext.scheduledAt).getTime() - now)}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 2. HUB DO USUÁRIO: MEUS PICK'EMS + MEU PASTOLA (LADO A LADO) */}
      <HomeHub />

      {/* 3. BENTO GRID DE TELEMETRIA GLOBAL (4 CARDS) */}
      <section id="stats-globais" aria-label="Stats globais" className="cj-enter scroll-mt-24 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {statCards.map((c) => (
          <div key={c.label} className="card-surface flex flex-col justify-center p-4 sm:p-5">
            <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#9CA3AF]">{c.label}</span>
            <strong className="font-display text-[34px] leading-none tabular-nums text-white sm:text-[38px]">{c.value}</strong>
            <span className={`mt-1.5 block text-[11px] font-medium ${c.subClass}`}>{c.sub}</span>
          </div>
        ))}
      </section>

      {/* 4. GRID PRINCIPAL 8+4: CLASSIFICAÇÃO & RANKING (8 COLS) + PARTIDAS & DESTAQUES (4 COLS) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Coluna Principal (8 colunas) */}
        <div className="flex flex-col gap-6 lg:col-span-8">
          <Section
            title="Classificação da Fase de Grupos"
            action={
              <Link href="/classificacao" className="btn-secondary min-h-9 px-3 py-1.5 text-[12px]">
                Tabela Completa →
              </Link>
            }
          >
            <SegTabs
              label="Grupos ou playoffs"
              value={groupTab}
              onChange={setGroupTab}
              items={[
                { id: "grupos", label: "Grupos" },
                { id: "playoffs", label: "Playoffs" },
              ]}
            />
            {groupTab === "grupos" ? (
              <StandingsTable compact />
            ) : (
              <ol className="flex flex-col gap-3">
                {playoffFixtures.map((p) => (
                  <li key={p.id} className="rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-4">
                    <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-wide text-[#9CA3AF]">
                      <span>{p.label} · MD3</span>
                      {p.series ? (
                        <span className="text-[#10B981]">{teamById.get(p.series.winner)?.name || p.series.winner} venceu · {Math.max(p.series.scoreA, p.series.scoreB)}–{Math.min(p.series.scoreA, p.series.scoreB)}</span>
                      ) : (
                        <span>{fmtWhen.format(new Date(p.scheduledAt))}</span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[15px] font-semibold text-white">
                      {p.home ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="relative size-5 shrink-0"><Image src={p.home.logo} alt="" fill sizes="20px" className="object-contain" /></span>
                          <span>{p.home.name}</span>
                        </span>
                      ) : (
                        <span>{p.fallbackHome}</span>
                      )}
                      <span className="text-[#9CA3AF]">×</span>
                      {p.away ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="relative size-5 shrink-0"><Image src={p.away.logo} alt="" fill sizes="20px" className="object-contain" /></span>
                          <span>{p.away.name}</span>
                        </span>
                      ) : (
                        <span>{p.fallbackAway}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <Section id="ranking" title="Classificação geral de jogadores" className="scroll-mt-24">
            <CJ7Ranking />
          </Section>
        </div>

        {/* Coluna Lateral (4 colunas) */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          <Section
            title="Partidas"
            action={
              <Link href="/partidas" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-[#0EA5E9] hover:underline">
                Ver todas →
              </Link>
            }
          >
            <SegTabs
              label="Próximas ou resultados"
              value={matchTab}
              onChange={setMatchTab}
              items={[
                { id: "proximas", label: "Próximas" },
                { id: "resultados", label: "Resultados" },
              ]}
            />
            {matchTab === "proximas" ? (
              upcoming.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {upcoming.slice(0, MAX_HUB_MATCHES).map((m) => <MatchCard key={m.id} match={m} />)}
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {pendingPlayoffs.map((pf) => (
                    <Link
                      key={pf.id}
                      href="/partidas"
                      prefetch={false}
                      className="flex flex-col gap-1.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/60 p-3.5 transition-colors hover:border-[#FF5500]"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                        <span>{pf.label} · MD3</span>
                        <span className="font-bold text-[#FF5500]">{fmtWhen.format(new Date(pf.scheduledAt))}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-white">
                          {pf.home?.logo && <span className="relative size-4 shrink-0"><Image src={pf.home.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                          <span className="truncate">{pf.home?.name || pf.fallbackHome}</span>
                        </span>
                        <span className="text-[12px] text-[#9CA3AF]">vs</span>
                        <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-white">
                          <span className="truncate">{pf.away?.name || pf.fallbackAway}</span>
                          {pf.away?.logo && <span className="relative size-4 shrink-0"><Image src={pf.away.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )
            ) : results.length > 0 || playoffResults.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {playoffResults.map((pf) => pf.series && (
                  <Link
                    key={pf.id}
                    href="/partidas"
                    prefetch={false}
                    className="flex flex-col gap-1.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/60 p-3.5 transition-colors hover:border-[#FF5500]"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                      <span>{pf.label} · MD3</span>
                      <span className="font-semibold text-[#10B981]">{pf.series.maps.map((m) => m.name).join(" · ")}</span>
                    </div>
                    {([["teamA", "scoreA"], ["teamB", "scoreB"]] as const).map(([tk, sk]) => {
                      const id = pf.series![tk];
                      const t = teamById.get(id);
                      const won = pf.series!.winner === id;
                      return (
                        <div key={tk} className="flex items-center justify-between gap-2">
                          <span className={`flex min-w-0 items-center gap-2 text-[13px] font-semibold ${won ? "text-white" : "text-[#9CA3AF]"}`}>
                            {t?.logo && <span className="relative size-4 shrink-0"><Image src={t.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                            <span className="truncate">{t?.name || id}</span>
                          </span>
                          <span className={`font-display text-[16px] tabular-nums ${won ? "text-[#10B981]" : "text-[#9CA3AF]"}`}>{pf.series![sk]}</span>
                        </div>
                      );
                    })}
                  </Link>
                ))}
                {results.slice(0, Math.max(0, MAX_HUB_MATCHES - playoffResults.length)).map((m) => <MatchCard key={m.id} match={m} />)}
              </div>
            ) : (
              <p className="text-[14px] text-[#9CA3AF]">Ainda não há resultados registrados.</p>
            )}
          </Section>

          <Section
            id="destaques"
            title="Destaques da Temporada"
            className="scroll-mt-24"
            action={
              <Link href="/stats" className="inline-flex min-h-11 items-center text-[13px] font-semibold text-[#0EA5E9] hover:underline">
                Ver stats →
              </Link>
            }
          >
            <ul className="flex flex-col gap-3">
              {leaders.map(({ label, p, tone, value }) => p && (
                <li key={label} className="flex items-center gap-3 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/50 p-3">
                  <Image
                    src={playerPhoto(p, p.photo || "/assets/icons/user.svg")}
                    alt=""
                    width={42}
                    height={42}
                    className="size-[42px] shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">{label}</span>
                    <a
                      href={`/player?q=${encodeURIComponent(p.nickname)}`}
                      className="inline-flex min-h-8 max-w-full items-center truncate text-[14px] font-bold text-white underline-offset-4 hover:text-[#FF5500] hover:underline"
                    >
                      {p.nickname}
                    </a>
                    <span className={`block text-[12px] font-semibold tabular-nums ${tone}`}>
                      {value(p as never)} · {p.maps} mapas
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </div>

      {/* 5. BANNER DRAFTER & SIMULADOR CJ7 */}
      <section
        className="cj-enter flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2D2D3D] p-6"
        style={{ background: "linear-gradient(90deg, #1A1A26 0%, #13131A 100%)" }}
      >
        <div>
          <h3 className="font-display text-[26px] tracking-[0.5px] text-white">Simulador Tático &amp; Drafter da CJ7</h3>
          <p className="mt-1 text-[14px] text-[#9CA3AF]">
            Projete cenários de classificação, monte os elencos dos seis times e simule os confrontos de playoffs.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/simulador" prefetch={false} className="btn-secondary">
            Acessar Simulador →
          </Link>
          <Link href="/draft" prefetch={false} className="btn-secondary">
            Abrir Drafter →
          </Link>
        </div>
      </section>

      <span className="sr-only">Rodadas: {CJ7_ROUND_LABELS.join(", ")}</span>
    </div>
  );
}
