import rewindData from "./cj7-rewind-data.json";

export interface GeneralRewindData {
  slide1: {
    totalMaps: number;
    totalRounds: number;
    totalKills: number;
    activeAthletes: number;
  };
  slide2: {
    name: string;
    team: string;
    rating: number;
    kd: number;
    adr: number;
    kast: number;
    maps: number;
    kills: number;
    deaths: number;
    impact: number;
    avatar: string;
  };
  slide3_best: Array<{
    pot: string;
    potNumber: number;
    player: string;
    team: string;
    opp: string;
    map: string;
    score: string;
    killsDeaths: string;
    rating: number;
    adr: number;
  }>;
  slide4_worst: Array<{
    pot: string;
    potNumber: number;
    player: string;
    team: string;
    opp: string;
    map: string;
    score: string;
    killsDeaths: string;
    rating: number;
    adr: number;
  }>;
  slide5_selection: Array<{
    pot: string;
    potNumber: number;
    player: string;
    team: string;
    rating: number;
    featured: boolean;
  }>;
  dreamAvg: number;
  slide6_hs: {
    leader: {
      name: string;
      team: string;
      pct: number;
      hs: number;
      kills: number;
    };
    top3: Array<{
      name: string;
      team: string;
      pct: number;
      hs: number;
      kills: number;
    }>;
  };
  slide7_kills: {
    most: {
      name: string;
      team: string;
      kills: number;
      maps: number;
      avgPerMap: number;
      rating: number;
    };
    least: {
      name: string;
      team: string;
      kills: number;
      maps: number;
      avgPerMap: number;
      rating: number;
    };
  };
  slide8_matches: {
    longest: {
      map: string;
      teamA: string;
      scoreA: number;
      teamB: string;
      scoreB: number;
      rounds: number;
      subtitle: string;
    };
    shortest: {
      map: string;
      teamA: string;
      scoreA: number;
      teamB: string;
      scoreB: number;
      rounds: number;
      subtitle: string;
    };
  };
  slide9_ud: {
    leader: {
      name: string;
      team: string;
      totalUd: number;
      avgUd: number;
      maps: number;
    };
    top3: Array<{
      name: string;
      team: string;
      totalUd: number;
      avgUd: number;
      maps: number;
    }>;
  };
  slide10_clutch: {
    coLeaders: Array<{
      name: string;
      team: string;
      clutches: number;
      maps: number;
    }>;
    top3: Array<{
      name: string;
      team: string;
      clutches: number;
      maps: number;
    }>;
  };
  slide11_maps: {
    mostPlayedMap: string;
    pickCount: number;
    totalMaps: number;
    pickPct: number;
    anubisCtPct: number;
    anubisTrPct: number;
    anubisCtRounds: number;
    anubisTrRounds: number;
    overallCtPct: number;
    overallTrPct: number;
  };
  slide12_pickem: {
    leader: {
      handle: string;
      hits: number;
      total: number;
      pct: number;
      subtitle: string;
    };
    top3: Array<{
      handle: string;
      hits: number;
      total: number;
      pct: number;
    }>;
    worst: {
      handle: string;
      hits: number;
      total: number;
      pct: number;
      subtitle: string;
    };
    bottom3: Array<{
      handle: string;
      hits: number;
      total: number;
      pct: number;
    }>;
  };
  slide13_pastola: {
    leader: {
      handle: string;
      teamName: string;
      points: number;
      subtitle: string;
    };
    top3: Array<{
      handle: string;
      teamName: string;
      points: number;
    }>;
    worst: {
      handle: string;
      teamName: string;
      points: number;
      subtitle: string;
    };
    bottom3: Array<{
      handle: string;
      teamName: string;
      points: number;
    }>;
  };
  slide14_pastuca: {
    leader: {
      handle: string;
      balance: number;
      variation: string;
      subtitle: string;
    };
    worst: {
      handle: string;
      balance: number;
      variation: string;
      subtitle: string;
    };
  };
  slide15_valuation: {
    leader: {
      handle: string;
      patrimony: number;
      variation: string;
      subtitle: string;
    };
    worst: {
      handle: string;
      patrimony: number;
      variation: string;
      subtitle: string;
    };
  };
  slide16_apostola: {
    leader: {
      handle: string;
      profit: string;
      volume: number;
      subtitle: string;
    };
    worst: {
      handle: string;
      loss: string;
      volume: number;
      subtitle: string;
    };
  };
  slide17_poster: {
    mvp: { name: string; rating: number };
    dreamTeamAvg: number;
    clutchKing: { name: string; count: number };
    mostPlayedMap: { name: string; count: number };
    sponsors: string[];
    url: string;
  };
}

export interface PersonalRewindData {
  name: string;
  teamName: string;
  pot: number;
  potRank: string;
  potTotal: number;
  totalMaps: number;
  kills: number;
  deaths: number;
  assists: number;
  avgRating: number;
  kd: number;
  adr: number;
  hsPct: number;
  headshots: number;
  totalUd: number;
  avgUd: number;
  clutches: number;
  bestMap: {
    map: string;
    rating: number;
    opp: string;
    score: string;
    killsDeaths: string;
    adr: number;
  };
  worstMap: {
    map: string;
    rating: number;
    opp: string;
    score: string;
    killsDeaths: string;
    adr: number;
  };
  favoriteMap: {
    map: string;
    avgRating: number;
    winRate: number;
    wins: number;
    total: number;
  };
  archetype: string;
  archeDesc: string;
  evolution?: Array<{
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
  }>;
}

export function getGeneralRewindData(): GeneralRewindData {
  return rewindData.general as unknown as GeneralRewindData;
}

export function getAllRewindPlayers(): PersonalRewindData[] {
  return Object.values(rewindData.players) as unknown as PersonalRewindData[];
}

export function getPersonalRewindData(identifier?: string | null): PersonalRewindData | null {
  if (!identifier) return null;
  const clean = identifier.replace(/^@/, "").trim().toLowerCase();
  const dict = rewindData.players as unknown as Record<string, PersonalRewindData>;

  if (dict[clean]) return dict[clean];

  // Try matching by nickname inside objects
  for (const p of Object.values(dict)) {
    if (p.name.toLowerCase() === clean) return p;
  }

  // Heuristic for Paulo Lazarini (FaceIt / Steam / Email)
  if (clean.includes("paulo") || clean.includes("lazarini")) {
    if (dict["pauletovski"]) return dict["pauletovski"];
  }

  // Normalized matching (ignore punctuation, dashes, underscores)
  const normClean = clean.replace(/[^a-z0-9]/g, "");
  if (normClean.length >= 3) {
    for (const [key, p] of Object.entries(dict)) {
      const normKey = key.replace(/[^a-z0-9]/g, "");
      const normName = p.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normKey === normClean || normName === normClean) return p;
      if (normKey.includes(normClean) || normClean.includes(normKey)) return p;
    }
  }

  return null;
}
