import Image from "next/image";
import { Participant, getPlayerPhoto } from "@/lib/cj-data";
import { Badge } from "@/components/ui/badge";

interface PodiumProps {
  players: Participant[];
}

export function Podium({ players }: PodiumProps) {
  const podiumOrder = [
    {
      rank: 2,
      label: "2º Lugar",
      icon: "🥈",
      border: "border-slate-400/30 bg-gradient-to-b from-slate-200/5 to-card",
      avatarRing: "ring-2 ring-[#CBD5E1]",
      avatarSize: 56,
      rankColor: "text-[#E2E8F0]",
      scoreColor: "text-ink",
      orderCls: "order-2 md:order-1",
      player: players[1],
    },
    {
      rank: 1,
      label: "Líder Geral",
      icon: "👑",
      border: "border-amber-400/45 bg-gradient-to-b from-[#FACC15]/10 to-card shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),0_0_24px_rgba(250,204,21,0.12)] md:-translate-y-2",
      avatarRing: "ring-2 ring-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.25)]",
      avatarSize: 64,
      rankColor: "text-[#FACC15]",
      scoreColor: "text-[#FACC15]",
      orderCls: "order-1 md:order-2",
      player: players[0],
    },
    {
      rank: 3,
      label: "3º Lugar",
      icon: "🥉",
      border: "border-amber-600/35 bg-gradient-to-b from-amber-600/5 to-card",
      avatarRing: "ring-2 ring-[#D97706]",
      avatarSize: 56,
      rankColor: "text-[#F59E0B]",
      scoreColor: "text-ink",
      orderCls: "order-3 md:order-3",
      player: players[2],
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end">
      {podiumOrder.map(({ rank, label, icon, border, avatarRing, avatarSize, rankColor, scoreColor, orderCls, player }, index) => {
        if (!player) return null;
        const photo = getPlayerPhoto(player.name, player.avatar);

        return (
          <article
            key={player.id}
            aria-label={`${rank}º lugar: ${player.name}, ${player.statsCJ.rankingPoints.toLocaleString("pt-BR")} pontos`}
            className={`relative flex flex-col justify-between rounded-xl bg-card p-5 border ${border} ${orderCls} transition-all duration-200 hover:-translate-y-1 hover:border-faceit/50`}
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <div className="flex items-center justify-between border-b border-border/40 pb-3">
              <div className="flex items-center gap-1.5">
                <span aria-hidden="true" className="text-sm">{icon}</span>
                <span className={`text-[11px] font-bold uppercase tracking-wider ${rankColor}`}>
                  {label}
                </span>
              </div>
              <span className={`font-display text-3xl font-bold tracking-tight ${rankColor}`}>
                #{rank}
              </span>
            </div>

            <div className="my-3 flex items-center gap-3.5">
              <div className={`relative shrink-0 overflow-hidden rounded-full border border-border ${avatarRing}`} style={{ width: avatarSize, height: avatarSize }}>
                <Image
                  src={photo}
                  alt={player.name}
                  fill
                  className="object-cover"
                  sizes={`${avatarSize}px`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-ink">
                  {player.name}
                </h3>
                <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                  {player.pote ? (
                    <Badge variant="outline" className="h-4 px-1.5 text-[10px] border-faceit/30 text-faceit">
                      Pote {player.pote}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="h-4 px-1.5 text-[10px] border-hud/30 text-hud">
                      Capitão
                    </Badge>
                  )}
                  <span>{player.statsCJ.matchesPlayed} partidas</span>
                </div>
              </div>
            </div>

            <div className="my-4 rounded-lg bg-medium/50 px-3 py-2 text-center">
              <div className={`font-display text-3xl tabular-nums ${scoreColor}`}>
                {player.statsCJ.rankingPoints.toLocaleString("pt-BR")}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Pontos de ranking
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-border/30 rounded-md bg-canvas/40 py-2 text-center text-xs">
              <div>
                <span className="text-ink-muted">K/D</span>{" "}
                <b className="text-ink">{player.statsCJ.kd.toFixed(2)}</b>
              </div>
              <div>
                <span className="text-ink-muted">ADR</span>{" "}
                <b className="text-ink">{player.statsCJ.adr.toFixed(1)}</b>
              </div>
              <div>
                <span className="text-ink-muted">WR</span>{" "}
                <b className="text-success">{player.statsCJ.winRate.toFixed(1)}%</b>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
