"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  EmblemCategory,
  EmblemDefinition,
  EmblemTier,
  TIER_CONFIG,
  UserEmblem,
} from "@/types/emblems";

export interface UserBadgeItemProps {
  badge: EmblemDefinition | UserEmblem;
  size?: "sm" | "md" | "lg" | "xl";
  showLabel?: boolean;
  isEquipped?: boolean;
  isLocked?: boolean;
  onClick?: (badge: EmblemDefinition | UserEmblem) => void;
  className?: string;
}

const SIZE_MAP = {
  sm: { container: "w-10 h-10", img: 32, font: "text-[10px]" },
  md: { container: "w-16 h-16", img: 52, font: "text-[12px]" },
  lg: { container: "w-24 h-24", img: 78, font: "text-[14px]" },
  xl: { container: "w-36 h-36", img: 120, font: "text-[16px]" },
};

export function UserBadgeItem({
  badge,
  size = "md",
  showLabel = false,
  isEquipped,
  isLocked = false,
  onClick,
  className = "",
}: UserBadgeItemProps) {
  const definition: EmblemDefinition =
    "definition" in badge && badge.definition
      ? badge.definition
      : (badge as EmblemDefinition);
  const tier: EmblemTier =
    "currentTier" in badge && badge.currentTier
      ? badge.currentTier
      : definition.tier || "bronze";
  const equipped =
    isEquipped ??
    ("isEquipped" in badge ? Boolean(badge.isEquipped) : false);

  const sizeConfig = SIZE_MAP[size];
  const tierConfig = TIER_CONFIG[tier] || TIER_CONFIG.bronze;

  return (
    <button
      type="button"
      onClick={() => onClick?.(badge)}
      className={`group relative flex flex-col items-center justify-center rounded-2xl p-1.5 transition-all duration-200 ease-out hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0EA5E9] ${
        equipped ? "ring-2 ring-[#FF5500]" : ""
      } ${isLocked ? "opacity-50 grayscale hover:grayscale-0" : ""} ${className}`}
      title={`${definition.name} · ${definition.description}`}
      aria-label={`Emblema: ${definition.name}`}
    >
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-xl border bg-gradient-to-b from-[#1F1F2E] to-[#0A0A0F] transition-shadow duration-200 ${sizeConfig.container}`}
        style={{
          borderColor: tierConfig.border,
          boxShadow: `0 0 16px ${tierConfig.glow}`,
        }}
      >
        <Image
          src={definition.assetUrl}
          alt={definition.name}
          width={sizeConfig.img}
          height={sizeConfig.img}
          className="object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-110"
          unoptimized
        />

        {equipped && (
          <span className="absolute top-1 right-1 flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF5500] opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-[#FF5500]" />
          </span>
        )}
      </div>

      {showLabel && (
        <span
          className={`mt-2 max-w-[110px] truncate text-center font-medium text-white ${sizeConfig.font}`}
        >
          {definition.name}
        </span>
      )}
    </button>
  );
}

export interface BadgeInspectionModalProps {
  badge: EmblemDefinition | UserEmblem | null;
  isOpen: boolean;
  onClose: () => void;
  isEquipped?: boolean;
  onEquip?: (badgeId: string) => void;
  onUnequip?: (badgeId: string) => void;
}

export function BadgeInspectionModal({
  badge,
  isOpen,
  onClose,
  isEquipped = false,
  onEquip,
  onUnequip,
}: BadgeInspectionModalProps) {
  if (!isOpen || !badge) return null;

  const definition: EmblemDefinition =
    "definition" in badge && badge.definition
      ? badge.definition
      : (badge as EmblemDefinition);
  const tier: EmblemTier =
    "currentTier" in badge && badge.currentTier
      ? badge.currentTier
      : definition.tier || "bronze";
  const tierConfig = TIER_CONFIG[tier] || TIER_CONFIG.bronze;

  const categoryLabel: Record<string, string> = {
    trophy_pastola: "Apostuca · Troféu",
    trophy_pickem: "Pick'em Geral · Troféu",
    trophy: "Troféu Oficial",
    coin: "Moeda de Evento",
    team_pin: "Legado de Equipe",
    steam_legacy: "Glória Steam",
  };

  return (
    <div
      className="inspect-modal-backdrop open"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-modal-title"
    >
      <div className="inspect-modal-dialog">
        <button
          type="button"
          className="inspect-modal-close"
          onClick={onClose}
          aria-label="Fechar"
        >
          ✕
        </button>

        <div className="inspect-img-studio">
          <Image
            src={definition.assetUrl}
            alt={definition.name}
            width={180}
            height={180}
            className="object-contain"
            unoptimized
          />
        </div>

        <div className="inspect-badge-meta">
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
          <span className="text-[11px] text-[#9CA3AF]">
            {categoryLabel[definition.category] || definition.category}
            {definition.season ? ` · ${definition.season}` : ""}
          </span>
        </div>

        <h3 className="inspect-badge-title" id="inspect-modal-title">
          {definition.name}
        </h3>

        <div className="inspect-lore-box">
          <div>{definition.description}</div>
          {definition.criteria && (
            <div className="inspect-criteria-row">
              <strong className="text-[#0EA5E9]">Critério de Conquista:</strong>
              <span>{definition.criteria}</span>
            </div>
          )}
        </div>

        <div className="inspect-actions">
          <button
            type="button"
            className="btn btn-secondary inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-[#3D3D4D] px-4 text-[14px] font-semibold text-white hover:bg-[#262636]"
            onClick={onClose}
          >
            Fechar
          </button>
          <button
            type="button"
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold transition-all ${
              isEquipped
                ? "border border-[#3D3D4D] bg-[#1F1F2E] text-[#9CA3AF] cursor-default"
                : "btn-orange bg-[#D44400] text-white hover:bg-[#BF3F00] shadow-[0_0_16px_rgba(212,68,0,0.35)]"
            }`}
            onClick={() => {
              if (isEquipped) {
                onUnequip?.(definition.id);
              } else {
                onEquip?.(definition.id);
              }
            }}
          >
            {isEquipped ? (
              <>✓ Já Equipado no Perfil</>
            ) : (
              <>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Equipar no Perfil
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface BadgeShowcaseProps {
  userEmblems: UserEmblem[];
  equippedBadgeId: string;
  onEquipBadge: (badgeId: string) => void;
  onUnequipBadge?: (badgeId: string) => void;
  userNickname?: string;
}

export function BadgeShowcase({
  userEmblems,
  equippedBadgeId,
  onEquipBadge,
  onUnequipBadge,
  userNickname = "Pauletovski",
}: BadgeShowcaseProps) {
  const [filter, setFilter] = useState<string>("all");
  const [inspectingBadge, setInspectingBadge] = useState<UserEmblem | null>(
    null
  );

  const filterTabs = [
    { id: "all", label: "Todos", count: userEmblems.filter((e) => e.isUnlocked).length },
    {
      id: "coin",
      label: "Moedas",
      count: userEmblems.filter((e) => e.definition?.category === "coin" && e.isUnlocked).length,
    },
    {
      id: "trophy_pastola",
      label: "Troféus Pastola",
      count: userEmblems.filter(
        (e) => e.definition?.category === "trophy_pastola" && e.isUnlocked
      ).length,
    },
    {
      id: "trophy_pickem",
      label: "Troféus Pick'em",
      count: userEmblems.filter(
        (e) => e.definition?.category === "trophy_pickem" && e.isUnlocked
      ).length,
    },
    {
      id: "team_pin",
      label: "Equipes",
      count: userEmblems.filter(
        (e) => e.definition?.category === "team_pin" && e.isUnlocked
      ).length,
    },
    {
      id: "steam_legacy",
      label: "Legado Steam",
      count: userEmblems.filter(
        (e) => e.definition?.category === "steam_legacy" && e.isUnlocked
      ).length,
    },
  ];

  const filteredEmblems = userEmblems.filter((emblem) => {
    if (filter === "all") return true;
    const cat = emblem.definition?.category;
    if (filter === "trophy") {
      return cat === "trophy" || cat === "trophy_pastola" || cat === "trophy_pickem";
    }
    return cat === filter;
  });

  const equippedEmblem = userEmblems.find(
    (e) => (e.emblemId === equippedBadgeId || (e.definition && e.definition.id === equippedBadgeId)) && e.isUnlocked
  );
  const equippedAsset = equippedEmblem?.definition?.assetUrl || null;

  return (
    <div className="flex w-full flex-col gap-6" id="pane-showcase">
      {/* Barra de Filtros */}
      <div className="badge-filter-bar flex flex-wrap items-center gap-2">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`badge-filter-pill ${filter === tab.id ? "active" : ""}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label} {tab.count > 0 ? `(${tab.count})` : ""}
          </button>
        ))}
      </div>

      {/* Grid de Colecionáveis */}
      <div
        className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4"
        id="profile-badges-grid"
      >
        {filteredEmblems.map((emblem) => {
          const def = emblem.definition;
          if (!def) return null;
          const isEquipped =
            def.id === equippedBadgeId || emblem.emblemId === equippedBadgeId;
          const isUnlocked = emblem.isUnlocked !== false;
          const tier = emblem.currentTier || def.tier || "bronze";
          const tierConfig = TIER_CONFIG[tier] || TIER_CONFIG.bronze;

          if (!isUnlocked) {
            return (
              <div
                key={emblem.id || def.id}
                className="badge-card-item badge-card-locked"
                data-category={def.category}
                onClick={() => setInspectingBadge(emblem)}
                title={`${def.name} (Bloqueado) - Clique para ver requisitos`}
              >
                <div className="mb-2 text-3xl">🔒</div>
                <span className="badge-card-name">{def.name}</span>
                <span
                  className="badge-card-tier-pill"
                  style={{
                    background: "rgba(16, 185, 129, 0.1)",
                    color: "#6EE7B7",
                    border: "1px solid rgba(16, 185, 129, 0.2)",
                  }}
                >
                  Bloqueado
                </span>
              </div>
            );
          }

          return (
            <div
              key={emblem.id || def.id}
              className={`badge-card-item ${isEquipped ? "is-equipped" : ""}`}
              data-category={def.category}
              data-id={def.id}
              onClick={() => setInspectingBadge(emblem)}
            >
              {isEquipped && <span className="badge-equipped-tag">EQUIPADO</span>}
              <Image
                src={def.assetUrl}
                alt={def.name}
                width={78}
                height={78}
                className="badge-card-img object-contain"
                unoptimized
              />
              <span className="badge-card-name">{def.name}</span>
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
            </div>
          );
        })}
      </div>

      {/* Preview de Prestígio: Como outros veem você */}
      <div className="mt-4 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-4 sm:p-5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#0EA5E9]">
          Prestígio em Produção
        </span>
        <h4 className="mt-1 mb-3 text-[15px] font-semibold text-white">
          Como outros jogadores visualizam seu emblema equipado
        </h4>

        <div className="flex flex-wrap items-center gap-4">
          {/* No Header Global (Chip de Conta) */}
          <div className="flex items-center gap-2 rounded-full border border-[#3D3D4D] bg-[#13131A] px-3 py-1.5">
            <div className="flex size-7 items-center justify-center rounded-full border-2 border-[#FF5500] bg-[#2D2D3D] text-[12px] font-bold text-white">
              {userNickname.charAt(0).toUpperCase()}
            </div>
            <span className="text-[13px] font-bold text-white">{userNickname}</span>
            {equippedAsset ? (
              <Image
                src={equippedAsset}
                alt="Emblema Equipado"
                width={22}
                height={22}
                className="object-contain"
                unoptimized
              />
            ) : (
              <span className="text-[11px] text-[#6B7280]">sem emblema</span>
            )}
            <span className="ml-1 text-[10px] text-[#9CA3AF]">(Header Global)</span>
          </div>

          {/* Na Linha do Ranking Oficial */}
          <div className="flex items-center gap-2.5 rounded-lg border border-[#2D2D3D] bg-[#13131A] px-3.5 py-2">
            <span className="font-display text-[18px] text-[#FF5500]">#1</span>
            <strong className="text-[13px] text-white">{userNickname}</strong>
            {equippedAsset ? (
              <Image
                src={equippedAsset}
                alt="Emblema Equipado"
                width={20}
                height={20}
                className="object-contain"
                unoptimized
              />
            ) : (
              <span className="text-[11px] text-[#6B7280]">·</span>
            )}
            <span className="text-[12px] text-[#9CA3AF]">
              Refluxo · Rating 1.34
            </span>
            <span className="ml-1.5 text-[10px] text-[#9CA3AF]">
              (Linha do Ranking)
            </span>
          </div>
        </div>
      </div>

      {/* Modal de Inspeção */}
      <BadgeInspectionModal
        badge={inspectingBadge}
        isOpen={Boolean(inspectingBadge)}
        onClose={() => setInspectingBadge(null)}
        isEquipped={
          inspectingBadge?.definition?.id === equippedBadgeId ||
          inspectingBadge?.emblemId === equippedBadgeId
        }
        onEquip={(id) => {
          onEquipBadge(id);
          setInspectingBadge(null);
        }}
        onUnequip={(id) => {
          onUnequipBadge?.(id);
          setInspectingBadge(null);
        }}
      />
    </div>
  );
}
