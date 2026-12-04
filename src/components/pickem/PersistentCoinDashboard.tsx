"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  CANONICAL_EMBLEMS,
  type EmblemDefinition,
} from "@/types/emblems";
import { BadgeInspectionModal } from "@/components/ui/user-badge";

export interface ChallengeProgressData {
  d1PassActivated?: boolean;
  d2GroupPicksSubmitted?: boolean;
  d3GroupPicksCorrectCount?: number;
  d4PlayoffPicksSubmitted?: boolean;
  d5SemifinalsCorrectCount?: number;
  d6ChampionCorrect?: boolean;
}

export interface LeaderboardEntry {
  position: number;
  username: string;
  correctCount: number;
}

export interface PersistentCoinDashboardProps {
  ranking?: LeaderboardEntry[];
  currentUsername?: string;
  challenges?: ChallengeProgressData;
  onInspectCoin?: (badge: EmblemDefinition) => void;
  className?: string;
}

interface CanonicalChallengeItem {
  id: string;
  label: string;
  completed: boolean;
}

const FALLBACK_LEADERBOARD: LeaderboardEntry[] = [
  { position: 1, username: "Ivashe4kina", correctCount: 6 },
  { position: 2, username: "Warrior_26", correctCount: 5 },
  { position: 3, username: "Barefoot", correctCount: 5 },
  { position: 4, username: "pstack", correctCount: 4 },
  { position: 5, username: "daftzera", correctCount: 3 },
  { position: 6, username: "pedro", correctCount: 3 },
];

export function PersistentCoinDashboard({
  ranking = [],
  currentUsername = "",
  challenges,
  onInspectCoin,
  className = "",
}: PersistentCoinDashboardProps) {
  const [modalBadge, setModalBadge] = useState<EmblemDefinition | null>(null);

  // 6 Desafios Canônicos (Read-Only e Automáticos)
  const challengeItems = useMemo<CanonicalChallengeItem[]>(() => {
    const c1 = Boolean(challenges?.d1PassActivated);
    const c2 = Boolean(challenges?.d2GroupPicksSubmitted);
    const c3 = (challenges?.d3GroupPicksCorrectCount ?? 0) >= 5;
    const c4 = Boolean(challenges?.d4PlayoffPicksSubmitted);
    const c5 = (challenges?.d5SemifinalsCorrectCount ?? 0) >= 2;
    const c6 = Boolean(challenges?.d6ChampionCorrect);

    return [
      {
        id: "d1",
        label: "Ative seu passe antes do início do torneio",
        completed: c1,
      },
      {
        id: "d2",
        label: "Envie os palpites dos Grupos antes do início",
        completed: c2,
      },
      {
        id: "d3",
        label: "Acerte 5 palpites na Fase de Grupos",
        completed: c3,
      },
      {
        id: "d4",
        label: "Faça todos os 3 palpites dos Playoffs antes de começar",
        completed: c4,
      },
      {
        id: "d5",
        label: "Acerte os 2 vencedores das Semifinais",
        completed: c5,
      },
      {
        id: "d6",
        label: "Acerte o Grande Campeão da Copa Junge 7",
        completed: c6,
      },
    ];
  }, [challenges]);

  const completedCount = useMemo(
    () => challengeItems.filter((c) => c.completed).length,
    [challengeItems]
  );

  // Escala Canônica de Evolução da Moeda
  const { coinDefinition, remainingText } = useMemo(() => {
    if (completedCount >= 6) {
      return {
        coinDefinition: CANONICAL_EMBLEMS.coin_playoff_diamond,
        remainingText: "Gabaritou todos os 6 desafios da Copa Junge 7!",
      };
    }
    if (completedCount === 5) {
      return {
        coinDefinition: CANONICAL_EMBLEMS.coin_playoff_emerald,
        remainingText: "Falta 1 acerto para o Troféu Diamante",
      };
    }
    if (completedCount === 4) {
      return {
        coinDefinition: CANONICAL_EMBLEMS.coin_playoff_gold,
        remainingText: "Falta 1 desafio para a Moeda de Esmeralda",
      };
    }
    if (completedCount === 3) {
      return {
        coinDefinition: CANONICAL_EMBLEMS.coin_playoff_silver,
        remainingText: "Falta 1 desafio para a Moeda de Ouro",
      };
    }
    if (completedCount >= 1) {
      const needed = 3 - completedCount;
      return {
        coinDefinition: CANONICAL_EMBLEMS.coin_playoff_bronze,
        remainingText:
          needed === 1
            ? "Falta 1 desafio para a Moeda de Prata"
            : `Faltam ${needed} desafios para a Moeda de Prata`,
      };
    }
    return {
      coinDefinition: CANONICAL_EMBLEMS.coin_pickem_group_stage,
      remainingText: "Complete desafios para evoluir sua Moeda",
    };
  }, [completedCount]);

  // Ranking de Acertos Compacto (Top 6 sem moedas na lista)
  const leaderboardRows = useMemo(() => {
    const source = ranking.length > 0 ? ranking : FALLBACK_LEADERBOARD;
    const sorted = [...source].sort((a, b) => b.correctCount - a.correctCount);
    const normalizedMe = currentUsername.trim().toLowerCase();

    const top5 = sorted.slice(0, 5);
    const meRow = normalizedMe
      ? sorted.find((r) => r.username.toLowerCase() === normalizedMe)
      : null;

    const list =
      meRow && !top5.some((r) => r.username.toLowerCase() === normalizedMe)
        ? [...top5, meRow]
        : sorted.slice(0, 6);

    return list.map((r, idx) => ({
      ...r,
      displayPosition: r.position || idx + 1,
      isCurrentUser:
        Boolean(normalizedMe) && r.username.toLowerCase() === normalizedMe,
    }));
  }, [ranking, currentUsername]);

  const handleCoinClick = () => {
    if (onInspectCoin) {
      onInspectCoin(coinDefinition);
    } else {
      setModalBadge(coinDefinition);
    }
  };

  return (
    <>
      <section
        aria-label="Dashboard Permanente da Moeda e Missões"
        className={`persistent-coin-dashboard ${className}`}
        id="persistent-pickem-coin-dashboard"
        data-testid="persistent-coin-dashboard"
      >
        <header className="persistent-coin-dashboard-header">
          <span className="persistent-coin-dashboard-title">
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
              <path d="m12 6 2 4 4 .5-3 3 .8 4.5-3.8-2-3.8 2 .8-4.5-3-3 4-.5Z" />
            </svg>
            Progresso da Moeda · Copa Junge 7
          </span>
          <span className="text-[11px] text-[#9CA3AF]">
            Atualiza automaticamente a cada palpite enviado
          </span>
        </header>

        <div className="persistent-coin-grid">
          {/* Coluna 1: Medalha 3D do Usuário */}
          <div className="persistent-coin-col-badge">
            <button
              type="button"
              className="persistent-coin-icon-wrapper group cursor-pointer border-none bg-transparent p-0 transition-transform active:scale-95"
              onClick={handleCoinClick}
              title="Clique para Inspecionar em 3D"
              aria-label={`Moeda da Copa Junge 7, Nível ${completedCount}. Clique para inspecionar em 3D`}
            >
              <Image
                src={coinDefinition.assetUrl}
                alt={coinDefinition.name}
                width={84}
                height={84}
                className="object-contain drop-shadow-[0_0_14px_rgba(14,165,233,0.45)] transition-transform duration-200 group-hover:scale-110"
                unoptimized
              />
              <span
                className="persistent-coin-badge-count"
                id="persistent-coin-level"
              >
                {completedCount}
              </span>
            </button>

            <h4 className="persistent-coin-title font-display text-[20px] text-white">
              MOEDA DA COPA JUNGE 7
            </h4>
            <p
              className="persistent-coin-subtitle text-[12px] text-[#9CA3AF]"
              id="persistent-coin-remaining"
            >
              {remainingText}
            </p>
          </div>

          {/* Coluna 2: Checklist dos 6 Desafios Canônicos (Read-Only) */}
          <div
            className="persistent-challenges-col"
            role="list"
            aria-label="Desafios da Moeda"
          >
            {challengeItems.map((ch) => (
              <div
                key={ch.id}
                role="listitem"
                className={`persistent-challenge-card ${
                  ch.completed ? "completed" : ""
                }`}
                style={{ cursor: "default" }}
                data-testid={`persistent-challenge-${ch.id}`}
              >
                {ch.completed ? (
                  <span className="p-challenge-check" aria-hidden="true">
                    ✓
                  </span>
                ) : (
                  <span className="p-challenge-trophy" aria-hidden="true">
                    🏆
                  </span>
                )}
                <span className="select-none text-[12px] leading-tight">
                  {ch.label}
                </span>
              </div>
            ))}
          </div>

          {/* Coluna 3: Ranking de Acertos Compacto */}
          <div
            className="persistent-leaderboard-col"
            aria-label="Ranking de Acertos do Pick'em"
          >
            <div className="p-leaderboard-header">
              <span>Ranking</span>
              <span>Acertos</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {leaderboardRows.map((row) => (
                <div
                  key={`${row.displayPosition}-${row.username}`}
                  className="p-leader-row gap-2"
                >
                  <span
                    className={`p-leader-name min-w-0 flex-1 truncate ${
                      row.isCurrentUser ? "highlight font-bold text-white" : ""
                    }`}
                    title={row.username}
                  >
                    {row.displayPosition}. {row.username}
                  </span>
                  {row.isCurrentUser && (
                    <span className="shrink-0 text-[11px] font-medium text-[#38BDF8]">
                      (Você)
                    </span>
                  )}
                  <span
                    className="shrink-0 whitespace-nowrap text-right tabular-nums font-mono text-[12px] font-bold"
                    style={{
                      color: row.isCurrentUser ? "#38BDF8" : "#FFFFFF",
                    }}
                  >
                    {row.correctCount}&nbsp;acertos
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {modalBadge && (
        <BadgeInspectionModal
          badge={modalBadge}
          isOpen={Boolean(modalBadge)}
          onClose={() => setModalBadge(null)}
        />
      )}
    </>
  );
}
