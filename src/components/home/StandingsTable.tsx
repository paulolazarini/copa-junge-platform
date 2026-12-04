import Image from "next/image";
import { cj7Standings, PLAYOFF_SLOTS } from "@/lib/cj7-live";

/** Classificação real (modules/cj7-standings.js sobre modules/cj7-match-results.js). */
export function StandingsTable({ compact = false }: { compact?: boolean }) {
  const { rows, completedMatchCount, pendingMatchCount } = cj7Standings();
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-xl border border-[#2D2D3D] bg-[#13131A]">
        <table className="stats-table w-full text-[13px] tabular-nums">
          <thead className="bg-[#0A0A0F]/60 text-[11px] font-bold uppercase tracking-[0.5px] text-[#9CA3AF]">
            <tr>
              <th scope="col" className="w-[50px] px-3.5 py-3 text-left">Pos</th>
              <th scope="col" className="px-3.5 py-3 text-left">Equipe</th>
              <th scope="col" className="w-[56px] px-2.5 py-3 text-center"><abbr title="Pontos" className="no-underline">PTS</abbr></th>
              <th scope="col" className="w-[46px] px-2.5 py-3 text-center"><abbr title="Jogos" className="no-underline">J</abbr></th>
              <th scope="col" className="w-[46px] px-2.5 py-3 text-center"><abbr title="Vitórias (2-0)" className="no-underline">V</abbr></th>
              <th scope="col" className="w-[46px] px-2.5 py-3 text-center"><abbr title="Empates (1-1)" className="no-underline">E</abbr></th>
              <th scope="col" className="w-[46px] px-2.5 py-3 text-center"><abbr title="Derrotas (0-2)" className="no-underline">D</abbr></th>
              {!compact && (
                <th scope="col" className="hidden w-[80px] px-2.5 py-3 text-center md:table-cell">
                  <abbr title="Rounds ganhos : perdidos" className="no-underline">Rounds</abbr>
                </th>
              )}
              <th scope="col" className={`${compact ? "hidden sm:table-cell" : ""} w-[58px] px-2.5 py-3 text-center`}><abbr title="Saldo de rounds" className="no-underline">RD</abbr></th>
              <th scope="col" className="min-w-[155px] w-[160px] whitespace-nowrap px-3.5 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const qualifies = completedMatchCount > 0 && row.positionStart > 0 && row.positionStart <= PLAYOFF_SLOTS;
              const rdText = row.roundDiff > 0 ? `+${row.roundDiff}` : String(row.roundDiff);
              const rdColor = row.roundDiff > 0 ? "text-[#10B981]" : row.roundDiff < 0 ? "text-[#EF4444]" : "text-[#9CA3AF]";
              return (
                <tr key={row.id} className={`${qualifies ? "playoffs-row" : "eliminated-row"} border-t border-white/[0.04] transition-colors hover:bg-white/[0.02]`}>
                  <td className={`px-3.5 py-3 text-left font-display text-[18px] tabular-nums ${qualifies ? "text-[#0EA5E9]" : "text-[#9CA3AF]"}`}>
                    #{row.positionStart || row.positionLabel.replace(/\D/g, "") || "—"}
                  </td>
                  <td className="px-3.5 py-3">
                    <a href={`/times/${row.id}`} className="flex min-h-11 items-center gap-2.5 text-white hover:text-[#FF5500]">
                      <span className="relative flex size-8 shrink-0 items-center justify-center rounded-md border border-[#2D2D3D] bg-white/[0.04] p-1">
                        <Image src={row.logo} alt="" width={22} height={22} className="size-[22px] object-contain" />
                      </span>
                      <span className="min-w-0">
                        <strong className="block truncate font-semibold text-white">{row.name}</strong>
                        {!compact && row.captain && (
                          <span className="block text-[11px] text-[#9CA3AF]">Cap: {row.captain}</span>
                        )}
                      </span>
                    </a>
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums">
                    <strong className="font-display text-[20px] tabular-nums text-white">{row.points}</strong>
                  </td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[#E5E7EB]">{row.played}</td>
                  <td className="px-2.5 py-3 text-center font-bold tabular-nums text-[#10B981]">{row.wins}</td>
                  <td className="px-2.5 py-3 text-center font-semibold tabular-nums text-[#0EA5E9]">{row.draws}</td>
                  <td className="px-2.5 py-3 text-center tabular-nums text-[#E5E7EB]">{row.losses}</td>
                  {!compact && (
                    <td className="hidden px-2.5 py-3 text-center tabular-nums text-[#9CA3AF] md:table-cell">
                      {row.roundsFor != null && row.roundsAgainst != null ? `${row.roundsFor}:${row.roundsAgainst}` : "—"}
                    </td>
                  )}
                  <td className={`${compact ? "hidden sm:table-cell" : ""} px-2.5 py-3 text-center font-bold tabular-nums ${rdColor}`}>{rdText}</td>
                  <td className="min-w-[155px] whitespace-nowrap px-3.5 py-3 text-right">
                    {qualifies ? (
                      <span className="chip chip-cyan">Playoffs (Seed {row.positionStart})</span>
                    ) : (
                      <span className="chip">{pendingMatchCount === 0 && completedMatchCount > 0 ? "Eliminado" : "Fase de Grupos"}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="flex items-center gap-2 text-[12px] text-[#9CA3AF]">
        <span className="inline-block h-3 w-[3px] bg-[#0EA5E9]" aria-hidden="true" /> Top {PLAYOFF_SLOTS} avançam às Semifinais (MD3)
      </p>
    </div>
  );
}
