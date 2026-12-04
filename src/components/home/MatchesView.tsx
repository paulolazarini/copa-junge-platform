"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { CJ7_PLAYOFFS, CJ7_ROUND_LABELS } from "@/lib/cj-data";
import { MatchOdds, OddsProvider, PartidasClips } from "@/components/home/PartidasExtras";
import { cj7Matches, cj7Standings, teamById, type HomeMatch, cj7PlayoffSeries, cj7Finalists } from "@/lib/cj7-live";
import { CjIcon } from "@/components/nav/CjIcon";

const fmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  weekday: "short",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

type FilterTab = "all" | "r1" | "r2" | "r3" | "r4" | "r5" | "playoffs";

function MatchArticle({ m }: { m: HomeMatch }) {
  const home = teamById.get(m.home);
  const away = teamById.get(m.away);
  const done = Boolean(m.series);
  const homeScore = m.series?.home;
  const awayScore = m.series?.away;
  const homeWon = done && (homeScore ?? 0) > (awayScore ?? 0);
  const awayWon = done && (awayScore ?? 0) > (homeScore ?? 0);
  const isDraw = done && homeScore === awayScore;

  return (
    <article key={m.id} className="match-card" data-match-id={m.id}>
      {/* Header: Status Chip + Data/Hora */}
      <div className="flex items-center justify-between gap-2">
        <span className={done ? "chip chip-green" : "chip chip-orange"}>
          {done ? "Homologado" : "Agendado"}
        </span>
        <time dateTime={m.scheduledAt} className="text-[11px] font-medium text-[#9CA3AF]">
          {fmt.format(new Date(m.scheduledAt))}
        </time>
      </div>

      {/* Confronto: Equipe Mandante vs Visitante */}
      <div className="flex flex-col gap-2">
        <div className="match-team">
          <a
            href={`/times/${m.home}`}
            className="match-team-info min-h-11 text-white hover:text-[#FF5500]"
          >
            <div className="team-shield-box">
              {home?.logo && (
                <Image src={home.logo} alt="" width={28} height={28} className="size-7 object-contain" />
              )}
            </div>
            <strong
              className={`truncate text-[14px] ${
                !done || homeWon || isDraw ? "font-bold text-white" : "font-semibold text-[#9CA3AF]"
              }`}
            >
              {home?.name}
            </strong>
          </a>
          <span
            className={`match-score tabular-nums ${
              !done || homeWon || isDraw ? "text-white" : "text-[#6B7280]"
            }`}
            aria-label={done ? `Placar ${home?.name}: ${homeScore}` : "Não jogada"}
          >
            {done ? homeScore : "—"}
          </span>
        </div>

        <div className="match-team">
          <a
            href={`/times/${m.away}`}
            className="match-team-info min-h-11 text-white hover:text-[#FF5500]"
          >
            <div className="team-shield-box">
              {away?.logo && (
                <Image src={away.logo} alt="" width={28} height={28} className="size-7 object-contain" />
              )}
            </div>
            <strong
              className={`truncate text-[14px] ${
                !done || awayWon || isDraw ? "font-bold text-white" : "font-semibold text-[#9CA3AF]"
              }`}
            >
              {away?.name}
            </strong>
          </a>
          <span
            className={`match-score tabular-nums ${
              !done || awayWon || isDraw ? "text-white" : "text-[#6B7280]"
            }`}
            aria-label={done ? `Placar ${away?.name}: ${awayScore}` : "Não jogada"}
          >
            {done ? awayScore : "—"}
          </span>
        </div>
      </div>

      {/* Faixa inferior de mapas/parciais em superfície secundária */}
      {m.result && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-[#2D2D3D] bg-[#0A0A0F]/60 p-2.5 text-[12px] tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#9CA3AF]">
            <span>
              {m.result.maps
                .map((map, idx) => `M${idx + 1} (${map.name}): ${map.teamAScore}–${map.teamBScore}`)
                .join(" · ")}
            </span>
          </div>
          <ul className="flex flex-col gap-1 border-t border-white/[0.05] pt-1.5">
            {m.result.maps.map((map, idx) => (
              <li key={map.map} className="flex items-center justify-between gap-2 text-[#9CA3AF]">
                <span className="font-medium text-[#E5E7EB]">
                  M{idx + 1} · {map.name}
                </span>
                <div className="flex items-center gap-2.5">
                  {map.highlightsUrl && (
                    <a
                      href={map.highlightsUrl}
                      target={map.highlightsUrl.startsWith("http") ? "_blank" : undefined}
                      rel={map.highlightsUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5500] hover:underline"
                      title="Assistir aos Melhores Momentos"
                    >
                      <svg className="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                      <span>Melhores Momentos ↗</span>
                    </a>
                  )}
                  <strong className="font-mono text-[12px] tabular-nums text-white">
                    {map.teamAScore}–{map.teamBScore}
                  </strong>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Odds reais da comunidade */}
      <MatchOdds matchId={m.id} homeName={home?.name ?? m.home} awayName={away?.name ?? m.away} />

      {/* Links de sala FACEIT e Match Room */}
      {(m.result?.faceitUrl || m.result?.faceitRoomId) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#2D2D3D] pt-2.5">
          {m.result?.faceitRoomId && (
            <Link
              href={`/match?id=${encodeURIComponent(m.result.faceitRoomId)}`}
              prefetch={false}
              className="inline-flex min-h-11 items-center text-[12px] font-semibold text-white hover:text-[#FF5500]"
            >
              Estatísticas da Série →
            </Link>
          )}
          {m.result?.faceitUrl && (
            <a
              href={m.result.faceitUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-[12px] font-semibold text-[#0EA5E9] hover:underline"
            >
              Sala na FACEIT ↗
            </a>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * Partidas CJ7 com dados reais: agenda (CJ7_GROUP_MATCHES + CJ7_PLAYOFFS) + resultados revisados
 * (modules/cj7-match-results.js via cj7-standings.completedResult): placar da série,
 * placar por mapa e link da sala FACEIT. Sem botões fictícios ou mocks.
 */
export function MatchesView() {
  const matches = cj7Matches();
  const standings = cj7Standings();
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  const officialRoomIds = matches.flatMap((match) =>
    match.result?.faceitRoomId ? [match.result.faceitRoomId] : []
  );
  const rounds = CJ7_ROUND_LABELS.map((label, i) => ({
    round: i + 1,
    id: `r${i + 1}` as FilterTab,
    label,
    matches: matches.filter((m) => m.round === i + 1),
  }));

  const seed1 = standings.rows[0] || null;
  const seed2 = standings.rows[1] || null;
  const seed3 = standings.rows[2] || null;
  const seed4 = standings.rows[3] || null;

  const finalists = cj7Finalists();
  const playoffSeries = [
    {
      id: "semifinal1",
      label: CJ7_PLAYOFFS[0].label,
      date: CJ7_PLAYOFFS[0].date,
      time: CJ7_PLAYOFFS[0].time,
      home: seed2,
      away: seed3,
      fallbackHome: CJ7_PLAYOFFS[0].home,
      fallbackAway: CJ7_PLAYOFFS[0].away,
      seedHome: "Seed 2",
      seedAway: "Seed 3",
    },
    {
      id: "semifinal2",
      label: CJ7_PLAYOFFS[1].label,
      date: CJ7_PLAYOFFS[1].date,
      time: CJ7_PLAYOFFS[1].time,
      home: seed1,
      away: seed4,
      fallbackHome: CJ7_PLAYOFFS[1].home,
      fallbackAway: CJ7_PLAYOFFS[1].away,
      seedHome: "Seed 1",
      seedAway: "Seed 4",
    },
    {
      id: "final",
      label: CJ7_PLAYOFFS[2].label,
      date: CJ7_PLAYOFFS[2].date,
      time: CJ7_PLAYOFFS[2].time,
      home: finalists.home ? teamById.get(finalists.home) || null : null,
      away: finalists.away ? teamById.get(finalists.away) || null : null,
      fallbackHome: CJ7_PLAYOFFS[2].home,
      fallbackAway: CJ7_PLAYOFFS[2].away,
      seedHome: "Finalista 1",
      seedAway: "Finalista 2",
    },
  ].map((ps) => ({ ...ps, series: cj7PlayoffSeries(ps.id as "semifinal1" | "semifinal2" | "final") }));

  const visibleRounds = activeTab === "all"
    ? rounds
    : rounds.filter((r) => r.id === activeTab);

  const showPlayoffs = activeTab === "all" || activeTab === "playoffs";

  return (
    <OddsProvider matches={matches.map((m) => ({ id: m.id, home: m.home, away: m.away }))}>
      <div className="flex flex-col gap-7" data-testid="partidas-real">
        {/* HUD Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2D2D3D] pb-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.5px] text-[#FF5500]">
              <CjIcon name="trophy" size={15} />
              <span>Conexão FACEIT &amp; Agenda Oficial · Copa Junge 7</span>
            </div>
            <h1 className="font-display text-[34px] leading-none tracking-[0.5px] text-white sm:text-[42px]">
              Tabela de Partidas da CJ7
            </h1>
            <p className="mt-1 text-[14px] text-[#9CA3AF]">
              Agenda oficial e resultados homologados (Fase de Grupos MD2 e Playoffs MD3). Placar por mapa, odds da comunidade e sala FACEIT.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/pickem" className="btn-primary">
              <CjIcon name="trophy" size={16} />
              Palpites do Pick&apos;em
            </Link>
            <Link href="/classificacao" className="btn-secondary">
              Ver Classificação
            </Link>
          </div>
        </header>

        {/* Sub-navegação de Rodadas */}
        <nav className="sub-nav-bar" role="tablist" aria-label="Filtrar partidas por rodada">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            onClick={() => setActiveTab("all")}
            className={`sub-tab-btn ${activeTab === "all" ? "active" : ""}`}
          >
            Todas as Rodadas
          </button>
          {rounds.map((r) => (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={activeTab === r.id}
              onClick={() => setActiveTab(r.id)}
              className={`sub-tab-btn ${activeTab === r.id ? "active" : ""}`}
            >
              Rodada {r.round}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "playoffs"}
            onClick={() => setActiveTab("playoffs")}
            className={`sub-tab-btn ${activeTab === "playoffs" ? "active" : ""}`}
          >
            Playoffs (MD3)
          </button>
        </nav>

        {/* Rodadas da Fase de Grupos (R1..R5) */}
        {visibleRounds.map((r) => {
          const allDone = r.matches.every((m) => Boolean(m.series));
          return (
            <section key={r.round} aria-labelledby={`partidas-r${r.round}`} className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id={`partidas-r${r.round}`} className="flex items-baseline gap-3 font-display text-[26px] tracking-[0.5px] text-white">
                  Rodada {r.round}
                  <span className="font-sans text-[13px] font-normal text-[#9CA3AF]">{r.label} · MD2</span>
                </h2>
                <span className={allDone ? "chip chip-green" : "chip chip-orange"}>
                  {allDone ? "Rodada Homologada" : "Em Andamento"}
                </span>
              </div>
              <div className="match-grid">
                {r.matches.map((m) => (
                  <MatchArticle key={m.id} m={m} />
                ))}
              </div>
            </section>
          );
        })}

        {/* Seção Playoffs (MD3) */}
        {showPlayoffs && (
          <section aria-labelledby="partidas-playoffs" className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="partidas-playoffs" className="flex items-baseline gap-3 font-display text-[26px] tracking-[0.5px] text-white">
                Playoffs · Eliminação MD3
                <span className="font-sans text-[13px] font-normal text-[#9CA3AF]">Semifinais e Grande Final</span>
              </h2>
              <span className="chip chip-orange">{playoffSeries.every((ps) => ps.series) ? "Encerrado · MD3" : playoffSeries.some((ps) => ps.series) ? "Em andamento · MD3" : "Agendado · MD3"}</span>
            </div>
            <div className="match-grid">
              {playoffSeries.map((ps) => (
                <article key={ps.id} className="match-card" data-match-id={ps.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="chip chip-orange">{ps.label} · MD3</span>
                    <span className="text-[11px] font-medium tabular-nums text-[#9CA3AF]">
                      {ps.date.split("-").reverse().join("/")} · {ps.time} BRT
                    </span>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="match-team">
                      <div className="match-team-info min-h-11">
                        {ps.home ? (
                          <>
                            <div className="team-shield-box">
                              <Image src={ps.home.logo} alt="" width={28} height={28} className="size-7 object-contain" />
                            </div>
                            <a href={`/times/${ps.home.id}`} className="truncate text-[14px] font-bold text-white hover:text-[#FF5500]">
                              {ps.home.name}
                            </a>
                          </>
                        ) : (
                          <strong className="truncate text-[14px] font-semibold text-[#E5E7EB]">
                            {ps.fallbackHome}
                          </strong>
                        )}
                      </div>
                      {ps.series && ps.home ? (
                        <span className={`font-display text-[22px] tabular-nums ${ps.series.winner === ps.home.id ? "text-[#10B981]" : "text-[#9CA3AF]"}`}>
                          {ps.series.teamA === ps.home.id ? ps.series.scoreA : ps.series.scoreB}
                        </span>
                      ) : (
                        <span className="chip chip-cyan">{ps.seedHome}</span>
                      )}
                    </div>

                    <div className="match-team">
                      <div className="match-team-info min-h-11">
                        {ps.away ? (
                          <>
                            <div className="team-shield-box">
                              <Image src={ps.away.logo} alt="" width={28} height={28} className="size-7 object-contain" />
                            </div>
                            <a href={`/times/${ps.away.id}`} className="truncate text-[14px] font-bold text-white hover:text-[#FF5500]">
                              {ps.away.name}
                            </a>
                          </>
                        ) : (
                          <strong className="truncate text-[14px] font-semibold text-[#E5E7EB]">
                            {ps.fallbackAway}
                          </strong>
                        )}
                      </div>
                      {ps.series && ps.away ? (
                        <span className={`font-display text-[22px] tabular-nums ${ps.series.winner === ps.away.id ? "text-[#10B981]" : "text-[#9CA3AF]"}`}>
                          {ps.series.teamA === ps.away.id ? ps.series.scoreA : ps.series.scoreB}
                        </span>
                      ) : (
                        <span className="chip chip-cyan">{ps.seedAway}</span>
                      )}
                    </div>
                  </div>

                  {ps.series ? (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2D2D3D] bg-[#0A0A0F]/60 p-2.5 text-[11px] text-[#9CA3AF]">
                      <span className="tabular-nums">
                        {ps.series.maps.map((mp) => `${mp.name} ${ps.series!.teamA === ps.home?.id ? mp.teamAScore : mp.teamBScore}–${ps.series!.teamA === ps.home?.id ? mp.teamBScore : mp.teamAScore}`).join(" · ")}
                      </span>
                      {ps.series.faceitUrl && (
                        <a href={ps.series.faceitUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center font-semibold text-[#FF5500] hover:underline">
                          Sala FACEIT
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="mt-auto rounded-lg border border-[#2D2D3D] bg-[#0A0A0F]/60 p-2.5 text-[11px] text-[#9CA3AF]">
                      Série eliminatória Melhor de 3 Mapas (MD3)
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        <PartidasClips officialRoomIds={officialRoomIds} />
      </div>
    </OddsProvider>
  );
}
