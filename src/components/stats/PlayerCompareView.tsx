"use client";

import { useMemo, useState } from "react";
import compareData from "../../../public/data/cj7-player-compare.json";
import { playerPhoto } from "@/lib/player-photo";
import "@/styles/cj7-player-compare.css";

export interface PlayerStats {
  id: string;
  name: string;
  team: string;
  pot: string;
  maps: number;
  rounds: number;
  rating: number;
  adr: number;
  kd: number;
  kast: number;
  hs: number;
  fk: number;
  fd: number;
  ud: number;
  flashAssists: number;
  clutchWins: number;
  clutchAttempts: number;
  clutchRate: number;
  swing: number;
  killSwing: number;
  damageSwing: number;
  supportSwing: number;
  objectiveSwing: number;
}

export interface H2HMatchup {
  a: number;
  b: number;
  kdA: number;
  kdB: number;
  maps: Array<{ map: string; scoreA: number; scoreB: number }>;
}

export interface Preset {
  id: string;
  title: string;
  p1: string;
  p2: string;
  desc: string;
}

const PLAYERS: Record<string, PlayerStats> = compareData.players as Record<string, PlayerStats>;
const H2H: Record<string, H2HMatchup> = compareData.h2h as Record<string, H2HMatchup>;
const PRESETS: Preset[] = compareData.presets as Preset[];

const ALL_TEAMS = Array.from(
  new Set(Object.values(PLAYERS).map((p) => p.team).filter(Boolean))
).sort();

function fmtSign(v: number): string {
  if (v > 0) return `+${v.toFixed(2)}`;
  return v.toFixed(2);
}

export function PlayerCompareView({
  initialP1,
  initialP2,
}: {
  initialP1?: string | null;
  initialP2?: string | null;
}) {
  const [mode, setMode] = useState<"1v1" | "multi">("1v1");

  // Initial player selection fallback
  const validP1 = initialP1 && PLAYERS[initialP1] ? initialP1 : "Pauletovski";
  const validP2 = initialP2 && PLAYERS[initialP2] ? initialP2 : "rhandreco";

  const [p1Name, setP1Name] = useState<string>(validP1);
  const [p2Name, setP2Name] = useState<string>(validP2);
  const [teamFilterA, setTeamFilterA] = useState<string>("all");
  const [teamFilterB, setTeamFilterB] = useState<string>("all");

  // Multi-athlete mode list (2 to 5 athletes)
  const [multiList, setMultiList] = useState<string[]>([
    "Pauletovski",
    "rhandreco",
    "LEON1D4S",
  ]);

  const p1 = PLAYERS[p1Name] || PLAYERS["Pauletovski"];
  const p2 = PLAYERS[p2Name] || PLAYERS["rhandreco"];

  // Direct H2H resolution
  const h2hData = useMemo(() => {
    if (!p1 || !p2 || p1.name === p2.name) return null;
    const directKey = `${p1.name}|${p2.name}`;
    if (H2H[directKey]) return H2H[directKey];

    const reverseKey = `${p2.name}|${p1.name}`;
    if (H2H[reverseKey]) {
      const rev = H2H[reverseKey];
      return {
        a: rev.b,
        b: rev.a,
        kdA: rev.kdB,
        kdB: rev.kdA,
        maps: rev.maps.map((m) => ({
          map: m.map,
          scoreA: m.scoreB,
          scoreB: m.scoreA,
        })),
      };
    }
    return null;
  }, [p1, p2]);

  const swapPlayers = () => {
    const temp = p1Name;
    setP1Name(p2Name);
    setP2Name(temp);
  };

  const applyPreset = (preset: Preset) => {
    if (PLAYERS[preset.p1]) setP1Name(preset.p1);
    if (PLAYERS[preset.p2]) setP2Name(preset.p2);
  };

  const addMultiPlayer = (name: string) => {
    if (!name || multiList.includes(name) || multiList.length >= 5) return;
    setMultiList([...multiList, name]);
  };

  const removeMultiPlayer = (name: string) => {
    if (multiList.length <= 2) return;
    setMultiList(multiList.filter((n) => n !== name));
  };

  // Filtered dropdown options
  const playersA = useMemo(() => {
    return Object.values(PLAYERS).filter(
      (p) => teamFilterA === "all" || p.team === teamFilterA
    );
  }, [teamFilterA]);

  const playersB = useMemo(() => {
    return Object.values(PLAYERS).filter(
      (p) => teamFilterB === "all" || p.team === teamFilterB
    );
  }, [teamFilterB]);

  // SWING divergence scales (max absolute value per metric)
  const swingMetrics = useMemo(() => {
    if (!p1 || !p2) return [];
    return [
      { label: "Swing Geral", a: p1.swing, b: p2.swing, max: 20 },
      { label: "Kill Swing", a: p1.killSwing, b: p2.killSwing, max: 25 },
      { label: "Damage Swing", a: p1.damageSwing, b: p2.damageSwing, max: 20 },
      { label: "Support Swing", a: p1.supportSwing, b: p2.supportSwing, max: 5 },
      { label: "Objective Swing", a: p1.objectiveSwing, b: p2.objectiveSwing, max: 5 },
    ];
  }, [p1, p2]);

  // Traditional mirrored metrics
  const tradMetrics = useMemo(() => {
    if (!p1 || !p2) return [];
    return [
      { label: "Rating Léo", a: p1.rating, b: p2.rating, fmt: (v: number) => v.toFixed(2), max: 2.0 },
      { label: "ADR (Dano/Round)", a: p1.adr, b: p2.adr, fmt: (v: number) => v.toFixed(1), max: 120 },
      { label: "K/D Ratio", a: p1.kd, b: p2.kd, fmt: (v: number) => v.toFixed(2), max: 2.0 },
      { label: "KAST%", a: p1.kast, b: p2.kast, fmt: (v: number) => `${v.toFixed(1)}%`, max: 100 },
      { label: "HS% (Precisão)", a: p1.hs, b: p2.hs, fmt: (v: number) => `${v.toFixed(1)}%`, max: 100 },
      { label: "Duelos de Abertura (FK)", a: p1.fk, b: p2.fk, fmt: (v: number) => String(v), max: 30 },
      { label: "Dano de Utilitárias", a: p1.ud, b: p2.ud, fmt: (v: number) => `${v} dmg`, max: 2400 },
    ];
  }, [p1, p2]);

  return (
    <div className="player-compare-root py-4">
      {/* View Switcher Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="page-title font-display tracking-wide text-white">
            Comparador de Atletas · CJ7
          </h2>
          <p className="page-sub text-[#A1A1B5] text-[14px]">
            Confronto direto (H2H), impacto em rounds (SWING do Rating Léo) e telemetria de clutches nos 10 mapas da CJ7.
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Modo de comparação">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "1v1"}
            className={`seg-btn ${mode === "1v1" ? "active" : ""}`}
            onClick={() => setMode("1v1")}
          >
            Duelo 1v1
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "multi"}
            className={`seg-btn ${mode === "multi" ? "active" : ""}`}
            onClick={() => setMode("multi")}
          >
            Tabela Multi (2–5 atletas)
          </button>
        </div>
      </div>

      {mode === "1v1" ? (
        <section aria-label="Comparação 1v1">
          {/* Selector Bar */}
          <div className="selector-bar">
            {/* Slot A */}
            <div>
              <div className="field-label">
                <span className="dot-a" aria-hidden="true" />
                <span>Atleta 1 (Lado A)</span>
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Filtrar time do atleta 1"
                  className="select !w-[140px] text-[13px]"
                  value={teamFilterA}
                  onChange={(e) => setTeamFilterA(e.target.value)}
                >
                  <option value="all">Todos os times</option>
                  {ALL_TEAMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  id="select-compare-a"
                  aria-label="Selecionar atleta 1"
                  className="select flex-1 font-semibold"
                  value={p1Name}
                  onChange={(e) => setP1Name(e.target.value)}
                >
                  {playersA.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} — {p.team} ({p.pot})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Invert Button */}
            <div className="flex justify-center pb-1">
              <button
                type="button"
                className="icon-btn"
                title="Inverter atletas"
                aria-label="Inverter lados dos atletas"
                onClick={swapPlayers}
              >
                <span className="text-[16px]">⇄</span>
                <span className="hidden sm:inline text-[12px]">Inverter</span>
              </button>
            </div>

            {/* Slot B */}
            <div>
              <div className="field-label justify-end">
                <span>Atleta 2 (Lado B)</span>
                <span className="dot-b" aria-hidden="true" />
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Filtrar time do atleta 2"
                  className="select !w-[140px] text-[13px]"
                  value={teamFilterB}
                  onChange={(e) => setTeamFilterB(e.target.value)}
                >
                  <option value="all">Todos os times</option>
                  {ALL_TEAMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  id="select-compare-b"
                  aria-label="Selecionar atleta 2"
                  className="select flex-1 font-semibold"
                  value={p2Name}
                  onChange={(e) => setP2Name(e.target.value)}
                >
                  {playersB.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} — {p.team} ({p.pot})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Presets Quick Row */}
          <div className="presets-row mb-6 flex flex-wrap items-center gap-2">
            <span className="presets-label mr-2">Duelos em Destaque:</span>
            {PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className="preset-btn"
                title={pr.desc}
                onClick={() => applyPreset(pr)}
              >
                {pr.title}
              </button>
            ))}
          </div>

          {/* Block 1: Hero H2H Matchup */}
          <div className="card mb-6">
            <div className="card-header">
              <div>
                <h3 className="card-title font-display">1. Confronto Direto — Head-to-Head (H2H)</h3>
                <div className="card-sub">
                  Duelos mano a mano oficiais quando se enfrentaram nos servidores da CJ7
                </div>
              </div>
            </div>

            <div className="h2h-hero">
              {/* Left: Player A */}
              <div className="player-side">
                <div className="flex items-center gap-3">
                  <img
                    src={playerPhoto(p1)}
                    alt=""
                    width={48}
                    height={48}
                    className="w-12 h-12 rounded-full object-cover border border-[#FF5500]/40"
                  />
                  <div>
                    <span className="player-tag">{p1.team} · {p1.pot}</span>
                    <h4 className="player-name a display">{p1.name}</h4>
                  </div>
                </div>
                <div className="player-rating mt-2">
                  Rating Léo CJ7: <strong>{p1.rating.toFixed(2)}</strong>
                </div>
              </div>

              {/* Center: H2H Score */}
              <div className="h2h-center">
                <span className="h2h-label font-bold tracking-wider">DUELO DIRETO</span>
                {h2hData ? (
                  <>
                    <div className="h2h-score display">
                      <span style={{ color: "var(--faceit-orange)" }}>{h2hData.a}</span>
                      <span className="h2h-dash">—</span>
                      <span style={{ color: "var(--hud-cyan)" }}>{h2hData.b}</span>
                    </div>

                    <div className="h2h-bar">
                      <div
                        className="h2h-bar-a"
                        style={{
                          width: `${(h2hData.a / Math.max(1, h2hData.a + h2hData.b)) * 100}%`,
                        }}
                      />
                      <div
                        className="h2h-bar-b"
                        style={{
                          width: `${(h2hData.b / Math.max(1, h2hData.a + h2hData.b)) * 100}%`,
                        }}
                      />
                    </div>

                    <div className="mono text-[12px] text-[#A1A1B5] mb-2">
                      K/D no duelo: <strong className="text-white">{h2hData.kdA.toFixed(2)}</strong> vs{" "}
                      <strong className="text-white">{h2hData.kdB.toFixed(2)}</strong>
                    </div>

                    <div className="h2h-maps flex flex-wrap justify-center gap-1.5 mt-1">
                      {h2hData.maps.map((m) => (
                        <span key={m.map} className="h2h-map-chip">
                          {m.map} {m.scoreA}–{m.scoreB}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="py-2 px-3 text-center rounded-lg bg-[#0A0A0F] border border-[#2D2D3D]">
                    <div className="text-[13px] font-semibold text-white">Sem duelos na mesma partida</div>
                    <div className="text-[11px] text-[#A1A1B5] mt-0.5">
                      Estes atletas não se enfrentaram nos mapas com telemetria detalhada da CJ7.
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Player B */}
              <div className="player-side right">
                <div className="flex items-center gap-3 justify-end">
                  <div className="text-right">
                    <span className="player-tag">{p2.team} · {p2.pot}</span>
                    <h4 className="player-name b display">{p2.name}</h4>
                  </div>
                  <img
                    src={playerPhoto(p2)}
                    alt=""
                    width={48}
                    height={48}
                    className="w-12 h-12 rounded-full object-cover border border-[#0EA5E9]/40"
                  />
                </div>
                <div className="player-rating mt-2">
                  Rating Léo CJ7: <strong>{p2.rating.toFixed(2)}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Middle Grid: Swing + Clutches */}
          <div className="middle-grid grid gap-6 md:grid-cols-2 mb-6">
            {/* Block 2: SWING Breakdown */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title font-display">2. Decomposição de SWING</h3>
                  <div className="card-sub">
                    Ganho/perda líquida de probabilidade de vitória de round gerada pelo atleta
                  </div>
                </div>
              </div>

              <div className="swing-body flex flex-col gap-3">
                {swingMetrics.map((sm) => {
                  const pctA = Math.min(100, Math.max(0, (Math.abs(sm.a) / sm.max) * 100));
                  const pctB = Math.min(100, Math.max(0, (Math.abs(sm.b) / sm.max) * 100));
                  const winA = sm.a >= sm.b;
                  const winB = sm.b >= sm.a;

                  return (
                    <div key={sm.label} className="swing-row">
                      <div className="swing-labels">
                        <span className={`mono font-bold text-[13px] ${winA ? "text-[#FF5500]" : "text-[#A1A1B5]"}`}>
                          {fmtSign(sm.a)}
                        </span>
                        <span className="text-[12px] font-semibold text-[#F4F4F6] uppercase tracking-wide">
                          {sm.label}
                        </span>
                        <span className={`mono font-bold text-[13px] ${winB ? "text-[#0EA5E9]" : "text-[#A1A1B5]"}`}>
                          {fmtSign(sm.b)}
                        </span>
                      </div>

                      <div className="swing-axis">
                        <div className="swing-side-a">
                          <div
                            className="swing-bar-a"
                            style={{
                              width: `${pctA}%`,
                              background: sm.a >= 0 ? "var(--faceit-orange)" : "var(--status-danger)",
                            }}
                          />
                        </div>
                        <div className="swing-center-line" aria-hidden="true" />
                        <div className="swing-side-b">
                          <div
                            className="swing-bar-b"
                            style={{
                              width: `${pctB}%`,
                              background: sm.b >= 0 ? "var(--hud-cyan)" : "var(--status-danger)",
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 pt-3 border-t border-[#2D2D3D] text-[11px] text-[#A1A1B5]">
                Valores calculados round a round pelo algoritmo do Rating Léo em todos os mapas disputados na CJ7.
              </div>
            </div>

            {/* Block 3: Clutches Details */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title font-display">3. Clutches &amp; Sangue Frio</h3>
                  <div className="card-sub">
                    Rounds onde o jogador sobrou sozinho vivo e converteu a vitória na CJ7
                  </div>
                </div>
              </div>

              <div className="clutch-grid mb-4">
                <div className="clutch-box border border-[#FF5500]/20 bg-[#13131A] p-4 rounded-xl text-center">
                  <div className="text-[12px] font-bold text-[#FF5500] uppercase mb-1">{p1.name}</div>
                  <div className="display text-[32px] text-white">
                    {p1.clutchWins} / {p1.clutchAttempts}
                  </div>
                  <div className="mono text-[12px] text-[#10B981] font-semibold mt-1">
                    {p1.clutchRate.toFixed(1)}% de conversão
                  </div>
                  <div className="text-[11px] text-[#A1A1B5] mt-1">{p1.maps} mapas disputados</div>
                </div>

                <div className="clutch-box border border-[#0EA5E9]/20 bg-[#13131A] p-4 rounded-xl text-center">
                  <div className="text-[12px] font-bold text-[#0EA5E9] uppercase mb-1">{p2.name}</div>
                  <div className="display text-[32px] text-white">
                    {p2.clutchWins} / {p2.clutchAttempts}
                  </div>
                  <div className="mono text-[12px] text-[#10B981] font-semibold mt-1">
                    {p2.clutchRate.toFixed(1)}% de conversão
                  </div>
                  <div className="text-[11px] text-[#A1A1B5] mt-1">{p2.maps} mapas disputados</div>
                </div>
              </div>

              <div className="rounded-lg bg-[#0A0A0F] border border-[#2D2D3D] p-3 text-[12px]">
                <div className="font-semibold text-white mb-1.5 uppercase text-[11px] tracking-wider text-[#A1A1B5]">
                  Comparativo de Fim de Round
                </div>
                <div className="flex justify-between py-1 border-b border-[#1F1F2E]">
                  <span>Vencedor no volume bruto de clutches:</span>
                  <strong className={p1.clutchWins >= p2.clutchWins ? "text-[#FF5500]" : "text-[#0EA5E9]"}>
                    {p1.clutchWins === p2.clutchWins
                      ? "Empatados (" + p1.clutchWins + " cada)"
                      : p1.clutchWins > p2.clutchWins
                      ? `${p1.name} (+${p1.clutchWins - p2.clutchWins})`
                      : `${p2.name} (+${p2.clutchWins - p1.clutchWins})`}
                  </strong>
                </div>
                <div className="flex justify-between py-1 pt-1.5">
                  <span>Maior taxa de conversão (%):</span>
                  <strong className={p1.clutchRate >= p2.clutchRate ? "text-[#FF5500]" : "text-[#0EA5E9]"}>
                    {p1.clutchRate === p2.clutchRate
                      ? "Empatados"
                      : p1.clutchRate > p2.clutchRate
                      ? `${p1.name} (${p1.clutchRate}%)`
                      : `${p2.name} (${p2.clutchRate}%)`}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Block 4: Traditional Mirrored Metrics */}
          <div className="card mb-6">
            <div className="card-header">
              <div>
                <h3 className="card-title font-display">4. Fundamentos Tradicionais &amp; Estatísticas Base</h3>
                <div className="card-sub">
                  Métricas oficiais consolidadas dos 10 mapas da fase de grupos da CJ7
                </div>
              </div>
            </div>

            <div className="trad-body flex flex-col gap-2.5">
              {tradMetrics.map((tm) => {
                const winA = tm.a >= tm.b;
                const winB = tm.b >= tm.a;
                const fillA = Math.min(100, Math.max(0, (tm.a / tm.max) * 100));
                const fillB = Math.min(100, Math.max(0, (tm.b / tm.max) * 100));

                return (
                  <div key={tm.label} className="trad-row flex items-center gap-3">
                    <div className={`mono trad-val left w-20 text-right ${winA ? "win text-[#10B981] font-bold" : "text-[#A1A1B5]"}`}>
                      {tm.fmt(tm.a)}
                    </div>
                    <div className="mirror-track left flex-1 h-2 rounded bg-white/[.08] overflow-hidden flex justify-end">
                      <div className="mirror-fill-a h-full bg-[#FF5500]" style={{ width: `${fillA}%` }} />
                    </div>
                    <div className="trad-label w-44 text-center text-[12px] font-semibold text-white uppercase tracking-wider">
                      {tm.label}
                    </div>
                    <div className="mirror-track flex-1 h-2 rounded bg-white/[.08] overflow-hidden">
                      <div className="mirror-fill-b h-full bg-[#0EA5E9]" style={{ width: `${fillB}%` }} />
                    </div>
                    <div className={`mono trad-val w-20 text-left ${winB ? "win text-[#10B981] font-bold" : "text-[#A1A1B5]"}`}>
                      {tm.fmt(tm.b)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        /* Multi-Player Table Mode */
        <section aria-label="Tabela Comparativa Multi-Atleta">
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title font-display">Comparador Multi-Atleta (2 a 5 jogadores)</h3>
                <div className="card-sub">
                  Selecione até 5 jogadores para comparar os fundamentos e impacto lado a lado
                </div>
              </div>
            </div>

            {/* Selector + Chips */}
            <div className="multi-controls flex flex-wrap items-center gap-3 mb-6">
              <label htmlFor="select-multi-add" className="sr-only">Adicionar jogador</label>
              <select
                id="select-multi-add"
                aria-label="Adicionar atleta para comparação"
                className="select !w-[280px]"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    addMultiPlayer(e.target.value);
                    e.target.value = "";
                  }
                }}
              >
                <option value="" disabled>+ Adicionar atleta...</option>
                {Object.values(PLAYERS)
                  .filter((p) => !multiList.includes(p.name))
                  .map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} — {p.team} ({p.pot})
                    </option>
                  ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                {multiList.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-2 rounded-full border border-[#2D2D3D] bg-[#1F1F2E] px-3 py-1 text-[13px] font-semibold text-white"
                  >
                    {name}
                    {multiList.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remover ${name}`}
                        className="text-[#A1A1B5] hover:text-[#EF4444]"
                        onClick={() => removeMultiPlayer(name)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            {/* Multi Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-[#2D2D3D] text-[#A1A1B5]">
                    <th className="p-3">Métrica Tática</th>
                    {multiList.map((n) => (
                      <th key={n} className="p-3 text-white font-bold">
                        {n}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F1F2E]">
                  {[
                    { label: "Rating Léo", getter: (p: PlayerStats) => p.rating, fmt: (v: number) => v.toFixed(2) },
                    { label: "Swing Total", getter: (p: PlayerStats) => p.swing, fmt: fmtSign },
                    { label: "Kill Swing", getter: (p: PlayerStats) => p.killSwing, fmt: fmtSign },
                    {
                      label: "Clutches (Ganhos / Disp.)",
                      getter: (p: PlayerStats) => p.clutchRate,
                      fmt: (_: number, p: PlayerStats) => `${p.clutchWins}/${p.clutchAttempts} (${p.clutchRate}%)`,
                    },
                    { label: "ADR (Dano/Round)", getter: (p: PlayerStats) => p.adr, fmt: (v: number) => v.toFixed(1) },
                    { label: "K/D Ratio", getter: (p: PlayerStats) => p.kd, fmt: (v: number) => v.toFixed(2) },
                    { label: "KAST%", getter: (p: PlayerStats) => p.kast, fmt: (v: number) => `${v.toFixed(1)}%` },
                    { label: "HS% (Precisão)", getter: (p: PlayerStats) => p.hs, fmt: (v: number) => `${v.toFixed(1)}%` },
                    { label: "Dano de Utilitárias", getter: (p: PlayerStats) => p.ud, fmt: (v: number) => `${v} dmg` },
                    { label: "First Kills", getter: (p: PlayerStats) => p.fk, fmt: (v: number) => String(v) },
                  ].map((row) => {
                    const players = multiList.map((n) => PLAYERS[n]);
                    const values = players.map(row.getter);
                    const maxVal = Math.max(...values);

                    return (
                      <tr key={row.label} className="hover:bg-white/[.02]">
                        <td className="p-3 font-semibold text-white">{row.label}</td>
                        {players.map((p, idx) => {
                          const isBest = values[idx] === maxVal;
                          return (
                            <td
                              key={p.name}
                              className={`p-3 mono font-mono tabular-nums ${
                                isBest
                                  ? "bg-[rgba(16,185,129,0.12)] text-[#10B981] font-bold"
                                  : "text-[#D1D5DB]"
                              }`}
                            >
                              {row.fmt(values[idx], p)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
