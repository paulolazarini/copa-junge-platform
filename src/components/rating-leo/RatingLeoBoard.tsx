"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { loadBoardInBrowser } from "@/lib/rating-leo/browser.mjs";
import { buildBoard, getMapRound } from "@/lib/rating-leo/aggregate.mjs";
import {
  extractWeaponKills,
  WEAPON_CATEGORIES,
  WEAPONS_CATALOG,
  getWeaponInfo,
  type WeaponKillRow,
  type WeaponCategory,
} from "@/lib/rating-leo/weapons";
import { RatingLeoChart, type RoundEvolution } from "./RatingLeoChart";
import { getPlayerPhoto } from "@/lib/cj-data";
import "@/styles/rating-leo.css";

type Num = number | null;
type Section =
  | "ranking"
  | "teams"
  | "players"
  | "weapons"
  | "pistol"
  | "standings"
  | "matches"
  | "utilities"
  | "impact"
  | "profile"
  | "map";

interface PlayerRow {
  id: string;
  name: string;
  team: string;
  maps: number;
  rounds: Num;
  kills: Num;
  deaths: Num;
  assists: Num;
  kd: Num;
  adr: Num;
  kast: Num;
  rating: Num;
  firstKills: Num;
  firstDeaths: Num;
  tradeKills: Num;
  tradeDeaths: Num;
  clutchWins: Num;
  clutchAttempts: Num;
  ecoKills: Num;
  ecoDeaths: Num;
  ecoDamage: Num;
  swing: Num;
  byMap: {
    sourceFile: string;
    map: string;
    rating: Num;
    kills: Num;
    deaths: Num;
    adr: Num;
    swing: Num;
    ecoKills: Num;
    sideDamage: Num;
  }[];
  evolution?: RoundEvolution[];
}

interface Board {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawMaps?: any[];
  mapCount: number;
  missingContext: boolean;
  extractionVersions: string[];
  ranking: PlayerRow[];
  teams: { name: string; maps: number; mapWins: number; roundsFor: Num; roundsAgainst: Num }[];
  weapons: { id: string; name: string; weapon: string; kills: Num }[];
  pistol: { id: string; name: string; kills: Num }[] | null;
  standings: {
    team: string;
    points: number;
    maps: number;
    wins: number;
    roundsFor: Num;
    roundsAgainst: Num;
    roundDiff: Num;
  }[];
  matches: {
    matchId: string;
    teamA: string;
    teamB: string;
    maps: { sourceFile: string; map: string; scoreA: Num; scoreB: Num; winner: string | null }[];
  }[];
  utilities: { id: string; name: string; team: string; throws: Num; damage: Num }[] | null;
  maps: {
    sourceFile: string;
    matchId: string;
    map: string;
    date: string | null;
    teamA: string;
    teamB: string;
    scoreA: Num;
    scoreB: Num;
    winner: string | null;
    rounds: Num;
    players: {
      id: string;
      name: string;
      team: string;
      rating: Num;
      kills: Num;
      deaths: Num;
      adr: Num;
      swing: Num;
      ecoKills: Num;
    }[];
    openings: { round: Num; killer: string | null; victim: string | null; winner: string | null }[] | null;
    killSpots: Num;
    deathSpots: Num;
  }[];
}

const SECTIONS: { id: Section; label: string }[] = [
  { id: "ranking", label: "Ranking" },
  { id: "teams", label: "Times" },
  { id: "players", label: "Jogadores" },
  { id: "weapons", label: "Abates por arma" },
  { id: "pistol", label: "Pistol" },
  { id: "standings", label: "Classificação" },
  { id: "matches", label: "Partidas" },
  { id: "utilities", label: "Utilidades" },
  { id: "impact", label: "Impacto" },
  { id: "profile", label: "Perfil" },
  { id: "map", label: "Detalhe de mapa" },
];

const TEAM_LOGOS: Record<string, string> = {
  "gnus gladiators": "/assets/teams/cj7/gnus-gladiators.png",
  gnus: "/assets/teams/cj7/gnus-gladiators.png",
  "sem xocah": "/assets/teams/cj7/semxocah.png",
  semxocah: "/assets/teams/cj7/semxocah.png",
  "natus vintchere": "/assets/teams/cj7/natus-vintchere.png",
  natus: "/assets/teams/cj7/natus-vintchere.png",
  refluxo: "/assets/teams/cj7/refluxo.png",
  refx: "/assets/teams/cj7/refluxo.png",
  pina: "/assets/teams/cj7/pina.png",
  "pina gaming": "/assets/teams/cj7/pina.png",
  luminoia: "/assets/teams/cj7/luminoia.png",
  "luminoia gaming": "/assets/teams/cj7/luminoia.png",
};

export function getTeamLogo(team: string | null | undefined): string {
  if (!team) return "";
  const raw = team.toLowerCase().trim();
  if (TEAM_LOGOS[raw]) return TEAM_LOGOS[raw];
  if (raw.includes("gladiator") || raw.includes("gnus") || raw.includes("iagolas")) {
    return "/assets/teams/cj7/gnus-gladiators.png";
  }
  if (raw.includes("xocah") || raw.includes("semxocah") || raw.includes("imb4")) {
    return "/assets/teams/cj7/semxocah.png";
  }
  if (raw.includes("vintchere") || raw.includes("natus") || raw.includes("jubalecsttv")) {
    return "/assets/teams/cj7/natus-vintchere.png";
  }
  if (raw.includes("refluxo") || raw.includes("refx") || raw.includes("daftzera")) {
    return "/assets/teams/cj7/refluxo.png";
  }
  if (raw.includes("pina") || raw.includes("lbasqueira")) {
    return "/assets/teams/cj7/pina.png";
  }
  if (raw.includes("luminoia") || raw.includes("umone1")) {
    return "/assets/teams/cj7/luminoia.png";
  }
  return "";
}

function renderPlayerName(name: string) {
  const photo = getPlayerPhoto(name);
  return (
    <div className="leo-player-cell">
      <img
        src={photo}
        alt=""
        className="leo-avatar-img"
        width={26}
        height={26}
        loading="lazy"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = "none";
        }}
      />
      <span>{name}</span>
    </div>
  );
}

function renderTeamName(team: string) {
  const logo = getTeamLogo(team);
  return (
    <div className="leo-team-cell">
      {logo && (
        <img
          src={logo}
          alt=""
          className="leo-team-logo"
          width={20}
          height={20}
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />
      )}
      <span>{team}</span>
    </div>
  );
}

function cell(value: Num, digits = 0) {
  if (value == null) return <span className="leo-nd">N/D</span>;
  return value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function Table({
  caption,
  head,
  rows,
}: {
  caption: string;
  head: string[];
  rows: (string | Num | ReactNode)[][];
}) {
  return (
    <div className="leo-table-wrap">
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={index}>
                {row.map((value, cellIndex) => (
                  <td key={cellIndex} className={cellIndex === 0 ? "leo-name" : undefined}>
                    {typeof value === "number" || value == null
                      ? cell(value as Num, cellIndex === 0 ? 0 : 0)
                      : value}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={head.length} style={{ textAlign: "center", color: "var(--text-secondary)", padding: "28px" }}>
                Nada neste recorte.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

const ROUND_PILLS = [
  { id: "all", label: "Todas" },
  { id: "R1", label: "R1" },
  { id: "R2", label: "R2" },
  { id: "R3", label: "R3" },
  { id: "R4", label: "R4" },
  { id: "R5", label: "R5" },
];

export function RatingLeoBoard() {
  const [board, setBoard] = useState<Board | null>(null);
  const [section, setSection] = useState<Section>("ranking");
  const [query, setQuery] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [sourceFile, setSourceFile] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);

  // Global visual filters (persist across all tabs)
  const [filterTeam, setFilterTeam] = useState<string>("all");
  const [filterPlayer, setFilterPlayer] = useState<string>("all");
  const [filterRound, setFilterRound] = useState<string>("all"); // "all", "R1", "R2", "R3", "R4", "R5"

  // Weapons tab filters
  const [weaponCategory, setWeaponCategory] = useState<string>("all");
  const [selectedWeapons, setSelectedWeapons] = useState<Set<string>>(new Set());

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const next = await loadBoardInBrowser();
      setBoard(next);
      fetch("/api/rating-leo?action=sync").catch(() => {});
    } catch {
      // noop
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    let live = true;
    loadBoardInBrowser()
      .then((next) => {
        if (!live) return;
        setBoard(next);
        setPlayerId(next.ranking[0]?.id || "");
        setSourceFile(next.maps[0]?.sourceFile || "");
      })
      .catch(() => {
        if (live)
          setBoard({
            rawMaps: [],
            mapCount: 0,
            missingContext: false,
            extractionVersions: [],
            ranking: [],
            teams: [],
            weapons: [],
            pistol: null,
            standings: [],
            matches: [],
            utilities: null,
            maps: [],
          });
      });
    return () => {
      live = false;
    };
  }, []);

  // Compute active board when filterRound is active
  const activeBoard = useMemo(() => {
    if (!board) return null;
    if (filterRound === "all") return board;

    const roundNum = parseInt(filterRound.replace("R", ""), 10);
    const raw = board.rawMaps || [];
    const filteredMaps = raw.filter((m) => getMapRound(m) === roundNum);
    if (!filteredMaps.length) return board;

    const recomputed = buildBoard(filteredMaps);
    return { ...recomputed, rawMaps: raw };
  }, [board, filterRound]);

  // Extract all weapon kills from real demos
  const allWeaponKills = useMemo<WeaponKillRow[]>(() => {
    if (!board?.rawMaps?.length) return [];
    return extractWeaponKills(board.rawMaps);
  }, [board]);

  // List of unique teams from board
  const teamOptions = useMemo(() => {
    if (!board) return [];
    const set = new Set<string>();
    board.teams.forEach((t) => set.add(t.name));
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [board]);

  // List of unique players from board (filtered by team if selected)
  const playerOptions = useMemo(() => {
    if (!board) return [];
    let list = board.ranking;
    if (filterTeam !== "all") {
      const ft = filterTeam.toLowerCase();
      list = list.filter((p) => p.team.toLowerCase() === ft || p.team.toLowerCase().includes(ft));
    }
    return list.map((p) => ({ id: p.id, name: p.name, team: p.team })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [board, filterTeam]);

  // Reset player filter if team changes and selected player isn't in that team
  useEffect(() => {
    if (filterPlayer !== "all" && filterTeam !== "all") {
      const match = playerOptions.some((p) => p.name === filterPlayer);
      if (!match) setFilterPlayer("all");
    }
  }, [filterTeam, filterPlayer, playerOptions]);

  // Auto-switch profile tab when filterPlayer changes
  useEffect(() => {
    if (filterPlayer !== "all" && board) {
      const found = board.ranking.find((p) => p.name === filterPlayer);
      if (found) setPlayerId(found.id);
    }
  }, [filterPlayer, board]);

  // Clear all global filters
  const handleClearAllFilters = () => {
    setFilterTeam("all");
    setFilterPlayer("all");
    setFilterRound("all");
    setWeaponCategory("all");
    setSelectedWeapons(new Set());
    setQuery("");
  };

  // Filter ranking rows based on active global filters + search query
  const filteredRanking = useMemo(() => {
    if (!activeBoard) return [];
    let list = activeBoard.ranking;
    if (filterTeam !== "all") {
      const ft = filterTeam.toLowerCase();
      list = list.filter((p) => p.team.toLowerCase() === ft || p.team.toLowerCase().includes(ft));
    }
    if (filterPlayer !== "all") {
      list = list.filter((p) => p.name === filterPlayer);
    }
    const q = query.trim().toLocaleLowerCase("pt-BR");
    if (q) {
      list = list.filter(
        (row) =>
          row.name.toLocaleLowerCase("pt-BR").includes(q) ||
          row.team.toLocaleLowerCase("pt-BR").includes(q)
      );
    }
    return list;
  }, [activeBoard, filterTeam, filterPlayer, query]);

  // Filter teams tab
  const filteredTeams = useMemo(() => {
    if (!activeBoard) return [];
    if (filterTeam === "all") return activeBoard.teams;
    const ft = filterTeam.toLowerCase();
    return activeBoard.teams.filter((t) => t.name.toLowerCase() === ft || t.name.toLowerCase().includes(ft));
  }, [activeBoard, filterTeam]);

  // Filter pistol tab
  const filteredPistol = useMemo(() => {
    if (!activeBoard?.pistol) return null;
    let list = activeBoard.pistol;
    if (filterPlayer !== "all") {
      list = list.filter((p) => p.name === filterPlayer);
    }
    if (filterTeam !== "all") {
      const ft = filterTeam.toLowerCase();
      const teamPlayers = new Set(
        activeBoard.ranking
          .filter((p) => p.team.toLowerCase() === ft || p.team.toLowerCase().includes(ft))
          .map((p) => p.name)
      );
      list = list.filter((p) => teamPlayers.has(p.name));
    }
    return list;
  }, [activeBoard, filterTeam, filterPlayer]);

  // Filter matches tab
  const filteredMatches = useMemo(() => {
    if (!activeBoard) return [];
    if (filterTeam === "all") return activeBoard.matches;
    const ft = filterTeam.toLowerCase();
    return activeBoard.matches.filter(
      (m) =>
        m.teamA.toLowerCase() === ft ||
        m.teamB.toLowerCase() === ft ||
        m.teamA.toLowerCase().includes(ft) ||
        m.teamB.toLowerCase().includes(ft)
    );
  }, [activeBoard, filterTeam]);

  // Filter standings tab
  const filteredStandings = useMemo(() => {
    if (!activeBoard) return [];
    if (filterTeam === "all") return activeBoard.standings;
    const ft = filterTeam.toLowerCase();
    return activeBoard.standings.filter((s) => s.team.toLowerCase() === ft || s.team.toLowerCase().includes(ft));
  }, [activeBoard, filterTeam]);

  // Filter utilities tab
  const filteredUtilities = useMemo(() => {
    if (!activeBoard?.utilities) return null;
    let list = activeBoard.utilities;
    if (filterTeam !== "all") {
      const ft = filterTeam.toLowerCase();
      list = list.filter((u) => u.team.toLowerCase() === ft || u.team.toLowerCase().includes(ft));
    }
    if (filterPlayer !== "all") {
      list = list.filter((u) => u.name === filterPlayer);
    }
    return list;
  }, [activeBoard, filterTeam, filterPlayer]);

  // Weapon cards in the visual grid: calculates real total kills filtered by global filters
  const weaponCardStats = useMemo(() => {
    const killsByWeapon = new Map<string, number>();

    for (const r of allWeaponKills) {
      if (filterTeam !== "all" && !r.team.toLowerCase().includes(filterTeam.toLowerCase())) continue;
      if (filterPlayer !== "all" && r.player !== filterPlayer) continue;
      if (filterRound !== "all" && r.round !== filterRound) continue;
      killsByWeapon.set(r.weaponId, (killsByWeapon.get(r.weaponId) || 0) + r.kills);
    }

    // Build card stats for all weapons with kills or in catalog
    const cards: { id: string; name: string; category: WeaponCategory; image: string; kills: number }[] = [];
    for (const [wid, winfo] of Object.entries(WEAPONS_CATALOG)) {
      const kills = killsByWeapon.get(wid) || 0;
      if (kills > 0 || killsByWeapon.has(wid)) {
        cards.push({ ...winfo, kills });
      }
    }

    // Sort cards by kills descending
    return cards.sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name, "pt-BR"));
  }, [allWeaponKills, filterTeam, filterPlayer, filterRound]);

  // Cards visible according to category pill
  const visibleWeaponCards = useMemo(() => {
    if (weaponCategory === "all") return weaponCardStats;
    return weaponCardStats.filter((w) => w.category === weaponCategory);
  }, [weaponCardStats, weaponCategory]);

  // Weapon rows for the detailed table
  const filteredWeaponRows = useMemo(() => {
    const base = allWeaponKills.filter((r) => {
      if (filterTeam !== "all" && !r.team.toLowerCase().includes(filterTeam.toLowerCase())) return false;
      if (filterPlayer !== "all" && r.player !== filterPlayer) return false;
      if (filterRound !== "all" && r.round !== filterRound) return false;
      if (weaponCategory !== "all" && r.category !== weaponCategory) return false;
      if (selectedWeapons.size > 0 && !selectedWeapons.has(r.weaponId)) return false;
      return true;
    });

    // When "TODAS" is selected in rounds, sum kills across all rounds per player & weapon
    if (filterRound === "all") {
      const aggMap = new Map<string, WeaponKillRow>();
      for (const row of base) {
        const key = `${row.player}__${row.weaponId}`;
        const existing = aggMap.get(key);
        if (existing) {
          existing.kills += row.kills;
        } else {
          aggMap.set(key, {
            ...row,
            round: "Todas",
          });
        }
      }
      return Array.from(aggMap.values()).sort(
        (a, b) => b.kills - a.kills || a.player.localeCompare(b.player, "pt-BR")
      );
    }

    return base;
  }, [allWeaponKills, filterTeam, filterPlayer, filterRound, weaponCategory, selectedWeapons]);

  // Toggle selection on a weapon card
  const toggleWeapon = (weaponId: string) => {
    setSelectedWeapons((prev) => {
      const next = new Set(prev);
      if (next.has(weaponId)) next.delete(weaponId);
      else next.add(weaponId);
      return next;
    });
  };

  if (!board || !activeBoard) {
    return (
      <section className="leo-board" id="rating-leo-main">
        <h1 id="rating-leo-title">Rating Léo</h1>
        <p className="leo-lead">Carregando as demos.</p>
      </section>
    );
  }

  const player = activeBoard.ranking.find((row) => row.id === playerId) || activeBoard.ranking[0];
  const map = activeBoard.maps.find((row) => row.sourceFile === sourceFile) || activeBoard.maps[0];

  return (
    <section className="leo-board" id="rating-leo-main" aria-labelledby="rating-leo-title">
      <header>
        <h1 id="rating-leo-title">Rating Léo</h1>
        <p className="leo-lead">
          Números das demos oficiais, no padrão do painel SiteStats. Onde a extração não mandou o campo,
          aparece N/D. Isso não é zero e não é a tabela de Stats.
        </p>
      </header>

      <div className="leo-meta" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
        <span>
          {activeBoard.mapCount} mapa{activeBoard.mapCount === 1 ? "" : "s"}
          {activeBoard.extractionVersions.length ? ` · ${activeBoard.extractionVersions.join(", ")}` : ""}
        </span>
        <span aria-hidden="true" style={{ color: "var(--border-default)" }}>
          ·
        </span>
        <button
          type="button"
          className="leo-link"
          onClick={handleSync}
          disabled={isSyncing}
          style={{ fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "4px" }}
          aria-label="Sincronizar estatísticas do SiteStats"
        >
          {isSyncing ? "Sincronizando..." : "↻ Sincronizar dados do SiteStats"}
        </button>
      </div>

      {activeBoard.missingContext ? (
        <p className="leo-note">
          Parte do contexto (swing, eco e dano por lado) não veio na extração. N/D fica no lugar, sem completar
          com zero.
        </p>
      ) : null}

      {/* ========================================================================
          BARRA DE FILTROS GLOBAIS VISUAIS (PERSISTE EM TODAS AS ABAS)
          ======================================================================== */}
      <section className="filter-panel" aria-label="Filtros globais do Rating Léo">
        <div className="filter-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span className="leo-chip leo-chip-cyan">Filtros Globais</span>
            <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
              Time, Jogador e Rodada aplicam-se instantaneamente em todas as abas.
            </span>
          </div>
          <button className="btn-clear" id="btnClearAll" type="button" onClick={handleClearAllFilters}>
            Limpar todos os filtros
          </button>
        </div>

        <div className="filter-grid">
          {/* 1. Time Select Dropdown */}
          <div className="filter-group">
            <label className="filter-label" htmlFor="selTeam">
              Time
            </label>
            <select
              className="filter-select"
              id="selTeam"
              value={filterTeam}
              onChange={(e) => setFilterTeam(e.target.value)}
            >
              <option value="all">Todos os times ({teamOptions.length} equipes)</option>
              {teamOptions.map((teamName) => (
                <option key={teamName} value={teamName}>
                  {teamName}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Jogador Select Dropdown (filtrado por time) */}
          <div className="filter-group">
            <label className="filter-label" htmlFor="selPlayer">
              Jogador
            </label>
            <select
              className="filter-select"
              id="selPlayer"
              value={filterPlayer}
              onChange={(e) => setFilterPlayer(e.target.value)}
            >
              <option value="all">
                Todos os jogadores {filterTeam !== "all" ? `(${playerOptions.length} do time)` : ""}
              </option>
              {playerOptions.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name} {filterTeam === "all" ? `(${p.team})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Rodada Selector Pills */}
          <div className="filter-group">
            <span className="filter-label">Rodada</span>
            <div className="round-pills" id="roundPills" role="tablist" aria-label="Seletor de rodadas">
              {ROUND_PILLS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`pill-btn ${filterRound === r.id ? "active" : ""}`}
                  onClick={() => setFilterRound(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTIONS TABS */}
      <div className="leo-sections" role="tablist" aria-label="Seções do Rating Léo">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={section === item.id}
            aria-pressed={section === item.id}
            onClick={() => setSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="leo-content-pane" key={section}>
        {/* RANKING & PLAYERS */}
        {section === "ranking" || section === "players" ? (
          <>
            <div className="leo-toolbar">
              <label>
                Buscar
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Jogador ou time"
                />
              </label>
            </div>
            <Table
              caption="Ranking de jogadores"
              head={["Jogador", "Time", "Rating", "K", "D", "ADR", "KAST", "Swing"]}
              rows={filteredRanking.map((row) => [
                renderPlayerName(row.name),
                renderTeamName(row.team),
                cell(row.rating, 2),
                cell(row.kills),
                cell(row.deaths),
                cell(row.adr, 1),
                cell(row.kast, 1),
                cell(row.swing, 2),
              ])}
            />
          </>
        ) : null}

        {/* TEAMS */}
        {section === "teams" ? (
          <Table
            caption="Times"
            head={["Time", "Mapas", "Mapas vencidos", "Rounds a favor", "Rounds contra"]}
            rows={filteredTeams.map((row) => [
              renderTeamName(row.name),
              row.maps,
              row.mapWins,
              cell(row.roundsFor),
              cell(row.roundsAgainst),
            ])}
          />
        ) : null}

        {/* WEAPONS: VISUAL WEAPON SELECTOR + KILL BREAKDOWN TABLE */}
        {section === "weapons" ? (
          <>
            {/* Visual Weapon Selector Section */}
            <section className="weapon-picker-card" aria-label="Seletor visual de armas CS2">
              <div className="picker-top">
                <div>
                  <h2 className="section-title">SELETOR VISUAL DE ARMAS</h2>
                  <span style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                    Armas com abates registrados nas demos oficiais da Copa Junge 7
                  </span>
                </div>
                <div className="cat-pills" role="tablist" aria-label="Categorias de armas">
                  {WEAPON_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`cat-btn ${weaponCategory === cat.id ? "active" : ""}`}
                      onClick={() => setWeaponCategory(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="weapon-grid" id="weaponGrid">
                {visibleWeaponCards.map((w) => {
                  const isSelected = selectedWeapons.has(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className={`weapon-tile ${isSelected ? "selected" : ""}`}
                      onClick={() => toggleWeapon(w.id)}
                    >
                      <div className="weapon-img-wrap">
                        <img src={w.image} alt={w.name} loading="lazy" />
                      </div>
                      <div className="weapon-meta">
                        <span className="weapon-name">{w.name}</span>
                        <span className="weapon-kills tabular">{w.kills}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Table Card */}
            <section className="table-card" aria-label="Tabela detalhada de abates por arma">
              <div className="table-head-bar">
                <div className="table-head-bar-left">
                  <span className="leo-chip leo-chip-orange tabular">{filteredWeaponRows.length} registros</span>
                  {selectedWeapons.size > 0 && (
                    <button
                      type="button"
                      className="leo-link"
                      style={{ fontSize: "12px", color: "var(--color-hud-cyan)" }}
                      onClick={() => setSelectedWeapons(new Set())}
                    >
                      Limpar seleção de armas ({selectedWeapons.size})
                    </button>
                  )}
                </div>
              </div>
              <div className="leo-table-wrap">
                <table>
                  <caption className="sr-only">Abates por arma detalhados</caption>
                  <thead>
                    <tr>
                      <th scope="col">Jogador</th>
                      <th scope="col">Time</th>
                      <th scope="col">Rodada</th>
                      <th scope="col">Arma</th>
                      <th scope="col" className="num">
                        Abates
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWeaponRows.length ? (
                      filteredWeaponRows.map((r, i) => (
                        <tr key={`${r.player}-${r.round}-${r.weaponId}-${i}`}>
                          <td>{renderPlayerName(r.player)}</td>
                          <td>{renderTeamName(r.team)}</td>
                          <td>
                            <span className="leo-chip">{r.round}</span>
                          </td>
                          <td>
                            <div className="weapon-cell">
                              <img src={r.weaponImage} alt="" loading="lazy" />
                              <span>{r.weaponName}</span>
                            </div>
                          </td>
                          <td
                            className="num tabular"
                            style={{
                              fontFamily: "var(--font-display)",
                              fontSize: "22px",
                              color: "var(--color-faceit-orange)",
                            }}
                          >
                            {r.kills}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={5}
                          style={{ textAlign: "center", color: "var(--text-secondary)", padding: "28px" }}
                        >
                          Nenhum abate encontrado para essa combinação de filtros.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}

        {/* PISTOL */}
        {section === "pistol" ? (
          filteredPistol ? (
            <Table
              caption="Rounds pistol"
              head={["Jogador", "Abates nos rounds 1 e 13"]}
              rows={filteredPistol.map((row) => [renderPlayerName(row.name), cell(row.kills)])}
            />
          ) : (
            <p className="leo-empty">N/D. Esta leva de demos não trouxe os abates por round.</p>
          )
        ) : null}

        {/* STANDINGS */}
        {section === "standings" ? (
          <Table
            caption="Classificação pelos mapas importados"
            head={["Time", "Pontos", "Mapas", "Vitórias", "Saldo de rounds"]}
            rows={filteredStandings.map((row) => [
              renderTeamName(row.team),
              row.points,
              row.maps,
              row.wins,
              cell(row.roundDiff),
            ])}
          />
        ) : null}

        {/* MATCHES */}
        {section === "matches" ? (
          <div className="leo-table-wrap">
            <table>
              <caption className="sr-only">Confrontos</caption>
              <thead>
                <tr>
                  <th scope="col">Confronto</th>
                  <th scope="col">Mapa</th>
                  <th scope="col">Placar</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatches.flatMap((series) =>
                  series.maps.map((item: any) => (
                    <tr key={item.sourceFile}>
                      <td className="leo-name">
                        <div className="leo-team-cell">
                          {renderTeamName(series.teamA)}
                          <span style={{ color: "var(--text-muted)", marginInline: 4 }}>×</span>
                          {renderTeamName(series.teamB)}
                        </div>
                      </td>
                      <td>{item.map}</td>
                      <td>
                        {item.scoreA ?? "N/D"} × {item.scoreB ?? "N/D"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : null}

        {/* UTILITIES */}
        {section === "utilities" ? (
          filteredUtilities ? (
            <Table
              caption="Utilitárias lançadas e dano causado"
              head={["Jogador", "Time", "Granadas", "Dano"]}
              rows={filteredUtilities.map((row) => [
                renderPlayerName(row.name),
                renderTeamName(row.team),
                cell(row.throws),
                cell(row.damage),
              ])}
            />
          ) : (
            <p className="leo-empty">N/D. Esta extração não gerou dados de utilitárias.</p>
          )
        ) : null}

        {/* IMPACT */}
        {section === "impact" ? (
          <Table
            caption="Impacto por round e abates em eco"
            head={["Jogador", "Time", "Primeiros abates", "Primeiras mortes", "Abates em eco"]}
            rows={filteredRanking.map((row) => [
              renderPlayerName(row.name),
              renderTeamName(row.team),
              cell(row.firstKills),
              cell(row.firstDeaths),
              cell(row.ecoKills),
            ])}
          />
        ) : null}

        {/* PROFILE */}
        {section === "profile" && player ? (
          <>
            <div className="leo-toolbar">
              <label>
                Selecionar Jogador
                <select
                  value={player.id}
                  onChange={(event) => setPlayerId(event.target.value)}
                  aria-label="Selecionar jogador"
                >
                  {playerOptions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} ({row.team})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="leo-player-hero">
              <div className="leo-hero-identity">
                <img
                  src={getPlayerPhoto(player.name)}
                  alt=""
                  className="leo-hero-avatar"
                  width={64}
                  height={64}
                />
                <div className="leo-hero-meta">
                  <h2>{player.name}</h2>
                  <div className="leo-hero-team">
                    {getTeamLogo(player.team) && (
                      <img
                        src={getTeamLogo(player.team)}
                        alt=""
                        className="leo-team-logo"
                        width={20}
                        height={20}
                      />
                    )}
                    <span>{player.team}</span>
                  </div>
                </div>
              </div>

              <div className="leo-hero-stats">
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Rating Léo</span>
                  <span
                    className={`leo-stat-val ${
                      player.rating != null && player.rating >= 1.15
                        ? "high-rating"
                        : player.rating != null
                        ? "highlight"
                        : ""
                    }`}
                  >
                    {cell(player.rating, 2)}
                  </span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Mapas</span>
                  <span className="leo-stat-val">{player.maps}</span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">K / D</span>
                  <span className="leo-stat-val">
                    {cell(player.kills)} / {cell(player.deaths)}
                  </span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">ADR</span>
                  <span className="leo-stat-val">{cell(player.adr, 1)}</span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">KAST</span>
                  <span className="leo-stat-val">{cell(player.kast, 1)}%</span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Swing</span>
                  <span className="leo-stat-val">{cell(player.swing, 2)}</span>
                </div>
              </div>
            </div>

            <RatingLeoChart playerName={player.name} evolution={player.evolution || []} />

            <div style={{ marginTop: "32px" }}>
              <h3 className="leo-section-title" style={{ marginBottom: "14px" }}>
                Histórico de Mapas Disputados
              </h3>
              <Table
                caption="Mapas do jogador"
                head={["Mapa", "Rating", "K", "D", "ADR", "Swing", "Eco", "Dano no lado"]}
                rows={player.byMap.map((row: any) => [
                  row.map,
                  cell(row.rating, 2),
                  cell(row.kills),
                  cell(row.deaths),
                  cell(row.adr, 1),
                  cell(row.swing, 2),
                  cell(row.ecoKills, 1),
                  cell(row.sideDamage),
                ])}
              />
            </div>
          </>
        ) : null}

        {/* MAP DETAIL */}
        {section === "map" && map ? (
          <>
            <div className="leo-toolbar">
              <label>
                Selecionar Mapa
                <select
                  value={map.sourceFile}
                  onChange={(event) => setSourceFile(event.target.value)}
                  aria-label="Selecionar mapa"
                >
                  {activeBoard.maps.map((row) => (
                    <option key={row.sourceFile} value={row.sourceFile}>
                      {row.teamA} × {row.teamB} · {row.map}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="leo-player-hero">
              <div className="leo-hero-identity">
                <div className="leo-hero-meta">
                  <h2>{map.map.toUpperCase()}</h2>
                  <div className="leo-hero-team">
                    {getTeamLogo(map.teamA) && (
                      <img
                        src={getTeamLogo(map.teamA)}
                        alt=""
                        className="leo-team-logo"
                        width={20}
                        height={20}
                      />
                    )}
                    <span>{map.teamA}</span>
                    <strong style={{ marginInline: 6, color: "var(--color-hud-cyan)" }}>
                      {map.scoreA ?? "N/D"} × {map.scoreB ?? "N/D"}
                    </strong>
                    {getTeamLogo(map.teamB) && (
                      <img
                        src={getTeamLogo(map.teamB)}
                        alt=""
                        className="leo-team-logo"
                        width={20}
                        height={20}
                      />
                    )}
                    <span>{map.teamB}</span>
                  </div>
                </div>
              </div>

              <div className="leo-hero-stats">
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Vencedor</span>
                  <span className="leo-stat-val highlight">{map.winner || "N/D"}</span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Pontos de Abate</span>
                  <span className="leo-stat-val">{map.killSpots == null ? "N/D" : map.killSpots}</span>
                </div>
                <div className="leo-stat-pill-group">
                  <span className="leo-stat-label">Mortes Posicionadas</span>
                  <span className="leo-stat-val">{map.deathSpots == null ? "N/D" : map.deathSpots}</span>
                </div>
              </div>
            </div>

            <Table
              caption="Jogadores do mapa"
              head={["Jogador", "Time", "Rating", "K", "D", "ADR", "Swing"]}
              rows={map.players.map((row: any) => [
                renderPlayerName(row.name),
                renderTeamName(row.team),
                cell(row.rating, 2),
                cell(row.kills),
                cell(row.deaths),
                cell(row.adr, 1),
                cell(row.swing, 2),
              ])}
            />
            {map.openings ? (
              <div style={{ marginTop: "32px" }}>
                <h3 className="leo-section-title" style={{ marginBottom: "14px" }}>
                  Aberturas por Round (First Bloods)
                </h3>
                <Table
                  caption="Aberturas do mapa"
                  head={["Round", "Abate", "Morte", "Vencedor"]}
                  rows={map.openings.map((row: any) => [
                    row.round ?? "N/D",
                    row.killer ? renderPlayerName(row.killer) : "N/D",
                    row.victim ? renderPlayerName(row.victim) : "N/D",
                    row.winner || "N/D",
                  ])}
                />
              </div>
            ) : (
              <p className="leo-empty" style={{ marginTop: "24px" }}>Aberturas por round: N/D.</p>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
