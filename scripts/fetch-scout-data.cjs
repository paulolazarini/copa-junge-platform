const fs = require('fs');
const path = require('path');

// 30 participants of CJ7 (6 captains + 24 draftable players) with full IDs and multi-season aliases
const PARTICIPANTS = [
  // Captains
  {
    name: 'umone1',
    role: 'captain',
    pote: null,
    pr: 1.154,
    faceitId: 'f4314c0b-4b8d-4af2-b0d0-0f913bd23aac',
    faceitNick: 'umone1',
    statsAliases: ['umone1'],
    steamOverride: '76561198055609459'
  },
  {
    name: 'iAgoLas',
    role: 'captain',
    pote: null,
    pr: 1.140,
    faceitId: '0e0c4429-2870-4c62-a4ea-b69190b5153b',
    faceitNick: 'iAgoLas',
    statsAliases: ['iagolas'],
    steamOverride: '76561197975307019'
  },
  {
    name: 'daftzera',
    role: 'captain',
    pote: null,
    pr: 1.127,
    faceitId: '227222a3-8112-4135-89aa-68b2173728a6',
    faceitNick: 'daftzera',
    statsAliases: ['daftzera'],
    steamOverride: '76561197986709534'
  },
  {
    name: 'LBasqueira',
    role: 'captain',
    pote: null,
    pr: 1.138,
    faceitId: '282387ce-89ff-47c5-a192-8ac4d6ee6c5e',
    faceitNick: 'LBasqueira',
    statsAliases: ['lbasqueira'],
    steamOverride: '76561198803363468'
  },
  {
    name: 'JubalecsTTV',
    role: 'captain',
    pote: null,
    pr: 1.146,
    faceitId: 'd98b972e-4b07-49a9-98cd-1af5177d2c9e',
    faceitNick: 'JubalecsTTV',
    statsAliases: ['jubale', 'jubalecsttv'],
    steamOverride: '76561198067013481'
  },
  {
    name: 'imb4',
    role: 'captain',
    pote: null,
    pr: 1.103,
    faceitId: '8f3e63b9-ba80-437f-a7cf-cb5554969d8f',
    faceitNick: 'imb4',
    statsAliases: ['imb4'],
    steamOverride: '76561198006845233'
  },

  // Pote 1
  {
    name: 'rhandreco',
    role: 'player',
    pote: 1,
    pr: 1.594,
    faceitId: 'a2937361-bf0b-48b3-a5c4-e1f3b906ac64',
    faceitNick: 'rhandreco',
    statsAliases: ['rhandreco'],
    steamOverride: '76561198992351468'
  },
  {
    name: 'nollan9',
    role: 'player',
    pote: 1,
    pr: 1.421,
    faceitId: '3d5b41ae-2e86-4fe3-b0ed-9769cec0d91e',
    faceitNick: 'nollan9',
    statsAliases: ['nollan9'],
    steamOverride: '76561197988174997'
  },
  {
    name: 'LEON1D4S',
    role: 'player',
    pote: 1,
    pr: 1.409,
    faceitId: 'b3028039-2d17-4a5e-a43b-506b19d7d952',
    faceitNick: 'LEON1D4S',
    statsAliases: ['leon1d4s'],
    steamOverride: '76561197986221353'
  },
  {
    name: 'Pauletovski',
    role: 'player',
    pote: 1,
    pr: 1.423,
    faceitId: '5554f418-e424-4727-a208-cb9b3bfbd0de',
    faceitNick: 'Pauletovski',
    statsAliases: ['pauletovski'],
    steamOverride: '76561198097906583'
  },
  {
    name: 'bobz1k4hs',
    role: 'player',
    pote: 1,
    pr: 1.387,
    faceitId: '1d327b74-7186-47b0-94d4-0f3a6b9bed98',
    faceitNick: 'bobz1k4hs',
    statsAliases: ['bobz1k4hs'],
    steamOverride: '76561198368617314'
  },
  {
    name: 'Roxu__',
    role: 'player',
    pote: 1,
    pr: 1.259,
    faceitId: '5412ce50-08e8-476a-ac22-89ac98d90550',
    faceitNick: 'Roxu__',
    statsAliases: ['roxu__'],
    steamOverride: '76561198342489386'
  },

  // Pote 2
  {
    name: 'Snoop-D0gg',
    role: 'player',
    pote: 2,
    pr: 1.255,
    faceitId: 'ef91378b-dddc-4e1f-a5ba-79a1bffe6850',
    faceitNick: 'Snoop-D0gg',
    statsAliases: ['snoop-d0gg'],
    steamOverride: '76561198749214505'
  },
  {
    name: 'L1TTLE-xddd',
    role: 'player',
    pote: 2,
    pr: 0.986,
    faceitId: 'e2bd8811-4fee-4321-8a6a-035dee51d910',
    faceitNick: 'L1TTLE-xddd',
    statsAliases: ['l1ttle-xddd', 'rogerin-xddd'],
    steamOverride: '76561198119199965'
  },
  {
    name: 'polippera',
    role: 'player',
    pote: 2,
    pr: 1.144,
    faceitId: 'bb1df2af-9deb-41fa-83c4-9ae0c06fd386',
    faceitNick: 'polippera',
    statsAliases: ['polippera'],
    steamOverride: '76561198341745819'
  },

  // Pote 3
  {
    name: 'Mromanino',
    role: 'player',
    pote: 3,
    pr: 1.143,
    faceitId: 'fbff5a74-0fe2-4a04-bf7c-8efdabfa6375',
    faceitNick: 'Mromanino',
    statsAliases: ['mromanino'],
    steamOverride: '76561198386874942'
  },
  {
    name: 'R1tzx',
    role: 'player',
    pote: 3,
    pr: 1.128,
    faceitId: 'fa388bf4-b168-4f3b-89d4-12fc845e2b41',
    faceitNick: 'R1tzx',
    statsAliases: ['r1tzx'],
    steamOverride: '76561199029694858'
  },
  {
    name: 'tohru_sc',
    role: 'player',
    pote: 3,
    pr: 1.107,
    faceitId: '01a68b16-a24d-4513-971f-9134cd620cad',
    faceitNick: 'tohru_sc',
    statsAliases: ['tohru_sc'],
    steamOverride: '76561197986712351'
  },

  // Pote 4
  {
    name: 'dhigo92',
    role: 'player',
    pote: 4,
    pr: 1.071,
    faceitId: 'b5074e20-1de3-4b2e-92c9-1580823d5262',
    faceitNick: 'dhigo92',
    statsAliases: ['dhigo92'],
    steamOverride: '76561198287108482'
  },
  {
    name: 'jungee-',
    role: 'player',
    pote: 4,
    pr: 1.010,
    faceitId: 'cafe1285-addc-4833-b0aa-d5a93bb9d8ce',
    faceitNick: 'jungee-',
    statsAliases: ['jungee-'],
    steamOverride: '76561198002148532'
  },
  {
    name: 'Cissuu',
    role: 'player',
    pote: 4,
    pr: 0.972,
    faceitId: '90c3c139-93e8-45ad-a883-f84a163229ec',
    faceitNick: 'Cissuu',
    statsAliases: ['cissuu'],
    steamOverride: '76561198201659327'
  },
  {
    name: 'caiosergioo',
    role: 'player',
    pote: 4,
    pr: 0.955,
    faceitId: '5ced14e7-0a78-4b35-b1a1-20cd6a92bd8c',
    faceitNick: 'caiosergioo',
    statsAliases: ['caiosergioo'],
    steamOverride: '76561197995960688'
  },
  {
    name: 'pedr0bear',
    role: 'player',
    pote: 4,
    pr: 0.953,
    faceitId: '72e8945a-7488-4544-91e0-85286f29b25c',
    faceitNick: 'pedr0bear',
    statsAliases: ['pedr0bear'],
    steamOverride: '76561197986378536'
  },
  {
    name: '_hoTz',
    role: 'player',
    pote: 4,
    pr: 0.888,
    faceitId: 'a5d43fc4-5f60-4202-8023-8067e3da5c3b',
    faceitNick: '_hoTz',
    statsAliases: ['_hotz'],
    steamOverride: '76561198050938067'
  },

  // Pote 5
  {
    name: 'zorKk',
    role: 'player',
    pote: 5,
    pr: 0.887,
    faceitId: '96e39c6f-0b9c-455d-9890-7926d4cc84c2',
    faceitNick: 'zorKk',
    statsAliases: ['zzorkkk', 'zorkkk', 'zorkk'],
    steamOverride: '76561198268005846'
  },
  {
    name: 'KgAdOo',
    role: 'player',
    pote: 5,
    pr: 0.883,
    faceitId: 'd20ade98-dc32-4522-8494-6fb18c9b683f',
    faceitNick: 'KgAdOo',
    statsAliases: ['kgadoo'],
    steamOverride: '76561199549115679'
  },
  {
    name: 'mwtheus',
    role: 'player',
    pote: 5,
    pr: 0.885,
    faceitId: 'd0eb4bad-79a7-41a2-b7cb-c9f42d39ffb8',
    faceitNick: 'mwtheus',
    statsAliases: ['mwtheus', 'matheusgsr1'],
    steamOverride: '76561198100749499'
  },
  {
    name: 'MedzR',
    role: 'player',
    pote: 5,
    pr: 0.866,
    faceitId: '6cdc12dc-beb1-4c9d-95f3-84c193f844cb',
    faceitNick: 'MedzR',
    statsAliases: ['medzr'],
    steamOverride: '76561198020134748'
  },
  {
    name: 'Leo1800',
    role: 'player',
    pote: 5,
    pr: 0.858,
    faceitId: 'b254f7a7-ad84-49e1-ac8e-4d8bf86e9b4b',
    faceitNick: 'Leo1800',
    statsAliases: ['leo1800'],
    steamOverride: '76561198049443654'
  },
  {
    name: 'SnalpinhA',
    role: 'player',
    pote: 5,
    pr: 0.846,
    faceitId: 'c4ece52b-9f2f-4160-9022-db76b0025896',
    faceitNick: 'SnalpinhA',
    statsAliases: ['snalpinha'],
    steamOverride: '76561198097597208'
  }
];

// Active Duty competitive map rotation for CS2 / Faceit
const ACTIVE_DUTY_MAPS = [
  { id: 'de_mirage', name: 'Mirage', short: 'MIR' },
  { id: 'de_inferno', name: 'Inferno', short: 'INF' },
  { id: 'de_nuke', name: 'Nuke', short: 'NUK' },
  { id: 'de_ancient', name: 'Ancient', short: 'ANC' },
  { id: 'de_anubis', name: 'Anubis', short: 'ANB' },
  { id: 'de_dust2', name: 'Dust II', short: 'D2' },
  { id: 'de_vertigo', name: 'Vertigo', short: 'VTG' }
];

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJSON(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error(`Error fetching ${url}:`, err.message);
    return null;
  }
}

async function main() {
  console.log('=== COLETANDO DADOS DO STATSCJ (TODAS AS TEMPORADAS) E FACEIT API (CJ7) ===');

  // 1. Fetch all distinct StatsCJ hubs
  // Note: MainHub mirrors SEASON_1. Distinct seasons to aggregate: SEASON_1, SEASON_2, COPA_JUNGE_6, CJ5.
  const HUB_CONFIGS = [
    { key: 'SEASON_1', name: 'Season 1', url: 'https://www.statscj.com/api/faceit/hub-stats?season=SEASON_1' },
    { key: 'SEASON_2', name: 'Season 2', url: 'https://www.statscj.com/api/faceit/hub-stats?season=SEASON_2' },
    { key: 'COPA_JUNGE_6', name: 'Copa Junge 6', url: 'https://www.statscj.com/api/faceit/hub-stats?season=COPA_JUNGE_6' },
    { key: 'CJ5', name: 'CJ5', url: 'https://www.statscj.com/api/faceit/hub-stats?season=CJ5' }
  ];

  console.log('1. Carregando dados de todos os hubs StatsCJ...');
  const seasonHubs = {};
  for (const h of HUB_CONFIGS) {
    const res = await fetchJSON(h.url);
    seasonHubs[h.key] = res?.data || [];
    console.log(`   - ${h.name} (${h.key}): ${seasonHubs[h.key].length} jogadores encontrados`);
    await sleep(150);
  }

  // 2. Fetch matches from all available match-results endpoints
  console.log('2. Mapeando partidas e rotações de mapas de todas as temporadas...');
  const matchMap = new Map(); // matchId -> array of map names in order of series
  const matchSeasonEndpoints = ['COPA_JUNGE_6', 'SEASON_2', 'CJ5'];

  for (const s of matchSeasonEndpoints) {
    const matchRes = await fetchJSON(`https://www.statscj.com/api/faceit/match-results?season=${s}`);
    if (matchRes?.success && matchRes.data?.matches) {
      for (const m of matchRes.data.matches) {
        if (m.maps && Array.isArray(m.maps) && m.maps.length > 0) {
          const mapList = m.maps.map(mp => mp.map).filter(Boolean);
          if (mapList.length > 0) {
            matchMap.set(m.matchId, mapList);
          }
        }
      }
    }
    await sleep(150);
  }
  console.log(`   Total de partidas com rotações mapeadas: ${matchMap.size}`);

  // 3. Process each of the 30 participants
  console.log('3. Processando e cruzando dados dos 30 participantes com Faceit e StatsCJ...');
  const scoutResults = [];

  for (const p of PARTICIPANTS) {
    console.log(`   -> Processando ${p.name}...`);

    // A. Query Faceit API by ID first, then fallback to nickname
    let faceitUser = null;
    if (p.faceitId) {
      const fRes = await fetchJSON(`https://api.faceit.com/users/v1/users/${p.faceitId}`);
      faceitUser = fRes?.payload;
    }
    if (!faceitUser && p.faceitNick) {
      const fRes = await fetchJSON(`https://api.faceit.com/users/v1/nicknames/${encodeURIComponent(p.faceitNick)}`);
      faceitUser = fRes?.payload;
    }

    const faceitNick = faceitUser?.nickname || p.faceitNick || p.name;
    const games = faceitUser?.games;
    const cs2Game = games?.cs2 || games?.csgo;
    const faceitElo = cs2Game?.faceit_elo || null;
    const faceitLevel = cs2Game?.skill_level || null;
    const avatar = faceitUser?.avatar || null;
    const steam64 = p.steamOverride || cs2Game?.game_id || null;

    // B. Search for player across all distinct StatsCJ hubs
    const matchedSeasonEntries = [];
    const aliasLower = (p.statsAliases || []).map(a => a.toLowerCase());
    aliasLower.push(p.name.toLowerCase());
    if (p.faceitNick) aliasLower.push(p.faceitNick.toLowerCase());

    for (const h of HUB_CONFIGS) {
      const playersList = seasonHubs[h.key] || [];
      const match = playersList.find(x => 
        (p.faceitId && x.playerId === p.faceitId) ||
        aliasLower.includes(x.nickname.toLowerCase())
      );
      if (match && match.matchesPlayed > 0) {
        matchedSeasonEntries.push({
          season: h.key,
          seasonName: h.name,
          data: match
        });
      }
    }

    // C. Consolidate StatsCJ metrics across all active seasons
    let totalMatches = 0;
    let totalWins = 0;
    let totalLosses = 0;
    let weightedRating = 0;
    let weightedAdr = 0;
    let weightedKd = 0;
    let weightedKr = 0;
    let weightedHs = 0;
    let totalKills = 0;
    let totalDeaths = 0;
    let totalAssists = 0;
    let totalFirstKills = 0;
    let totalFirstDeaths = 0;
    let totalClutchWins = 0;
    let totalClutchAttempts = 0;
    let totalClutch1v1 = 0;
    let totalClutch1v1Attempts = 0;
    let totalUtilityDamage = 0;
    let totalFlashSuccesses = 0;
    let totalPentaKills = 0;
    let totalKnifeKills = 0;
    let maxLongestStreak = 0;
    let currentStreak = 0;
    let rankingPoints = 0;
    let peakRankingPoints = 0;
    let position = 99;
    let primaryNickname = p.name;
    let patoNickname = null;
    let patoWins = 0;
    let patoCount = 0;
    let carrascoNickname = null;
    let carrascoWins = 0;
    let carrascoCount = 0;
    let amuletoNickname = null;
    let amuletoWinRate = 0;
    let kriptoniaNickname = null;
    let kritoniaWinRate = 0;

    // Map stats tracking across match history
    const mapStats = {};
    for (const m of ACTIVE_DUTY_MAPS) {
      mapStats[m.id] = {
        id: m.id,
        name: m.name,
        short: m.short,
        matches: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        ratings: [],
        adrs: [],
        avgRating: 0,
        avgAdr: 0
      };
    }

    if (matchedSeasonEntries.length > 0) {
      // Pick most representative entry for metadata (highest match count)
      const primaryEntry = [...matchedSeasonEntries].sort((a, b) => b.data.matchesPlayed - a.data.matchesPlayed)[0].data;
      primaryNickname = primaryEntry.nickname || p.name;
      rankingPoints = primaryEntry.rankingPoints || 0;
      peakRankingPoints = primaryEntry.peakRankingPoints || 0;
      position = primaryEntry.position || 99;
      currentStreak = primaryEntry.currentStreak || 0;
      patoNickname = primaryEntry.patoNickname || null;
      patoWins = primaryEntry.patoWins || 0;
      patoCount = primaryEntry.patoCount || 0;
      carrascoNickname = primaryEntry.carrascoNickname || null;
      carrascoWins = primaryEntry.carrascoWins || 0;
      carrascoCount = primaryEntry.carrascoCount || 0;
      amuletoNickname = primaryEntry.amuletoNickname || null;
      amuletoWinRate = primaryEntry.amuletoWinRate || 0;
      kriptoniaNickname = primaryEntry.kriptoniaNickname || null;
      kritoniaWinRate = primaryEntry.kritoniaWinRate || 0;

      for (const entry of matchedSeasonEntries) {
        const d = entry.data;
        const m = d.matchesPlayed;
        totalMatches += m;
        totalWins += d.wins || 0;
        totalLosses += d.losses || 0;
        weightedRating += (d.rating || 0) * m;
        weightedAdr += (d.adr || 0) * m;
        weightedKd += (d.kd || 0) * m;
        weightedKr += (d.kr || 0) * m;
        weightedHs += (d.headshotPercentage || 0) * m;

        totalKills += (d.kills || 0) * m;
        totalDeaths += (d.deaths || 0) * m;
        totalAssists += (d.assists || 0) * m;

        totalFirstKills += d.totalFirstKills || 0;
        totalFirstDeaths += d.totalFirstDeaths || 0;
        totalClutchWins += d.clutchWins || 0;
        totalClutchAttempts += d.clutchAttempts || 0;
        totalClutch1v1 += d.clutch1v1 || 0;
        totalClutch1v1Attempts += d.clutch1v1Attempts || 0;
        totalUtilityDamage += d.totalUtilityDamage || 0;
        totalFlashSuccesses += d.totalFlashSuccesses || 0;
        totalPentaKills += d.pentaKills || 0;
        totalKnifeKills += d.totalKnifeKills || 0;

        if ((d.longestWinStreak || 0) > maxLongestStreak) {
          maxLongestStreak = d.longestWinStreak;
        }

        // Process map statistics from matches in this season
        if (d.matchIds && Array.isArray(d.matchIds)) {
          // Track consecutive occurrences of matchId in BO3/BO2 series
          const matchOccurrences = {};

          for (let i = 0; i < d.matchIds.length; i++) {
            const mId = d.matchIds[i];
            const occ = matchOccurrences[mId] || 0;
            matchOccurrences[mId] = occ + 1;

            const mapSeries = matchMap.get(mId);
            if (mapSeries && mapSeries.length > 0) {
              const mapName = mapSeries[occ < mapSeries.length ? occ : (mapSeries.length - 1)];
              if (mapName && mapStats[mapName]) {
                const mapEntry = mapStats[mapName];
                mapEntry.matches++;
                const res = d.matchResults ? d.matchResults[i] : null;
                if (res === true || res === 'W') mapEntry.wins++;
                else if (res === false || res === 'L') mapEntry.losses++;

                if (d.matchRatings && typeof d.matchRatings[i] === 'number') {
                  mapEntry.ratings.push(d.matchRatings[i]);
                }
                if (d.matchADRs && typeof d.matchADRs[i] === 'number') {
                  mapEntry.adrs.push(d.matchADRs[i]);
                }
              }
            }
          }
        }
      }
    }

    // Fallbacks if player had 0 matches in all hubs (should not happen for CJ7 athletes)
    const matchesPlayed = Math.max(1, totalMatches);
    const wins = totalWins;
    const losses = totalLosses;
    const winRate = totalMatches > 0 ? Math.round((wins / matchesPlayed) * 1000) / 10 : 50.0;
    const rating = totalMatches > 0 ? Math.round((weightedRating / matchesPlayed) * 100) / 100 : p.pr;
    const adr = totalMatches > 0 ? Math.round((weightedAdr / matchesPlayed) * 10) / 10 : 70.0;
    const kd = totalMatches > 0 ? Math.round((weightedKd / matchesPlayed) * 100) / 100 : 1.0;
    const kr = totalMatches > 0 ? Math.round((weightedKr / matchesPlayed) * 100) / 100 : 0.65;
    const headshotPercentage = totalMatches > 0 ? Math.round((weightedHs / matchesPlayed) * 10) / 10 : 45.0;
    const avgKills = totalMatches > 0 ? Math.round((totalKills / matchesPlayed) * 10) / 10 : 15.0;
    const avgDeaths = totalMatches > 0 ? Math.round((totalDeaths / matchesPlayed) * 10) / 10 : 15.0;
    const avgAssists = totalMatches > 0 ? Math.round((totalAssists / matchesPlayed) * 10) / 10 : 5.0;

    const firstKillRate = (totalFirstKills + totalFirstDeaths) > 0
      ? Math.round((totalFirstKills / (totalFirstKills + totalFirstDeaths)) * 1000) / 10
      : 50.0;
    const clutchRate = totalClutchAttempts > 0
      ? Math.round((totalClutchWins / totalClutchAttempts) * 1000) / 10
      : 0.0;

    // Finalize map averages
    for (const mapId in mapStats) {
      const entry = mapStats[mapId];
      if (entry.matches > 0) {
        entry.winRate = Math.round((entry.wins / entry.matches) * 1000) / 10;
        if (entry.ratings.length > 0) {
          entry.avgRating = Math.round((entry.ratings.reduce((a, b) => a + b, 0) / entry.ratings.length) * 100) / 100;
        }
        if (entry.adrs.length > 0) {
          entry.avgAdr = Math.round((entry.adrs.reduce((a, b) => a + b, 0) / entry.adrs.length) * 10) / 10;
        }
      }
      delete entry.ratings;
      delete entry.adrs;
    }

    // Archetype and playstyle classification
    const firstKillsPerMatch = totalFirstKills / matchesPlayed;
    const utilDmgPerMatch = totalUtilityDamage / matchesPlayed;
    const flashesPerMatch = totalFlashSuccesses / matchesPlayed;

    let archetype = 'Rifler / Coringa';
    let archetypeIcon = '⚡';
    let archetypeDesc = 'Jogador versátil capaz de preencher lacunas táticas de acordo com a rodada.';

    if (firstKillsPerMatch >= 3.0 && firstKillRate >= 48.0) {
      archetype = 'Entry Fragger';
      archetypeIcon = '🎯';
      archetypeDesc = 'Agressivo nas aberturas de bomb. Cria espaço e vantagem numérica logo no início dos rounds.';
    } else if (rating >= 1.25 && adr >= 85) {
      archetype = 'Star Fragger';
      archetypeIcon = '⭐';
      archetypeDesc = 'Potência máxima de fogo da equipe. Alto dano por rodada e impacto decisivo nas vitórias.';
    } else if (clutchRate >= 28 && totalClutchWins >= 10) {
      archetype = 'Clutcher / Âncora';
      archetypeIcon = '🛡️';
      archetypeDesc = 'Frio sob pressão e consistente nos fins de round. Excelente aproveitamento em situações de 1v1 e 1v2.';
    } else if (utilDmgPerMatch >= 100 || flashesPerMatch >= 3.5) {
      archetype = 'Suporte Utilitário';
      archetypeIcon = '💡';
      archetypeDesc = 'Prepara o terreno para o time com granadas e flashes eficientes, além de alto dano com utilitárias.';
    }

    // Strengths and Weaknesses tags
    const strengths = [];
    const weaknesses = [];

    if (adr >= 85) strengths.push('Alto dano médio (ADR ' + adr + ')');
    if (rating >= 1.20) strengths.push('Rating de elite (' + rating + ')');
    if (kd >= 1.15) strengths.push('K/D positivo expressivo (' + kd + ')');
    if (firstKillRate >= 52) strengths.push('Vence duelos de abertura (' + Math.round(firstKillRate) + '%)');
    if (clutchRate >= 30) strengths.push('Confiável no clutch (' + clutchRate + '%)');
    if (headshotPercentage >= 48) strengths.push('Mira afiada (HS ' + headshotPercentage + '%)');
    if (flashesPerMatch >= 3.5) strengths.push('Flashes eficientes (' + Math.round(flashesPerMatch * 10) / 10 + '/jogo)');
    if (maxLongestStreak >= 5) strengths.push('Streak de vitórias histórico (' + maxLongestStreak + 'W)');

    if (adr < 70) weaknesses.push('ADR abaixo da média (' + adr + ')');
    if (rating < 0.95) weaknesses.push('Rating vulnerável (' + rating + ')');
    if (kd < 0.90) weaknesses.push('K/D negativo (' + kd + ')');
    if (firstKillRate < 45 && totalFirstKills > 15) weaknesses.push('Desvantagem em duelos de abertura');
    if (clutchRate < 20 && totalClutchAttempts > 15) weaknesses.push('Dificuldade em fechar clutches');

    // Cost-benefit index (PR vs Rating/ADR)
    const costBenefitDiff = Math.round((rating - p.pr) * 1000) / 1000;
    let costBenefitStatus = 'Equilibrado';
    if (costBenefitDiff >= 0.08) costBenefitStatus = 'Barganha (Subestimado no Pote)';
    else if (costBenefitDiff <= -0.08) costBenefitStatus = 'Arriscado (PR inflado)';

    // Best and worst maps
    const activeMapsList = Object.values(mapStats).filter(m => m.matches >= 2);
    const sortedByWinRate = [...activeMapsList].sort((a, b) => b.winRate - a.winRate);
    const bestMap = sortedByWinRate.length > 0 ? sortedByWinRate[0] : null;
    const worstMap = sortedByWinRate.length > 1 ? sortedByWinRate[sortedByWinRate.length - 1] : null;

    scoutResults.push({
      id: p.faceitId,
      name: p.name,
      statsNickname: primaryNickname,
      role: p.role,
      pote: p.pote,
      simulatorPR: p.pr,
      country: 'br',
      avatar,
      links: {
        statscj: `https://www.statscj.com/player/${p.faceitId}`,
        faceit: `https://www.faceit.com/en/players/${faceitNick}`,
        steam: steam64 ? `https://steamcommunity.com/profiles/${steam64}` : null,
        csstats: steam64 ? `https://csstats.gg/player/${steam64}` : null
      },
      steam64,
      faceit: {
        elo: faceitElo,
        level: faceitLevel
      },
      statsCJ: {
        rankingPoints,
        peakRankingPoints,
        position,
        matchesPlayed,
        wins,
        losses,
        winRate,
        rating,
        kd,
        adr,
        kr,
        kills: avgKills,
        deaths: avgDeaths,
        assists: avgAssists,
        headshotPercentage,
        currentStreak,
        longestWinStreak: maxLongestStreak,
        activeSeasonsCount: matchedSeasonEntries.length
      },
      tactical: {
        firstKills: totalFirstKills,
        firstDeaths: totalFirstDeaths,
        firstKillRate,
        clutch1v1: totalClutch1v1,
        clutch1v1Attempts: totalClutch1v1Attempts,
        clutchWins: totalClutchWins,
        clutchAttempts: totalClutchAttempts,
        clutchRate,
        utilityDamage: totalUtilityDamage,
        flashSuccesses: totalFlashSuccesses,
        pentaKills: totalPentaKills,
        knifeKills: totalKnifeKills
      },
      nemesis: {
        patoNickname,
        patoWins,
        patoCount,
        carrascoNickname,
        carrascoWins,
        carrascoCount,
        amuletoNickname,
        amuletoWinRate,
        kriptoniaNickname,
        kritoniaWinRate
      },
      playstyle: {
        archetype,
        archetypeIcon,
        archetypeDesc,
        strengths,
        weaknesses
      },
      costBenefit: {
        diff: costBenefitDiff,
        status: costBenefitStatus
      },
      maps: mapStats,
      bestMap: bestMap ? { id: bestMap.id, name: bestMap.name, winRate: bestMap.winRate, matches: bestMap.matches } : null,
      worstMap: worstMap ? { id: worstMap.id, name: worstMap.name, winRate: worstMap.winRate, matches: worstMap.matches } : null
    });

    await sleep(100);
  }

  // 4. Save initial consolidated database to scout-cj7.json
  const outputPath = path.join(__dirname, '..', 'scout-cj7.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    metadata: {
      generatedAt: new Date().toISOString(),
      season: 'CJ7',
      totalParticipants: scoutResults.length,
      activeDutyMaps: ACTIVE_DUTY_MAPS,
      consolidatedSeasons: ['SEASON_1', 'SEASON_2', 'COPA_JUNGE_6', 'CJ5']
    },
    participants: scoutResults
  }, null, 2));

  console.log(`\nBase consolidada inicial gerada com sucesso em: ${outputPath}`);
  console.log(`Total de participantes processados: ${scoutResults.length}/30`);
}

main().catch(err => {
  console.error('Falha geral no processo:', err);
  process.exit(1);
});
