import Image from "next/image";
import Link from "next/link";
import { CJ7_PLAYOFFS } from "@/lib/cj-data";
import { cj7Finalists, cj7PlayoffSeries, cj7Standings, type PlayoffSeries, type StandingRow } from "@/lib/cj7-live";
import { CjIcon } from "@/components/nav/CjIcon";
import { StandingsTable } from "./StandingsTable";

function PlayoffTeamSlot({
  team,
  seedLabel,
  fallbackText,
  highlight = false,
  series = null,
}: {
  team?: StandingRow | null;
  seedLabel: string;
  fallbackText: string;
  highlight?: boolean;
  series?: PlayoffSeries | null;
}) {
  const score = series && team ? (series.teamA === team.id ? series.scoreA : series.teamB === team.id ? series.scoreB : null) : null;
  const won = Boolean(series && team && series.winner === team.id);
  return (
    <div
      className={`flex min-h-12 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
        highlight
          ? "border-[#0EA5E9]/45 bg-[#0EA5E9]/10"
          : "border-[#2D2D3D] bg-[#1F1F2E] hover:border-white/20"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {team ? (
          <>
            <span className="relative flex size-7 shrink-0 items-center justify-center rounded-md border border-[#2D2D3D] bg-[#13131A] p-1">
              <Image src={team.logo} alt="" width={20} height={20} className="size-5 object-contain" />
            </span>
            <div className="min-w-0">
              <Link
                href={`/times/${team.id}`}
                className="block truncate text-[13px] font-bold text-white hover:text-[#FF5500]"
              >
                {team.name}
              </Link>
              <span className="block text-[11px] tabular-nums text-[#9CA3AF]">
                {team.points} PTS · RD {team.roundDiff > 0 ? `+${team.roundDiff}` : team.roundDiff}
              </span>
            </div>
          </>
        ) : (
          <span className="truncate text-[13px] font-semibold text-[#9CA3AF]">{fallbackText}</span>
        )}
      </div>
      {score != null ? (
        <span className={`flex items-center gap-2 font-display text-[22px] tabular-nums ${won ? "text-[#10B981]" : "text-[#9CA3AF]"}`}>
          <span className="font-sans text-[10px] font-bold uppercase tracking-wider">{won ? "Classificado" : "Eliminado"}</span>
          {score}
        </span>
      ) : (
        <span className="chip chip-cyan">{seedLabel}</span>
      )}
    </div>
  );
}

export function GruposPlayoffs() {
  const { rows } = cj7Standings();
  const seed1 = rows[0] || null;
  const seed2 = rows[1] || null;
  const seed3 = rows[2] || null;
  const seed4 = rows[3] || null;

  const semi1 = CJ7_PLAYOFFS[0];
  const semi2 = CJ7_PLAYOFFS[1];
  const grandFinal = CJ7_PLAYOFFS[2];
  const semi1Series = cj7PlayoffSeries("semifinal1");
  const semi2Series = cj7PlayoffSeries("semifinal2");
  const finalists = cj7Finalists();
  const finalist1 = finalists.home ? rows.find((r) => r.id === finalists.home) || null : null;
  const finalist2 = finalists.away ? rows.find((r) => r.id === finalists.away) || null : null;

  const formatDateBr = (isoDate: string) => isoDate.split("-").reverse().join("/");

  return (
    <div className="flex flex-col gap-8" data-testid="classificacao-page">
      {/* HUD Title Bar */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2D2D3D] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.5px] text-[#FF5500]">
            <CjIcon name="trophy" size={15} />
            <span>Copa Junge 7 · Fase de Grupos &amp; Playoffs</span>
          </div>
          <h1 className="font-display text-[34px] leading-none tracking-[0.5px] text-white sm:text-[42px]">
            Classificação &amp; Chaveamento
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/pickem" className="btn-primary">
            <CjIcon name="trophy" size={16} />
            Palpites dos Playoffs
          </Link>
          <Link href="/simulador?season=COPA_JUNGE_7" className="btn-secondary">
            <CjIcon name="fantasy" size={16} />
            Simulador Tático
          </Link>
        </div>
      </header>

      {/* 1. Tabela de Classificação */}
      <section aria-labelledby="heading-tabela-grupos" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="heading-tabela-grupos" className="font-display text-[26px] tracking-[0.5px] text-white">
              Classificação da Copa Junge 7
            </h2>
            <p className="mt-1 text-[13px] text-[#9CA3AF]" role="note">
              Cada mapa vencido vale 1 ponto; empate em MD2 vale 1 ponto para cada equipe. Os 4 melhores avançam às Semifinais (MD3).
            </p>
          </div>
          <span className="chip chip-cyan">Top 4 Classificados</span>
        </div>

        <StandingsTable />

        {/* Critérios Oficiais de Desempate */}
        <div className="card-surface flex flex-col gap-2 p-4 sm:p-5">
          <h3 className="font-display text-[20px] tracking-[0.5px] text-white">
            Critérios Oficiais de Desempate
          </h3>
          <p className="text-[13px] leading-relaxed text-[#9CA3AF]">
            1. Confronto Direto (Head-to-Head entre os empatados; se os empatados não se enfrentaram todos entre si, pula-se o confronto direto) · 2. Saldo de Rounds geral (RD) · 3. Facadas e Zews computados · 4. Sorteio oficial.
          </p>
        </div>
      </section>

      {/* 2. Chaveamento dos Playoffs (Árvore Conectada: Semifinais MD3 -> Grande Final MD3 -> Campeão) */}
      <section aria-labelledby="heading-chave-playoffs" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CjIcon name="trophy" size={22} className="text-[#FF5500]" />
            <h2 id="heading-chave-playoffs" className="font-display text-[28px] tracking-[0.5px] text-white">
              Chave de Playoffs · Eliminação MD3
            </h2>
          </div>
          <span className="chip chip-orange">Séries Melhor de 3 Mapas (MD3)</span>
        </div>

        <div className="card-surface overflow-x-auto p-5 sm:p-6">
          <div
            className="grid min-w-[780px] grid-cols-[1fr_36px_1fr_36px_240px] items-center gap-0"
            data-testid="playoffs-connected-tree"
          >
            {/* Coluna 1: Semifinais (MD3) */}
            <div className="flex flex-col gap-5">
              {/* Semifinal 1: 2º vs 3º */}
              <article className="flex flex-col gap-2.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/70 p-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#2D2D3D] pb-2.5">
                  <span className="font-display text-[19px] tracking-[0.5px] text-white">
                    {semi1.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tabular-nums text-[#9CA3AF]">
                      {formatDateBr(semi1.date)} · {semi1.time} BRT
                    </span>
                    <span className="chip chip-cyan">MD3</span>
                  </div>
                </div>
                <PlayoffTeamSlot team={seed2} seedLabel="Seed 2" fallbackText={semi1.home} series={semi1Series} />
                <PlayoffTeamSlot team={seed3} seedLabel="Seed 3" fallbackText={semi1.away} series={semi1Series} />
              </article>

              {/* Semifinal 2: 1º vs 4º */}
              <article className="flex flex-col gap-2.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/70 p-4">
                <div className="flex items-center justify-between gap-2 border-b border-[#2D2D3D] pb-2.5">
                  <span className="font-display text-[19px] tracking-[0.5px] text-white">
                    {semi2.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold tabular-nums text-[#9CA3AF]">
                      {formatDateBr(semi2.date)} · {semi2.time} BRT
                    </span>
                    <span className="chip chip-cyan">MD3</span>
                  </div>
                </div>
                <PlayoffTeamSlot team={seed1} seedLabel="Seed 1" fallbackText={semi2.home} series={semi2Series} />
                <PlayoffTeamSlot team={seed4} seedLabel="Seed 4" fallbackText={semi2.away} series={semi2Series} />
              </article>
            </div>

            {/* Conector SVG 1: Semifinais -> Grande Final */}
            <div className="flex h-full items-center justify-center" aria-hidden="true">
              <svg width="36" height="240" viewBox="0 0 36 240" fill="none" className="overflow-visible">
                <path
                  d="M 0 54 H 18 V 186 H 0 M 18 120 H 36"
                  stroke="#0EA5E9"
                  strokeOpacity="0.55"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Coluna 2: Grande Final (MD3) */}
            <article className="flex flex-col gap-3 rounded-xl border border-[#0EA5E9]/40 bg-[#0A0A0F]/85 p-4 shadow-[0_0_24px_rgba(14,165,233,0.1)]">
              <div className="flex items-center justify-between gap-2 border-b border-[#2D2D3D] pb-2.5">
                <span className="font-display text-[21px] tracking-[0.5px] text-white">
                  {grandFinal.label}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold tabular-nums text-[#9CA3AF]">
                    {formatDateBr(grandFinal.date)} · {grandFinal.time} BRT
                  </span>
                  <span className="chip chip-orange">MD3</span>
                </div>
              </div>

              <PlayoffTeamSlot team={finalist1} seedLabel="Finalista 1" fallbackText={grandFinal.home} />
              <PlayoffTeamSlot team={finalist2} seedLabel="Finalista 2" fallbackText={grandFinal.away} />

              <p className="text-[11px] text-[#9CA3AF]">
                Série decisiva pelo título da Copa Junge 7.
              </p>
            </article>

            {/* Conector SVG 2: Grande Final -> Campeão */}
            <div className="flex h-full items-center justify-center" aria-hidden="true">
              <svg width="36" height="40" viewBox="0 0 36 40" fill="none">
                <path
                  d="M 0 20 H 36"
                  stroke="#F59E0B"
                  strokeOpacity="0.7"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            {/* Coluna 3: Pódio do Campeão */}
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#F59E0B]/45 bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.16),transparent_70%),#0A0A0F] p-5 text-center shadow-[0_0_24px_rgba(245,158,11,0.12)]">
              <div className="flex size-12 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]">
                <CjIcon name="trophy" size={24} />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-[1.2px] text-[#F59E0B]">
                Troféu Oficial
              </span>
              <h3 className="font-display text-[22px] leading-none tracking-[0.5px] text-white">
                CAMPEÃO DA CJ7
              </h3>
              <span className="chip chip-yellow">
                {formatDateBr(grandFinal.date)} · {grandFinal.time}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
