"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  CANONICAL_EMBLEMS,
  TIER_CONFIG,
  type EmblemDefinition,
  type EmblemTier,
  type UserEmblem,
} from "@/types/emblems";
import { BadgeInspectionModal } from "@/components/ui/user-badge";

export type CatalogFilter =
  | "all"
  | "coin"
  | "trophy_pastola"
  | "trophy_pickem"
  | "team_pin"
  | "steam_legacy";

export interface EmblemCatalogProps {
  userEmblems?: UserEmblem[];
  equippedBadgeId?: string;
  onEquipBadge?: (badgeId: string) => void;
  onUnequipBadge?: (badgeId: string) => void;
  showHeader?: boolean;
}

export const ORDERED_CANONICAL_EMBLEM_IDS = [
  "coin_pickem_group_stage",
  "coin_playoff_bronze",
  "coin_playoff_silver",
  "coin_playoff_gold",
  "coin_playoff_emerald",
  "coin_playoff_diamond",
  "trophy_pastola_gold",
  "trophy_pastola_silver",
  "trophy_pastola_bronze",
  "trophy_pickem_gold",
  "trophy_pickem_silver",
  "trophy_pickem_bronze",
  "badge_team_refluxo",
  "badge_team_luminoia",
  "badge_team_pina",
  "badge_team_gnus",
  "badge_team_semxocah",
  "badge_team_natus",
  "ring_champion_steam",
  "medal_runnerup_steam",
  "pin_veteran_steam",
];

export const EMBLEM_CONTEXTUAL_TAGS: Record<string, string> = {
  coin_pickem_group_stage: "Moeda de Evento",
  coin_playoff_bronze: "Moeda Evolutiva · Nível 1",
  coin_playoff_silver: "Moeda Evolutiva · Nível 2",
  coin_playoff_gold: "Moeda Evolutiva · Nível 3",
  coin_playoff_emerald: "Moeda Evolutiva · Nível 4",
  coin_playoff_diamond: "Moeda Evolutiva · Nível 5 (Máximo)",
  trophy_pastola_gold: "Apostuca · 1º Lugar",
  trophy_pastola_silver: "Apostuca · 2º Lugar",
  trophy_pastola_bronze: "Apostuca · 3º Lugar",
  trophy_pickem_gold: "Pick'em Geral · 1º Lugar",
  trophy_pickem_silver: "Pick'em Geral · 2º Lugar",
  trophy_pickem_bronze: "Pick'em Geral · 3º Lugar",
  badge_team_refluxo: "Pin Oficial · Refluxo",
  badge_team_luminoia: "Pin Oficial · Luminoia",
  badge_team_pina: "Pin Oficial · Pina Gaming",
  badge_team_gnus: "Pin Oficial · Gnus Gladiators",
  badge_team_semxocah: "Pin Oficial · Sem Xocah",
  badge_team_natus: "Pin Oficial · Natus Vintchere",
  ring_champion_steam: "Glória Steam · Campeão",
  medal_runnerup_steam: "Glória Steam · Finalista",
  pin_veteran_steam: "Verificação Steam",
};

export function EmblemCatalog({
  userEmblems = [],
  equippedBadgeId = "",
  onEquipBadge,
  onUnequipBadge,
  showHeader = true,
}: EmblemCatalogProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>("all");
  const [inspectingEmblem, setInspectingEmblem] =
    useState<EmblemDefinition | null>(null);

  const allEmblems = ORDERED_CANONICAL_EMBLEM_IDS.map(
    (id) => CANONICAL_EMBLEMS[id]
  ).filter(Boolean);

  const counts: Record<CatalogFilter, number> = {
    all: allEmblems.length,
    coin: allEmblems.filter((e) => e.category === "coin").length,
    trophy_pastola: allEmblems.filter((e) => e.category === "trophy_pastola").length,
    trophy_pickem: allEmblems.filter((e) => e.category === "trophy_pickem").length,
    team_pin: allEmblems.filter((e) => e.category === "team_pin").length,
    steam_legacy: allEmblems.filter((e) => e.category === "steam_legacy").length,
  };

  const filterButtons: { id: CatalogFilter; label: string }[] = [
    { id: "all", label: `Todos os Colecionáveis (${counts.all})` },
    { id: "coin", label: `🎖️ Moedas do Pick'em (${counts.coin})` },
    { id: "trophy_pastola", label: `🥟 Troféus do Pastola (${counts.trophy_pastola})` },
    { id: "trophy_pickem", label: `🏆 Troféus do Pick'em (${counts.trophy_pickem})` },
    { id: "team_pin", label: `🛡️ Pins dos 6 Times (${counts.team_pin})` },
    { id: "steam_legacy", label: `🔥 Legado Steam (${counts.steam_legacy})` },
  ];

  const displayedEmblems = allEmblems.filter((emblem) => {
    if (activeFilter === "all") return true;
    return emblem.category === activeFilter;
  });

  const isInspectingEquipped = inspectingEmblem
    ? equippedBadgeId === inspectingEmblem.id
    : false;

  return (
    <div className="flex w-full flex-col" id="flow-gallery">
      {showHeader && (
        <div className="flow-header mb-6">
          <span className="tag mb-2 inline-block rounded-full border border-[#0EA5E9]/30 bg-[#0EA5E9]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[1px] text-[#0EA5E9]">
            Catálogo Canônico de Assets 3D
          </span>
          <h2 className="mb-2 text-2xl font-bold text-white">
            Mostruário Completo — Insígnias, Moedas, Troféus e Pins dos 6 Times
          </h2>
          <p className="max-w-3xl text-sm text-[#94A3B8]">
            Explore o catálogo integral dos colecionáveis oficiais da Copa Junge
            7 e legado histórico. Clique em qualquer item para abrir a Inspeção
            3D com detalhes técnicos, lore de conquista e botão para equipar no
            perfil.
          </p>
        </div>
      )}

      {/* Barra de Filtros com Contadores Reativos */}
      <div className="badge-filter-bar mb-6 flex flex-wrap items-center gap-2">
        {filterButtons.map((btn) => (
          <button
            key={btn.id}
            type="button"
            className={`badge-filter-pill ${activeFilter === btn.id ? "active" : ""}`}
            onClick={() => setActiveFilter(btn.id)}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Grid dos 16 Colecionáveis 3D */}
      <div className="gallery-grid" id="full-gallery-grid">
        {displayedEmblems.map((emblem) => {
          const tier: EmblemTier = emblem.tier || "bronze";
          const tierConfig = TIER_CONFIG[tier] || TIER_CONFIG.bronze;
          const catTag =
            EMBLEM_CONTEXTUAL_TAGS[emblem.id] || emblem.category;
          const isEquipped = equippedBadgeId === emblem.id;

          return (
            <div
              key={emblem.id}
              className={`gallery-card tier-${tier}`}
              data-cat={emblem.category}
              onClick={() => setInspectingEmblem(emblem)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setInspectingEmblem(emblem);
                }
              }}
            >
              <div className="gallery-img-box">
                <Image
                  src={emblem.assetUrl}
                  alt={emblem.name}
                  width={104}
                  height={104}
                  className="gallery-img object-contain"
                  unoptimized
                />
              </div>

              <span className="gallery-cat-tag">{catTag}</span>
              <h4 className="gallery-title">{emblem.name}</h4>
              <p className="gallery-desc">{emblem.description}</p>

              <div className="gallery-footer-row">
                <span
                  className="badge-card-tier-pill"
                  style={{
                    background: tierConfig.bg,
                    color: tierConfig.text,
                    border: `1px solid ${tierConfig.border}`,
                  }}
                >
                  {tierConfig.label}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--color-hud-cyan, #0EA5E9)",
                    fontWeight: 700,
                  }}
                >
                  {isEquipped ? "✓ Equipado" : "Inspecionar 3D →"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal de Inspeção 3D */}
      <BadgeInspectionModal
        badge={inspectingEmblem}
        isOpen={Boolean(inspectingEmblem)}
        onClose={() => setInspectingEmblem(null)}
        isEquipped={isInspectingEquipped}
        onEquip={(id) => {
          onEquipBadge?.(id);
          setInspectingEmblem(null);
        }}
        onUnequip={(id) => {
          onUnequipBadge?.(id);
          setInspectingEmblem(null);
        }}
      />
    </div>
  );
}
