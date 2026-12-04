"use client";

import React from "react";
import { formatIsoTimestamp, parseCoverageString } from "@/lib/stats/coverage.mjs";

export { formatIsoTimestamp, parseCoverageString };

export interface HudCoverageCardProps {
  coverage?: string | null;
  data?: any;
  demo?: {
    ds?: { maps: any[]; updatedAt?: string };
    loading?: boolean;
    unavailable?: boolean;
  };
  engine?: {
    ds?: { maps: any[] };
    loading?: boolean;
    unavailable?: boolean;
  };
  className?: string;
}

export function HudCoverageCard({ coverage, data, demo, engine, className = "" }: HudCoverageCardProps) {
  if (!coverage) return null;

  const parsed = parseCoverageString(coverage);
  if (!parsed) return null;

  // Se houver dados vivos do client carregados, enriquecemos os campos
  const totalMapsCount = data ? data.matches?.reduce((sum: number, m: any) => sum + (m.maps?.length || 0), 0) : null;
  const matchesCount = data ? `${data.matches?.length || 14}` : parsed.matches;
  const matchesUnit = data ? "MD2" : parsed.matchesUnit;
  const mapsCount = totalMapsCount != null ? `${totalMapsCount}` : parsed.totalMaps;
  const participantsCount = data ? `${data.roster?.length || 30}/${data.roster?.length || 30}` : parsed.participants;

  const demosVal = demo?.loading
    ? "Carregando…"
    : demo?.unavailable
    ? "Indisponível"
    : demo?.ds?.maps
    ? `${demo.ds.maps.length}/${totalMapsCount || 28}`
    : parsed.demos;

  const demosDate = demo?.ds?.updatedAt ? formatIsoTimestamp(demo.ds.updatedAt) : parsed.demosUpdatedAt;

  const engineVal = engine?.loading
    ? "Carregando…"
    : engine?.unavailable
    ? "Indisponível"
    : engine?.ds?.maps
    ? `${engine.ds.maps.length}/${demo?.ds?.maps?.length || 10}`
    : parsed.engine;

  const syncDate = data?.updatedAt ? formatIsoTimestamp(data.updatedAt) : parsed.updatedAt;

  return (
    <aside className={`stats-coverage-container ${className}`.trim()} aria-label="Cobertura das estatísticas">
      {/* Fallback acessível para leitores de tela e testes automatizados */}
      <p id="stats-coverage" role="status" className="sr-only">
        {coverage}
      </p>

      {/* Card visual HUD Telemetry */}
      <div className={`stats-coverage-hud ${parsed.isPartial ? "is-partial" : "is-complete"}`} aria-hidden="true">
        <div className="hud-coverage-top">
          <div className="hud-coverage-badge-group">
            <span className={`hud-coverage-badge hud-badge-${parsed.statusVariant}`}>
              <span className="hud-badge-dot" />
              <span>{parsed.statusLabel}</span>
            </span>
            <span className="hud-coverage-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              Cobertura da Apuração
            </span>
          </div>

          {syncDate && (
            <div className="hud-coverage-sync">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Sincronizado: <strong className="text-white font-mono">{syncDate}</strong></span>
            </div>
          )}
        </div>

        {/* Grid de 5 Métricas / Chips HUD */}
        <div className="hud-coverage-metrics-grid">
          {/* Chip 1: Confrontos MD2 */}
          <div className="hud-metric-card">
            <div className="hud-metric-header">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                <path d="M4 22h16" />
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
              </svg>
              <span>Confrontos</span>
            </div>
            <div className="hud-metric-body">
              <span className="hud-metric-number font-display tabular-nums">{matchesCount}</span>
              <span className="hud-metric-unit">{matchesUnit}</span>
            </div>
            <div className="hud-metric-footer">7ª Edição CJ7</div>
          </div>

          {/* Chip 2: Mapas Totais */}
          <div className="hud-metric-card">
            <div className="hud-metric-header">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                <line x1="9" x2="9" y1="3" y2="18" />
                <line x1="15" x2="15" y1="6" y2="21" />
              </svg>
              <span>Mapas Totais</span>
            </div>
            <div className="hud-metric-body">
              <span className="hud-metric-number font-display tabular-nums">{mapsCount}</span>
              <span className="hud-metric-unit">mapas</span>
            </div>
            <div className="hud-metric-footer">Fase Regular &amp; Playoffs</div>
          </div>

          {/* Chip 3: Atletas Participantes */}
          <div className="hud-metric-card">
            <div className="hud-metric-header">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              <span>Participantes</span>
            </div>
            <div className="hud-metric-body">
              <span className="hud-metric-number font-display tabular-nums">{participantsCount}</span>
              <span className="hud-metric-unit">atletas</span>
            </div>
            <div className="hud-metric-footer">Roster oficial escalado</div>
          </div>

          {/* Chip 4: Demos HLTV Validadas */}
          <div className="hud-metric-card highlight-cyan">
            <div className="hud-metric-header">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                <rect x="2" y="6" width="14" height="12" rx="2" />
              </svg>
              <span>Demos Validadas</span>
            </div>
            <div className="hud-metric-body">
              <span className="hud-metric-number font-display tabular-nums text-[var(--color-hud-cyan)]">{demosVal}</span>
            </div>
            <div className="hud-metric-footer">
              {demosDate ? `Sync: ${demosDate}` : "Aguardando sincronização"}
            </div>
          </div>

          {/* Chip 5: Telemetria da Engine (Flashes & Ticks) */}
          <div className="hud-metric-card">
            <div className="hud-metric-header">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>Contador CS2</span>
            </div>
            <div className="hud-metric-body">
              <span className="hud-metric-number font-display tabular-nums">{engineVal}</span>
            </div>
            <div className="hud-metric-footer">Flashes &amp; Ticks apurados</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
