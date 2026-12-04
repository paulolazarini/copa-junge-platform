"use client";

import { useId, useState } from "react";

export interface RoundEvolution {
  round: number;
  label: string;
  maps: number;
  roundRating: number | null;
  cumulativeRating: number | null;
  roundKd: number | null;
  cumulativeKd: number | null;
  roundAdr: number | null;
  cumulativeAdr: number | null;
  kills: number;
  deaths: number;
}

type MetricKey = "rating" | "kd" | "adr";

interface Props {
  playerName: string;
  evolution: RoundEvolution[];
}

export function RatingLeoChart({ playerName, evolution }: Props) {
  const [metric, setMetric] = useState<MetricKey>("rating");
  const chartId = useId();

  if (!evolution || evolution.length === 0) {
    return (
      <div className="leo-chart-card">
        <p className="leo-empty">Histórico por rodada não disponível para este jogador.</p>
      </div>
    );
  }

  const metricConfig: Record<MetricKey, { label: string; digits: number; refValue: number; refLabel: string }> = {
    rating: { label: "Rating Léo", digits: 2, refValue: 1.0, refLabel: "1.00 (Médio)" },
    kd: { label: "K/D Ratio", digits: 2, refValue: 1.0, refLabel: "1.00 (Neutro)" },
    adr: { label: "ADR (Dano/Round)", digits: 1, refValue: 75.0, refLabel: "75.0 (Médio)" },
  };

  const currentConfig = metricConfig[metric];

  const getValues = (item: RoundEvolution) => {
    if (metric === "rating") {
      return { round: item.roundRating, cum: item.cumulativeRating };
    }
    if (metric === "kd") {
      return { round: item.roundKd, cum: item.cumulativeKd };
    }
    return { round: item.roundAdr, cum: item.cumulativeAdr };
  };

  const validPoints = evolution.map((item, index) => {
    const { round, cum } = getValues(item);
    return {
      index,
      label: item.label,
      roundNumber: item.round,
      maps: item.maps,
      roundValue: round,
      cumValue: cum,
      kills: item.kills,
      deaths: item.deaths,
    };
  });

  const allNumbers = validPoints
    .flatMap((p) => [p.roundValue, p.cumValue])
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

  allNumbers.push(currentConfig.refValue);

  const rawMin = Math.min(...allNumbers);
  const rawMax = Math.max(...allNumbers);
  const pad = (rawMax - rawMin) * 0.2 || 0.2;
  const minY = Math.max(0, Math.floor((rawMin - pad) * 10) / 10);
  const maxY = Math.ceil((rawMax + pad) * 10) / 10;

  // Dimensões do SVG
  const width = 640;
  const height = 250;
  const paddingLeft = 50;
  const paddingRight = 40;
  const paddingTop = 32;
  const paddingBottom = 42;

  const innerWidth = width - paddingLeft - paddingRight;
  const innerHeight = height - paddingTop - paddingBottom;

  const getX = (idx: number) => {
    if (validPoints.length <= 1) return paddingLeft + innerWidth / 2;
    return paddingLeft + (idx / (validPoints.length - 1)) * innerWidth;
  };

  const getY = (val: number | null) => {
    if (val == null || !Number.isFinite(val)) return innerHeight + paddingTop;
    const clamped = Math.max(minY, Math.min(maxY, val));
    const ratio = (clamped - minY) / (maxY - minY || 1);
    return paddingTop + (1 - ratio) * innerHeight;
  };

  const refY = getY(currentConfig.refValue);

  // Linhas de dados
  const roundLinePoints = validPoints
    .filter((p) => p.roundValue != null)
    .map((p) => `${getX(p.index)},${getY(p.roundValue)}`)
    .join(" ");

  const cumLinePoints = validPoints
    .filter((p) => p.cumValue != null)
    .map((p) => `${getX(p.index)},${getY(p.cumValue)}`)
    .join(" ");

  const formatVal = (v: number | null) => {
    if (v == null || !Number.isFinite(v)) return "N/D";
    return v.toLocaleString("pt-BR", {
      minimumFractionDigits: currentConfig.digits,
      maximumFractionDigits: currentConfig.digits,
    });
  };

  return (
    <div className="leo-chart-card" style={{ padding: "26px 28px" }}>
      <div className="leo-chart-header">
        <div>
          <h3 className="leo-chart-title">Evolução por Rodada</h3>
          <p className="leo-chart-desc">
            Trajetória de <strong>{playerName}</strong> nas 5 rodadas da fase de grupos.
          </p>
        </div>
        <div className="leo-chart-toggles" role="group" aria-label="Métrica do gráfico">
          <button
            type="button"
            className={`leo-chart-btn ${metric === "rating" ? "active" : ""}`}
            onClick={() => setMetric("rating")}
          >
            Rating
          </button>
          <button
            type="button"
            className={`leo-chart-btn ${metric === "kd" ? "active" : ""}`}
            onClick={() => setMetric("kd")}
          >
            K / D
          </button>
          <button
            type="button"
            className={`leo-chart-btn ${metric === "adr" ? "active" : ""}`}
            onClick={() => setMetric("adr")}
          >
            ADR
          </button>
        </div>
      </div>

      <div className="leo-chart-legend">
        <span className="leo-legend-item">
          <span className="leo-legend-dot round" />
          <span>Na Rodada (isolado)</span>
        </span>
        <span className="leo-legend-item">
          <span className="leo-legend-dot cum" />
          <span>Geral Acumulado (média até a rodada)</span>
        </span>
        <span className="leo-legend-item ref">
          <span className="leo-legend-dash" />
          <span>Média Neutra ({currentConfig.refLabel})</span>
        </span>
      </div>

      <div className="leo-chart-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="leo-svg-chart"
          role="img"
          aria-labelledby={`${chartId}-title`}
        >
          <title id={`${chartId}-title`}>
            Gráfico de {currentConfig.label} por rodada para {playerName}
          </title>

          {/* Linhas de Grade Horizontal */}
          {[0, 0.5, 1].map((step) => {
            const val = minY + step * (maxY - minY);
            const yPos = getY(val);
            return (
              <g key={step}>
                <line
                  x1={paddingLeft}
                  y1={yPos}
                  x2={width - paddingRight}
                  y2={yPos}
                  stroke="rgba(255, 255, 255, 0.08)"
                  strokeDasharray="2 3"
                />
                <text
                  x={paddingLeft - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  fill="rgba(255, 255, 255, 0.4)"
                  fontSize="11"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {val.toFixed(currentConfig.digits === 1 ? 0 : 1)}
                </text>
              </g>
            );
          })}

          {/* Linha de Referência Benchmark */}
          <line
            x1={paddingLeft}
            y1={refY}
            x2={width - paddingRight}
            y2={refY}
            stroke="rgba(255, 255, 255, 0.25)"
            strokeDasharray="4 4"
            strokeWidth="1.2"
          />

          {/* Linha 2: Média Acumulada (Ciano HUD) */}
          {cumLinePoints && (
            <polyline
              points={cumLinePoints}
              fill="none"
              stroke="#0EA5E9"
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />
          )}

          {/* Linha 1: Na Rodada (Laranja Copa Junge) */}
          {roundLinePoints && (
            <polyline
              points={roundLinePoints}
              fill="none"
              stroke="#FF5500"
              strokeWidth="2.8"
            />
          )}

          {/* Nós e Valores */}
          {validPoints.map((p) => {
            const x = getX(p.index);
            const yRound = getY(p.roundValue);
            const yCum = getY(p.cumValue);

            return (
              <g key={p.roundNumber}>
                {/* Eixo X - Nome da Rodada */}
                <text
                  x={x}
                  y={height - 12}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="var(--font-display, sans-serif)"
                  letterSpacing="0.05em"
                >
                  {p.label}
                </text>

                {/* Ponto Cumulativo (Quadrado ciano) */}
                {p.cumValue != null && (
                  <g>
                    <rect
                      x={x - 4}
                      y={yCum - 4}
                      width="8"
                      height="8"
                      fill="#0EA5E9"
                      stroke="#0F172A"
                      strokeWidth="1.5"
                    />
                  </g>
                )}

                {/* Ponto Na Rodada (Círculo laranja com badge) */}
                {p.roundValue != null && (
                  <g>
                    <circle
                      cx={x}
                      cy={yRound}
                      r="5"
                      fill="#FF5500"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x={x}
                      y={yRound - 10}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono, monospace)"
                      className="leo-chart-val-text"
                    >
                      {formatVal(p.roundValue)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Tabela de Rodadas Resumida */}
      <div
        className="leo-table-wrap leo-chart-table-wrap"
        style={{
          marginTop: "24px",
          marginBottom: "8px",
          borderRadius: "12px",
          border: "1px solid var(--border-default, #2D2D3D)",
          background: "var(--bg-surface, #13131A)",
          overflowX: "auto",
        }}
      >
        <table
          className="leo-chart-table"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontVariantNumeric: "tabular-nums",
            tableLayout: "fixed",
          }}
        >
          <caption className="sr-only">Resumo de desempenho por rodada de {playerName}</caption>
          <thead>
            <tr style={{ background: "rgba(0, 0, 0, 0.35)", borderBottom: "1px solid var(--border-default, #2D2D3D)" }}>
              <th
                scope="col"
                style={{
                  width: "16%",
                  padding: "14px 20px",
                  textAlign: "left",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                Rodada
              </th>
              <th
                scope="col"
                style={{
                  width: "14%",
                  padding: "14px 20px",
                  textAlign: "center",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                Mapas
              </th>
              <th
                scope="col"
                style={{
                  width: "20%",
                  padding: "14px 20px",
                  textAlign: "right",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                Rating na Rodada
              </th>
              <th
                scope="col"
                style={{
                  width: "18%",
                  padding: "14px 20px",
                  textAlign: "right",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                Rating Geral
              </th>
              <th
                scope="col"
                style={{
                  width: "16%",
                  padding: "14px 20px",
                  textAlign: "right",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                K / D
              </th>
              <th
                scope="col"
                style={{
                  width: "16%",
                  padding: "14px 20px",
                  textAlign: "right",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary, #94A3B8)",
                  fontFamily: "var(--font-mono, monospace)",
                  whiteSpace: "nowrap",
                }}
              >
                ADR
              </th>
            </tr>
          </thead>
          <tbody>
            {evolution.map((item, idx) => {
              const isLast = idx === evolution.length - 1;
              return (
                <tr
                  key={item.round}
                  style={{
                    borderBottom: isLast ? "none" : "1px solid rgba(255, 255, 255, 0.06)",
                    transition: "background-color 0.15s ease",
                  }}
                >
                  <td
                    className="leo-name"
                    style={{
                      padding: "14px 20px",
                      textAlign: "left",
                      fontSize: "13px",
                      fontWeight: 600,
                      color: "var(--text-primary, #FFFFFF)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </td>
                  <td
                    style={{
                      padding: "14px 20px",
                      textAlign: "center",
                      fontSize: "13px",
                      color: "var(--text-secondary, #94A3B8)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.maps}
                  </td>
                  <td
                    style={{
                      padding: "14px 20px",
                      textAlign: "right",
                      fontSize: "13px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span
                      className={
                        item.roundRating && item.roundRating >= 1.15
                          ? "leo-stat-val high-rating"
                          : "leo-stat-val"
                      }
                      style={{
                        fontSize: "14px",
                        fontWeight: 700,
                        color:
                          item.roundRating && item.roundRating >= 1.15
                            ? "#34D399"
                            : "#FFFFFF",
                        fontFamily: "var(--font-mono, monospace)",
                      }}
                    >
                      {formatVal(item.roundRating)}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "14px 20px",
                      textAlign: "right",
                      fontSize: "13px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span
                      style={{
                        color: "#0EA5E9",
                        fontFamily: "var(--font-mono, monospace)",
                        fontSize: "14px",
                        fontWeight: 700,
                      }}
                    >
                      {formatVal(item.cumulativeRating)}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: "14px 20px",
                      textAlign: "right",
                      fontSize: "13px",
                      color: "var(--text-primary, #FFFFFF)",
                      fontFamily: "var(--font-mono, monospace)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.kills} <span style={{ color: "var(--text-muted, #64748B)", marginInline: "2px" }}>/</span> {item.deaths}
                  </td>
                  <td
                    style={{
                      padding: "14px 20px",
                      textAlign: "right",
                      fontSize: "13px",
                      color: "var(--text-primary, #FFFFFF)",
                      fontFamily: "var(--font-mono, monospace)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.roundAdr ? item.roundAdr.toFixed(1) : "N/D"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
