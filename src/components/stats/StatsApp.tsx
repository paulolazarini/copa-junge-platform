"use client";
/**
 * Stats CJ7 (CJ-010) em React. Mesmas fontes estáticas do legado (/data/cj7-stats.json, cj7-demo-stats.json,
 * cj7-demo-engine-flashes.json) e mesma agregação (services/cj7-stats.mjs statsRows).
 * Telemetria HUD, pílulas de filtros rápidos e comparador head-to-head 1v1 integrado.
 */
import { Fragment, useEffect, useMemo, useState } from "react";
import { Field, Select, Skel, inputCls } from "@/components/ui/cj";
import { HudCoverageCard } from "@/components/ui";
import "@/styles/cj7-stats.css";
import { METRICS } from "../../../services/cj7-stats.mjs";
import { emptyDemoStats, normalizeDemoStats } from "../../../services/cj7-demo-stats.mjs";
import { emptyEngineFlashes, normalizeEngineFlashes } from "../../../services/cj7-demo-engine-flashes.mjs";
import { renderDemoDetails } from "../../../modules/cj7-demo-stats-view.mjs";
import { statsPlayerHref } from "../../../modules/cj7-stats-profile.mjs";
import { teamLogo } from "../../../modules/pickem-core.mjs";
import { ADVANCED_METRICS, CARD_EXTRA_METRICS, CARD_PRIMARY_METRICS, DEFAULT_SORT, TABLE_PRIMARY_METRICS, format, labels, mapName, tips } from "@/lib/stats/present.mjs";
import { cj7RankingRows } from "@/lib/stats/ranking.mjs";
import { stableStatsCoverage, stabilizeDefaultStatsOrder, statsCoverageCopy } from "@/lib/stats/first-paint.mjs";
import STATIC from "@/legacy/static.generated.json";
import type { Any } from "@/lib/legacy/runtime";
import { playerPhoto } from "@/lib/player-photo";
import { PlayerCompareView } from "./PlayerCompareView";

const EMPTY_F = { query: "", team: "", round: "", map: "", sort: DEFAULT_SORT, played: false, direction: "desc" };
type StatsFirstPaintSeed = { coverage: string; defaultOrder: string[] };
const photo = (p: Any) => playerPhoto(p, p.photo || "/assets/CJL-logo-color-s1.png");
const getJson = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };

function getPlayerTier(rating: number | null | undefined): { label: string; cls: string } {
  const r = rating ?? 0;
  if (r >= 1.25) return { label: "TIER S+", cls: "tier-s" };
  if (r >= 1.15) return { label: "TIER S", cls: "tier-s" };
  if (r >= 1.02) return { label: "TIER A", cls: "tier-a" };
  return { label: "TIER B", cls: "tier-b" };
}

export function StatsApp({ firstPaintSeed }: { firstPaintSeed: StatsFirstPaintSeed }) {
  const [data, setData] = useState<Any>(null);
  const [err, setErr] = useState(false);
  const [demo, setDemo] = useState<Any>({ ds: emptyDemoStats(), loading: true, unavailable: false });
  const [engine, setEngine] = useState<Any>({ ds: emptyEngineFlashes(), loading: true, unavailable: false });
  const [f, setF] = useState(EMPTY_F);
  const [view, setView] = useState<"team" | "table" | "compare">("team");
  const [open, setOpen] = useState<Set<string>>(new Set());

  // Estado do comparador Head-to-Head 1v1 (inicia nulo até o usuário selecionar 2 atletas)
  const [h2hSlot, setH2hSlot] = useState<1 | 2>(1);
  const [selectedP1Id, setSelectedP1Id] = useState<string | null>(null);
  const [selectedP2Id, setSelectedP2Id] = useState<string | null>(null);

  useEffect(() => {
    const vParam = new URL(location.href).searchParams.get("view");
    const v = vParam === "table" ? "table" : vParam === "compare" ? "compare" : "team";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView(v);
    const p1Param = new URL(location.href).searchParams.get("p1");
    const p2Param = new URL(location.href).searchParams.get("p2");
    if (p1Param) setSelectedP1Id(p1Param);
    if (p2Param) setSelectedP2Id(p2Param);
    const saved = history.state?.cj7Stats;
    if (saved && typeof saved === "object") setF({ ...EMPTY_F, ...saved, played: saved.played === true, direction: saved.direction === "asc" ? "asc" : "desc" });
    (async () => {
      let ds: Any;
      try { ds = await getJson("/data/cj7-stats.json"); setData(ds); } catch { setErr(true); return; }
      let demoDs: Any = emptyDemoStats();
      try { demoDs = normalizeDemoStats(await getJson("/data/cj7-demo-stats.json"), ds); setDemo({ ds: demoDs, loading: false, unavailable: false }); }
      catch { setDemo({ ds: demoDs, loading: false, unavailable: true }); setEngine({ ds: emptyEngineFlashes(), loading: false, unavailable: true }); return; }
      getJson("/data/cj7-demo-engine-flashes.json").then((j) => setEngine({ ds: normalizeEngineFlashes(j, ds, demoDs), loading: false, unavailable: false }), () => setEngine({ ds: emptyEngineFlashes(), loading: false, unavailable: true }));
    })();
  }, []);

  useEffect(() => { const { ...snap } = f; history.replaceState({ ...(history.state && typeof history.state === "object" ? history.state : {}), cj7Stats: snap }, "", location.href); }, [f]);
  const changeView = (v: "team" | "table" | "compare") => { if (v !== view) { const u = new URL(location.href); u.searchParams.set("view", v === "table" ? "table" : v === "compare" ? "compare" : "teams"); history.pushState(history.state, "", u); } setView(v); };

  const rows: Any[] = useMemo(() => {
    const ranked = data ? cj7RankingRows(data, f) : [];
    return stabilizeDefaultStatsOrder(ranked, firstPaintSeed.defaultOrder, f);
  }, [data, f, firstPaintSeed.defaultOrder]);

  // Atletas selecionados no Head-to-Head 1v1 (iniciam nulos; só abre com 2 selecionados)
  const p1 = useMemo(() => {
    if (!selectedP1Id || !rows.length) return null;
    return rows.find((r) => r.id === selectedP1Id || r.nickname === selectedP1Id) || null;
  }, [rows, selectedP1Id]);

  const p2 = useMemo(() => {
    if (!selectedP2Id || !rows.length) return null;
    return rows.find((r) => r.id === selectedP2Id || r.nickname === selectedP2Id) || null;
  }, [rows, selectedP2Id]);

  const selectPlayerForH2H = (player: Any) => {
    if (selectedP1Id === player.id) {
      setSelectedP1Id(null);
      setH2hSlot(1);
      return;
    }
    if (selectedP2Id === player.id) {
      setSelectedP2Id(null);
      setH2hSlot(2);
      return;
    }
    if (h2hSlot === 1 || !selectedP1Id) {
      setSelectedP1Id(player.id);
      setH2hSlot(2);
    } else {
      setSelectedP2Id(player.id);
      setH2hSlot(1);
    }
  };

  const clearH2H = () => {
    setSelectedP1Id(null);
    setSelectedP2Id(null);
    setH2hSlot(1);
  };

  // Linhas filtradas sem filtros rápidos (removidas conforme feedback)
  const filteredRows = rows;
  const hasActiveFilters = Boolean(
    f.query.trim() ||
    f.team ||
    f.round ||
    f.map ||
    f.played ||
    f.sort !== DEFAULT_SORT ||
    f.direction !== "desc"
  );

  const options = useMemo(() => data ? {
    teams: [...new Set<string>(data.roster.map((p: Any) => p.team))].sort(),
    rounds: [...new Set<number>(data.matches.map((m: Any) => m.round))].sort((a, b) => a - b),
    maps: [...new Set<string>(data.matches.flatMap((m: Any) => m.maps.map((x: Any) => x.name)))].sort(),
  } : null, [data]);
  const totalMaps = data ? data.matches.reduce((n: number, m: Any) => n + m.maps.length, 0) : 0;
  const formatDemoDate = (d?: string) => {
    if (!d) return "";
    try {
      const dt = new Date(d);
      if (!isNaN(dt.getTime())) return dt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    } catch {}
    return d;
  };
  const demoText = demo.loading ? "Demos: carregando complemento" : demo.unavailable ? "Complemento de demos indisponível" : demo.ds.maps.length ? `Demos validadas: ${demo.ds.maps.length}/${totalMaps} mapas · atualizado em ${formatDemoDate(demo.ds.updatedAt)} · ${engine.loading ? "Contador do jogo: carregando" : engine.unavailable ? "Contador do jogo indisponível" : `Contador do jogo: ${engine.ds.maps.length}/${demo.ds.maps.length} mapas`}` : "Demos: aguardando dataset validado";
  const coverageReady = demo.unavailable || engine.unavailable || (!demo.loading && !engine.loading);
  const coverage = stableStatsCoverage(firstPaintSeed, { error: err, live: data && coverageReady ? statsCoverageCopy(data, demoText) : null });
  const set = (k: string) => (e: Any) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const toggle = (id: string) => { const s = new Set(open); if (s.has(id)) s.delete(id); else s.add(id); setOpen(s); };
  const sortBy = (k: string) => setF(f.sort === k ? { ...f, direction: f.direction === "asc" ? "desc" : "asc" } : { ...f, sort: k });

  const metricList = (p: Any, keys: string[], card = false) => (
    <dl>{keys.map((k) => <div key={k} className={card ? "cj7-team-stat" : undefined}><dt title={tips[k] || labels[k]} aria-describedby={k === "hsPercent" ? "stats-hs-method" : k === "matches" ? "stats-matches-method" : undefined}>{labels[k]}</dt><dd>{format(p, k)}</dd></div>)}</dl>
  );
  const advanced = (p: Any, card: boolean) => (<>
    <section className="stats-advanced"><h3>Estatísticas avançadas · totais no recorte</h3>{metricList(p, ADVANCED_METRICS, card)}<p>Totais exigem dados em todos os mapas do recorte. Para quem jogou, N/D significa indisponível; não significa zero observado.</p></section>
    <div className="cj-legacy-html" dangerouslySetInnerHTML={{ __html: renderDemoDetails(demo.ds, p, data.roster, { unavailable: demo.unavailable, loading: demo.loading, headingLevel: 3, engineFlashes: engine.ds, engineLoading: engine.loading, engineUnavailable: engine.unavailable }) }} />
  </>);
  const mapHistory = (p: Any) => !p.records.length ? <p>Sem participação nos mapas deste recorte.</p> : (
    <ul className="stats-map-list">{p.records.map((r: Any) => <li key={`${r.matchId}-${r.mapIndex}`} className="stats-map-record"><strong>{mapName(r.map)} · {r.score.join("–")}</strong><span>Rating {format(r, "rating")} · KDR {format(r, "kd")} · ADR {format(r, "adr")} · HS {format(r, "hsPercent")} · K/D/A {r.kills}/{r.deaths}/{r.assists}</span></li>)}</ul>
  );
  const person = (p: Any, team = false) => {
    const href = statsPlayerHref(p), ph = photo(p);
    return (<div className="stats-person">{/* eslint-disable-next-line @next/next/no-img-element */}<img className="stats-person-avatar" src={ph} alt="" aria-hidden="true" width={48} height={48} loading="lazy" /><div><a href={href} className="stats-person-name" data-player-id={p.id}>{p.nickname}</a>{team && <span className="stats-person-team whitespace-nowrap flex-shrink-0">{p.team}</span>}</div></div>);
  };
  const sortLabel = (k: string) => <><span className="cj-control-label">{labels[k]}</span><span className="cj-icon cj-icon-chevron-down cj-control-icon" aria-hidden="true" /></>;

  // Cálculo das barras e comparações do Head-to-Head 1v1
  const r1 = p1?.rating ?? 0, r2 = p2?.rating ?? 0;
  const adr1 = p1?.adr ?? 0, adr2 = p2?.adr ?? 0;
  const hs1 = p1?.hsPercent ?? 0, hs2 = p2?.hsPercent ?? 0;
  const kd1 = p1?.kd ?? 0, kd2 = p2?.kd ?? 0;

  const r1Bar = Math.min(100, Math.max(10, (r1 / 1.6) * 100));
  const r2Bar = Math.min(100, Math.max(10, (r2 / 1.6) * 100));
  const adr1Bar = Math.min(100, Math.max(10, (adr1 / 120) * 100));
  const adr2Bar = Math.min(100, Math.max(10, (adr2 / 120) * 100));
  const hs1Bar = Math.min(100, Math.max(10, hs1));
  const hs2Bar = Math.min(100, Math.max(10, hs2));
  const kd1Bar = Math.min(100, Math.max(10, (kd1 / 2.0) * 100));
  const kd2Bar = Math.min(100, Math.max(10, (kd2 / 2.0) * 100));

  return (
    <main id="stats-main" className="stats-app shell py-6">
      <header className="stats-header hud-title-bar mb-6">
        <div>
          <div className="kicker">
            <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
            Telemetria Oficial · Copa Junge 7
          </div>
          <h1 className="screen-heading font-display">Estatísticas Individuais &amp; Comparador 1v1</h1>
          <p className="screen-desc">Dados oficiais de todas as partidas da 7ª edição com apuração por mapa, telemetria comparativa 1v1 e expurgação total de emojis por vetores esportivos Icons8 em SVG.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip" style={{ color: "var(--color-hud-cyan)", borderColor: "rgba(14, 165, 233, 0.3)" }}>
            <svg className="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m10 15 5-3-5-3v6Z"/></svg>
            Telemetria Ativa
          </span>
        </div>
      </header>

      {coverage && (
        <HudCoverageCard
          coverage={coverage}
          data={data}
          demo={demo}
          engine={engine}
        />
      )}

      {/* Controles e filtros padrão */}
      <section aria-label="Filtros de estatísticas" className="stats-controls mb-4" inert={!options}>
        <Field label="Buscar jogador"><input id="stats-query" className={inputCls} type="search" placeholder="Nome ou alias" autoComplete="off" value={f.query} onChange={set("query")} /></Field>
        <Field label="Time"><Select id="stats-team" value={f.team} onChange={set("team")}><option value="">Todos os times</option>{options?.teams.map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Rodada"><Select id="stats-round" value={f.round} onChange={set("round")}><option value="">Todas as rodadas</option>{options?.rounds.map((r) => <option key={r} value={r}>Rodada {r}</option>)}</Select></Field>
        <Field label="Mapa"><Select id="stats-map" value={f.map} onChange={set("map")}><option value="">Todos os mapas</option>{options?.maps.map((m) => <option key={m} value={m}>{mapName(m)}</option>)}</Select></Field>
        <Field label="Ordenar por"><Select id="stats-sort" value={f.sort} onChange={set("sort")}>{METRICS.map((k: string) => <option key={k} value={k}>{labels[k]}</option>)}</Select></Field>
        <button
          id="stats-direction"
          className="btn-secondary"
          type="button"
          onClick={() => setF({ ...f, direction: f.direction === "asc" ? "desc" : "asc" })}
          aria-label={f.direction === "asc" ? "Ordem crescente; ativar ordem decrescente" : "Ordem decrescente; ativar ordem crescente"}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={f.direction === "asc" ? "rotate-180 transition-transform" : "transition-transform"}>
            <path d="m6 9 6 6 6-6" />
          </svg>
          <span>{f.direction === "asc" ? "Crescente" : "Decrescente"}</span>
        </button>
        <label className="stats-played gap-2"><input id="stats-played" type="checkbox" checked={f.played} onChange={set("played")} /> Somente quem jogou</label>
        {/* Controles de visualização e ação de limpar filtros desacoplados */}
        <div className="stats-controls-actions flex items-center gap-3">
          <div className="stats-views stats-segmented-view" role="group" aria-label="Visualização">
            <button
              id="stats-team-view"
              className={`stats-segment-btn ${view === "team" ? "active" : ""}`}
              type="button"
              aria-pressed={view === "team"}
              onClick={() => changeView("team")}
              title="Visualização em grade por Times"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect width="7" height="7" x="3" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="3" rx="1" />
                <rect width="7" height="7" x="14" y="14" rx="1" />
                <rect width="7" height="7" x="3" y="14" rx="1" />
              </svg>
              <span>Times</span>
            </button>
            <button
              id="stats-table-view"
              className={`stats-segment-btn ${view === "table" ? "active" : ""}`}
              type="button"
              aria-pressed={view === "table"}
              onClick={() => changeView("table")}
              title="Visualização em Tabela detalhada"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18" />
              </svg>
              <span>Tabela</span>
            </button>
            <button
              id="stats-compare-view"
              className={`stats-segment-btn ${view === "compare" ? "active" : ""}`}
              type="button"
              aria-pressed={view === "compare"}
              onClick={() => changeView("compare")}
              title="Comparador Avançado de Atletas (H2H · Swing · Clutches)"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M16 3l4 4-4 4" />
                <path d="M20 7H4" />
                <path d="M8 21l-4-4 4-4" />
                <path d="M4 17h16" />
              </svg>
              <span>Comparador</span>
            </button>
          </div>

          <button
            id="stats-reset"
            className={`stats-reset-btn ${hasActiveFilters ? "is-active" : "is-idle"}`}
            type="button"
            onClick={() => setF(EMPTY_F)}
            disabled={!hasActiveFilters}
            aria-disabled={!hasActiveFilters}
            title={hasActiveFilters ? "Restaurar todos os filtros para o padrão inicial" : "Nenhum filtro aplicado"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span>Limpar filtros</span>
            {hasActiveFilters && <span className="stats-reset-dot" aria-hidden="true" />}
          </button>
        </div>
      </section>

      <p id="stats-result-count" role="status">{data ? `${filteredRows.length} de 30 jogadores oficiais · ${filteredRows.filter((p) => p.hasParticipation).length} com participação no recorte` : ""}</p>

      {/* Banner de status do H2H quando 0 ou 1 atleta selecionado */}
      {(!p1 || !p2) && (selectedP1Id || selectedP2Id) && (
        <div className="h2h-pending-bar mb-4" role="status">
          <div className="flex items-center gap-2">
            <span className="h2h-pending-dot" aria-hidden="true" />
            <span className="text-xs text-[#D1D5DB]">
              {selectedP1Id ? (
                <>
                  Atleta 1 selecionado: <strong className="text-[var(--color-hud-cyan)]">{p1?.nickname || selectedP1Id}</strong> (Ciano). Clique em outro atleta para preencher o <strong className="text-[var(--color-faceit-orange)]">Slot 2 (Laranja)</strong> e abrir o comparador 1v1.
                </>
              ) : (
                <>
                  Atleta 2 selecionado: <strong className="text-[var(--color-faceit-orange)]">{p2?.nickname || selectedP2Id}</strong> (Laranja). Clique em outro atleta para preencher o <strong className="text-[var(--color-hud-cyan)]">Slot 1 (Ciano)</strong> e abrir o comparador 1v1.
                </>
              )}
            </span>
          </div>
          <button type="button" className="h2h-pending-cancel" onClick={clearH2H}>
            Cancelar seleção
          </button>
        </div>
      )}

      {/* Módulo Comparador Head-to-Head 1v1 (.h2h-drawer) - Renderiza SOMENTE quando ambos atletas estiverem selecionados */}
      {p1 && p2 && (
        <section className="h2h-drawer" aria-label="Comparador Head-to-Head 1v1">
          <div className="h2h-top">
            <span className="h2h-title font-display tracking-wider">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m14.5 17.5 3 3 4-4" />
                <path d="m2 2 20 20" />
                <path d="M14.5 9.5 18 6l3 3" />
                <path d="m9.5 14.5-3 3-4-4" />
                <path d="M9.5 9.5 6 6 2 10" />
              </svg>
              COMPARADOR HEAD-TO-HEAD 1V1
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0EA5E9] text-white text-[12px] font-semibold hover:bg-[#0284C7] transition-colors"
                onClick={() => changeView("compare")}
                title="Abrir comparação completa com confronto direto H2H, Swing e Clutches"
              >
                <span>Análise Completa (H2H · Swing · Clutch)</span>
                <span aria-hidden="true">→</span>
              </button>
              <span className="h2h-slot-indicator" style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
                Clique nos cards para trocar · Próximo slot: <strong style={{ color: h2hSlot === 1 ? "var(--color-hud-cyan)" : "var(--color-faceit-orange)" }}>Slot {h2hSlot} ({h2hSlot === 1 ? "Ciano" : "Laranja"})</strong>
              </span>
              <button
                type="button"
                className="h2h-close-btn"
                onClick={clearH2H}
                title="Fechar e limpar comparação"
                aria-label="Fechar e limpar comparação 1v1"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
                <span>Limpar comparação</span>
              </button>
            </div>
          </div>

          <div className="h2h-matchup">
            {/* Jogador 1 (Ciano) */}
            <div className="h2h-player">
              <div className="player-avatar highlight-cyan" id="h2h-avatar-1">
                {photo(p1) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo(p1)} alt={p1.nickname} className="w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLElement).style.display = "none"; }} />
                ) : (
                  p1.nickname.slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <strong style={{ fontSize: "15px", display: "block" }} id="h2h-name-1">{p1.nickname}</strong>
                <div className="flex items-center gap-1.5" style={{ color: "var(--text-secondary)", fontSize: "11px" }} id="h2h-team-1">
                  {teamLogo(p1.teamId) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={teamLogo(p1.teamId)} alt="" className="w-3.5 h-3.5 object-contain inline-block" />
                  )}
                  <span className="whitespace-nowrap flex-shrink-0">{p1.team}</span>
                </div>
              </div>
            </div>

            <div className="h2h-vs font-display">VS</div>

            {/* Jogador 2 (Laranja FACEIT) */}
            <div className="h2h-player right">
              <div className="player-avatar highlight-orange" id="h2h-avatar-2">
                {photo(p2) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo(p2)} alt={p2.nickname} className="w-full h-full object-cover" onError={(e) => { (e.currentTarget as HTMLElement).style.display = "none"; }} />
                ) : (
                  p2.nickname.slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <strong style={{ fontSize: "15px", display: "block" }} id="h2h-name-2">{p2.nickname}</strong>
                <div className="flex items-center gap-1.5 justify-end" style={{ color: "var(--text-secondary)", fontSize: "11px" }} id="h2h-team-2">
                  <span className="whitespace-nowrap flex-shrink-0">{p2.team}</span>
                  {teamLogo(p2.teamId) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={teamLogo(p2.teamId)} alt="" className="w-3.5 h-3.5 object-contain inline-block" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Barras de Telemetria Comparativa */}
          <div className="telemetry-row">
            <div className="telemetry-header">
              <span id="h2h-stat1-p1" className={`num font-mono tabular-nums ${r1 >= r2 ? "color-good" : "color-neutral"}`}>{r1.toFixed(2)}</span>
              <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)]">RATING CJ7</span>
              <span id="h2h-stat1-p2" className={`num font-mono tabular-nums ${r2 >= r1 ? "color-good" : "color-neutral"}`}>{r2.toFixed(2)}</span>
            </div>
            <div className="telemetry-bar-wrap">
              <div className="bar-left-wrap"><div className="bar-left" id="bar-rating-1" style={{ width: `${r1Bar}%` }} /></div>
              <div className="bar-right-wrap"><div className="bar-right" id="bar-rating-2" style={{ width: `${r2Bar}%` }} /></div>
            </div>
          </div>

          <div className="telemetry-row">
            <div className="telemetry-header">
              <span id="h2h-stat2-p1" className={`num font-mono tabular-nums ${adr1 >= adr2 ? "color-good" : "color-neutral"}`}>{adr1.toFixed(1)}</span>
              <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)]">ADR (DANO MÉDIO)</span>
              <span id="h2h-stat2-p2" className={`num font-mono tabular-nums ${adr2 >= adr1 ? "color-good" : "color-neutral"}`}>{adr2.toFixed(1)}</span>
            </div>
            <div className="telemetry-bar-wrap">
              <div className="bar-left-wrap"><div className="bar-left" id="bar-adr-1" style={{ width: `${adr1Bar}%` }} /></div>
              <div className="bar-right-wrap"><div className="bar-right" id="bar-adr-2" style={{ width: `${adr2Bar}%` }} /></div>
            </div>
          </div>

          <div className="telemetry-row">
            <div className="telemetry-header">
              <span id="h2h-stat3-p1" className={`num font-mono tabular-nums ${hs1 >= hs2 ? "color-good" : "color-neutral"}`}>{Math.round(hs1)}%</span>
              <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)]">HEADSHOT %</span>
              <span id="h2h-stat3-p2" className={`num font-mono tabular-nums ${hs2 >= hs1 ? "color-good" : "color-neutral"}`}>{Math.round(hs2)}%</span>
            </div>
            <div className="telemetry-bar-wrap">
              <div className="bar-left-wrap"><div className="bar-left" id="bar-hs-1" style={{ width: `${hs1Bar}%` }} /></div>
              <div className="bar-right-wrap"><div className="bar-right" id="bar-hs-2" style={{ width: `${hs2Bar}%` }} /></div>
            </div>
          </div>

          <div className="telemetry-row">
            <div className="telemetry-header">
              <span id="h2h-stat4-p1" className={`num font-mono tabular-nums ${kd1 >= kd2 ? "color-good" : "color-neutral"}`}>{kd1.toFixed(2)}</span>
              <span className="text-[11px] font-semibold tracking-wider text-[var(--text-secondary)]">K/D RATIO</span>
              <span id="h2h-stat4-p2" className={`num font-mono tabular-nums ${kd2 >= kd1 ? "color-good" : "color-neutral"}`}>{kd2.toFixed(2)}</span>
            </div>
            <div className="telemetry-bar-wrap">
              <div className="bar-left-wrap"><div className="bar-left" id="bar-kd-1" style={{ width: `${kd1Bar}%` }} /></div>
              <div className="bar-right-wrap"><div className="bar-right" id="bar-kd-2" style={{ width: `${kd2Bar}%` }} /></div>
            </div>
          </div>
        </section>
      )}

      {/* Grid Interativo / Tabela Completa / Comparador */}
      <div id="stats-output" aria-busy={!data && !err}>
        {view === "compare" ? (
          <PlayerCompareView
            initialP1={p1?.nickname}
            initialP2={p2?.nickname}
          />
        ) : !data ? (!err && <Skel h={420} />) : !filteredRows.length ? <p>Nenhum jogador encontrado. Ajuste ou limpe os filtros.</p> : view === "table" ? (
          <div className="stats-scroll" role="region" aria-label="Estatísticas dos jogadores; tabela com rolagem horizontal" tabIndex={0}>
            <table className="stats-table">
              <caption>Desempenho CJ7 · o nome abre o perfil; a seta no fim da linha abre detalhes. Métricas avançadas e histórico ficam na expansão do jogador. Clique em qualquer linha para carregar no comparador 1v1.</caption>
              <colgroup><col className="stats-col-player" /><col className="stats-col-h2h" />{TABLE_PRIMARY_METRICS.map((k) => <col key={k} className="stats-col-metric" />)}<col className="stats-col-detail" /></colgroup>
              <thead><tr><th scope="col">Jogador / time</th><th scope="col"><span className="sr-only">1v1</span></th>{TABLE_PRIMARY_METRICS.map((k) => <th key={k} scope="col" aria-sort={k === f.sort ? (f.direction === "asc" ? "ascending" : "descending") : undefined}><button className="cj-sort-button" type="button" data-sort={k} title={tips[k] || labels[k]} onClick={() => sortBy(k)}>{sortLabel(k)}</button></th>)}<th scope="col"><span className="sr-only">Detalhes</span></th></tr></thead>
              <tbody>{filteredRows.map((p) => {
                const isP1 = p1?.id === p.id, isP2 = p2?.id === p.id;
                return (
                  <Fragment key={p.id}>
                    <tr
                      className={`hover:bg-[var(--bg-card-hover)] transition-colors cursor-pointer ${isP1 ? "bg-[rgba(14,165,233,0.08)]" : isP2 ? "bg-[rgba(255,85,0,0.08)]" : ""}`}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest("button") || (e.target as HTMLElement).closest("a")) return;
                        selectPlayerForH2H(p);
                      }}
                      title={`Clique para carregar ${p.nickname} no comparador 1v1 (Slot ${h2hSlot})`}
                    >
                      <th scope="row">{person(p)}</th>
                      <td>
                        <button
                          type="button"
                          className={`text-xs px-1.5 py-0.5 rounded border transition-colors ${isP1 ? "border-[var(--color-hud-cyan)] text-[#38BDF8] bg-[var(--color-hud-cyan-dim)] font-bold" : isP2 ? "border-[var(--color-faceit-orange)] text-[#FF5500] bg-[rgba(255,85,0,0.15)] font-bold" : "border-[var(--border-default)] text-[var(--text-secondary)] hover:text-white"}`}
                          title={`Carregar ${p.nickname} no comparador 1v1`}
                          onClick={(e) => {
                            e.stopPropagation();
                            selectPlayerForH2H(p);
                          }}
                        >
                          {isP1 ? "P1" : isP2 ? "P2" : "1v1"}
                        </button>
                      </td>
                      {TABLE_PRIMARY_METRICS.map((k) => <td key={k} data-metric={k} className={`tabular-nums ${k === "rating" ? "stats-rating" : ""}`}>{format(p, k)}</td>)}
                      <td><button id={`expand-player-${p.id}`} className="stats-expand-button cj-disclosure cj-control-icon-only" type="button" data-expand-player={p.id} aria-expanded={open.has(p.id)} aria-controls={`detail-${p.id}`} aria-label={`${open.has(p.id) ? "Ocultar" : "Mostrar"} detalhes de ${p.nickname}`} onClick={() => toggle(p.id)}><span className="cj-icon cj-icon-chevron-down cj-control-icon" aria-hidden="true" /></button></td>
                    </tr>
                    <tr id={`detail-${p.id}`} className="stats-detail" hidden={!open.has(p.id)}><td colSpan={TABLE_PRIMARY_METRICS.length + 3}>{open.has(p.id) && (<>
                      <div className="stats-detail-toolbar"><h2 tabIndex={-1}>Detalhes de {p.nickname}</h2><button className="btn-secondary" type="button" onClick={() => toggle(p.id)}>Recolher detalhes de {p.nickname}</button></div>
                      {advanced(p, false)}<h3>Histórico por mapa · valores da fonte</h3>{mapHistory(p)}</>)}</td></tr>
                  </Fragment>
                );
              })}</tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col gap-8" id="stats-players-container">
            <p style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
              Selecione 2 atletas para abrir o comparador Head-to-Head 1v1 (Próximo slot: <strong style={{ color: h2hSlot === 1 ? "var(--color-hud-cyan)" : "var(--color-faceit-orange)" }}>Slot {h2hSlot} ({h2hSlot === 1 ? "Ciano" : "Laranja"})</strong>):
            </p>

            {[...new Set<string>(filteredRows.map((p) => p.team))].sort().map((team) => {
              const tid = filteredRows.find((p) => p.team === team)?.teamId || "";
              const logo = teamLogo(tid);
              const teamPlayers = filteredRows.filter((p) => p.team === team);

              return (
                <section key={team} aria-label={team} className="stats-team-section flex flex-col gap-3">
                  <h2 className="stats-team-heading cj7-team-title flex items-center gap-3" data-cj7-team={tid}>
                    {logo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logo} alt="" aria-hidden="true" width={40} height={40} loading="lazy" />
                    )}
                    <span>{team}</span>
                  </h2>
                  <div className="stats-team-grid players-dynamic-grid">
                    {teamPlayers.map((p) => {
                      const isP1 = p1?.id === p.id;
                      const isP2 = p2?.id === p.id;
                      const tier = getPlayerTier(p.rating);
                      const ph = photo(p);

                      return (
                        <div
                          key={p.id}
                          className={`player-card-interactive ${isP1 ? "selected-left" : ""} ${isP2 ? "selected-right" : ""}`}
                          onClick={() => selectPlayerForH2H(p)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              selectPlayerForH2H(p);
                            }
                          }}
                          aria-label={`Comparar ${p.nickname} no head-to-head 1v1`}
                        >
                          <div className="pc-top">
                            <div className="pc-info">
                              <div
                                className="player-avatar"
                                style={{
                                  borderColor: isP1
                                    ? "var(--color-hud-cyan)"
                                    : isP2
                                    ? "var(--color-faceit-orange)"
                                    : "var(--border-light)",
                                }}
                              >
                                {ph ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={ph}
                                    alt={p.nickname}
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLElement).style.display = "none";
                                    }}
                                  />
                                ) : (
                                  p.nickname.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div>
                                <strong style={{ fontSize: "14px", display: "block" }}>{p.nickname}</strong>
                                <div className="flex items-center gap-1.5" style={{ color: "var(--text-secondary)", fontSize: "11px" }}>
                                  {logo && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={logo} alt="" className="w-3.5 h-3.5 object-contain inline-block" />
                                  )}
                                  <span>{p.team}</span>
                                </div>
                              </div>
                            </div>
                            <span className={`pc-tier ${tier.cls}`}>{tier.label}</span>
                          </div>

                          <div className="pc-stats-row">
                            <div className="pc-stat-item">
                              <small>Rating</small>
                              <strong className={`tabular-nums ${(p.rating ?? 0) >= 1.2 ? "color-good" : ""}`}>
                                {(p.rating ?? 0).toFixed(2)}
                              </strong>
                            </div>
                            <div className="pc-stat-item">
                              <small>K/D</small>
                              <strong className={`tabular-nums ${(p.kd ?? 0) >= 1.2 ? "color-good" : ""}`}>
                                {(p.kd ?? 0).toFixed(2)}
                              </strong>
                            </div>
                            <div className="pc-stat-item">
                              <small>ADR</small>
                              <strong className="tabular-nums">{(p.adr ?? 0).toFixed(1)}</strong>
                            </div>
                          </div>

                          {/* Detalhes expansíveis com métricas e histórico de mapas */}
                          <details className="stats-card-extra mt-3 pt-2 border-t border-[var(--border-default)]">
                            <summary
                              className="cj-disclosure text-xs text-[var(--text-secondary)] cursor-pointer py-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Mais estatísticas
                            </summary>
                            <div className="mt-2 text-xs" onClick={(e) => e.stopPropagation()}>
                              <h3>Totais e precisão</h3>
                              {metricList(p, CARD_EXTRA_METRICS, true)}
                              {advanced(p, true)}
                              <h3 className="mt-3 font-semibold">Mapas de {p.nickname}</h3>
                              {mapHistory(p)}
                            </div>
                          </details>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <details className="stats-method"><summary>Como ler os números e a cobertura</summary><div dangerouslySetInnerHTML={{ __html: STATIC.statsMethod }} /></details>
      <section className="stats-sources" aria-labelledby="stats-sources-title"><h2 id="stats-sources-title">Fontes e mapas importados</h2><p>FACEIT, via endpoint público StatsCJ. Atualização revisada a cada importação de salas; sem coleta no navegador do visitante.</p>
        {data && <div id="stats-sources">{data.matches.map((m: Any) => <div key={m.matchId} className="stats-source"><a href={m.faceitUrl} target="_blank" rel="noopener noreferrer">R{m.round} · {m.teams.join(" × ")}</a><p>{m.maps.map((x: Any) => `${mapName(x.name)} ${x.score.join("–")}`).join(" · ")} · <a href={m.source} target="_blank" rel="noopener noreferrer">Demais métricas · StatsCJ</a></p></div>)}
          <div className="stats-source"><p id="stats-demo-source">{demoText}. Fonte independente da FACEIT; definições, SHA256 e divergências ficam na expansão por mapa.</p></div></div>}
      </section>
    </main>
  );
}
