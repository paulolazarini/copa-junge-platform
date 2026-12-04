"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface BracketTeam {
  id: string;
  name: string;
  logo?: string;
  seed?: number;
  color?: string;
}

export interface BracketSlotProps extends React.ComponentProps<"button"> {
  team?: BracketTeam | null;
  emptyLabel?: string;
  isPicked?: boolean;
  isWinner?: boolean;
  disabled?: boolean;
  winProbability?: string | number | null;
  /** Resultado oficial do confronto para este time (semifinais já disputadas). */
  officialState?: "won" | "lost" | null;
}

export function BracketSlot({
  team,
  emptyLabel = "Faça seu Palpite",
  isPicked = false,
  isWinner = false,
  disabled = false,
  winProbability,
  officialState = null,
  className,
  ...props
}: BracketSlotProps) {
  if (!team) {
    return (
      <button
        type="button"
        disabled={disabled}
        className={cn(
          "bracket-team-slot empty min-h-[44px] w-full text-[11px] font-semibold tracking-wider text-[#6B7280] transition-colors disabled:cursor-not-allowed",
          className
        )}
        {...props}
      >
        <span>+ {emptyLabel}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "bracket-team-slot group min-h-[44px] w-full transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-60",
        isPicked && "picked",
        isWinner && "winner-champion",
        isPicked && officialState === "won" && "is-correct",
        isPicked && officialState === "lost" && "is-incorrect",
        officialState === "lost" && "opacity-60",
        className
      )}
      {...props}
    >
      {team.logo ? (
        <img
          src={team.logo}
          alt=""
          className="bracket-team-logo h-[22px] w-[22px] shrink-0 object-contain"
        />
      ) : team.color ? (
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-full"
          style={{ backgroundColor: team.color }}
        />
      ) : null}
      <span className="bracket-team-name truncate text-[13px] font-bold text-white">
        {team.seed ? `${team.seed}º ` : ""}
        {team.name}
      </span>
      {officialState ? (
        <span
          className={cn(
            "ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
            officialState === "won" ? "bg-[#10B981]/15 text-[#10B981]" : "bg-[#EF4444]/15 text-[#EF4444]"
          )}
        >
          {officialState === "won" ? "Classificado" : "Eliminado"}
        </span>
      ) : winProbability != null && (
        <span
          className="ml-auto shrink-0 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#10B981] group-hover:bg-[#10B981]/25"
          title={`Probabilidade de vitória no confronto: ${winProbability}`}
        >
          {typeof winProbability === "number" ? `${winProbability}%` : winProbability}
        </span>
      )}
    </button>
  );
}

export function BracketChampionPodium({
  champion,
  trophyUrl = "/assets/brand/cj7/trophy.png",
  className,
}: {
  champion?: BracketTeam | null;
  trophyUrl?: string;
  className?: string;
}) {
  return (
    <div className={cn("bracket-champion-box min-w-[200px]", className)}>
      <img
        src={trophyUrl}
        alt="Troféu Oficial"
        className="bracket-champion-trophy h-11 w-11 object-contain"
        onError={(e) => {
          // Fallback gracioso caso trophy.png não esteja presente
          (e.currentTarget as HTMLImageElement).style.display = "none";
        }}
      />
      <h3 className="bracket-champion-title font-display text-[17px] tracking-wider text-[#F59E0B]">
        GRANDE CAMPEÃO
      </h3>
      {champion ? (
        <div className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[rgba(245,158,11,0.12)] px-3 py-1.5 shadow-[0_0_12px_rgba(245,158,11,0.25)]">
          {champion.logo && (
            <img
              src={champion.logo}
              alt=""
              className="h-5 w-5 object-contain"
            />
          )}
          <span className="font-sans text-[13px] font-bold text-[#F59E0B]">
            {champion.name}
          </span>
        </div>
      ) : (
        <span className="text-[12px] text-[#9CA3AF]">Aguardando finalista</span>
      )}
    </div>
  );
}

export function ValvePicksBadge({
  made,
  total,
  className,
}: {
  made: number;
  total: number;
  className?: string;
}) {
  const isComplete = made === total && total > 0;
  return (
    <div
      className={cn(
        "valve-picks-badge font-display text-[15px] tracking-wider",
        isComplete ? "complete" : "",
        className
      )}
    >
      <span>
        PALPITES FEITOS: {made}/{total}
      </span>
    </div>
  );
}

// Times Oficiais Fallback da CJ7
const DEFAULT_TOP4_TEAMS: BracketTeam[] = [
  {
    id: "semxocah",
    name: "Sem Xocah",
    logo: "/assets/teams/semxocah.png",
    seed: 1,
  },
  {
    id: "gnus",
    name: "Gnus Esports",
    logo: "/assets/teams/gnus.png",
    seed: 2,
  },
  {
    id: "natus",
    name: "Natus Vintchere",
    logo: "/assets/teams/natus.png",
    seed: 3,
  },
  {
    id: "refluxo",
    name: "Refluxo",
    logo: "/assets/teams/refluxo.png",
    seed: 4,
  },
];

export interface PlayoffBracketProps {
  top4?: BracketTeam[];
  picks: {
    semi1?: string | null;
    semi2?: string | null;
    semifinal1?: string | null;
    semifinal2?: string | null;
    champion?: string | null;
  };
  odds?: {
    semi1?: { homePct?: number | null; awayPct?: number | null };
    semi2?: { homePct?: number | null; awayPct?: number | null };
    final?: { homePct?: number | null; awayPct?: number | null };
  };
  onPickSemi1: (teamId: string) => void;
  onPickSemi2: (teamId: string) => void;
  onPickChampion: (teamId: string) => void;
  onSave?: () => void;
  saving?: boolean;
  disabled?: boolean;
  saveMessage?: string;
  timerBadge?: string;
  className?: string;
  /** Vencedores oficiais já registrados (modules/cj7-match-results.js). */
  official?: { semi1Winner?: string | null; semi2Winner?: string | null; champion?: string | null };
}

export function PlayoffBracket({
  top4,
  picks,
  odds,
  onPickSemi1,
  onPickSemi2,
  onPickChampion,
  onSave,
  saving = false,
  disabled = false,
  saveMessage,
  timerBadge = "Palpites abertos",
  className,
  official,
}: PlayoffBracketProps) {
  const semiState = (winner: string | null | undefined, id: string | undefined) =>
    winner && id ? (winner === id ? "won" : "lost") : null;
  const effectiveSemi1 = picks.semi1 || picks.semifinal1 || null;
  const effectiveSemi2 = picks.semi2 || picks.semifinal2 || null;

  // Top 4 da CJ7 com seeds canônicos: 1º vs 4º, 2º vs 3º
  const teams = React.useMemo(() => {
    if (top4 && top4.length >= 4) {
      return top4.slice(0, 4);
    }
    return DEFAULT_TOP4_TEAMS;
  }, [top4]);

  const team1 = teams[0]; // 1º colocado
  const team2 = teams[1]; // 2º colocado
  const team3 = teams[2]; // 3º colocado
  const team4 = teams[3]; // 4º colocado

  const allTeamsMap = React.useMemo(() => {
    const map = new Map<string, BracketTeam>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  // Avanço Reativo das Semifinais para a Grande Final (CJ7)
  const finalist1 = effectiveSemi1 ? allTeamsMap.get(effectiveSemi1) : null;
  const finalist2 = effectiveSemi2 ? allTeamsMap.get(effectiveSemi2) : null;
  const championTeam = picks.champion ? allTeamsMap.get(picks.champion) : null;

  const handlePickSemi1 = (teamId: string) => {
    if (disabled) return;
    if (picks.champion === effectiveSemi1 && teamId !== effectiveSemi1) {
      onPickChampion("");
    }
    onPickSemi1(teamId);
  };

  const handlePickSemi2 = (teamId: string) => {
    if (disabled) return;
    if (picks.champion === effectiveSemi2 && teamId !== effectiveSemi2) {
      onPickChampion("");
    }
    onPickSemi2(teamId);
  };

  const handlePickChampion = (teamId: string) => {
    if (disabled) return;
    onPickChampion(teamId);
  };

  const activeCount =
    (effectiveSemi1 ? 1 : 0) + (effectiveSemi2 ? 1 : 0) + (picks.champion ? 1 : 0);
  const activeTotal = 3;
  const isComplete = activeCount === activeTotal;

  return (
    <div className={cn("valve-pickem-shell w-full flex flex-col gap-4", className)}>
      {/* Top Valve Header */}
      <div className="valve-pickem-header flex flex-wrap items-center justify-between gap-3">
        <div className="valve-brand-title flex items-center gap-2">
          <h3 className="font-display text-[22px] tracking-wider text-white sm:text-[26px]">
            CHAVEAMENTO DOS PLAYOFFS (MATA-MATA)
          </h3>
          <span className="valve-edition-badge rounded-md border border-[#2D2D3D] bg-[#1F1F2E] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#0EA5E9]">
            CJ7 PLAYOFFS
          </span>
        </div>

        {timerBadge && (
          <div className="valve-timer-badge flex items-center gap-1.5 rounded-lg border border-[#2D2D3D] bg-[#13131A] px-3 py-1.5 text-[12px] text-[#9CA3AF]">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>{timerBadge}</span>
          </div>
        )}
      </div>

      {(official?.semi1Winner || official?.semi2Winner) && (
        <p className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-2 text-[13px] text-[#D1FAE5]" data-testid="bracket-official-finalists">
          <strong className="text-[#10B981]">Resultado oficial:</strong>{" "}
          {official?.semi1Winner && official?.semi2Winner
            ? <>Grande Final entre <strong className="text-white">{allTeamsMap.get(official.semi1Winner)?.name || official.semi1Winner}</strong> e <strong className="text-white">{allTeamsMap.get(official.semi2Winner)?.name || official.semi2Winner}</strong>.</>
            : <>classificado para a final: <strong className="text-white">{allTeamsMap.get((official?.semi1Winner || official?.semi2Winner) as string)?.name}</strong>.</>}
          {official?.champion && <> Campeão: <strong className="text-white">{allTeamsMap.get(official.champion)?.name || official.champion}</strong>.</>}
        </p>
      )}

      {/* Bracket Tree Viewport em Largura Total */}
      <div
        className="valve-bracket-viewport w-full"
        style={{ width: "100%" }}
        data-testid="valve-bracket-viewport"
      >
        <div className="valve-bracket-tree min-w-[640px]">
            {/* Coluna 1: Semifinais */}
            <div className="bracket-round-col semis">
              <div className="bracket-round-title">
                SEMIFINAIS (MD3)
              </div>

              {/* Match 1: 2º vs 3º */}
              <div className="bracket-match-pair">
                <BracketSlot
                  team={team2}
                  isPicked={effectiveSemi1 === team2?.id}
                  disabled={disabled}
                  winProbability={odds?.semi1?.homePct != null ? `${odds.semi1.homePct}%` : undefined}
                  onClick={() => team2 && handlePickSemi1(team2.id)}
                  officialState={semiState(official?.semi1Winner, team2?.id)}
                  data-testid="bracket-semi1-team2"
                />
                <BracketSlot
                  team={team3}
                  isPicked={effectiveSemi1 === team3?.id}
                  disabled={disabled}
                  winProbability={odds?.semi1?.awayPct != null ? `${odds.semi1.awayPct}%` : undefined}
                  onClick={() => team3 && handlePickSemi1(team3.id)}
                  officialState={semiState(official?.semi1Winner, team3?.id)}
                  data-testid="bracket-semi1-team3"
                />
              </div>

              {/* Match 2: 1º vs 4º */}
              <div className="bracket-match-pair">
                <BracketSlot
                  team={team1}
                  isPicked={effectiveSemi2 === team1?.id}
                  disabled={disabled}
                  winProbability={odds?.semi2?.homePct != null ? `${odds.semi2.homePct}%` : undefined}
                  onClick={() => team1 && handlePickSemi2(team1.id)}
                  officialState={semiState(official?.semi2Winner, team1?.id)}
                  data-testid="bracket-semi2-team1"
                />
                <BracketSlot
                  team={team4}
                  isPicked={effectiveSemi2 === team4?.id}
                  disabled={disabled}
                  winProbability={odds?.semi2?.awayPct != null ? `${odds.semi2.awayPct}%` : undefined}
                  onClick={() => team4 && handlePickSemi2(team4.id)}
                  officialState={semiState(official?.semi2Winner, team4?.id)}
                  data-testid="bracket-semi2-team4"
                />
              </div>
            </div>

            {/* SVG Connector 1 (Semis -> Final) */}
            <div className="bracket-connector-group h-[240px] flex flex-col justify-around">
              <svg
                width="28"
                height="90"
                viewBox="0 0 28 90"
                className="bracket-svg-connector"
                aria-hidden="true"
              >
                <path d="M 0,22 H 14 V 68 H 0" className="bracket-line-path" />
                <path
                  d="M 14,45 H 28"
                  className={cn("bracket-line-path", effectiveSemi1 && "active")}
                />
                {effectiveSemi1 === team2?.id && (
                  <path d="M 0,22 H 14 V 45" className="bracket-line-path active" />
                )}
                {effectiveSemi1 === team3?.id && (
                  <path d="M 0,68 H 14 V 45" className="bracket-line-path active" />
                )}
              </svg>

              <svg
                width="28"
                height="90"
                viewBox="0 0 28 90"
                className="bracket-svg-connector"
                aria-hidden="true"
              >
                <path d="M 0,22 H 14 V 68 H 0" className="bracket-line-path" />
                <path
                  d="M 14,45 H 28"
                  className={cn("bracket-line-path", effectiveSemi2 && "active")}
                />
                {effectiveSemi2 === team1?.id && (
                  <path d="M 0,22 H 14 V 45" className="bracket-line-path active" />
                )}
                {effectiveSemi2 === team4?.id && (
                  <path d="M 0,68 H 14 V 45" className="bracket-line-path active" />
                )}
              </svg>
            </div>

            {/* Coluna 2: Grande Final */}
            <div className="bracket-round-col final">
              <div className="bracket-round-title">
                GRANDE FINAL (MD3)
              </div>
              <div className="bracket-match-pair">
                <BracketSlot
                  team={finalist1}
                  emptyLabel="Faça seu Palpite"
                  isPicked={Boolean(
                    picks.champion && finalist1 && picks.champion === finalist1.id
                  )}
                  disabled={!finalist1 || disabled}
                  winProbability={odds?.final?.homePct != null ? `${odds.final.homePct}%` : undefined}
                  onClick={() => finalist1 && handlePickChampion(finalist1.id)}
                  officialState={semiState(official?.champion, finalist1?.id)}
                  data-testid="bracket-final-slot1"
                />
                <BracketSlot
                  team={finalist2}
                  emptyLabel="Faça seu Palpite"
                  isPicked={Boolean(
                    picks.champion && finalist2 && picks.champion === finalist2.id
                  )}
                  disabled={!finalist2 || disabled}
                  winProbability={odds?.final?.awayPct != null ? `${odds.final.awayPct}%` : undefined}
                  onClick={() => finalist2 && handlePickChampion(finalist2.id)}
                  officialState={semiState(official?.champion, finalist2?.id)}
                  data-testid="bracket-final-slot2"
                />
              </div>
            </div>

            {/* SVG Connector 2 (Final -> Champion) */}
            <div className="bracket-connector-group h-[120px]">
              <svg
                width="28"
                height="90"
                viewBox="0 0 28 90"
                className="bracket-svg-connector"
                aria-hidden="true"
              >
                <path d="M 0,22 H 14 V 68 H 0" className="bracket-line-path" />
                <path
                  d="M 14,45 H 28"
                  className={cn("bracket-line-path", picks.champion && "active")}
                />
                {picks.champion && finalist1 && picks.champion === finalist1.id && (
                  <path d="M 0,22 H 14 V 45" className="bracket-line-path active" />
                )}
                {picks.champion && finalist2 && picks.champion === finalist2.id && (
                  <path d="M 0,68 H 14 V 45" className="bracket-line-path active" />
                )}
              </svg>
            </div>

            {/* Coluna 3: Grande Campeão */}
            <div className="bracket-round-col flex-[0_0_200px]">
              <div className="bracket-round-title">CAMPEÃO DA CJ7</div>
              <BracketChampionPodium champion={championTeam} />
            </div>
          </div>

        {/* Status Footer */}
        <div className="valve-bracket-footer">
          <ValvePicksBadge made={activeCount} total={activeTotal} />

          <div className="flex flex-wrap items-center gap-3">
            {saveMessage && (
              <span className="text-[13px] text-[#9CA3AF]">{saveMessage}</span>
            )}
            {onSave && (
              <button
                type="button"
                disabled={disabled || saving || !isComplete}
                onClick={onSave}
                className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-[#D44400] px-5 text-[14px] font-bold text-white shadow-lg transition-all duration-150 hover:bg-[#BF3F00] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                {saving ? "Salvando..." : "Confirmar Palpites dos Playoffs"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
