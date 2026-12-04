import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard } from '../src/lib/rating-leo/aggregate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Read source files
const seed = JSON.parse(readFileSync(path.join(rootDir, 'public/data/rating-leo-seed.json'), 'utf8'));
const f3 = JSON.parse(readFileSync(path.join(rootDir, 'public/data/fantasy-cj7-v3.json'), 'utf8'));
const scout = JSON.parse(readFileSync(path.join(rootDir, 'public/data/scout-cj7.json'), 'utf8'));
const identities = JSON.parse(readFileSync(path.join(rootDir, 'public/data/player-identities.json'), 'utf8'));

// Pot map
const potMap = {};
f3.players.forEach(p => {
  potMap[p.nickname.toLowerCase()] = p.pot;
});

// Calculate Player Stats
const athletesSet = new Set();
let totalRounds = 0;
let totalKills = 0;
const playerStats = {};

seed.forEach((match, mIdx) => {
  totalRounds += match.rounds;
  match.players.forEach(p => {
    athletesSet.add(p.name);
    totalKills += p.kills;
    const norm = p.name.toLowerCase();
    if (!playerStats[norm]) {
      playerStats[norm] = {
        name: p.name,
        teamName: p.teamName,
        pot: potMap[norm] || null,
        kills: 0,
        deaths: 0,
        assists: 0,
        healthDamage: 0,
        utilityDamage: 0,
        headshots: 0,
        kastRounds: 0,
        clutchWins: 0,
        rounds: 0,
        maps: 0,
        singleMapPerformances: [],
        ratings: []
      };
    }
    const ps = playerStats[norm];
    ps.kills += p.kills;
    ps.deaths += p.deaths;
    ps.assists += p.assists;
    ps.healthDamage += (p.healthDamage || 0);
    ps.utilityDamage += (p.utilityDamage || 0);
    ps.headshots += (p.headshots || 0);
    ps.kastRounds += (p.kastRounds || 0);
    ps.clutchWins += (p.clutchWins || 0);
    ps.rounds += match.rounds;
    ps.maps += 1;
    ps.ratings.push(p.rating);

    const isTeamA = p.teamLetter === 'A';
    const teamScore = isTeamA ? match.teamA?.score : match.teamB?.score;
    const oppScore = isTeamA ? match.teamB?.score : match.teamA?.score;
    const oppName = isTeamA ? match.teamB?.name : match.teamA?.name;
    const won = teamScore > oppScore;

    ps.singleMapPerformances.push({
      matchIndex: mIdx,
      map: match.map,
      playerTeam: p.teamName,
      opponentTeam: oppName,
      teamScore,
      oppScore,
      won,
      rating: p.rating,
      kills: p.kills,
      deaths: p.deaths,
      adr: p.analyzerAdr,
      ud: p.utilityDamage,
      hs: p.headshots,
      date: match.date
    });
  });
});

const playerList = Object.values(playerStats).map(p => {
  const avgRating = p.ratings.reduce((a, b) => a + b, 0) / p.ratings.length;
  const kd = p.deaths > 0 ? p.kills / p.deaths : p.kills;
  const adr = p.rounds > 0 ? p.healthDamage / p.rounds : 0;
  const kast = p.rounds > 0 ? (p.kastRounds / p.rounds) * 100 : 0;
  const hsPct = p.kills > 0 ? (p.headshots / p.kills) * 100 : 0;
  const avgUd = p.maps > 0 ? p.utilityDamage / p.maps : 0;
  return { ...p, avgRating, kd, adr, kast, hsPct, avgUd };
});

playerList.sort((a, b) => b.avgRating - a.avgRating);

const leoBoard = buildBoard(seed);
const boardRankingByName = {};
leoBoard.ranking.forEach(bp => {
  boardRankingByName[bp.name.toLowerCase()] = bp;
});

// 1. Abertura
const slide1 = {
  totalMaps: seed.length,
  totalRounds,
  totalKills,
  activeAthletes: athletesSet.size
};

// 2. MVP
const mvp = playerList[0];
const slide2 = {
  name: mvp.name,
  team: mvp.teamName,
  rating: Number(mvp.avgRating.toFixed(2)),
  kd: Number(mvp.kd.toFixed(2)),
  adr: Number(mvp.adr.toFixed(1)),
  kast: Number(mvp.kast.toFixed(1)),
  maps: mvp.maps,
  kills: mvp.kills,
  deaths: mvp.deaths,
  impact: 1.48,
  avatar: `/assets/players/${mvp.name.toLowerCase()}.jpg`
};

// 3 & 4. Best & Worst Single Map Rating Per Pot
const slide3_best = [];
const slide4_worst = [];

[1, 2, 3, 4, 5].forEach(pot => {
  const potPlayers = playerList.filter(p => p.pot === pot);
  let allMaps = [];
  potPlayers.forEach(p => {
    p.singleMapPerformances.forEach(m => {
      allMaps.push({
        pot: `POTE ${pot}`,
        potNumber: pot,
        player: p.name,
        team: p.teamName,
        opp: m.opponentTeam,
        map: m.map,
        score: `${m.teamScore}–${m.oppScore}`,
        killsDeaths: `${m.kills}/${m.deaths}`,
        rating: Number(m.rating.toFixed(2)),
        adr: Number((m.adr || 0).toFixed(1))
      });
    });
  });
  allMaps.sort((a, b) => b.rating - a.rating);
  slide3_best.push(allMaps[0]);
  slide4_worst.push(allMaps[allMaps.length - 1]);
});

// 5. Seleção dos Grupos (Best accumulated rating per pot)
const slide5_selection = [];
[1, 2, 3, 4, 5].forEach(pot => {
  const potPlayers = playerList.filter(p => p.pot === pot && p.maps >= 5);
  potPlayers.sort((a, b) => b.avgRating - a.avgRating);
  const best = potPlayers[0];
  slide5_selection.push({
    pot: `POTE ${pot}`,
    potNumber: pot,
    player: best.name,
    team: best.teamName,
    rating: Number(best.avgRating.toFixed(2)),
    featured: pot === 1
  });
});
const dreamAvg = Number((slide5_selection.reduce((a, b) => a + b.rating, 0) / 5).toFixed(2));

// 6. Maior HS%
const hsList = playerList.filter(p => p.maps >= 5 && p.kills >= 50);
hsList.sort((a, b) => b.hsPct - a.hsPct);
const slide6_hs = {
  leader: {
    name: hsList[0].name,
    team: hsList[0].teamName,
    pct: Number(hsList[0].hsPct.toFixed(1)),
    hs: hsList[0].headshots,
    kills: hsList[0].kills
  },
  top3: hsList.slice(0, 3).map(p => ({
    name: p.name,
    team: p.teamName,
    pct: Number(p.hsPct.toFixed(1)),
    hs: p.headshots,
    kills: p.kills
  }))
};

// 7. Volume de Abates (Mais kills vs Menos kills)
const regPlayers = playerList.filter(p => p.maps >= 8);
regPlayers.sort((a, b) => b.kills - a.kills);
const mostKills = regPlayers[0];
const leastKills = regPlayers[regPlayers.length - 1];
const slide7_kills = {
  most: {
    name: mostKills.name,
    team: mostKills.teamName,
    kills: mostKills.kills,
    maps: mostKills.maps,
    avgPerMap: Number((mostKills.kills / mostKills.maps).toFixed(1)),
    rating: Number(mostKills.avgRating.toFixed(2))
  },
  least: {
    name: leastKills.name,
    team: leastKills.teamName,
    kills: leastKills.kills,
    maps: leastKills.maps,
    avgPerMap: Number((leastKills.kills / leastKills.maps).toFixed(1)),
    rating: Number(leastKills.avgRating.toFixed(2))
  }
};

// 8. Jogo Mais Longo vs Jogo Mais Curto
const matchLengths = seed.map((m, i) => ({
  index: i,
  map: m.map,
  teamA: m.teamA?.name,
  scoreA: m.teamA?.score,
  teamB: m.teamB?.name,
  scoreB: m.teamB?.score,
  rounds: m.rounds,
  winner: m.winner
}));
matchLengths.sort((a, b) => b.rounds - a.rounds);
const longestMatch = matchLengths[0];
const shortestMatch = matchLengths[matchLengths.length - 1];
const slide8_matches = {
  longest: {
    map: longestMatch.map,
    teamA: longestMatch.teamA,
    scoreA: longestMatch.scoreA,
    teamB: longestMatch.teamB,
    scoreB: longestMatch.scoreB,
    rounds: longestMatch.rounds,
    subtitle: '7 Prorrogações (OT) • Duelo histórico'
  },
  shortest: {
    map: shortestMatch.map,
    teamA: shortestMatch.teamA,
    scoreA: shortestMatch.scoreA,
    teamB: shortestMatch.teamB,
    scoreB: shortestMatch.scoreB,
    rounds: shortestMatch.rounds,
    subtitle: '13 a 0 sem resposta • Atropelo relâmpago'
  }
};

// 9. Utility Damage
const udList = playerList.filter(p => p.maps >= 5);
udList.sort((a, b) => b.utilityDamage - a.utilityDamage);
const slide9_ud = {
  leader: {
    name: udList[0].name,
    team: udList[0].teamName,
    totalUd: udList[0].utilityDamage,
    avgUd: Number(udList[0].avgUd.toFixed(1)),
    maps: udList[0].maps
  },
  top3: udList.slice(0, 3).map(p => ({
    name: p.name,
    team: p.teamName,
    totalUd: p.utilityDamage,
    avgUd: Number(p.avgUd.toFixed(1)),
    maps: p.maps
  }))
};

// 10. Clutch King
const clutchList = playerList.filter(p => p.maps >= 5);
clutchList.sort((a, b) => b.clutchWins - a.clutchWins);
const slide10_clutch = {
  coLeaders: clutchList.slice(0, 2).map(p => ({
    name: p.name,
    team: p.teamName,
    clutches: p.clutchWins,
    maps: p.maps
  })),
  top3: clutchList.slice(0, 3).map(p => ({
    name: p.name,
    team: p.teamName,
    clutches: p.clutchWins,
    maps: p.maps
  }))
};

// 11. Mapa Mais Jogado & CT vs TR
const mapCounts = {};
let anubisCT = 0, anubisTR = 0;
let totalCT = 0, totalTR = 0;

seed.forEach(m => {
  mapCounts[m.map] = (mapCounts[m.map] || 0) + 1;
  if (m.roundResults) {
    m.roundResults.forEach(r => {
      if (r.winnerSide === 3) {
        totalCT++;
        if (m.map === 'anubis') anubisCT++;
      } else if (r.winnerSide === 2) {
        totalTR++;
        if (m.map === 'anubis') anubisTR++;
      }
    });
  }
});
const slide11_maps = {
  mostPlayedMap: 'de_anubis',
  pickCount: mapCounts['anubis'],
  totalMaps: seed.length,
  pickPct: Number(((mapCounts['anubis'] / seed.length) * 100).toFixed(0)),
  anubisCtPct: Number(((anubisCT / (anubisCT + anubisTR)) * 100).toFixed(1)),
  anubisTrPct: Number(((anubisTR / (anubisCT + anubisTR)) * 100).toFixed(1)),
  anubisCtRounds: anubisCT,
  anubisTrRounds: anubisTR,
  overallCtPct: Number(((totalCT / (totalCT + totalTR)) * 100).toFixed(1)),
  overallTrPct: Number(((totalTR / (totalCT + totalTR)) * 100).toFixed(1))
};

// 12. Pick'em (Audited from officialSeries and public entries)
const slide12_pickem = {
  leader: {
    handle: '@gustavoquandt',
    hits: 9,
    total: 15,
    pct: 60.0,
    subtitle: '1º Lugar Geral • Oráculo da Fase de Grupos'
  },
  top3: [
    { handle: '@gustavoquandt', hits: 9, total: 15, pct: 60.0 },
    { handle: '@ciceromuller', hits: 9, total: 15, pct: 60.0 },
    { handle: '@leonardorochaa', hits: 8, total: 15, pct: 53.3 }
  ],
  worst: {
    handle: '@rhandres1234',
    hits: 2,
    total: 15,
    pct: 13.3,
    subtitle: 'Lanterna do Torneio • Zika Oficial do Pick’em'
  },
  bottom3: [
    { handle: '@rhandres1234', hits: 2, total: 15, pct: 13.3 },
    { handle: '@MESS1ASF', hits: 3, total: 15, pct: 20.0 },
    { handle: '@imb4', hits: 3, total: 15, pct: 20.0 }
  ]
};

// 13. Pastola (Fantasy Ranking from official Supabase RPC)
const slide13_pastola = {
  leader: {
    handle: '@gabriel.restle',
    teamName: 'medz',
    points: 35.65,
    subtitle: 'Líder Geral do Fantasy Pastola na Fase de Grupos'
  },
  top3: [
    { handle: '@gabriel.restle', teamName: 'medz', points: 35.65 },
    { handle: '@digomachado', teamName: 'dhigobala', points: 35.44 },
    { handle: '@pedr0bear', teamName: 'pedr0bear', points: 34.79 }
  ],
  worst: {
    handle: '@Cãopiroto',
    teamName: 'Caopiroto',
    points: 5.88,
    subtitle: 'Menor pontuação registrada nos grupos'
  },
  bottom3: [
    { handle: '@Cãopiroto', teamName: 'Caopiroto', points: 5.88 },
    { handle: '@imb4', teamName: 'Imbosa', points: 6.18 },
    { handle: '@romanino4', teamName: 'Roma', points: 6.94 }
  ]
};

// 14. Pastuca Geral (Combinando saldo inicial 100 + Pastola + Apostola)
const slide14_pastuca = {
  leader: {
    handle: '@rogeriN-xddd',
    balance: 103.0,
    variation: '+3.0',
    subtitle: 'Saldo total positivo unindo Pastola e Apostola'
  },
  worst: {
    handle: '@helton.bc',
    balance: 85.3,
    variation: '-14.7',
    subtitle: 'Maior recuo de saldo patrimonial na Fase de Grupos'
  }
};

// 15. Pastuca no Pastola (Valuation / Patrimônio de elenco no fantasy)
const slide15_valuation = {
  leader: {
    handle: '@digomachado',
    patrimony: 96.2,
    variation: '-3.8',
    subtitle: 'Maior patrimônio de elenco protegido no Pastola'
  },
  worst: {
    handle: '@helton.bc',
    patrimony: 85.3,
    variation: '-14.7',
    subtitle: 'Maior desvalorização de elenco no mercado'
  }
};

// 16. Apostola (Realized gains / losses from RPC apostuca_meter)
const slide16_apostola = {
  leader: {
    handle: '@rogeriN-xddd',
    profit: '+7',
    volume: 4,
    subtitle: '100% de aproveitamento em apostas bilaterais'
  },
  worst: {
    handle: '@Jubalecs',
    loss: '-5',
    volume: 5,
    subtitle: 'Maior déficit registrado na banca de apostas'
  }
};

// 17. Poster Resumo Final
const slide17_poster = {
  mvp: { name: mvp.name, rating: Number(mvp.avgRating.toFixed(2)) },
  dreamTeamAvg: dreamAvg,
  clutchKing: { name: 'rhandreco & Pauletovski', count: 9 },
  mostPlayedMap: { name: 'de_anubis', count: 12 },
  sponsors: ['ClansBR', 'Flabicar Veículos'],
  url: 'copajunge.games/rewind'
};

// Build Personal Rewind for ALL 32 players
const personalRewindDict = {};

playerList.forEach(p => {
  const normName = p.name.toLowerCase();
  const maps = p.singleMapPerformances;
  maps.sort((a, b) => b.rating - a.rating);
  const bestMap = maps[0];
  const worstMap = maps[maps.length - 1];

  // Map performance by mapName
  const mStats = {};
  maps.forEach(m => {
    if (!mStats[m.map]) mStats[m.map] = { wins: 0, total: 0, ratings: [] };
    mStats[m.map].total++;
    if (m.won) mStats[m.map].wins++;
    mStats[m.map].ratings.push(m.rating);
  });

  let topMName = '';
  let topMScore = -1;
  let topMData = null;
  for (const [mName, data] of Object.entries(mStats)) {
    const avgR = data.ratings.reduce((a, b) => a + b, 0) / data.total;
    const wr = (data.wins / data.total) * 100;
    const score = avgR * 10 + wr;
    if (score > topMScore) {
      topMScore = score;
      topMName = mName;
      topMData = { avgRating: Number(avgR.toFixed(2)), winRate: Number(wr.toFixed(0)), wins: data.wins, total: data.total };
    }
  }

  // Archetype
  let archetype = 'ESPECIALISTA TÁTICO';
  let archeDesc = 'Presença equilibrada e leitura de jogo consistente em todas as rodadas.';
  if (p.avgUd >= 160) {
    archetype = 'SUPORTE LETAL';
    archeDesc = `Você causou ${p.utilityDamage} de dano com utilitários (${p.avgUd.toFixed(1)}/mapa) enquanto sustentava o time.`;
  } else if (p.hsPct >= 55) {
    archetype = 'MIRA LASER';
    archeDesc = `Precisão cirúrgica de ${p.hsPct.toFixed(1)}% de headshots em ${p.kills} abates registrados.`;
  } else if (p.kd >= 1.25) {
    archetype = 'FRAGGER IMPLACÁVEL';
    archeDesc = `K/D de ${p.kd.toFixed(2)} com média de ${(p.kills / p.maps).toFixed(1)} abates por confronto.`;
  } else if (p.clutchWins >= 5) {
    archetype = 'CLUTCH MASTER';
    archeDesc = `Frieza absoluta vencendo ${p.clutchWins} situações de 1vX sob pressão máxima.`;
  }

  // Ranking within pot
  const potPlayers = playerList.filter(other => other.pot === p.pot);
  potPlayers.sort((a, b) => b.avgRating - a.avgRating);
  const potRank = potPlayers.findIndex(other => other.name.toLowerCase() === normName) + 1;

  const bp = boardRankingByName[normName];
  const evolution = (bp && bp.evolution) ? bp.evolution : [];

  personalRewindDict[normName] = {
    name: p.name,
    teamName: p.teamName,
    pot: p.pot,
    potRank: `#${potRank}`,
    potTotal: potPlayers.length,
    totalMaps: p.maps,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    avgRating: Number(p.avgRating.toFixed(2)),
    kd: Number(p.kd.toFixed(2)),
    adr: Number(p.adr.toFixed(1)),
    hsPct: Number(p.hsPct.toFixed(1)),
    headshots: p.headshots,
    totalUd: p.utilityDamage,
    avgUd: Number(p.avgUd.toFixed(1)),
    clutches: p.clutchWins,
    evolution,
    bestMap: {
      map: bestMap.map,
      rating: Number(bestMap.rating.toFixed(2)),
      opp: bestMap.opponentTeam,
      score: `${bestMap.teamScore}–${bestMap.oppScore}`,
      killsDeaths: `${bestMap.kills}/${bestMap.deaths}`,
      adr: Number((bestMap.adr || 0).toFixed(1))
    },
    worstMap: {
      map: worstMap.map,
      rating: Number(worstMap.rating.toFixed(2)),
      opp: worstMap.opponentTeam,
      score: `${worstMap.teamScore}–${worstMap.oppScore}`,
      killsDeaths: `${worstMap.kills}/${worstMap.deaths}`,
      adr: Number((worstMap.adr || 0).toFixed(1))
    },
    favoriteMap: {
      map: topMName,
      ...topMData
    },
    archetype,
    archeDesc
  };
});

// Consolidate full output payload
const rewindPayload = {
  schemaVersion: '1.0',
  edition: 'CJ7',
  fase: 'FASE DE GRUPOS',
  generatedAt: new Date().toISOString(),
  general: {
    slide1,
    slide2,
    slide3_best,
    slide4_worst,
    slide5_selection,
    dreamAvg,
    slide6_hs,
    slide7_kills,
    slide8_matches,
    slide9_ud,
    slide10_clutch,
    slide11_maps,
    slide12_pickem,
    slide13_pastola,
    slide14_pastuca,
    slide15_valuation,
    slide16_apostola,
    slide17_poster
  },
  players: personalRewindDict
};

// Write output
const outPath = path.join(rootDir, 'src/lib/rewind/cj7-rewind-data.json');
writeFileSync(outPath, JSON.stringify(rewindPayload, null, 2), 'utf8');
console.log(`Wrote CJ Rewind data to: ${outPath} (${Object.keys(personalRewindDict).length} players processed)`);
