"use client";

import { useEffect, useState, useMemo } from "react";
import { Card, Modal, Skel, inputCls, Select } from "@/components/ui/cj";
import { getHistoricalRanking, getPlayerCareer } from "@/lib/history/sitestats-history.mjs";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { playerPhoto } from "@/lib/player-photo";

/* --- Ícones Vetoriais Canônicos (Zero Emojis) --- */
function IconTrophy({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
      <path d="M12 15v7" />
    </svg>
  );
}

function IconMedal({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15" />
      <path d="M11 12 5.12 2.2" />
      <path d="m13 12 5.88-9.8" />
      <circle cx="12" cy="17" r="5" />
    </svg>
  );
}

function IconCrown({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" />
    </svg>
  );
}

function IconBolt({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function IconSearch({ className = "size-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconStar({ className = "size-3" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

interface RankingGeralViewProps {
  onCj7?: () => void;
}

export function RankingGeralView({ onCj7 }: RankingGeralViewProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Filtros
  const [editionId, setEditionId] = useState("all");
  const [search, setSearch] = useState("");
  const [minRounds, setMinRounds] = useState(0);
  const [minCups, setMinCups] = useState(0);
  const [viewMode, setViewMode] = useState<"general" | "round" | "cup">("general");
  const [detailedTotals, setDetailedTotals] = useState(false);
  const [sortBy, setSortBy] = useState("leo3");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // Modal de carreira
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [careerData, setCareerData] = useState<any>(null);
  const [careerLoading, setCareerLoading] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    getHistoricalRanking({
      editionId,
      search,
      minRounds,
      minCups: editionId === "all" ? minCups : 0,
      sortBy,
      sortDir,
      viewMode,
    }).then((res) => {
      if (live) {
        setData(res);
        setLoading(false);
      }
    });
    return () => {
      live = false;
    };
  }, [editionId, search, minRounds, minCups, sortBy, sortDir, viewMode]);

  const openCareer = (id: string) => {
    setSelectedPlayerId(id);
    setCareerLoading(true);
    getPlayerCareer(id).then((res) => {
      setCareerData(res);
      setCareerLoading(false);
    });
  };

  const closeCareer = () => {
    setSelectedPlayerId(null);
    setCareerData(null);
  };

  const sort = (key: string) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const rows = data?.rows || [];
  const highlights = data?.highlights;

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Card */}
      <section className="hist-hero-card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="chip chip-orange">
              <IconBolt className="size-3.5" />
              Base Consolidada
            </span>
            <span className="text-[12px] font-semibold text-[#9CA3AF]">
              Dados Integrados · SiteStats &amp; Demos CS2
            </span>
          </div>
          <span className="chip chip-cyan">Copas 1 até 7</span>
        </div>
        <h2 className="font-display text-[clamp(28px,4vw,42px)] leading-tight text-white">
          Ranking Acumulado das Copas
        </h2>
        <p className="mt-2 text-[14px] leading-relaxed text-[#D1D5DB]">
          Histórico e carreira de todos os atletas que já disputaram a Copa Junge da primeira edição até a atual.
          Métricas calculadas sobre as súmulas e demos, com o modelo calibrado de <strong>Rating Léo 3.0</strong> e palmarés oficial.
        </p>
      </section>

      {/* KPI Highlights */}
      <div className="hist-kpi-grid" style={{ marginTop: 0 }}>
        <div className="card-surface flex flex-col gap-1 p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Copas Analisadas</span>
          <span className="font-display text-[32px] text-white tabular-nums">7 Edições</span>
          <span className="text-[12px] text-[#9CA3AF]">CJ1 até a CJ7 atual</span>
        </div>

        <div className="card-surface flex flex-col gap-1 p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Atletas no Ranking</span>
          <span className="font-display text-[32px] text-white tabular-nums">
            {loading ? "…" : `${data?.filteredCount || 0}`}
          </span>
          <span className="text-[12px] text-[#9CA3AF]">
            {data?.totalPlayers ? `de ${data.totalPlayers} jogadores catalogados` : "Carregando registros"}
          </span>
        </div>

        <div className="card-surface flex flex-col gap-1 p-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Maior Matador Histórico</span>
          <span className="font-display text-[26px] text-[#FF8A4C] tabular-nums truncate">
            {highlights?.topFragger ? highlights.topFragger.name : "—"}
          </span>
          <span className="text-[12px] text-[#9CA3AF]">
            {highlights?.topFragger ? `${highlights.topFragger.kills.toLocaleString("pt-BR")} abates totais` : "—"}
          </span>
        </div>

        <div className="card-surface flex flex-col gap-1 p-4 border-[rgba(245,158,11,.35)]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Maior Rating na História</span>
          <span className="font-display text-[26px] text-[#FCD34D] tabular-nums truncate">
            {highlights?.topRating ? highlights.topRating.name : "—"}
          </span>
          <span className="text-[12px] text-[#9CA3AF]">
            {highlights?.topRating ? `${highlights.topRating.rating?.toFixed(2)} Rating Léo 3.0 (50+ rds)` : "—"}
          </span>
        </div>
      </div>

      {/* Barra de Filtros e Controles */}
      <div className="card-surface flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Seletor de Edição */}
          <div className="flex flex-col gap-1 min-w-[170px]">
            <label htmlFor="hist-edition-select" className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
              Edição
            </label>
            <Select
              id="hist-edition-select"
              value={editionId}
              onChange={(e) => setEditionId(e.target.value)}
              className="select w-full"
            >
              <option value="all">Todas as edições (1 a 7)</option>
              <option value="CJ7">Copa Junge 7 (Atual)</option>
              <option value="CJ6">Copa Junge 6</option>
              <option value="CJ5">Copa Junge 5</option>
              <option value="CJ4">Copa Junge 4</option>
              <option value="CJ3">Copa Junge 3</option>
              <option value="CJ2">Copa Junge 2</option>
              <option value="CJ1">Copa Junge 1</option>
            </Select>
          </div>

          {/* Busca por Jogador */}
          <div className="flex flex-1 flex-col gap-1 min-w-[220px]">
            <label htmlFor="hist-search-input" className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
              Buscar Atleta
            </label>
            <div className="relative">
              <input
                id="hist-search-input"
                type="text"
                placeholder="Filtrar por nome ou alias..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} w-full pl-9`}
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]">
                <IconSearch className="size-4" />
              </span>
            </div>
          </div>

          {/* Mínimo de Rounds */}
          <div className="flex flex-col gap-1 w-[120px]">
            <label htmlFor="hist-min-rounds" className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
              Mín. Rounds
            </label>
            <input
              id="hist-min-rounds"
              type="number"
              min="0"
              step="10"
              placeholder="0"
              value={minRounds || ""}
              onChange={(e) => setMinRounds(Number(e.target.value) || 0)}
              className={inputCls}
            />
          </div>

          {/* Mínimo de Copas (apenas se 'all') */}
          {editionId === "all" && (
            <div className="flex flex-col gap-1 w-[120px]">
              <label htmlFor="hist-min-cups" className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                Mín. Copas
              </label>
              <input
                id="hist-min-cups"
                type="number"
                min="0"
                max="7"
                placeholder="0"
                value={minCups || ""}
                onChange={(e) => setMinCups(Number(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
          )}
        </div>

        {/* Linha de Visões & Detalhes */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1F1F2E] pt-3 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="text-[#9CA3AF] font-medium mr-1">Visão:</span>
            <div className="flex rounded-lg border border-[#2D2D3D] p-0.5 bg-[#0D0D12]">
              <button
                type="button"
                onClick={() => setViewMode("general")}
                className={`min-h-8 rounded px-3 py-1 text-[12px] font-semibold transition ${viewMode === "general" ? "bg-[#FF5500] text-white" : "text-[#9CA3AF] hover:text-white"}`}
              >
                Geral
              </button>
              <button
                type="button"
                onClick={() => setViewMode("round")}
                className={`min-h-8 rounded px-3 py-1 text-[12px] font-semibold transition ${viewMode === "round" ? "bg-[#FF5500] text-white" : "text-[#9CA3AF] hover:text-white"}`}
              >
                Por round
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cup")}
                className={`min-h-8 rounded px-3 py-1 text-[12px] font-semibold transition ${viewMode === "cup" ? "bg-[#FF5500] text-white" : "text-[#9CA3AF] hover:text-white"}`}
              >
                Por Copa
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer text-[#D1D5DB] select-none text-[12px]">
              <input
                type="checkbox"
                checked={detailedTotals}
                onChange={(e) => setDetailedTotals(e.target.checked)}
                className="size-4 rounded border-[#3D3D4D] bg-[#1F1F2E] text-[#FF5500] focus:ring-[#0EA5E9]"
              />
              <span>Totais detalhados</span>
            </label>

            <span className="text-[12px] text-[#9CA3AF] tabular-nums">
              <span className="text-[#FCD34D]">★</span> Campeão · <span className="text-[#CBD5E1]">★</span> Vice
            </span>
          </div>
        </div>
      </div>

      {/* Tabela do Ranking Histórico */}
      <div role="region" tabIndex={0} aria-label="Ranking Histórico das Copas. Deslize horizontalmente para ver todas as colunas." className="overflow-x-auto rounded-2xl bg-[#13131A] border border-[#1F1F2E]">
        <table className="stats-table w-full min-w-[960px] text-[13px]">
          <thead>
            <tr className="text-[#9CA3AF] border-b border-[#1F1F2E]">
              <th className="p-2.5 text-left w-12">#</th>
              <th className="p-2.5 text-left min-w-[200px]">
                <button type="button" onClick={() => sort("name")} className="font-bold hover:text-white inline-flex items-center gap-1">
                  Jogador {sortBy === "name" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                </button>
              </th>
              <th className="p-2.5 text-center w-20">
                <button type="button" onClick={() => sort("editionsCount")} className="font-bold hover:text-white inline-flex items-center gap-1">
                  Copas {sortBy === "editionsCount" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                </button>
              </th>
              <th className="p-2.5 text-center w-28 bg-[rgba(14,165,233,0.06)]">
                <button type="button" onClick={() => sort("leo3")} className="font-bold text-[#0EA5E9] hover:text-white inline-flex items-center gap-1">
                  Rating Léo {sortBy === "leo3" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                </button>
              </th>
              <th className="p-2.5 text-center w-16">
                <button type="button" onClick={() => sort("titles")} className="font-bold text-[#F59E0B] hover:text-white inline-flex items-center gap-1" title="Títulos de Campeão">
                  <IconTrophy className="size-3.5" /> {sortBy === "titles" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                </button>
              </th>
              <th className="p-2.5 text-center w-16">
                <button type="button" onClick={() => sort("runnerUps")} className="font-bold text-[#CBD5E1] hover:text-white inline-flex items-center gap-1" title="Finais como Vice">
                  <IconMedal className="size-3.5" /> {sortBy === "runnerUps" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                </button>
              </th>

              {viewMode === "general" && (
                <>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("kills")} className="font-bold hover:text-white">
                      K {sortBy === "kills" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("deaths")} className="font-bold hover:text-white">
                      D {sortBy === "deaths" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("assists")} className="font-bold hover:text-white">
                      A {sortBy === "assists" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("kd")} className="font-bold hover:text-white">
                      K/D {sortBy === "kd" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("adr")} className="font-bold hover:text-white">
                      ADR {sortBy === "adr" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("kastPct")} className="font-bold hover:text-white">
                      KAST% {sortBy === "kastPct" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("hsPct")} className="font-bold hover:text-white">
                      HS% {sortBy === "hsPct" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                </>
              )}

              {viewMode === "round" && (
                <>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("killsPerRound")} className="font-bold hover:text-white">
                      K/rd {sortBy === "killsPerRound" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("deathsPerRound")} className="font-bold hover:text-white">
                      D/rd {sortBy === "deathsPerRound" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("assistsPerRound")} className="font-bold hover:text-white">
                      A/rd {sortBy === "assistsPerRound" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("kd")} className="font-bold hover:text-white">
                      K/D {sortBy === "kd" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("adr")} className="font-bold hover:text-white">
                      ADR {sortBy === "adr" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                </>
              )}

              {viewMode === "cup" && (
                <>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("killsPerEdition")} className="font-bold hover:text-white">
                      K/Copa {sortBy === "killsPerEdition" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("deathsPerEdition")} className="font-bold hover:text-white">
                      D/Copa {sortBy === "deathsPerEdition" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("assistsPerEdition")} className="font-bold hover:text-white">
                      A/Copa {sortBy === "assistsPerEdition" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("roundsPerEdition")} className="font-bold hover:text-white">
                      Rds/Copa {sortBy === "roundsPerEdition" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("kd")} className="font-bold hover:text-white">
                      K/D {sortBy === "kd" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                </>
              )}

              {detailedTotals && (
                <>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("damage")} className="font-bold hover:text-white">
                      Dano {sortBy === "damage" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("firstKills")} className="font-bold hover:text-white">
                      FK {sortBy === "firstKills" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("clutchWins")} className="font-bold hover:text-white">
                      Clutch {sortBy === "clutchWins" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("mvp")} className="font-bold hover:text-white">
                      MVP {sortBy === "mvp" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                  <th className="p-2.5 text-right">
                    <button type="button" onClick={() => sort("rounds")} className="font-bold hover:text-white">
                      Rounds {sortBy === "rounds" ? (sortDir === "desc" ? "▼" : "▲") : ""}
                    </button>
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={15} className="p-8 text-center text-[#9CA3AF]">
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[14px]">Compilando estatísticas históricas das 7 Copas...</span>
                    <div className="w-64">
                      <Skel h={40} />
                    </div>
                  </div>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={15} className="p-8 text-center text-[#9CA3AF]">
                  Nenhum jogador encontrado com os filtros selecionados.
                </td>
              </tr>
            ) : (
              rows.map((row: any, idx: number) => {
                const photo = playerPhoto(row.name);
                return (
                  <tr key={row.id} className="border-t border-[#1F1F2E] tabular-nums hover:bg-[#1A1A24] transition">
                    <td className="p-2.5 font-bold text-[#9CA3AF]">{idx + 1}º</td>
                    <td className="p-2.5">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar
                          nickname={row.name}
                          size={32}
                          className="shrink-0"
                        />
                        <div className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => openCareer(row.id)}
                            className="font-bold text-white hover:text-[#0EA5E9] text-left transition underline decoration-[rgba(14,165,233,0.4)] underline-offset-2"
                            title={`Abrir perfil e carreira de ${row.name}`}
                          >
                            {row.name}
                          </button>
                          {row.awards && row.awards.length > 0 && (
                            <div className="historyPodiumStars" aria-label="Títulos e vices">
                              {row.awards.map((aw: any, aIdx: number) => (
                                <span
                                  key={aIdx}
                                  className={`historyPodiumStar ${aw.champion ? "gold" : "silver"}`}
                                  title={`${aw.champion ? "Campeão" : "Vice"} da ${aw.editionLabel}`}
                                >
                                  {aw.editionNum}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-2.5 text-center">
                      <span className="chip text-[11px] py-0.5 px-2">
                        {row.editionsCount} {row.editionsCount === 1 ? "Copa" : "Copas"}
                      </span>
                    </td>
                    <td className="p-2.5 text-center font-bold text-[#0EA5E9] bg-[rgba(14,165,233,0.04)]">
                      {row.leo3 ? row.leo3.toFixed(2) : (row.sourceRating ? row.sourceRating.toFixed(2) : "—")}
                    </td>
                    <td className="p-2.5 text-center font-bold text-[#F59E0B]">
                      {row.titles > 0 ? row.titles : "—"}
                    </td>
                    <td className="p-2.5 text-center font-bold text-[#CBD5E1]">
                      {row.runnerUps > 0 ? row.runnerUps : "—"}
                    </td>

                    {viewMode === "general" && (
                      <>
                        <td className="p-2.5 text-right font-medium">{row.kills?.toLocaleString("pt-BR") || 0}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.deaths?.toLocaleString("pt-BR") || 0}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.assists?.toLocaleString("pt-BR") || 0}</td>
                        <td className={`p-2.5 text-right font-bold ${row.kd >= 1.2 ? "text-[#10B981]" : row.kd < 1 ? "text-[#EF4444]" : "text-white"}`}>
                          {row.kd?.toFixed(2) || "0.00"}
                        </td>
                        <td className="p-2.5 text-right font-bold text-[#F3F4F6]">{row.adr?.toFixed(1) || "0.0"}</td>
                        <td className="p-2.5 text-right text-[#9CA3AF]">{row.kastPct ? `${row.kastPct.toFixed(1)}%` : "—"}</td>
                        <td className="p-2.5 text-right text-[#9CA3AF]">{row.hsPct ? `${row.hsPct.toFixed(1)}%` : "—"}</td>
                      </>
                    )}

                    {viewMode === "round" && (
                      <>
                        <td className="p-2.5 text-right font-medium">{row.killsPerRound?.toFixed(2) || "0.00"}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.deathsPerRound?.toFixed(2) || "0.00"}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.assistsPerRound?.toFixed(2) || "0.00"}</td>
                        <td className="p-2.5 text-right font-bold">{row.kd?.toFixed(2) || "0.00"}</td>
                        <td className="p-2.5 text-right font-bold text-[#F3F4F6]">{row.adr?.toFixed(1) || "0.0"}</td>
                      </>
                    )}

                    {viewMode === "cup" && (
                      <>
                        <td className="p-2.5 text-right font-medium">{row.killsPerEdition?.toFixed(1) || "0.0"}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.deathsPerEdition?.toFixed(1) || "0.0"}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.assistsPerEdition?.toFixed(1) || "0.0"}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.roundsPerEdition?.toFixed(1) || "0.0"}</td>
                        <td className="p-2.5 text-right font-bold">{row.kd?.toFixed(2) || "0.00"}</td>
                      </>
                    )}

                    {detailedTotals && (
                      <>
                        <td className="p-2.5 text-right font-medium">{row.damage?.toLocaleString("pt-BR") || 0}</td>
                        <td className="p-2.5 text-right font-medium">{row.firstKills || 0}</td>
                        <td className="p-2.5 text-right font-medium">{row.clutchWins || 0}</td>
                        <td className="p-2.5 text-right font-medium">{row.mvp || 0}</td>
                        <td className="p-2.5 text-right font-medium text-[#9CA3AF]">{row.rounds || 0}</td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Carreira do Jogador */}
      {selectedPlayerId && (
        <Modal open={true} onClose={closeCareer} title={`Carreira de ${careerData?.name || "Atleta"}`}>
          {careerLoading || !careerData ? (
            <div className="p-6">
              <Skel h={180} />
            </div>
          ) : (
            <div className="flex flex-col gap-5 p-1 max-h-[80vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F1F2E] pb-3">
                <div className="flex items-center gap-3">
                  <PlayerAvatar
                    nickname={careerData.name}
                    size={48}
                  />
                  <div>
                    <h3 className="font-display text-[22px] leading-tight text-white">{careerData.name}</h3>
                    <p className="text-[12px] text-[#9CA3AF]">
                      {careerData.editions?.length || 0} {careerData.editions?.length === 1 ? "Copa disputada" : "Copas disputadas"}
                      {careerData.aliases?.length > 1 && ` · Aliases: ${careerData.aliases.join(", ")}`}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  {careerData.totalTitles > 0 && (
                    <span className="cupAward champion">
                      <IconTrophy className="size-3 text-[#F59E0B]" />
                      {careerData.totalTitles} {careerData.totalTitles === 1 ? "Título" : "Títulos"}
                    </span>
                  )}
                  {careerData.totalRunnerUps > 0 && (
                    <span className="cupAward runnerUp">
                      <IconMedal className="size-3 text-[#CBD5E1]" />
                      {careerData.totalRunnerUps} {careerData.totalRunnerUps === 1 ? "Vice" : "Vices"}
                    </span>
                  )}
                  {careerData.totalMvps > 0 && (
                    <span className="cupAward mvp">
                      <IconStar className="size-3 text-[#A855F7]" />
                      {careerData.totalMvps} MVP
                    </span>
                  )}
                </div>
              </div>

              {/* Grid de Edições Disputadas */}
              <div className="profileCupGrid">
                {careerData.editions.map((ed: any) => {
                  const p = ed.stats;
                  const podiumRole = ed.awards.champion ? "champion" : ed.awards.runnerUp ? "runnerUp" : undefined;
                  return (
                    <article
                      key={ed.editionId}
                      className="profileCupCard flex flex-col justify-between"
                      data-podium={podiumRole}
                    >
                      <div className="flex flex-col gap-2">
                        <header className="flex items-center justify-between gap-2 border-b border-[#2D2D3D] pb-2">
                          <div>
                            <h4 className="font-display text-[17px] text-white leading-tight">{ed.editionLabel}</h4>
                            <span className="text-[11px] text-[#9CA3AF]">Nick na edição: {ed.name}</span>
                          </div>
                          {p.sourceRating && (
                            <span className="chip chip-cyan text-[11px] tabular-nums">
                              {Number(p.sourceRating).toFixed(2)} Rating
                            </span>
                          )}
                        </header>

                        {(ed.awards.champion || ed.awards.runnerUp || ed.awards.mvp) && (
                          <div className="cupAwardList">
                            {ed.awards.champion && (
                              <span className="cupAward champion">
                                <IconTrophy className="size-3 text-[#F59E0B]" /> Campeão Oficial
                              </span>
                            )}
                            {ed.awards.runnerUp && (
                              <span className="cupAward runnerUp">
                                <IconMedal className="size-3 text-[#CBD5E1]" /> Vice-campeão
                              </span>
                            )}
                            {ed.awards.mvp && (
                              <span className="cupAward mvp">
                                <IconStar className="size-3 text-[#A855F7]" /> MVP da Edição
                              </span>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-2 text-center text-[12px] tabular-nums pt-1">
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">K / D / A</span>
                            <span className="font-bold text-white">{p.kills || 0} / {p.deaths || 0} / {p.assists || 0}</span>
                          </div>
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">K/D</span>
                            <span className="font-bold text-[#10B981]">{p.kd?.toFixed(2) || "0.00"}</span>
                          </div>
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">Rounds</span>
                            <span className="font-bold text-white">{p.rounds || 0}</span>
                          </div>
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">ADR</span>
                            <span className="font-bold text-[#F3F4F6]">{p.adr?.toFixed(1) || "0.0"}</span>
                          </div>
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">KAST%</span>
                            <span className="font-bold text-[#9CA3AF]">{p.kastPct ? `${p.kastPct.toFixed(1)}%` : "—"}</span>
                          </div>
                          <div className="rounded bg-[#0D0D12] p-1.5 border border-[#1F1F2E]">
                            <span className="text-[10px] uppercase text-[#9CA3AF] block">HS%</span>
                            <span className="font-bold text-[#9CA3AF]">{p.hsPct ? `${p.hsPct.toFixed(1)}%` : "—"}</span>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
