// scripts/extract-copa-junge-history.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const BASE_URL = 'https://www.statscj.com';

async function fetchJSON(endpoint, retries = 3) {
  const url = `${BASE_URL}${endpoint}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[Fetch] GET ${url} (attempt ${attempt})`);
      const res = await fetch(url, { headers: { 'User-Agent': 'SimuladorCJ-Bot/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn(`  Warning fetching ${url}: ${err.message}`);
      if (attempt === retries) return null;
      await new Promise(r => setTimeout(r, 1000 * attempt));
    }
  }
}

// Lineups extracted directly from statscj client chunk
const TEAMS_CJ5 = [
  { id: "9g", name: "9G", logo: "/assets/teams/9g-stream.png", captain: "rhandreco", players: ["rhandreco", "umone1", "L1TTLE-xddd", "nansch", "pablitanus"] },
  { id: "tiltality", name: "Tiltality", logo: "/assets/teams/tiltality-stream.png", captain: "MESS1ASf", players: ["MESS1ASf", "Mromanino", "pedronnnnN", "Leo1800", "Matheusgsr1"] },
  { id: "b8ados", name: "B8ados", logo: "/assets/teams/b8ados-stream.png", captain: "LEON1D4S", players: ["LEON1D4S", "tohru_sc", "QGZERA", "SnalpinhA", "NegaoReinert"] },
  { id: "mauz", name: "Mauz em Esports", logo: "/assets/teams/mauz-stream.png", captain: "bobz1k4hs", players: ["bobz1k4hs", "dhigo92", "daftzera", "_hoTz", "BITENCOURT95"] },
  { id: "eternal-f", name: "Eternal F", logo: "/assets/teams/eternal-stream.png", captain: "JapaMarley", players: ["JapaMarley", "meneziis", "jungee-", "caiosergioo", "CapVane"] },
  { id: "t0t0nation", name: "t0t0NATION", logo: "/assets/teams/t0t0NATION-stream.png", captain: "Roxu__", players: ["Roxu__", "iAgoLas", "DEDS5", "Cissuu", "mateustoto"] },
  { id: "5dbad", name: "5DBad", logo: "/assets/teams/5dbad-stream.png", captain: "imb4", players: ["imb4", "PiMPauMMMM", "pedr0bear", "Jubale", "Caopiroto"] }
];

const STANDINGS_CJ5 = [
  { position: 1, team: "9G", pts: 13, wins: 4, draws: 1, losses: 1, roundDiff: 42, qualified: "semis" },
  { position: 2, team: "Tiltality", pts: 11, wins: 3, draws: 2, losses: 1, roundDiff: 11, qualified: "semis" },
  { position: 3, team: "B8ados", pts: 10, wins: 3, draws: 1, losses: 2, roundDiff: 16, qualified: "quarters" },
  { position: 4, team: "Mauz em Esports", pts: 9, wins: 2, draws: 3, losses: 1, roundDiff: 17, qualified: "quarters" },
  { position: 5, team: "Eternal F", pts: 8, wins: 2, draws: 2, losses: 2, roundDiff: 2, qualified: "quarters" },
  { position: 6, team: "5DBad", pts: 4, wins: 1, draws: 1, losses: 4, roundDiff: -41, qualified: "quarters" },
  { position: 7, team: "t0t0NATION", pts: 2, wins: 0, draws: 2, losses: 4, roundDiff: -47, qualified: "eliminated" }
];

const PLAYOFFS_CJ5 = {
  quarterFinals: [
    {
      label: "Quarta de Final 1",
      teamA: "5DBad",
      teamB: "B8ados",
      scoreA: 2,
      scoreB: 1,
      status: "done",
      winner: "5DBad",
      maps: [
        { mapNumber: 1, scoreA: 2, scoreB: 13, faceitUrl: "https://www.faceit.com/en/cs2/room/1-8da33025-14b4-44b4-9ac0-5c7bf8ead043" },
        { mapNumber: 2, scoreA: 13, scoreB: 2, faceitUrl: "https://www.faceit.com/en/cs2/room/1-8da33025-14b4-44b4-9ac0-5c7bf8ead043" },
        { mapNumber: 3, scoreA: 13, scoreB: 11, faceitUrl: "https://www.faceit.com/en/cs2/room/1-8da33025-14b4-44b4-9ac0-5c7bf8ead043" }
      ]
    },
    {
      label: "Quarta de Final 2",
      teamA: "Eternal F",
      teamB: "Mauz em Esports",
      scoreA: 0,
      scoreB: 2,
      status: "done",
      winner: "Mauz em Esports",
      maps: [
        { mapNumber: 1, scoreA: 15, scoreB: 19, faceitUrl: "https://www.faceit.com/en/cs2/room/1-80453f35-1907-4a78-912a-f6e76e8afcc7" },
        { mapNumber: 2, scoreA: 14, scoreB: 16, faceitUrl: "https://www.faceit.com/en/cs2/room/1-80453f35-1907-4a78-912a-f6e76e8afcc7" }
      ]
    }
  ],
  semiFinals: [
    {
      label: "Semifinal 1",
      teamA: "Tiltality",
      teamB: "Mauz em Esports",
      scoreA: 2,
      scoreB: 1,
      status: "done",
      winner: "Tiltality",
      maps: [
        { mapNumber: 1, scoreA: 20, scoreB: 22, faceitUrl: "https://www.faceit.com/en/cs2/room/1-708a67f7-f560-4cac-91a6-9e4aa1edb5f2" },
        { mapNumber: 2, scoreA: 13, scoreB: 9, faceitUrl: "https://www.faceit.com/en/cs2/room/1-708a67f7-f560-4cac-91a6-9e4aa1edb5f2" },
        { mapNumber: 3, scoreA: 13, scoreB: 9, faceitUrl: "https://www.faceit.com/en/cs2/room/1-708a67f7-f560-4cac-91a6-9e4aa1edb5f2" }
      ]
    },
    {
      label: "Semifinal 2",
      teamA: "9G",
      teamB: "5DBad",
      scoreA: 2,
      scoreB: 0,
      status: "done",
      winner: "9G",
      maps: [
        { mapNumber: 1, scoreA: 13, scoreB: 4, faceitUrl: "https://www.faceit.com/en/cs2/room/1-8e84db91-e3f0-4cdd-871a-c03bf2315015" },
        { mapNumber: 2, scoreA: 13, scoreB: 6, faceitUrl: "https://www.faceit.com/en/cs2/room/1-8e84db91-e3f0-4cdd-871a-c03bf2315015" }
      ]
    }
  ],
  grandFinal: {
    label: "Grande Final",
    teamA: "9G",
    teamB: "Tiltality",
    scoreA: 2,
    scoreB: 0,
    status: "done",
    winner: "9G",
    maps: [
      { mapNumber: 1, mapName: "de_inferno", scoreA: 13, scoreB: 5, faceitUrl: "https://www.faceit.com/en/cs2/room/1-7b0e3c19-e249-4a9a-a60b-4c79a6d1fb2d" },
      { mapNumber: 2, mapName: "de_mirage", scoreA: 13, scoreB: 9, faceitUrl: "https://www.faceit.com/en/cs2/room/1-7b0e3c19-e249-4a9a-a60b-4c79a6d1fb2d" }
    ]
  }
};

const TEAMS_CJ6 = [
  { id: "cisseille", group: "A", name: "Olympique de Cisseille", logo: "/assets/teams/cisseille-hud.png", captain: "OC_MESS1ASF", players: ["OC_MESS1ASF", "polippera", "htnbc", "Cissuu", "NegaoReinert"] },
  { id: "shakhtar", group: "A", name: "Shakthar ToNext", logo: "/assets/teams/shakhtar-hud.png", captain: "Snoop-D0gg", players: ["Snoop-D0gg", "JapaMarley", "L1TTLE-xddd", "_hoTz", "bitzera_"] },
  { id: "lau", group: "A", name: "La U", logo: "/assets/teams/lau-hud.png", captain: "bobz1k4hs", players: ["bobz1k4hs", "daftzera", "Mromanino", "zzorkkk", "BReaC"] },
  { id: "jubentus", group: "A", name: "Jubentus", logo: "/assets/teams/jubentus-hud.png", captain: "Pauletovski", players: ["Pauletovski", "iAgoLas", "R1tzx", "Jubale", "pablitanus"] },
  { id: "pynarol", group: "B", name: "Pynarol", logo: "/assets/teams/pynarol-hud.png", captain: "rhandreco", players: ["rhandreco", "dhigo92", "gboorges", "jungee-", "widmann"] },
  { id: "qarabagre", group: "B", name: "Qarabağre", logo: "/assets/teams/qarabagre-hud.png", captain: "nollan9", players: ["nollan9", "tohru_sc", "pedr0bear", "QGZERA", "Matheusgsr1"] },
  { id: "olympcaios", group: "B", name: "Olympcaios", logo: "/assets/teams/olympcaios-hud.png", captain: "PiMPauMMMM", players: ["PiMPauMMMM", "ViniDrMM", "caiosergioo", "Leo1800", "MedzR"] },
  { id: "barcelona", group: "B", name: "Barcelona de Guardakill", logo: "/assets/teams/barcelona-hud.png", captain: "Roxu__", players: ["Roxu__", "LBasqueira", "umone1", "nansch", "SnalpinhA"] }
];

const STANDINGS_CJ6 = {
  groupA: [
    { position: 1, team: "Jubentus", matches: 3, wins: 3, draws: 0, losses: 0, roundDiff: 34, pts: 9, qualified: "upper_semis" },
    { position: 2, team: "La U", matches: 3, wins: 2, draws: 0, losses: 1, roundDiff: 9, pts: 6, qualified: "quarters" },
    { position: 3, team: "Olympique de Cisseille", matches: 3, wins: 1, draws: 0, losses: 2, roundDiff: -3, pts: 3, qualified: "quarters" },
    { position: 4, team: "Shakthar ToNext", matches: 3, wins: 0, draws: 0, losses: 3, roundDiff: -40, pts: 0, qualified: "eliminated" }
  ],
  groupB: [
    { position: 1, team: "Pynarol", matches: 3, wins: 1, draws: 2, losses: 0, roundDiff: 14, pts: 5, qualified: "upper_semis" },
    { position: 2, team: "Olympcaios", matches: 3, wins: 1, draws: 2, losses: 0, roundDiff: 5, pts: 5, qualified: "quarters" },
    { position: 3, team: "Qarabağre", matches: 3, wins: 0, draws: 2, losses: 1, roundDiff: -7, pts: 2, qualified: "quarters" },
    { position: 4, team: "Barcelona de Guardakill", matches: 3, wins: 0, draws: 2, losses: 1, roundDiff: -12, pts: 2, qualified: "eliminated" }
  ],
  tiebreakers: [
    {
      label: "Tiebreaker 1º/2º Lugar Grupo B",
      teamA: "Pynarol",
      teamB: "Olympcaios",
      scoreA: 1,
      scoreB: 0,
      maps: [{ mapNumber: 1, scoreA: 13, scoreB: 4, faceitUrl: "https://www.faceit.com/en/cs2/room/1-a73204bc-cc0e-4e76-9eca-09be2b8195d7" }]
    },
    {
      label: "Tiebreaker 3º/4º Lugar Grupo B",
      teamA: "Barcelona de Guardakill",
      teamB: "Qarabağre",
      scoreA: 1,
      scoreB: 0,
      maps: [{ mapNumber: 1, scoreA: 19, scoreB: 17, faceitUrl: "https://www.faceit.com/en/cs2/room/1-e432ed82-d56c-48d7-b9de-5d9f2c9532a2" }]
    }
  ]
};

const PLAYOFFS_CJ6 = {
  quarterFinals: [
    {
      label: "Quarta de Final 1 (2ºA vs 4ºB/Tiebreaker)",
      teamA: "La U",
      teamB: "Barcelona de Guardakill",
      scoreA: 2,
      scoreB: 1,
      status: "done",
      winner: "La U",
      maps: [
        { mapNumber: 1, scoreA: 13, scoreB: 6 },
        { mapNumber: 2, scoreA: 6, scoreB: 13 },
        { mapNumber: 3, scoreA: 13, scoreB: 11 }
      ]
    },
    {
      label: "Quarta de Final 2 (3ºA vs 2ºB)",
      teamA: "Olympique de Cisseille",
      teamB: "Olympcaios",
      scoreA: 2,
      scoreB: 1,
      status: "done",
      winner: "Olympique de Cisseille",
      maps: [
        { mapNumber: 1, scoreA: 16, scoreB: 12 },
        { mapNumber: 2, scoreA: 8, scoreB: 13 },
        { mapNumber: 3, scoreA: 13, scoreB: 6 }
      ]
    }
  ],
  upperSemiFinal: {
    label: "Upper Semifinal (1ºA vs 1ºB)",
    teamA: "Jubentus",
    teamB: "Pynarol",
    scoreA: 1,
    scoreB: 2,
    status: "done",
    winner: "Pynarol",
    maps: [
      { mapNumber: 1, scoreA: 13, scoreB: 16 },
      { mapNumber: 2, scoreA: 13, scoreB: 7 },
      { mapNumber: 3, scoreA: 11, scoreB: 13 }
    ]
  },
  lowerSemiFinal: [
    {
      label: "Lower Semifinal 1 (La U vs Olympique de Cisseille)",
      teamA: "La U",
      teamB: "Olympique de Cisseille",
      scoreA: 1,
      scoreB: 2,
      status: "done",
      winner: "Olympique de Cisseille",
      maps: [
        { mapNumber: 1, scoreA: 11, scoreB: 13 },
        { mapNumber: 2, scoreA: 13, scoreB: 10 },
        { mapNumber: 3, scoreA: 5, scoreB: 13 }
      ]
    },
    {
      label: "Consolação / Final Lower (Jubentus vs Olympique de Cisseille)",
      teamA: "Jubentus",
      teamB: "Olympique de Cisseille",
      scoreA: 2,
      scoreB: 0,
      status: "done",
      winner: "Jubentus",
      maps: [
        { mapNumber: 1, scoreA: 16, scoreB: 13 },
        { mapNumber: 2, scoreA: 13, scoreB: 6 }
      ]
    }
  ],
  grandFinal: {
    label: "Grande Final (Upper Champion vs Lower Champion)",
    teamA: "Pynarol",
    teamB: "Jubentus",
    scoreA: 2,
    scoreB: 1,
    status: "done",
    winner: "Pynarol",
    maps: [
      { mapNumber: 1, scoreA: 16, scoreB: 13 },
      { mapNumber: 2, scoreA: 14, scoreB: 16 },
      { mapNumber: 3, scoreA: 19, scoreB: 17 }
    ]
  }
};

// CJ7 Structure
const TEAMS_CJ7 = [
  { id: "jubalecsttv", name: "JubalecsTTV", pr: 5568, captain: "JubalecsTTV", logo: "/assets/teams/cj7/semxocah.png", players: ["rhandreco", "JubalecsTTV", "L1TTLE-xddd", "caiosergioo", "zorKk"] },
  { id: "iagolas", name: "iAgoLas", pr: 5544, captain: "iAgoLas", logo: "/assets/teams/cj7/luminoia.png", players: ["nollan9", "iAgoLas", "R1tzx", "Cissuu", "KgAdOo"] },
  { id: "imb4", name: "imb4", pr: 5532, captain: "imb4", logo: "/assets/teams/cj7/refluxo.png", players: ["LEON1D4S", "polippera", "imb4", "jungee-", "MedzR"] },
  { id: "daftzera", name: "daftzera", pr: 5531, captain: "daftzera", logo: "/assets/teams/cj7/pina.png", players: ["Pauletovski", "Mromanino", "daftzera", "pedr0bear", "mwtheus"] },
  { id: "lbasqueira", name: "LBasqueira", pr: 5514, captain: "LBasqueira", logo: "/assets/teams/cj7/natus-vintchere.png", players: ["bobz1k4hs", "Snoop-D0gg", "LBasqueira", "_hoTz", "SnalpinhA"] },
  { id: "umone1", name: "umone1", pr: 5449, captain: "umone1", logo: "/assets/teams/cj7/gnus-gladiators.png", players: ["Roxu__", "umone1", "tohru_sc", "dhigo92", "Leo1800"] }
];

const MATCHES_CJ7 = [
  { round: 1, date: "18/10", time: "19h", teamA: "imb4", teamB: "iAgoLas", status: "scheduled", scoreA: null, scoreB: null },
  { round: 1, date: "18/10", time: "21h", teamA: "LBasqueira", teamB: "JubalecsTTV", status: "scheduled", scoreA: null, scoreB: null },
  { round: 1, date: "19/10", time: "21h", teamA: "umone1", teamB: "daftzera", status: "scheduled", scoreA: null, scoreB: null },
  { round: 2, date: "25/10", time: "19h", teamA: "JubalecsTTV", teamB: "daftzera", status: "scheduled", scoreA: null, scoreB: null },
  { round: 2, date: "25/10", time: "21h", teamA: "iAgoLas", teamB: "umone1", status: "scheduled", scoreA: null, scoreB: null },
  { round: 2, date: "26/10", time: "21h", teamA: "imb4", teamB: "LBasqueira", status: "scheduled", scoreA: null, scoreB: null },
  { round: 3, date: "08/11", time: "19h", teamA: "LBasqueira", teamB: "umone1", status: "scheduled", scoreA: null, scoreB: null },
  { round: 3, date: "08/11", time: "21h", teamA: "iAgoLas", teamB: "daftzera", status: "scheduled", scoreA: null, scoreB: null },
  { round: 3, date: "09/11", time: "21h", teamA: "imb4", teamB: "JubalecsTTV", status: "scheduled", scoreA: null, scoreB: null },
  { round: 4, date: "15/11", time: "19h", teamA: "LBasqueira", teamB: "daftzera", status: "scheduled", scoreA: null, scoreB: null },
  { round: 4, date: "15/11", time: "21h", teamA: "imb4", teamB: "umone1", status: "scheduled", scoreA: null, scoreB: null },
  { round: 4, date: "16/11", time: "21h", teamA: "iAgoLas", teamB: "JubalecsTTV", status: "scheduled", scoreA: null, scoreB: null }
];

async function main() {
  console.log("=== EXTRAÇÃO DO HISTÓRICO DAS COPAS JUNGE (STATSCJ.COM) ===");

  // 1. Fetch Seasons
  const seasonsData = await fetchJSON('/api/seasons');

  // 2. Fetch CJ5 Data
  console.log("\n[CJ5] Extraindo dados da Copa Junge 5...");
  const cj5Stats = await fetchJSON('/api/faceit/hub-stats?season=CJ5');
  const cj5MatchesRes = await fetchJSON('/api/faceit/match-results?season=CJ5');
  const cj5RawPlayers = cj5Stats?.data || cj5Stats?.players || [];
  const cj5RawMatches = cj5MatchesRes?.data?.matches || [];

  console.log(`  Jogadores carregados: ${cj5RawPlayers.length}`);
  console.log(`  Partidas encontradas: ${cj5RawMatches.length}`);

  // 3. Fetch CJ6 Data
  console.log("\n[CJ6] Extraindo dados da Copa Junge 6...");
  const cj6Stats = await fetchJSON('/api/faceit/hub-stats?season=COPA_JUNGE_6');
  const cj6MatchesRes = await fetchJSON('/api/faceit/match-results?season=COPA_JUNGE_6');
  const cj6RawPlayers = cj6Stats?.data || cj6Stats?.players || [];
  const cj6RawMatches = cj6MatchesRes?.data?.matches || [];

  console.log(`  Jogadores carregados: ${cj6RawPlayers.length}`);
  console.log(`  Partidas encontradas: ${cj6RawMatches.length}`);

  // Fetch detailed stats for sample key playoff matches
  console.log("\n[Match Details] Extraindo scoreboards detalhados de partidas...");
  const matchDetailsCache = {};
  const keyMatchIds = [
    ...cj5RawMatches.slice(0, 8).map(m => m.matchId),
    ...cj6RawMatches.slice(0, 8).map(m => m.matchId)
  ].filter(Boolean);

  for (const mId of keyMatchIds) {
    const details = await fetchJSON(`/api/faceit/match/${mId}/stats`);
    if (details?.data) {
      matchDetailsCache[mId] = details.data;
    }
  }
  console.log(`  ${Object.keys(matchDetailsCache).length} detalhes de partidas salvos em cache.`);

  // Assemble full history object
  const history = {
    generatedAt: new Date().toISOString(),
    source: "https://www.statscj.com",
    activeEdition: "cj6",
    editions: {
      cj5: {
        id: "cj5",
        slug: "copa-junge-5",
        name: "Copa Junge 5",
        seasonKey: "CJ5",
        order: 5,
        status: "finished",
        format: "Round Robin BO2 (7 Equipes) + Playoffs BO3",
        date: "2024",
        metadata: {
          champion: {
            teamName: "9G",
            captain: "rhandreco",
            logo: "/assets/teams/9g-stream.png",
            lineup: ["rhandreco", "umone1", "L1TTLE-xddd", "nansch", "pablitanus"],
            title: "Campeão Invicto dos Playoffs"
          },
          runnerUp: {
            teamName: "Tiltality",
            captain: "MESS1ASf",
            logo: "/assets/teams/tiltality-stream.png",
            lineup: ["MESS1ASf", "Mromanino", "pedronnnnN", "Leo1800", "Matheusgsr1"]
          },
          thirdPlace: {
            teamName: "Mauz em Esports",
            captain: "bobz1k4hs",
            logo: "/assets/teams/mauz-stream.png"
          },
          mvp: {
            nickname: "rhandreco",
            team: "9G",
            rating: 1.79,
            kd: 1.87,
            adr: 114.3,
            winRate: 87.5,
            pot: 1,
            highlights: "MVP da Copa Junge 5, maior rating (1.79) e maior dano por round (114.3 ADR)"
          },
          awards: [
            { title: "MVP da Copa", player: "rhandreco", team: "9G", stat: "1.79 Rating", icon: "crown" },
            { title: "Top Fragger", player: "rhandreco", team: "9G", stat: "1.87 K/D", icon: "crosshair" },
            { title: "Maior ADR", player: "rhandreco", team: "9G", stat: "114.3 ADR", icon: "flame" },
            { title: "Destaque Pote 2", player: "JapaMarley", team: "Eternal F", stat: "1.47 Rating", icon: "star" },
            { title: "Clutch King", player: "MESS1ASf", team: "Tiltality", stat: "6 Clutches", icon: "shield" }
          ]
        },
        teams: TEAMS_CJ5,
        standings: STANDINGS_CJ5,
        playoffs: PLAYOFFS_CJ5,
        matches: cj5RawMatches,
        players: cj5RawPlayers
      },
      cj6: {
        id: "cj6",
        slug: "copa-junge-6",
        name: "Copa Junge 6",
        seasonKey: "COPA_JUNGE_6",
        order: 6,
        status: "finished",
        format: "2 Grupos de 4 (BO2) + Tiebreakers + Double Elimination Playoffs",
        date: "2025",
        metadata: {
          champion: {
            teamName: "Pynarol",
            captain: "rhandreco",
            logo: "/assets/teams/pynarol-hud.png",
            lineup: ["rhandreco", "dhigo92", "gboorges", "jungee-", "widmann"],
            title: "Campeão da Copa Junge 6"
          },
          runnerUp: {
            teamName: "Jubentus",
            captain: "Pauletovski",
            logo: "/assets/teams/jubentus-hud.png",
            lineup: ["Pauletovski", "iAgoLas", "R1tzx", "Jubale", "pablitanus"]
          },
          thirdPlace: {
            teamName: "Olympique de Cisseille",
            captain: "OC_MESS1ASF",
            logo: "/assets/teams/cisseille-hud.png"
          },
          mvp: {
            nickname: "rhandreco",
            team: "Pynarol",
            rating: 1.47,
            kd: 1.47,
            adr: 97.6,
            winRate: 100.0,
            pot: 1,
            highlights: "100% de vitórias nas 6 partidas disputadas, liderando o Pynarol ao título histórico na prorrogação contra a Jubentus (19-17 no mapa 3)"
          },
          coMvp: {
            nickname: "nollan9",
            team: "Qarabağre",
            rating: 1.54,
            kd: 1.52,
            adr: 109.3,
            highlights: "Maior rating individual do torneio (1.54) e maior ADR (109.3)"
          },
          awards: [
            { title: "Campeão Invicto", player: "rhandreco", team: "Pynarol", stat: "100% Winrate (6-0)", icon: "crown" },
            { title: "Maior Rating", player: "nollan9", team: "Qarabağre", stat: "1.54 Rating", icon: "award" },
            { title: "Maior ADR", player: "nollan9", team: "Qarabağre", stat: "109.3 ADR", icon: "flame" },
            { title: "Destaque Vice", player: "Pauletovski", team: "Jubentus", stat: "1.45 Rating", icon: "star" },
            { title: "Paredão de Clutches", player: "SnalpinhA", team: "Barcelona de Guardakill", stat: "8 Clutches", icon: "shield" }
          ]
        },
        teams: TEAMS_CJ6,
        standings: STANDINGS_CJ6,
        playoffs: PLAYOFFS_CJ6,
        matches: cj6RawMatches,
        players: cj6RawPlayers
      },
      cj7: {
        id: "cj7",
        slug: "copa-junge-7",
        name: "Copa Junge 7",
        seasonKey: "COPA_JUNGE_7",
        order: 7,
        status: "ongoing",
        format: "6 Equipes · 4 Rodadas Suíço/Potes + Playoffs",
        date: "2026",
        metadata: {
          statusBadge: "Em andamento",
          description: "A Copa Junge 7 está em andamento. A fase de grupos começou em 18 de outubro de 2026 e tem confrontos com resultados oficiais registrados; a classificação segue em apuração.",
          teamsCount: 6,
          playersCount: 30
        },
        teams: TEAMS_CJ7,
        matches: MATCHES_CJ7,
        players: []
      }
    },
    matchDetailsCache
  };

  const outputPath = path.join(ROOT_DIR, 'data', 'copa-junge-history.json');
  fs.writeFileSync(outputPath, JSON.stringify(history, null, 2), 'utf8');
  console.log(`\n✓ Base canônica salva com sucesso em ${outputPath} (${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB)`);
}

main().catch(err => {
  console.error("FATAL ERROR:", err);
  process.exit(1);
});
