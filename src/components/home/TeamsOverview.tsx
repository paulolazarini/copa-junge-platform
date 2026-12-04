"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { CJ7_TEAMS, type CJ7Team } from "@/components/portal/portal-data";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { PotBadge } from "@/components/ui/PotBadge";
import { cj7Standings } from "@/lib/cj7-live";
import { CjIcon } from "@/components/nav/CjIcon";
import historyData from "../../../data/copa-junge-history.json";
import scoutData from "../../../public/scout-cj7.json";

const TEAM_PIN_BY_ID: Record<string, string> = {
  jubalecsttv: "/assets/emblems/badge-team-natus.png",
  iagolas: "/assets/emblems/badge-team-gnus.png",
  imb4: "/assets/emblems/badge-team-semxocah.png",
  daftzera: "/assets/emblems/badge-team-refluxo.png",
  lbasqueira: "/assets/emblems/badge-team-pina.png",
  umone1: "/assets/emblems/badge-team-luminoia.png",
};

interface PlayerRosterInfo {
  nick: string;
  isCaptain: boolean;
  pote: number | null;
  pr: number;
}

export function TeamsOverview() {
  const { rows: standingsRows } = cj7Standings();

  const scoutByName = useMemo(() => {
    const map = new Map<string, { pote: number | null; role: string; pr: number }>();
    for (const p of scoutData.participants || []) {
      map.set(p.name.toLowerCase(), {
        pote: p.pote ?? null,
        role: p.role,
        pr: Number(p.simulatorPR) || 1.0,
      });
    }
    return map;
  }, []);

  const teamRosters = useMemo(() => {
    const map = new Map<string, PlayerRosterInfo[]>();
    const cj7Teams = (historyData as { editions?: { cj7?: { teams?: Array<{ id: string; name: string; players: string[] }> } } })?.editions?.cj7?.teams || [];

    for (const t of cj7Teams) {
      const roster: PlayerRosterInfo[] = (t.players || []).map((nick) => {
        const s = scoutByName.get(nick.toLowerCase());
        const isCaptain = s?.role === "captain" || nick.toLowerCase() === t.id.toLowerCase();
        return {
          nick,
          isCaptain,
          pote: s?.pote ?? null,
          pr: s?.pr || 1.0,
        };
      });
      map.set(t.id.toLowerCase(), roster);
    }
    return map;
  }, [scoutByName]);

  const standingsByTeam = useMemo(() => {
    const map = new Map<string, { wins: number; draws: number; losses: number; points: number; pos: string; positionStart: number }>();
    for (const r of standingsRows || []) {
      map.set(r.id.toLowerCase(), {
        wins: r.wins,
        draws: r.draws,
        losses: r.losses,
        points: r.points,
        pos: r.positionLabel,
        positionStart: r.positionStart,
      });
    }
    return map;
  }, [standingsRows]);

  return (
    <div className="flex flex-col gap-6" data-testid="teams-overview">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2D2D3D] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[1.5px] text-[#FF5500]">
            <CjIcon name="trophy" size={15} />
            <span>Copa Junge 7 · Elencos Homologados &amp; Pins Oficiais</span>
          </div>
          <h1 className="font-display text-[34px] leading-none tracking-[0.5px] text-white sm:text-[42px]">
            Equipes da Copa Junge 7
          </h1>
          <p className="mt-1 text-[14px] text-[#9CA3AF]">
            As 6 organizações oficiais que disputam o título da sétima edição com seus elencos completos, estatísticas por mapa e histórico H2H.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/classificacao" className="btn-secondary">
            Ver Classificação
          </Link>
          <Link href="/partidas" className="btn-secondary">
            Tabela de Partidas
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {CJ7_TEAMS.map((team: CJ7Team) => {
          const roster = teamRosters.get(team.id.toLowerCase()) || [];
          const captain = roster.find((p) => p.isCaptain) || {
            nick: team.captain,
            isCaptain: true,
            pote: null,
            pr: 1.14,
          };
          const picks = roster.filter((p) => !p.isCaptain);
          const standing = standingsByTeam.get(team.id.toLowerCase());
          const href = `/times/${encodeURIComponent(team.id)}?season=COPA_JUNGE_7`;
          const pinSrc = TEAM_PIN_BY_ID[team.id.toLowerCase()] || team.logo;

          return (
            <article
              key={team.id}
              aria-labelledby={`team-title-${team.id}`}
              className="card-surface group relative flex flex-col justify-between p-5 transition-all duration-200 hover:-translate-y-1 hover:border-[#FF5500]/50"
              style={{
                background: "radial-gradient(circle at top right, rgba(255, 85, 0, 0.14), transparent 60%), var(--bg-surface, #13131A)",
              }}
            >
              {/* Header: Pin Oficial, Nome, Chips e PR Total */}
              <div className="flex items-start justify-between gap-3 border-b border-[#2D2D3D]/80 pb-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/80 p-1.5 shadow-md">
                    <Image
                      src={pinSrc}
                      alt=""
                      fill
                      className="object-contain p-1"
                      sizes="56px"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className="chip chip-orange">Pin Oficial CJ7</span>
                      {standing && (
                        <span className={standing.positionStart <= 4 ? "chip chip-cyan" : "chip"}>
                          {standing.pos} · {standing.points} PTS
                        </span>
                      )}
                    </div>
                    <Link
                      id={`team-title-${team.id}`}
                      href={href}
                      className="block truncate font-display text-[24px] tracking-wide text-white hover:text-[#FF5500]"
                    >
                      {team.name}
                    </Link>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span className="block font-display text-[22px] tabular-nums text-[#FF5500]">
                    {team.pr}
                  </span>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    PR Total
                  </span>
                </div>
              </div>

              {/* Capitão em destaque */}
              <div className="my-4 flex items-center gap-3.5 rounded-xl border border-[#2D2D3D] bg-[#0A0A0F]/75 p-3">
                <PlayerAvatar
                  nickname={captain.nick}
                  size={56}
                  captain
                  alt={captain.nick}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-bold text-white">
                      {captain.nick}
                    </span>
                    <PotBadge captain />
                  </div>
                  <p className="text-[12px] tabular-nums text-[#9CA3AF]">
                    Capitão · PR {captain.pr.toFixed(3)}
                  </p>
                </div>
              </div>

              {/* 4 Escolhas / Elenco */}
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Elenco Oficial ({roster.length || 5} atletas)
                </span>
                <div
                  className="grid grid-cols-4 gap-2"
                  role="list"
                  aria-label={`Elenco de ${team.name}`}
                >
                  {picks.map((player) => (
                    <div
                      key={player.nick}
                      role="listitem"
                      className="flex flex-col items-center gap-1.5 rounded-xl border border-[#2D2D3D]/60 bg-[#1F1F2E]/70 p-2 text-center transition-colors hover:border-[#FF5500]/40"
                    >
                      <PlayerAvatar
                        nickname={player.nick}
                        size={40}
                        alt={player.nick}
                      />
                      <span className="max-w-full truncate text-[12px] font-medium text-[#E5E7EB]" title={player.nick}>
                        {player.nick}
                      </span>
                      <PotBadge pote={player.pote} />
                    </div>
                  ))}
                </div>
              </div>

              {/* CTA linkando para o Dossiê completo */}
              <div className="mt-5 border-t border-[#2D2D3D]/60 pt-3.5">
                <Link
                  href={href}
                  className="btn-secondary w-full justify-between"
                >
                  <span>Ver Elenco, Mapas &amp; H2H</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
