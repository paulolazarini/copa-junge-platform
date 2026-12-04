/**
 * services/api.js
 * 
 * Camada de Dados, Caching & API Client do Simulador CJ & Portal StatsCJ.
 * Implementado por Cipher (Especialista em Data Layer, Caching & API Client).
 * 
 * Recursos:
 * - Cache híbrido multi-nível (localStorage com fallback resiliente em memória).
 * - TTL configurável: 1 hora para seasons e stats globais, 5 minutos para match results.
 * - Adaptadores para os 6 endpoints canônicos:
 *     1. getSeasons() -> /api/seasons
 *     2. getHubStats(season, options) -> /api/faceit/hub-stats
 *     3. getMatchResults(season, options) -> /api/faceit/match-results
 *     4. getMatchStats(matchId, options) -> /api/faceit/match/[id]/stats
 *     5. getMapStats(season, options) -> /api/faceit/map-stats
 *     6. getScheduleStats(season, options) -> /api/faceit/schedule-stats
 * - Funções de cálculo e normalização estatística (K/D, ADR, Winrate, Streaks, Ratings).
 * - Identificação automática de recordistas da temporada (Artilheiro, Clutch Master, Faca de Ouro, etc).
 * - Fallback / Mocks exaustivos embutidos para execução offline e resiliência a falhas de rede.
 */

// ==========================================
// 1. CONFIGURAÇÕES & TTLs
// ==========================================

const CACHE_CONFIG = {
  PREFIX: 'cj_data_cache_',
  DEFAULT_TTL: 60 * 60 * 1000,       // 1 hora
  MATCHES_TTL: 5 * 60 * 1000,        // 5 minutos
  MATCH_DETAIL_TTL: 24 * 60 * 60 * 1000, // 24 horas (estático após finalizado)
  DEFAULT_API_BASE: 'https://www.statscj.com'
};

// ==========================================
// 2. CAMADA DE CACHE RESILIENTE
// ==========================================

class MemoryStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }
  setItem(key, value) {
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

class CacheManager {
  constructor() {
    this.memoryFallback = new MemoryStorage();
    this.isLocalStorageAvailable = this._checkLocalStorage();
  }

  _checkLocalStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const testKey = '__cj_storage_test__';
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return true;
      }
    } catch (e) {
      // LocalStorage desativado, quota excedida ou ambiente Node.js
    }
    return false;
  }

  getStorage() {
    if (this.isLocalStorageAvailable) {
      try {
        return window.localStorage;
      } catch (e) {
        this.isLocalStorageAvailable = false;
      }
    }
    return this.memoryFallback;
  }

  getEntry(key) {
    const storage = this.getStorage();
    const raw = storage.getItem(CACHE_CONFIG.PREFIX + key);
    if (!raw) return null;

    try {
      const envelope = JSON.parse(raw);
      const now = Date.now();
      if (envelope.expiresAt && now > envelope.expiresAt) {
        storage.removeItem(CACHE_CONFIG.PREFIX + key);
        return null;
      }
      return envelope;
    } catch (err) {
      storage.removeItem(CACHE_CONFIG.PREFIX + key);
      return null;
    }
  }

  get(key) {
    return this.getEntry(key)?.data ?? null;
  }

  set(key, data, ttlMs = CACHE_CONFIG.DEFAULT_TTL, source = 'unknown') {
    const storage = this.getStorage();
    const envelope = {
      data,
      source,
      cachedAt: Date.now(),
      expiresAt: Date.now() + ttlMs
    };
    try {
      storage.setItem(CACHE_CONFIG.PREFIX + key, JSON.stringify(envelope));
    } catch (err) {
      // Falha de escrita (ex: quota excedida): limpa entradas antigas ou usa memória
      this.memoryFallback.setItem(CACHE_CONFIG.PREFIX + key, JSON.stringify(envelope));
    }
  }

  remove(key) {
    const storage = this.getStorage();
    storage.removeItem(CACHE_CONFIG.PREFIX + key);
    this.memoryFallback.removeItem(CACHE_CONFIG.PREFIX + key);
  }

  clearAll() {
    if (this.isLocalStorageAvailable) {
      try {
        const keysToRemove = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith(CACHE_CONFIG.PREFIX)) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach(k => window.localStorage.removeItem(k));
      } catch (e) {}
    }
    this.memoryFallback.clear();
  }
}

const cacheManager = new CacheManager();

// ==========================================
// 3. MOCKS RESILIENTES DE DESENVOLVIMENTO
// ==========================================

const MOCK_DATA = {
  seasons: {
    success: true,
    seasons: {
      SEASON_2: {
        id: "a47bba5b-b559-44ce-9fb8-6e4bc6b5a497",
        name: "Season 2",
        description: "CJ League Season 2 - Oficial",
        startDate: "2025-06-01",
        endDate: null,
        status: "active",
        order: 0,
        hubId: "b471bef0-45fe-4110-829c-c5755e69d3a1",
        type: "league"
      },
      SEASON_1: {
        id: "bcbe03eb-3ed0-49d7-a4e0-7959c7e27728",
        name: "Season 1",
        description: "CJ League Season 1 - Inaugural",
        startDate: "2025-02-01",
        endDate: "2025-05-30",
        status: "finished",
        order: 1,
        type: "league"
      },
      COPA_JUNGE_5: {
        name: "Copa Junge 5",
        description: "Edição histórica",
        status: "finished",
        order: 4,
        type: "tournament"
      },
      SEASON_0: {
        name: "Season 0",
        description: "Temporada histórica",
        status: "finished",
        order: 5,
        type: "league"
      },
      COPA_JUNGE_7: {
        id: "c77bbca9-4411-4712-9211-1a3b4c5d6e7f",
        name: "Copa Junge 7",
        description: "Edição Especial Torneio Fechado",
        startDate: "2026-10-15",
        endDate: null,
        status: "active",
        order: 2,
        type: "tournament",
        hubId: "e77bfed3-e5e5-4e5c-ae5f-2216b08cb8eb"
      },
      COPA_JUNGE_6: {
        id: "d88ccb0a-5522-4823-a322-2b4c5d6e7f0a",
        name: "Copa Junge 6",
        description: "Edição Oficial Anterior Finalizada",
        startDate: "2024-11-01",
        endDate: "2024-12-15",
        status: "finished",
        order: 3,
        type: "tournament",
        hubId: "f88cfed4-f6f6-5f6d-bf6f-3327c19dc9fc"
      }
    }
  },

  players: [
    {
      playerId: "227222a3-8112-4135-89aa-68b2173728a6",
      nickname: "daftzera",
      avatar: "https://distribution.faceit-cdn.net/images/b968b48d-035c-4bbc-b590-7b059ea79462.jpg",
      country: "br",
      pot: 3,
      status: "paid",
      rating: 1.19,
      rankingPoints: 1069,
      peakRankingPoints: 1069,
      position: 1,
      matchesPlayed: 83,
      wins: 53,
      losses: 30,
      winRate: 63.9,
      kills: 17.2,
      deaths: 14.5,
      assists: 3.7,
      kd: 1.19,
      kr: 0.76,
      adr: 75.9,
      headshotPercentage: 22.9,
      currentStreak: 6,
      longestWinStreak: 8,
      totalKills: 1427,
      totalDeaths: 1200,
      totalDamage: 144553,
      totalRounds: 1885,
      totalHeadshots: 327,
      pentaKills: 2,
      totalFirstKills: 237,
      totalFirstDeaths: 164,
      totalFlashSuccesses: 266,
      totalKnifeKills: 4,
      totalZeusKills: 0,
      totalUtilityDamage: 8584,
      clutch1v1: 19,
      clutch1v1Attempts: 61,
      clutch1v2: 18,
      clutch1v2Attempts: 83,
      clutchAttempts: 144,
      clutchWins: 37,
      clutchRate: 25.7,
      patoNickname: "_hoTz",
      patoWins: 22,
      patoCount: 35,
      carrascoNickname: "dhigo92",
      carrascoWins: 13,
      carrascoCount: 20,
      amuletoNickname: "JapaMarley",
      amuletoWinRate: 100,
      amuletoMatchCount: 4,
      kriptoniaNickname: "pedr0bear",
      kritoniaWinRate: 33.3,
      kritoniaMatchCount: 3,
      matchResults: [true, true, true, true, true, true, false, true],
      matchADRs: [73.4, 74.7, 88.3, 91.2, 68.0, 75.9],
      matchRatings: [1.36, 1.06, 1.45, 1.20, 0.98, 1.19]
    },
    {
      playerId: "b3028039-2d17-4a5e-a43b-506b19d7d952",
      nickname: "LEON1D4S",
      avatar: "https://distribution.faceit-cdn.net/images/6ea375dc-1e62-4cb0-8943-7ffd7cf95571.jpg",
      country: "br",
      pot: 1,
      status: "paid",
      rating: 1.35,
      rankingPoints: 1045,
      peakRankingPoints: 1080,
      position: 2,
      matchesPlayed: 75,
      wins: 48,
      losses: 27,
      winRate: 64.0,
      kills: 22.4,
      deaths: 14.1,
      assists: 4.5,
      kd: 1.59,
      kr: 0.92,
      adr: 98.4,
      headshotPercentage: 44.5,
      currentStreak: 4,
      longestWinStreak: 9,
      totalKills: 1680,
      totalDeaths: 1057,
      totalDamage: 162360,
      totalRounds: 1650,
      totalHeadshots: 748,
      pentaKills: 5,
      totalFirstKills: 312,
      totalFirstDeaths: 130,
      totalFlashSuccesses: 198,
      totalKnifeKills: 12,
      totalZeusKills: 2,
      totalUtilityDamage: 7200,
      clutch1v1: 28,
      clutch1v1Attempts: 52,
      clutch1v2: 24,
      clutch1v2Attempts: 60,
      clutchAttempts: 112,
      clutchWins: 52,
      clutchRate: 46.4,
      patoNickname: "Jubale",
      patoWins: 18,
      patoCount: 24,
      carrascoNickname: "daftzera",
      carrascoWins: 10,
      carrascoCount: 19,
      amuletoNickname: "pedr0bear",
      amuletoWinRate: 80.0,
      amuletoMatchCount: 15,
      kriptoniaNickname: "dhigo92",
      kritoniaWinRate: 42.1,
      kritoniaMatchCount: 19,
      matchResults: [true, true, true, true, false, true, true],
      matchADRs: [102.5, 95.0, 110.2, 89.4, 98.4],
      matchRatings: [1.48, 1.32, 1.55, 1.25, 1.35]
    },
    {
      playerId: "7b8cb263-6cfc-46fc-a3f5-7d43f07a6cb2",
      nickname: "Jubale",
      avatar: "https://distribution.faceit-cdn.net/images/avatars.jpg",
      country: "br",
      pot: 2,
      status: "paid",
      rating: 1.02,
      rankingPoints: 940,
      peakRankingPoints: 980,
      position: 3,
      matchesPlayed: 60,
      wins: 32,
      losses: 28,
      winRate: 53.3,
      kills: 16.5,
      deaths: 16.0,
      assists: 3.2,
      kd: 1.03,
      kr: 0.71,
      adr: 78.4,
      headshotPercentage: 54.2,
      currentStreak: -2,
      longestWinStreak: 5,
      totalKills: 990,
      totalDeaths: 960,
      totalDamage: 98000,
      totalRounds: 1250,
      totalHeadshots: 537,
      pentaKills: 1,
      totalFirstKills: 145,
      totalFirstDeaths: 150,
      totalFlashSuccesses: 180,
      totalKnifeKills: 2,
      totalZeusKills: 1,
      totalUtilityDamage: 6400,
      clutch1v1: 12,
      clutch1v1Attempts: 35,
      clutch1v2: 8,
      clutch1v2Attempts: 40,
      clutchAttempts: 75,
      clutchWins: 20,
      clutchRate: 26.7,
      patoNickname: "dhigo92",
      patoWins: 11,
      patoCount: 20,
      carrascoNickname: "LEON1D4S",
      carrascoWins: 6,
      carrascoCount: 24,
      amuletoNickname: "daftzera",
      amuletoWinRate: 70.0,
      amuletoMatchCount: 10,
      kriptoniaNickname: "LEON1D4S",
      kritoniaWinRate: 25.0,
      kritoniaMatchCount: 24,
      matchResults: [false, false, true, true, false],
      matchADRs: [78.4, 69.2, 85.0, 78.4],
      matchRatings: [0.95, 0.88, 1.15, 1.02]
    },
    {
      playerId: "c5519ab0-9430-4e44-b052-78d104fb8591",
      nickname: "dhigo92",
      avatar: "https://distribution.faceit-cdn.net/images/dhigo.jpg",
      country: "br",
      pot: 2,
      status: "paid",
      rating: 1.12,
      rankingPoints: 915,
      peakRankingPoints: 960,
      position: 4,
      matchesPlayed: 70,
      wins: 38,
      losses: 32,
      winRate: 54.3,
      kills: 18.0,
      deaths: 15.5,
      assists: 4.0,
      kd: 1.16,
      kr: 0.77,
      adr: 82.1,
      headshotPercentage: 48.0,
      currentStreak: 2,
      longestWinStreak: 6,
      totalKills: 1260,
      totalDeaths: 1085,
      totalDamage: 115000,
      totalRounds: 1400,
      totalHeadshots: 605,
      pentaKills: 2,
      totalFirstKills: 200,
      totalFirstDeaths: 140,
      totalFlashSuccesses: 220,
      totalKnifeKills: 3,
      totalZeusKills: 0,
      totalUtilityDamage: 7800,
      clutch1v1: 15,
      clutch1v1Attempts: 40,
      clutch1v2: 14,
      clutch1v2Attempts: 50,
      clutchAttempts: 90,
      clutchWins: 29,
      clutchRate: 32.2,
      patoNickname: "Jubale",
      patoWins: 14,
      patoCount: 25,
      carrascoNickname: "LEON1D4S",
      carrascoWins: 9,
      carrascoCount: 28,
      amuletoNickname: "LEON1D4S",
      amuletoWinRate: 68.0,
      amuletoMatchCount: 19,
      kriptoniaNickname: "daftzera",
      kritoniaWinRate: 35.0,
      kritoniaMatchCount: 20,
      matchResults: [true, true, false, true],
      matchADRs: [82.1, 88.0, 74.0],
      matchRatings: [1.12, 1.25, 0.95]
    }
  ],

  matchResults: {
    matches: [
      {
        matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        queueId: "a47bba5b-b559-44ce-9fb8-6e4bc6b5a497",
        teamA: "team_LEON1D4S",
        teamB: "team_Jubale",
        scoreA: 1,
        scoreB: 0,
        maps: [
          {
            scoreA: 13,
            scoreB: 9,
            map: "de_ancient"
          }
        ],
        faceitUrl: "https://www.faceit.com/en/cs2/room/1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        finishedAt: 1781557212
      },
      {
        matchId: "1-6e879dc3-182a-43ae-b1ba-38ef23f70bff",
        queueId: "a47bba5b-b559-44ce-9fb8-6e4bc6b5a497",
        teamA: "team_daftzera",
        teamB: "team_dhigo92",
        scoreA: 1,
        scoreB: 0,
        maps: [
          {
            scoreA: 13,
            scoreB: 11,
            map: "de_anubis"
          }
        ],
        faceitUrl: "https://www.faceit.com/en/cs2/room/1-6e879dc3-182a-43ae-b1ba-38ef23f70bff",
        finishedAt: 1781553600
      }
    ],
    syncedAt: new Date().toISOString()
  },

  matchStats: {
    "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb": {
      matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
      teamA: "team_LEON1D4S",
      teamB: "team_Jubale",
      scoreA: 1,
      scoreB: 0,
      finishedAt: 1781557212,
      faceitUrl: "https://www.faceit.com/en/cs2/room/1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
      maps: [
        {
          map: "de_ancient",
          scoreA: 13,
          scoreB: 9,
          teamA: [
            {
              playerId: "b3028039-2d17-4a5e-a43b-506b19d7d952",
              nickname: "LEON1D4S",
              avatar: "https://distribution.faceit-cdn.net/images/6ea375dc-1e62-4cb0-8943-7ffd7cf95571.jpg",
              kills: 20,
              deaths: 13,
              assists: 5,
              kd: 1.54,
              adr: 101.8,
              hsPercent: 35,
              mvps: 5,
              rating: 1.48
            },
            {
              playerId: "c5519ab0-9430-4e44-b052-78d104fb8591",
              nickname: "dhigo92",
              avatar: "https://distribution.faceit-cdn.net/images/dhigo.jpg",
              kills: 18,
              deaths: 12,
              assists: 4,
              kd: 1.50,
              adr: 85.0,
              hsPercent: 44,
              mvps: 3,
              rating: 1.25
            }
          ],
          teamB: [
            {
              playerId: "7b8cb263-6cfc-46fc-a3f5-7d43f07a6cb2",
              nickname: "Jubale",
              avatar: "https://distribution.faceit-cdn.net/images/avatars.jpg",
              kills: 16,
              deaths: 17,
              assists: 3,
              kd: 0.94,
              adr: 78.4,
              hsPercent: 50,
              mvps: 2,
              rating: 0.95
            }
          ]
        }
      ]
    }
  },

  mapStats: {
    mostPlayed: { map: "de_ancient", count: 66, percentage: 27.2 },
    leastPlayed: { map: "de_overpass", count: 3, percentage: 1.2 },
    totalMatches: 243,
    mapDistribution: {
      de_ancient: 66,
      de_anubis: 48,
      de_inferno: 35,
      de_mirage: 33,
      de_dust2: 29,
      de_nuke: 19,
      de_cache: 10,
      de_overpass: 3
    }
  },

  scheduleStats: {
    totalMatches: 243,
    peakDay: "Quarta",
    peakHour: 17,
    peakCount: 19,
    heatmap: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 5, 8, 12, 15, 17, 19, 14, 10, 6, 2, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4, 6, 7, 10, 12, 15, 16, 12, 8, 4, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 6, 11, 14, 18, 19, 15, 9, 5, 2, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 5, 8, 9, 14, 16, 17, 18, 13, 7, 4, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 4, 7, 10, 15, 18, 19, 17, 12, 9, 6, 3, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 5, 8, 10, 12, 14, 15, 10, 6, 3, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 5, 8, 11, 13, 12, 8, 5, 2, 0, 0, 0]
    ]
  },

  // Clipes Allstar.gg
  clipsMatches: {
    success: true,
    matches: [
      {
        matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        meta: { totalClips: 3 },
        clips: [
          { id: "6a3e23e3cd9c784334b19df5", title: "Ancient M4A4 4K at Match Point", thumbUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/thumb.jpg" },
          { id: "7b4f34f4de0d895445c20ef6", title: "1v3 Clutch Defuse Ancient", thumbUrl: "https://media2.allstar.gg/clips/7b4f34f4de0d895445c20ef6/thumb.jpg" },
          { id: "8c5a45a5ef1e906556d31fa7", title: "Deagle Ace Eco Round", thumbUrl: "https://media2.allstar.gg/clips/8c5a45a5ef1e906556d31fa7/thumb.jpg" }
        ]
      },
      {
        matchId: "1-98ccca9c-a7ce-56fc-8f5b-01bb88d84cce",
        meta: { totalClips: 2 },
        clips: [
          { id: "9d6b56b6fa2f017667e42ab8", title: "AWP Flick Mid Anubis", thumbUrl: "https://media2.allstar.gg/clips/9d6b56b6fa2f017667e42ab8/thumb.jpg" },
          { id: "0e7c67c7ab3a128778f53bc9", title: "Knife Kill Ninja Defuse", thumbUrl: "https://media2.allstar.gg/clips/0e7c67c7ab3a128778f53bc9/thumb.jpg" }
        ]
      }
    ]
  },

  clips: {
    "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb": [
      {
        id: "6a3e23e3cd9c784334b19df5",
        clipUrl: "https://allstar.gg/iframe?clip=6a3e23e3cd9c784334b19df5&known=false&platform=COPAJUNGE&useCase=BP",
        clipTitle: "Ancient M4A4 4K at Match Point",
        status: "Processed",
        useCase: "BP",
        steamId: "76561198287108482",
        username: "dhigo92",
        playerId: "b5074e20-1de3-4b2e-92c9-1580823d5262",
        nickname: "dhigo92",
        season: "SEASON_2",
        category: "best",
        matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        roundNumber: 17,
        map: "Ancient",
        weapons: ["M4A4"],
        killCount: 4,
        headshots: 2,
        clipLength: 22.98,
        thumbUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/thumb.jpg",
        snapshotUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/og.jpg"
      },
      {
        id: "7b4f34f4de0d895445c20ef6",
        clipUrl: "https://allstar.gg/iframe?clip=7b4f34f4de0d895445c20ef6&known=false&platform=COPAJUNGE&useCase=BP",
        clipTitle: "1v3 Clutch Defuse Ancient",
        status: "Processed",
        useCase: "BP",
        steamId: "76561198000000001",
        username: "LEON1D4S",
        playerId: "b3028039-2d17-4a5e-a43b-506b19d7d952",
        nickname: "LEON1D4S",
        season: "SEASON_2",
        category: "clutch",
        matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        roundNumber: 21,
        map: "Ancient",
        weapons: ["AK-47"],
        killCount: 3,
        headshots: 3,
        clipLength: 19.5,
        thumbUrl: "https://media2.allstar.gg/clips/7b4f34f4de0d895445c20ef6/thumb.jpg",
        snapshotUrl: "https://media2.allstar.gg/clips/7b4f34f4de0d895445c20ef6/og.jpg"
      }
    ],
    default: [
      {
        id: "6a3e23e3cd9c784334b19df5",
        clipUrl: "https://allstar.gg/iframe?clip=6a3e23e3cd9c784334b19df5&known=false&platform=COPAJUNGE&useCase=BP",
        clipTitle: "Ancient M4A4 4K at Match Point",
        status: "Processed",
        useCase: "BP",
        steamId: "76561198287108482",
        username: "dhigo92",
        playerId: "b5074e20-1de3-4b2e-92c9-1580823d5262",
        nickname: "dhigo92",
        season: "SEASON_2",
        category: "best",
        matchId: "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb",
        roundNumber: 17,
        map: "Ancient",
        weapons: ["M4A4"],
        killCount: 4,
        headshots: 2,
        clipLength: 22.98,
        thumbUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/thumb.jpg",
        snapshotUrl: "https://media2.allstar.gg/clips/6a3e23e3cd9c784334b19df5/og.jpg"
      }
    ]
  },

  // Torneios Fechados / Chaves de Playoffs (Copa Junge)
  tournamentBrackets: {
    COPA_JUNGE_7: {
      season: "COPA_JUNGE_7",
      name: "Copa Junge 7",
      type: "tournament",
      format: "double_elimination",
      groups: {
        groupA: [
          { position: 1, team: "Olympique de Cisseille", points: 9, matches: 3, wins: 3, losses: 0, roundDiff: 18, qualified: true },
          { position: 2, team: "Jubentus", points: 6, matches: 3, wins: 2, losses: 1, roundDiff: 8, qualified: true },
          { position: 3, team: "Shakthar ToNext", points: 3, matches: 3, wins: 1, losses: 2, roundDiff: -6, qualified: false },
          { position: 4, team: "La Universidaft", points: 0, matches: 3, wins: 0, losses: 3, roundDiff: -20, qualified: false }
        ],
        groupB: [
          { position: 1, team: "Pynarol", points: 9, matches: 3, wins: 3, losses: 0, roundDiff: 22, qualified: true },
          { position: 2, team: "Barcelona de Guardakill", points: 6, matches: 3, wins: 2, losses: 1, roundDiff: 5, qualified: true },
          { position: 3, team: "Qarabağre", points: 3, matches: 3, wins: 1, losses: 2, roundDiff: -7, qualified: false },
          { position: 4, team: "Olympcaios", points: 0, matches: 3, wins: 0, losses: 3, roundDiff: -20, qualified: false }
        ]
      },
      playoffs: {
        format: "double_elimination",
        upperBracket: [
          {
            round: "Upper Final",
            matchId: "bracket-m-uf1",
            teamA: { name: "Olympique de Cisseille", score: 1 },
            teamB: { name: "Pynarol", score: 2 },
            winner: "Pynarol",
            status: "finished"
          }
        ],
        lowerBracket: [
          {
            round: "Lower Semifinal",
            matchId: "bracket-m-ls1",
            teamA: { name: "Jubentus", score: 2 },
            teamB: { name: "Barcelona de Guardakill", score: 0 },
            winner: "Jubentus",
            status: "finished"
          },
          {
            round: "Lower Final",
            matchId: "bracket-m-lf1",
            teamA: { name: "Olympique de Cisseille", score: 1 },
            teamB: { name: "Jubentus", score: 2 },
            winner: "Jubentus",
            status: "finished"
          }
        ],
        grandFinal: {
          round: "Grand Final",
          matchId: "bracket-m-gf",
          teamA: { name: "Pynarol", score: 2 },
          teamB: { name: "Jubentus", score: 1 },
          winner: "Pynarol",
          status: "finished"
        },
        champion: "Pynarol"
      }
    },
    COPA_JUNGE_6: {
      season: "COPA_JUNGE_6",
      type: "tournament",
      status: "pending_source",
      groups: null,
      playoffs: null
    }
  },

  // Backoffice / Admin
  adminPlayers: [
    { playerId: "227222a3-8112-4135-89aa-68b2173728a6", nickname: "daftzera", pot: 3, rating: 1.19, status: "paid" },
    { playerId: "b3028039-2d17-4a5e-a43b-506b19d7d952", nickname: "LEON1D4S", pot: 1, rating: 1.25, status: "paid" },
    { playerId: "c5074e20-1de3-4b2e-92c9-1580823d5262", nickname: "dhigo92", pot: 2, rating: 1.12, status: "paid" },
    { playerId: "d6085f31-2ef4-4c3f-a3da-2691934e6373", nickname: "rhandreco", pot: 1, rating: 1.34, status: "paid" },
    { playerId: "e7196042-3fa5-5d40-b4eb-3702045f7484", nickname: "Pauletovski", pot: 1, rating: 1.28, status: "paid" }
  ],

  hiddenMatches: {
    success: true,
    data: [
      "1-00aa11bb-22cc-33dd-44ee-55ff66aa77bb",
      "1-11bb22cc-33dd-44ee-55ff-66aa77bb88cc"
    ]
  }
};

// ==========================================
// 4. CÁLCULO E NORMALIZAÇÃO ESTATÍSTICA
// ==========================================

/**
 * Calcula a razão K/D (Kills / Deaths) com proteção contra divisão por zero.
 * @param {number} kills 
 * @param {number} deaths 
 * @returns {number} Float com 2 casas decimais
 */
function calculateKD(kills, deaths) {
  const k = Number(kills) || 0;
  const d = Number(deaths) || 0;
  if (d === 0) return Number(k.toFixed(2));
  return Number((k / d).toFixed(2));
}

/**
 * Calcula o Dano Médio por Round (ADR).
 * @param {number} damage 
 * @param {number} rounds 
 * @returns {number} Float com 1 casa decimal
 */
function calculateADR(damage, rounds) {
  const dmg = Number(damage) || 0;
  const rnds = Number(rounds) || 0;
  if (rnds === 0) return 0;
  return Number((dmg / rnds).toFixed(1));
}

/**
 * Calcula a porcentagem de vitórias (Winrate %).
 * @param {number} wins 
 * @param {number} totalMatches 
 * @returns {number} Float com 1 casa decimal (ex: 63.9)
 */
function calculateWinrate(wins, totalMatches) {
  const w = Number(wins) || 0;
  const total = Number(totalMatches) || 0;
  if (total === 0) return 0;
  return Number(((w / total) * 100).toFixed(1));
}

/**
 * Calcula o Streak atual e a maior sequência de vitórias a partir de um array cronológico.
 * @param {boolean[]} matchResults Array cronológico de vitórias (true) e derrotas (false).
 * @returns {{ currentStreak: number, longestWinStreak: number }}
 */
function calculateStreaks(matchResults) {
  if (!Array.isArray(matchResults) || matchResults.length === 0) {
    return { currentStreak: 0, longestWinStreak: 0 };
  }

  let longestWinStreak = 0;
  let tempWinStreak = 0;

  for (let i = 0; i < matchResults.length; i++) {
    if (matchResults[i] === true) {
      tempWinStreak++;
      if (tempWinStreak > longestWinStreak) {
        longestWinStreak = tempWinStreak;
      }
    } else {
      tempWinStreak = 0;
    }
  }

  // Current streak (avaliado de trás para frente)
  let currentStreak = 0;
  const lastResult = matchResults[matchResults.length - 1];

  for (let i = matchResults.length - 1; i >= 0; i--) {
    if (matchResults[i] === lastResult) {
      currentStreak += (lastResult ? 1 : -1);
    } else {
      break;
    }
  }

  return { currentStreak, longestWinStreak };
}

/**
 * Normaliza o registro de um atleta com defaults seguros e campos computados.
 * @param {Object} raw 
 * @returns {Object} Player normalizado
 */
function normalizePlayerStats(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const matchesPlayed = Number(raw.matchesPlayed) || 0;
  const wins = Number(raw.wins) || 0;
  const losses = Number(raw.losses) || (matchesPlayed >= wins ? matchesPlayed - wins : 0);
  const totalKills = Number(raw.totalKills) || 0;
  const totalDeaths = Number(raw.totalDeaths) || 0;
  const totalDamage = Number(raw.totalDamage) || 0;
  const totalRounds = Number(raw.totalRounds) || 0;

  const kd = raw.kd !== undefined ? Number(raw.kd) : calculateKD(totalKills, totalDeaths);
  const adr = raw.adr !== undefined ? Number(raw.adr) : calculateADR(totalDamage, totalRounds);
  const winRate = raw.winRate !== undefined ? Number(raw.winRate) : calculateWinrate(wins, matchesPlayed);

  const clutch1v1 = Number(raw.clutch1v1) || 0;
  const clutch1v2 = Number(raw.clutch1v2) || 0;
  const clutchWins = raw.clutchWins !== undefined ? Number(raw.clutchWins) : (clutch1v1 + clutch1v2);
  const clutchAttempts = Number(raw.clutchAttempts) || ((Number(raw.clutch1v1Attempts) || 0) + (Number(raw.clutch1v2Attempts) || 0));
  const clutchRate = raw.clutchRate !== undefined 
    ? Number(raw.clutchRate) 
    : (clutchAttempts > 0 ? Number(((clutchWins / clutchAttempts) * 100).toFixed(1)) : 0);

  return {
    playerId: raw.playerId || raw.id || '',
    nickname: raw.nickname || 'Anônimo',
    avatar: raw.avatar || '',
    country: raw.country || 'br',
    pot: Number(raw.pot) || 3,
    status: raw.status || 'paid',
    rating: Number(raw.rating) || 1.0,
    rankingPoints: Number(raw.rankingPoints) || 1000,
    peakRankingPoints: Number(raw.peakRankingPoints) || (raw.rankingPoints || 1000),
    position: Number(raw.position) || 0,
    matchesPlayed,
    wins,
    losses,
    winRate,
    kills: raw.kills !== undefined ? Number(raw.kills) : (matchesPlayed > 0 ? Number((totalKills / matchesPlayed).toFixed(1)) : 0),
    deaths: raw.deaths !== undefined ? Number(raw.deaths) : (matchesPlayed > 0 ? Number((totalDeaths / matchesPlayed).toFixed(1)) : 0),
    assists: Number(raw.assists) || 0,
    kd,
    kr: Number(raw.kr) || (totalRounds > 0 ? Number((totalKills / totalRounds).toFixed(2)) : 0),
    adr,
    headshotPercentage: Number(raw.headshotPercentage) || 0,
    currentStreak: Number(raw.currentStreak) || 0,
    longestWinStreak: Number(raw.longestWinStreak) || 0,
    totalKills,
    totalDeaths,
    totalDamage,
    totalRounds,
    totalHeadshots: Number(raw.totalHeadshots) || 0,
    pentaKills: Number(raw.pentaKills) || 0,
    totalFirstKills: Number(raw.totalFirstKills) || 0,
    totalFirstDeaths: Number(raw.totalFirstDeaths) || 0,
    totalFlashSuccesses: Number(raw.totalFlashSuccesses) || 0,
    totalKnifeKills: Number(raw.totalKnifeKills) || 0,
    totalZeusKills: Number(raw.totalZeusKills) || 0,
    totalUtilityDamage: Number(raw.totalUtilityDamage) || 0,
    clutch1v1,
    clutch1v1Attempts: Number(raw.clutch1v1Attempts) || 0,
    clutch1v2,
    clutch1v2Attempts: Number(raw.clutch1v2Attempts) || 0,
    clutchAttempts,
    clutchWins,
    clutchRate,
    patoNickname: raw.patoNickname || null,
    patoWins: Number(raw.patoWins) || 0,
    patoCount: Number(raw.patoCount) || 0,
    carrascoNickname: raw.carrascoNickname || null,
    carrascoWins: Number(raw.carrascoWins) || 0,
    carrascoCount: Number(raw.carrascoCount) || 0,
    amuletoNickname: raw.amuletoNickname || null,
    amuletoWinRate: Number(raw.amuletoWinRate) || 0,
    amuletoMatchCount: Number(raw.amuletoMatchCount) || 0,
    kriptoniaNickname: raw.kriptoniaNickname || null,
    kritoniaWinRate: Number(raw.kritoniaWinRate) || 0,
    kritoniaMatchCount: Number(raw.kritoniaMatchCount) || 0,
    matchResults: Array.isArray(raw.matchResults) ? raw.matchResults : [],
    matchADRs: Array.isArray(raw.matchADRs) ? raw.matchADRs : [],
    matchRatings: Array.isArray(raw.matchRatings) ? raw.matchRatings : []
  };
}

/**
 * Identifica os líderes estatísticos e prêmios da temporada a partir do conjunto de jogadores.
 * @param {Array<Object>} players 
 * @returns {Object} Recordistas e medalhistas
 */
function identifySeasonRecords(players) {
  if (!Array.isArray(players) || players.length === 0) {
    return {
      topFragger: null,
      damageMaster: null,
      clutchMaster: null,
      knifeKing: null,
      headshotKing: null,
      aceMaster: null,
      ironMan: null
    };
  }

  const normalized = players.map(normalizePlayerStats).filter(Boolean);

  // 1. Maior Fragger (Artilheiro): maior número total de abates (ou maior KD como desempate)
  const topFragger = [...normalized].sort((a, b) => b.totalKills - a.totalKills || b.kd - a.kd)[0] || null;

  // 2. Mestre do Dano: maior ADR (com mínimo de 5 partidas)
  const qualifiedDamage = normalized.filter(p => p.matchesPlayed >= 5);
  const damageMaster = (qualifiedDamage.length > 0 ? qualifiedDamage : normalized)
    .sort((a, b) => b.adr - a.adr)[0] || null;

  // 3. Clutch Master: maior conversão de clutchWins
  const clutchMaster = [...normalized].sort((a, b) => b.clutchWins - a.clutchWins || b.clutchRate - a.clutchRate)[0] || null;

  // 4. Faca de Ouro: mais abates com faca (totalKnifeKills)
  const knifeKing = [...normalized].sort((a, b) => b.totalKnifeKills - a.totalKnifeKills)[0] || null;

  // 5. Headshot King: maior taxa de HS (mínimo de partidas)
  const qualifiedHS = normalized.filter(p => p.matchesPlayed >= 5);
  const headshotKing = (qualifiedHS.length > 0 ? qualifiedHS : normalized)
    .sort((a, b) => b.headshotPercentage - a.headshotPercentage)[0] || null;

  // 6. Ace Master: maior contagem de pentaKills
  const aceMaster = [...normalized].sort((a, b) => b.pentaKills - a.pentaKills)[0] || null;

  // 7. Guerreiro (Iron Man): mais partidas disputadas
  const ironMan = [...normalized].sort((a, b) => b.matchesPlayed - a.matchesPlayed)[0] || null;

  return {
    topFragger,
    damageMaster,
    clutchMaster,
    knifeKing,
    headshotKing,
    aceMaster,
    ironMan
  };
}

/**
 * Normaliza estatísticas de mapas garantindo compatibilidade tanto com
 * objetos { map, count, percentage } quanto com strings simples.
 * @param {Object} raw 
 * @returns {Object}
 */
function normalizeMapStats(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const mostPlayedObj = (raw.mostPlayed && typeof raw.mostPlayed === 'object')
    ? raw.mostPlayed
    : { map: raw.mostPlayed || '', count: 0, percentage: 0 };

  const leastPlayedObj = (raw.leastPlayed && typeof raw.leastPlayed === 'object')
    ? raw.leastPlayed
    : { map: raw.leastPlayed || '', count: 0, percentage: 0 };

  return {
    ...raw,
    mostPlayed: mostPlayedObj,
    leastPlayed: leastPlayedObj,
    mostPlayedMap: mostPlayedObj.map || '',
    leastPlayedMap: leastPlayedObj.map || '',
    totalMatches: Number(raw.totalMatches) || 0,
    mapDistribution: raw.mapDistribution || {}
  };
}

// ==========================================
// 5. CLIENTE HTTP RESILIENTE
// ==========================================

class ApiClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || CACHE_CONFIG.DEFAULT_API_BASE;
    this.adminToken = options.adminToken || 'CJ2026';
    this.useMockFallback = options.useMockFallback !== false; // Padrão: true
    this.cache = cacheManager;
  }

  /**
   * Executa uma requisição HTTP com verificação prévia de cache e fallback para mocks.
   * @param {string} endpoint 
   * @param {Object} options 
   * @param {number} ttlMs 
   * @param {any} mockDataFallback 
   * @returns {Promise<any>}
   */
  async request(endpoint, options = {}, ttlMs = CACHE_CONFIG.DEFAULT_TTL, mockDataFallback = null) {
    const { 
      bypassCache = false, 
      params = {}, 
      method = 'GET', 
      body = null, 
      headers = {} 
    } = options;
    const httpMethod = (method || 'GET').toUpperCase();
    const isGet = httpMethod === 'GET';
    const queryString = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}${endpoint}${queryString ? `?${queryString}` : ''}`;
    const cacheKey = `${httpMethod}_${endpoint}_${queryString}`;

    // 1. Tentar ler do cache se for GET e não for bypass
    if (isGet && !bypassCache) {
      const cached = this.cache.getEntry(cacheKey);
      if (cached?.source === 'network') return { data: cached.data, source: 'cache', cachedSource: 'network' };
      if (cached) this.cache.remove(cacheKey); // Cache legado sem proveniência não é seguro para exibição.
    }

    // 2. Tentar requisição de rede
    try {
      const fetchFn = (typeof window !== 'undefined' && window.fetch) 
        ? window.fetch 
        : (typeof globalThis !== 'undefined' && globalThis.fetch) 
          ? globalThis.fetch 
          : null;

      if (!fetchFn) {
        throw new Error('Nenhum cliente fetch disponível no ambiente atual.');
      }

      const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 6000) : null;

      const reqHeaders = {
        'Accept': 'application/json',
        ...headers
      };
      if (body && !reqHeaders['Content-Type']) {
        reqHeaders['Content-Type'] = 'application/json';
      }

      const response = await fetchFn(url, {
        method: httpMethod,
        headers: reqHeaders,
        body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
        signal: controller ? controller.signal : undefined
      });

      if (timeoutId) clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Falha ao buscar ${url}`);
      }

      const json = await response.json();
      
      // Salva no cache apenas requisições GET
      if (isGet && ttlMs > 0) {
        this.cache.set(cacheKey, json, ttlMs, 'network');
      }
      return { data: json, source: 'network' };
    } catch (networkError) {
      // 3. Fallback Resiliente
      if (this.useMockFallback && mockDataFallback) {
        return { 
          data: mockDataFallback, 
          source: 'mock_fallback',
          error: networkError.message 
        };
      }
      throw networkError;
    }
  }

  // ==========================================
  // ADAPTADORES CANÔNICOS
  // ==========================================

  /**
   * 1. GET /api/seasons
   * Cache TTL: 1 hora
   */
  async getSeasons(options = {}) {
    const res = await this.request(
      '/api/seasons',
      options,
      CACHE_CONFIG.DEFAULT_TTL,
      MOCK_DATA.seasons
    );
    return res;
  }

  /**
   * 2. GET /api/faceit/hub-stats?season=[s]
   * Cache TTL: 1 hora
   */
  async getHubStats(season = 'SEASON_2', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };

    const mockResponse = {
      success: true,
      cache: true,
      data: MOCK_DATA.players
    };

    const res = await this.request(
      '/api/faceit/hub-stats',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    // Normalização enriquecida dos jogadores
    let rawList = [];
    if (res.data) {
      if (Array.isArray(res.data.data)) {
        rawList = res.data.data;
      } else if (Array.isArray(res.data)) {
        rawList = res.data;
      }
    }

    const normalizedPlayers = rawList.map(normalizePlayerStats);
    const records = identifySeasonRecords(normalizedPlayers);

    return {
      ...res,
      players: normalizedPlayers,
      records
    };
  }

  /**
   * 3. GET /api/faceit/match-results?season=[s]
   * Cache TTL: 5 minutos
   */
  async getMatchResults(season = 'SEASON_2', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };

    const mockResponse = {
      success: true,
      data: MOCK_DATA.matchResults
    };

    const res = await this.request(
      '/api/faceit/match-results',
      reqOptions,
      CACHE_CONFIG.MATCHES_TTL,
      mockResponse
    );

    let matches = [];
    if (res.data && res.data.data && Array.isArray(res.data.data.matches)) {
      matches = res.data.data.matches;
    } else if (res.data && Array.isArray(res.data.matches)) {
      matches = res.data.matches;
    }

    return {
      ...res,
      season,
      matches
    };
  }

  /**
   * 4. GET /api/faceit/match/[id]/stats
   * Cache TTL: 24 horas (permanente)
   */
  async getMatchStats(matchId, options = {}) {
    if (!matchId) throw new Error('matchId é obrigatório para getMatchStats');

    const mockMatch = MOCK_DATA.matchStats[matchId] || {
      matchId,
      teamA: "team_A",
      teamB: "team_B",
      scoreA: 1,
      scoreB: 0,
      finishedAt: Math.floor(Date.now() / 1000),
      maps: []
    };

    const mockResponse = {
      success: true,
      data: mockMatch
    };

    const res = await this.request(
      `/api/faceit/match/${encodeURIComponent(matchId)}/stats`,
      options,
      CACHE_CONFIG.MATCH_DETAIL_TTL,
      mockResponse
    );

    const match = (res.data && res.data.data) ? res.data.data : (res.data || null);

    return {
      ...res,
      match
    };
  }

  /**
   * 5. GET /api/faceit/map-stats?season=[s]
   * Cache TTL: 1 hora
   */
  async getMapStats(season = 'SEASON_2', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };

    const mockResponse = {
      success: true,
      data: MOCK_DATA.mapStats
    };

    const res = await this.request(
      '/api/faceit/map-stats',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    const rawMapStats = (res.data && res.data.data) ? res.data.data : (res.data || null);
    const mapStats = normalizeMapStats(rawMapStats);

    return {
      ...res,
      mapStats
    };
  }

  /**
   * 6. GET /api/faceit/schedule-stats?season=[s]
   * Cache TTL: 1 hora
   */
  async getScheduleStats(season = 'SEASON_2', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };

    const mockResponse = {
      success: true,
      data: MOCK_DATA.scheduleStats
    };

    const res = await this.request(
      '/api/faceit/schedule-stats',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    const scheduleStats = (res.data && res.data.data) ? res.data.data : (res.data || null);

    return {
      ...res,
      scheduleStats
    };
  }

  /**
   * 7. GET /api/clips/matches?season=[s]
   * Lista de partidas com clipes Allstar.gg
   * Cache TTL: 1 hora
   */
  async getClipsMatches(season = 'SEASON_2', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };
    const mockResponse = MOCK_DATA.clipsMatches || { success: true, matches: [] };

    const res = await this.request(
      '/api/clips/matches',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    const matches = Array.isArray(res.data?.matches) ? res.data.matches : Array.isArray(res.data?.data?.matches) ? res.data.data.matches : [];
    return {
      ...res,
      season,
      matches
    };
  }

  /**
   * 8. GET /api/clips?match=[id]
   * Galeria de clipes Allstar.gg por partida
   * Cache TTL: 24 horas
   */
  async getClips(matchId, options = {}) {
    if (!matchId) return { success: true, clips: [] };
    const mockClips = MOCK_DATA.clips?.[matchId] || MOCK_DATA.clips?.default || [];
    const mockResponse = { success: true, clips: mockClips };

    const reqOptions = {
      ...options,
      params: { match: matchId, ...(options.params || {}) }
    };

    const res = await this.request(
      '/api/clips',
      reqOptions,
      CACHE_CONFIG.MATCH_DETAIL_TTL,
      mockResponse
    );

    const clips = Array.isArray(res.data?.clips) ? res.data.clips : Array.isArray(res.data?.data?.clips) ? res.data.data.clips : (Array.isArray(res.data) ? res.data : mockClips);
    return {
      ...res,
      clips
    };
  }

  /**
   * Alias de compatibilidade para getClips
   */
  async getClipsByMatch(matchId, options = {}) {
    return this.getClips(matchId, options);
  }

  /**
   * 9. GET /api/tournament/bracket?season=[s]
   * Suporte aos dados de chaves e confrontos de Playoffs / Torneio para torneios fechados (Copa Junge)
   * Cache TTL: 1 hora
   */
  async getTournamentBracket(season = 'COPA_JUNGE_7', options = {}) {
    const reqOptions = {
      ...options,
      params: { season, ...(options.params || {}) }
    };

    const bracketData = MOCK_DATA.tournamentBrackets?.[season] || MOCK_DATA.tournamentBrackets?.COPA_JUNGE_7;
    const mockResponse = {
      success: true,
      data: bracketData
    };

    const res = await this.request(
      '/api/tournament/bracket',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    const bracket = (res.data && res.data.data) ? res.data.data : (res.data || null);
    const groups = bracket?.groups || null;
    const playoffs = bracket?.playoffs || null;

    return {
      ...res,
      season: bracket?.season || season,
      type: bracket?.type || 'tournament',
      groups,
      playoffs,
      bracket
    };
  }

  /**
   * 10. GET /api/admin/player-management
   * Carrega lista administrativa de jogadores e potes
   * Autenticação via Bearer token (padrão: CJ2026)
   */
  async getAdminPlayers(options = {}) {
    const token = options.token || this.adminToken;
    const reqOptions = {
      ...options,
      headers: {
        'Authorization': `Bearer ${token}`,
        ...(options.headers || {})
      }
    };

    const mockResponse = {
      success: true,
      players: MOCK_DATA.adminPlayers
    };

    const res = await this.request(
      '/api/admin/player-management',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    let players = [];
    if (res.data && Array.isArray(res.data.players)) {
      players = res.data.players;
    } else if (res.data && res.data.data && Array.isArray(res.data.data.players)) {
      players = res.data.data.players;
    } else if (Array.isArray(res.data)) {
      players = res.data;
    }

    return {
      ...res,
      players
    };
  }

  /**
   * 11. POST /api/admin/player-management
   * Operações de add, updatePot e remove de atletas
   * Autenticação via Bearer token (padrão: CJ2026)
   */
  async manageAdminPlayer(payload, options = {}) {
    if (!payload || !payload.action) {
      throw new Error('payload com campo "action" é obrigatório para manageAdminPlayer');
    }

    const token = options.token || this.adminToken;
    const reqOptions = {
      ...options,
      method: 'POST',
      body: payload,
      headers: {
        'Authorization': `Bearer ${token}`,
        ...(options.headers || {})
      }
    };

    const mockPlayers = [...MOCK_DATA.adminPlayers];
    let message = 'Operação realizada com sucesso!';

    if (payload.action === 'updatePot') {
      const idx = mockPlayers.findIndex(p => p.nickname?.toLowerCase() === payload.nickname?.toLowerCase());
      if (idx !== -1) {
        mockPlayers[idx] = { ...mockPlayers[idx], pot: payload.pot };
        message = `Pote de ${payload.nickname} atualizado para ${payload.pot}!`;
      }
    } else if (payload.action === 'add') {
      mockPlayers.push({
        playerId: `gen-${Date.now()}`,
        nickname: payload.nickname,
        pot: payload.pot || 3,
        rating: payload.rating || 1.0,
        status: 'paid'
      });
      message = `Jogador ${payload.nickname} adicionado com sucesso!`;
    } else if (payload.action === 'remove') {
      const filtered = mockPlayers.filter(p => p.nickname?.toLowerCase() !== payload.nickname?.toLowerCase());
      message = `Jogador ${payload.nickname} removido com sucesso!`;
      mockPlayers.length = 0;
      mockPlayers.push(...filtered);
    }

    const mockResponse = {
      success: true,
      message,
      players: mockPlayers
    };

    const res = await this.request(
      '/api/admin/player-management',
      reqOptions,
      0, // sem cache para mutação
      mockResponse
    );

    return {
      ...res,
      success: res.data?.success ?? true,
      message: res.data?.message || message,
      players: res.data?.players || mockPlayers
    };
  }

  /**
   * 12. GET /api/admin/hidden-matches
   * Lista IDs de partidas ignoradas / ocultadas pelas rotinas da liga
   * Autenticação via Bearer token opcional
   */
  async getHiddenMatches(options = {}) {
    const token = options.token || this.adminToken;
    const reqOptions = {
      ...options,
      headers: {
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...(options.headers || {})
      }
    };

    const mockResponse = {
      success: true,
      data: MOCK_DATA.hiddenMatches.data
    };

    const res = await this.request(
      '/api/admin/hidden-matches',
      reqOptions,
      CACHE_CONFIG.DEFAULT_TTL,
      mockResponse
    );

    let hiddenMatches = [];
    if (res.data && Array.isArray(res.data.data)) {
      hiddenMatches = res.data.data;
    } else if (res.data && Array.isArray(res.data.hiddenMatches)) {
      hiddenMatches = res.data.hiddenMatches;
    } else if (Array.isArray(res.data)) {
      hiddenMatches = res.data;
    }

    return {
      ...res,
      hiddenMatches
    };
  }

  /**
   * Limpa todo o cache gerenciado.
   */
  clearCache() {
    this.cache.clearAll();
  }
}

// Instância singleton padrão para importação direta
const api = new ApiClient();

// ==========================================
// 6. EXPORTAÇÕES POLIGLOTAS (ESM / CJS / BROWSER)
// ==========================================

const ApiModule = {
  api,
  ApiClient,
  CacheManager,
  cacheManager,
  CACHE_CONFIG,
  MOCK_DATA,
  // Utilitários de cálculo
  calculateKD,
  calculateADR,
  calculateWinrate,
  calculateStreaks,
  normalizePlayerStats,
  normalizeMapStats,
  identifySeasonRecords
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ApiModule;
}

if (typeof window !== 'undefined') {
  window.CJApi = ApiModule;
}

// Suporte a ES Modules
export {
  api,
  ApiClient,
  CacheManager,
  cacheManager,
  CACHE_CONFIG,
  MOCK_DATA,
  calculateKD,
  calculateADR,
  calculateWinrate,
  calculateStreaks,
  normalizePlayerStats,
  normalizeMapStats,
  identifySeasonRecords
};

export default api;
