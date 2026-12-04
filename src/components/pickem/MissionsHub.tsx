"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  CANONICAL_EMBLEMS,
  type EmblemDefinition,
} from "@/types/emblems";
import { BadgeInspectionModal } from "@/components/ui/user-badge";
import type { ChallengeProgressData, LeaderboardEntry } from "./PersistentCoinDashboard";

export interface MissionsHubProps {
  ranking?: LeaderboardEntry[];
  currentUsername?: string;
  challenges?: ChallengeProgressData;
}

interface MissionChallengeDef {
  id: string;
  num: string;
  title: string;
  desc: string;
}

const CANONICAL_CHALLENGES: MissionChallengeDef[] = [
  {
    id: "d1",
    num: "DESAFIO 01",
    title: "Ative seu passe da Copa Junge 7",
    desc: "Ativação realizada antes do início do torneio oficial.",
  },
  {
    id: "d2",
    num: "DESAFIO 02",
    title: "Envie os palpites da Fase de Grupos",
    desc: "Todos os palpites de MD2 enviados antes do início da Rodada 1.",
  },
  {
    id: "d3",
    num: "DESAFIO 03",
    title: "Faça 5 escolhas corretas na Fase de Grupos",
    desc: "Acertou 5 ou mais resultados durante as 5 rodadas da fase classificatória.",
  },
  {
    id: "d4",
    num: "DESAFIO 04",
    title: "Envie os palpites da Fase de Playoffs",
    desc: "Chaveamento das Semifinais e Campeão confirmado antes do mata-mata.",
  },
  {
    id: "d5",
    num: "DESAFIO 05",
    title: "Acerte 2 escolhas corretas nas Semifinais",
    desc: "Acertar ambos os finalistas classificados para a Grande Final.",
  },
  {
    id: "d6",
    num: "DESAFIO 06",
    title: "Acerte a equipe Campeã da Copa Junge 7",
    desc: "Cravar com precisão o grande campeão que levantará a taça oficial.",
  },
];

interface CoinTierInfo {
  tierName: string;
  level: number;
  color: string;
  desc: string;
  assetUrl: string;
  badge: EmblemDefinition;
}

const COIN_TIERS: Record<number, CoinTierInfo> = {
  0: {
    tierName: "PASSE BLOQUEADO",
    level: 0,
    color: "#9CA3AF",
    desc: "Ative seu passe da Copa Junge 7 para iniciar a progressão da moeda.",
    assetUrl: "/assets/emblems/coin-playoff-bronze.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_bronze,
  },
  1: {
    tierName: "NÍVEL 1 · MOEDA DE BRONZE",
    level: 1,
    color: "#E6A05E",
    desc: "Você completou 1 desafio! Envie os palpites da Fase de Grupos para avançar.",
    assetUrl: "/assets/emblems/coin-playoff-bronze.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_bronze,
  },
  2: {
    tierName: "NÍVEL 1 · MOEDA DE BRONZE",
    level: 1,
    color: "#E6A05E",
    desc: "Você completou 2 desafios da Copa Junge 7! Acerte 5 escolhas na Fase de Grupos para atingir a Moeda Prata.",
    assetUrl: "/assets/emblems/coin-playoff-bronze.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_bronze,
  },
  3: {
    tierName: "NÍVEL 2 · MOEDA DE PRATA",
    level: 2,
    color: "#E2E8F0",
    desc: "Parabéns! Você cravou 5 acertos na Fase de Grupos e garantiu a Moeda de Prata. Envie seus palpites de Playoffs para o Ouro!",
    assetUrl: "/assets/emblems/coin-playoff-silver.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_silver,
  },
  4: {
    tierName: "NÍVEL 3 · MOEDA DE OURO",
    level: 3,
    color: "#FDE047",
    desc: "Você completou 4 desafios da Copa Junge 7! Acerte 2 vencedores nas Semifinais para evoluir sua medalha para a Moeda Esmeralda.",
    assetUrl: "/assets/emblems/coin-playoff-gold.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_gold,
  },
  5: {
    tierName: "NÍVEL 4 · MOEDA ESMERALDA",
    level: 4,
    color: "#6EE7B7",
    desc: "Incrível! Você acertou ambos os finalistas das Semifinais! Acerte o Campeão da Grande Final para conquistar a Moeda Diamante!",
    assetUrl: "/assets/emblems/coin-playoff-emerald.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_emerald,
  },
  6: {
    tierName: "NÍVEL 5 · MOEDA DIAMANTE",
    level: 5,
    color: "#7DD3FC",
    desc: "PERFEIÇÃO ABSOLUTA! Você gabaritou todos os 6 desafios da Copa Junge 7 e conquistou a lendária Moeda Diamante!",
    assetUrl: "/assets/emblems/coin-playoff-diamond.png",
    badge: CANONICAL_EMBLEMS.coin_playoff_diamond,
  },
};

const FALLBACK_LEADERBOARD: LeaderboardEntry[] = [
  { position: 1, username: "Ivashe4kina", correctCount: 6 },
  { position: 2, username: "Warrior_26", correctCount: 5 },
  { position: 3, username: "Barefoot", correctCount: 5 },
  { position: 4, username: "pstack", correctCount: 4 },
  { position: 5, username: "daftzera", correctCount: 3 },
  { position: 6, username: "pedro", correctCount: 3 },
];

export function MissionsHub({
  ranking = [],
  currentUsername = "",
  challenges,
}: MissionsHubProps) {
  const [modalBadge, setModalBadge] = useState<EmblemDefinition | null>(null);
  const [simulatedCount, setSimulatedCount] = useState<number | null>(null);

  // Status real dos desafios a partir da telemetria
  const actualCompletedMap = useMemo(() => {
    return [
      Boolean(challenges?.d1PassActivated),
      Boolean(challenges?.d2GroupPicksSubmitted),
      (challenges?.d3GroupPicksCorrectCount ?? 0) >= 5,
      Boolean(challenges?.d4PlayoffPicksSubmitted),
      (challenges?.d5SemifinalsCorrectCount ?? 0) >= 2,
      Boolean(challenges?.d6ChampionCorrect),
    ];
  }, [challenges]);

  const actualCompletedCount = useMemo(
    () => actualCompletedMap.filter(Boolean).length,
    [actualCompletedMap]
  );

  // Contagem ativa (simulada em modo de teste ou real da telemetria)
  const activeCompletedCount =
    simulatedCount !== null ? simulatedCount : actualCompletedCount;

  // Informações do Tier correspondente
  const tierInfo = COIN_TIERS[activeCompletedCount] || COIN_TIERS[0];
  const progressPercent = Math.min(
    100,
    Math.round((activeCompletedCount / 6) * 100)
  );

  // Checkpoints
  const cpBronze = activeCompletedCount >= 1;
  const cpSilver = activeCompletedCount >= 3;
  const cpGold = activeCompletedCount >= 4;
  const cpEmerald = activeCompletedCount >= 5;
  const cpDiamond = activeCompletedCount >= 6;

  // Leaderboard ordenado por desafios acertados
  const leaderboardRows = useMemo(() => {
    const source = ranking.length > 0 ? ranking : FALLBACK_LEADERBOARD;
    const sorted = [...source].sort((a, b) => b.correctCount - a.correctCount);
    const normalizedMe = currentUsername.trim().toLowerCase();

    return sorted.map((entry, idx) => ({
      ...entry,
      displayPosition: idx + 1,
      isCurrentUser:
        Boolean(normalizedMe) &&
        entry.username.trim().toLowerCase() === normalizedMe,
    }));
  }, [ranking, currentUsername]);

  return (
    <div className="flex flex-col gap-6" data-missions-hub>
      {/* 1. Hero da Moeda 3D & Barra de Checkpoints */}
      <section aria-labelledby="missions-hero-title" className="missions-hero-panel">
        <div
          className="missions-coin-3d-box"
          onClick={() => setModalBadge(tierInfo.badge)}
          title="Clique para Inspecionar em 3D"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setModalBadge(tierInfo.badge);
            }
          }}
          aria-label={`Moeda da Copa Junge 7, ${tierInfo.tierName}. Clique para abrir inspeção 3D`}
        >
          <Image
            src={tierInfo.assetUrl}
            alt={tierInfo.tierName}
            width={140}
            height={140}
            className="missions-coin-img"
            id="mission-hero-coin"
            unoptimized
          />
        </div>

        <div
          className="missions-tier-badge"
          id="mission-tier-name"
          style={{ color: tierInfo.color }}
        >
          {tierInfo.tierName}
        </div>

        <p className="missions-subtext" id="mission-tier-desc">
          {tierInfo.desc}
        </p>

        {/* Barra de Progresso Tátil com Checkpoints */}
        <div className="missions-progress-wrapper">
          <div className="missions-progress-meta">
            <span>PROGRESSO DOS DESAFIOS</span>
            <span
              id="mission-progress-counter"
              className="font-mono tabular-nums"
              style={{ color: "var(--color-hud-cyan, #0EA5E9)" }}
            >
              {activeCompletedCount} DE 6 CONCLUÍDOS
            </span>
          </div>
          <div
            className="missions-bar-track"
            role="progressbar"
            aria-valuenow={activeCompletedCount}
            aria-valuemin={0}
            aria-valuemax={6}
            aria-label="Progresso de Desafios da Moeda"
          >
            <div
              className="missions-bar-fill"
              id="mission-progress-bar"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="missions-checkpoints">
            <span
              className={`checkpoint-tier ${cpBronze ? "achieved" : ""}`}
              id="cp-bronze"
            >
              ● Bronze (1-2 desafios)
            </span>
            <span
              className={`checkpoint-tier ${cpSilver ? "achieved" : ""}`}
              id="cp-silver"
            >
              ● Prata (3 desafios)
            </span>
            <span
              className={`checkpoint-tier ${cpGold ? "achieved" : ""}`}
              id="cp-gold"
            >
              ● Ouro (4 desafios)
            </span>
            <span
              className={`checkpoint-tier ${cpEmerald ? "achieved" : ""}`}
              id="cp-emerald"
            >
              ● Esmeralda (5 desafios)
            </span>
            <span
              className={`checkpoint-tier ${cpDiamond ? "achieved" : ""}`}
              id="cp-diamond"
            >
              ● Diamante (6 desafios - Gabarito)
            </span>
          </div>
        </div>

        {/* Faixa de Controle para Simulação de Testes / Dev (visível apenas em desenvolvimento/testes, oculta em produção) */}
        {process.env.NODE_ENV !== "production" && (
          <div className="simulation-control-strip">
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "var(--color-faceit-orange, #FF5500)",
                marginRight: "4px",
              }}
            >
              🧪 Simular Status de Picks (Testes / Dev):
            </span>
            <button
              type="button"
              className="sim-btn"
              onClick={() => setSimulatedCount(2)}
            >
              🥉 Bronze (2)
            </button>
            <button
              type="button"
              className="sim-btn"
              onClick={() => setSimulatedCount(3)}
            >
              🥈 Prata (3)
            </button>
            <button
              type="button"
              className="sim-btn"
              onClick={() => setSimulatedCount(4)}
            >
              🥇 Ouro (4)
            </button>
            <button
              type="button"
              className="sim-btn"
              onClick={() => setSimulatedCount(5)}
            >
              ❇️ Esmeralda (5)
            </button>
            <button
              type="button"
              className="sim-btn"
              onClick={() => setSimulatedCount(6)}
            >
              💎 Diamante (6/6)
            </button>
            <button
              type="button"
              className="sim-btn"
              style={{ color: "#EF4444" }}
              onClick={() => setSimulatedCount(null)}
            >
              ↺ Resetar
            </button>
          </div>
        )}
      </section>

      {/* 2. Checklist dos 6 Desafios Canônicos (100% Automático e Read-Only) */}
      <section aria-labelledby="challenges-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-1">
          <div>
            <h3
              id="challenges-heading"
              className="font-display text-[22px] text-white tracking-[0.5px]"
            >
              Checklist dos 6 Desafios da Moeda CJ7
            </h3>
            <p className="text-[12px] text-[#9CA3AF] mt-0.5">
              Preenchimento 100% automático via telemetria oficial de palpites e resultados. O usuário não altera o checklist manualmente.
            </p>
          </div>
          <span className="telemetry-badge inline-flex items-center gap-1.5 rounded-md border border-[rgba(14,165,233,0.3)] bg-[rgba(14,165,233,0.12)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.5px] text-[#0EA5E9]">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#0EA5E9] shadow-[0_0_6px_#0EA5E9]" />
            Telemetria Automática (Read-Only)
          </span>
        </div>

        <div className="challenges-list" id="challenges-container" role="list">
          {CANONICAL_CHALLENGES.map((ch, idx) => {
            const isCompleted =
              simulatedCount !== null
                ? idx < simulatedCount
                : actualCompletedMap[idx];

            return (
              <div
                key={ch.id}
                role="listitem"
                className={`challenge-row-item ${isCompleted ? "completed" : ""}`}
                style={{ cursor: "default" }}
                data-challenge-id={ch.id}
                data-completed={isCompleted ? "true" : "false"}
              >
                <div className="challenge-left">
                  <div
                    className="challenge-checkbox"
                    aria-hidden="true"
                  >
                    ✓
                  </div>
                  <div className="challenge-text-group">
                    <span className="challenge-num">{ch.num}</span>
                    <span className="challenge-title">{ch.title}</span>
                    <span className="challenge-desc">{ch.desc}</span>
                  </div>
                </div>

                <span
                  className={`challenge-status-tag ${
                    isCompleted ? "done" : "pending"
                  }`}
                >
                  {isCompleted ? "✓ Concluído" : "Pendente"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Leaderboard Geral de Acertos do Pick'em */}
      <section aria-labelledby="leaderboard-heading" className="rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-4">
        <h4
          id="leaderboard-heading"
          className="mb-2.5 flex items-center justify-between text-[14px] text-white"
        >
          <span className="font-bold">Ranking de Acertos do Pick&apos;em</span>
          <span className="text-[12px] text-[#9CA3AF]">Desafios Acertados</span>
        </h4>
        <div className="flex flex-col gap-2">
          {leaderboardRows.map((row) => (
            <div
              key={`${row.displayPosition}-${row.username}`}
              className="flex items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 text-[13px] text-white last:border-b-0"
            >
              <span className={`min-w-0 flex-1 truncate ${row.isCurrentUser ? "font-bold text-[#38BDF8]" : ""}`}>
                {row.displayPosition}. {row.username}
                {row.isCurrentUser && (
                  <span className="ml-1 shrink-0 text-[11px] text-[#38BDF8]">(Você)</span>
                )}
              </span>
              <span
                className="shrink-0 whitespace-nowrap tabular-nums font-mono font-bold"
                style={{ color: row.isCurrentUser ? "#38BDF8" : "#FFFFFF" }}
              >
                {row.correctCount}&nbsp;acertos
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Modal de Inspeção 3D */}
      {modalBadge && (
        <BadgeInspectionModal
          badge={modalBadge}
          isOpen={Boolean(modalBadge)}
          onClose={() => setModalBadge(null)}
        />
      )}
    </div>
  );
}
