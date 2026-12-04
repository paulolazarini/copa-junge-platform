// src/lib/history/sitestats-history.mjs
// Motor de agregação de estatísticas históricas da Copa Junge (CJ1 a CJ7)
// Baseado no modelo estatístico calibrado do SiteStats (Léo Rating 3.0)

const models = {
  core: [0.5501421811387082, 1.3434626944535288, -0.6590390441897237, 0.3653253273075561],
  adr: [0.5559309943190416, 0.9320314743158957, -0.7451456712892872, 0.15677764211957057, 0.005048221416319443],
  adrKast: [0.25579994043027354, 0.8343468331572589, -0.6093281199726176, 0.0408852621170879, 0.005406325422011138, 0.3756729667982072]
};

const tallies = [
  'kills', 'deaths', 'assists', 'maps', 'rounds', 'damage', 'headshots',
  'firstKills', 'firstDeaths', 'clutchWins', 'kastRounds', 'mvp',
  'utilityDamage', 'tradeKills', 'tradeDeaths', 'bombPlants', 'bombDefuses', 'fiveKills'
];

export function calculateLeo3Rating(entries) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const isSafe = n => Number.isSafeInteger(n) && n >= 0;
  const sum = k => entries.reduce((total, p) => total + (p[k] || 0), 0);
  const rounds = sum('rounds');
  if (!rounds) return null;

  const kills = sum('kills');
  const deaths = sum('deaths');
  const assists = sum('assists');

  const predictors = [1, kills / rounds, deaths / rounds, assists / rounds];
  let coefficients = models.core;
  let adr = null;

  const damage = sum('damage');
  if (damage > 0) adr = damage / rounds;
  else if (entries.length === 1 && Number.isFinite(entries[0].adr)) adr = entries[0].adr;

  if (adr !== null) {
    coefficients = models.adr;
    predictors.push(adr);
    let kast = null;
    const kastRounds = sum('kastRounds');
    if (kastRounds > 0 && entries.every(p => p.editionId !== 'CJ1')) {
      kast = kastRounds / rounds;
    } else if (entries.length === 1 && entries[0].editionId !== 'CJ1' && Number.isFinite(entries[0].kastPct)) {
      kast = entries[0].kastPct / 100;
    }
    if (kast !== null) {
      coefficients = models.adrKast;
      predictors.push(kast);
    }
  }

  const val = coefficients.reduce((acc, c, i) => acc + c * predictors[i], 0);
  return Number(Math.max(0, val).toFixed(2));
}

let archiveCache = null;
let cj7RowsCache = null;

export async function loadArchiveData() {
  if (archiveCache) return archiveCache;
  if (typeof window === 'undefined') {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.resolve(process.cwd(), 'data', 'historico.json');
    archiveCache = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return archiveCache;
  }
  const res = await fetch('/data/historico.json');
  if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar historico.json`);
  archiveCache = await res.json();
  return archiveCache;
}

export async function loadCj7Rows(archive) {
  if (cj7RowsCache) return cj7RowsCache;
  let seed = [];
  try {
    if (typeof window === 'undefined') {
      const fs = await import('fs');
      const path = await import('path');
      const seedPath = path.resolve(process.cwd(), 'public', 'data', 'rating-leo-seed.json');
      if (fs.existsSync(seedPath)) {
        seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      }
    } else {
      const res = await fetch('/data/rating-leo-seed.json');
      if (res.ok) seed = await res.json();
    }
  } catch (err) {
    console.warn('[SiteStatsHistory] Não foi possível carregar rating-leo-seed.json para CJ7:', err.message);
  }

  if (!Array.isArray(seed) || !seed.length) {
    cj7RowsCache = [];
    return cj7RowsCache;
  }

  const counters = [
    'kills', 'deaths', 'assists', 'headshots', 'kastRounds', 'firstKills', 'firstDeaths',
    'tradeKills', 'tradeDeaths', 'clutchWins', 'mvp', 'utilityDamage', 'bombPlants', 'bombDefuses',
    'fiveKills', 'damage', 'rounds'
  ];

  const byPlayer = new Map();
  const completeIds = new Set(archive.currentCompleteIds || []);
  const currentIds = archive.currentIds || {};
  const seenMaps = new Set();

  for (const demo of seed) {
    if (!demo.sourceFile || seenMaps.has(demo.sourceFile)) continue;
    seenMaps.add(demo.sourceFile);
    const roster = new Set();
    for (const player of demo.players || []) {
      const seedId = String(player.steamId);
      if (completeIds.has(seedId)) continue;
      const id = currentIds[seedId] ?? ('cj7:' + seedId);
      if (roster.has(id)) continue;
      roster.add(id);
      let total = byPlayer.get(id);
      if (!total) {
        total = { id, name: player.name, aliases: [], maps: 0 };
        for (const c of counters) total[c] = 0;
        byPlayer.set(id, total);
      }
      if (player.name !== total.name && !total.aliases.includes(player.name)) total.aliases.push(player.name);
      total.maps++;
      const fields = { ...player, damage: player.healthDamage ?? player.damage, rounds: player.rounds ?? demo.rounds };
      for (const key of counters) {
        const val = fields[key];
        if (Number.isSafeInteger(val) && val >= 0) total[key] += val;
      }
    }
  }

  cj7RowsCache = Array.from(byPlayer.values()).map(t => {
    const kd = t.deaths > 0 ? Number((t.kills / t.deaths).toFixed(2)) : t.kills;
    const adr = t.rounds > 0 ? Number((t.damage / t.rounds).toFixed(1)) : 0;
    const hsPct = t.kills > 0 ? Number((t.headshots / t.kills * 100).toFixed(1)) : 0;
    const kastPct = t.rounds > 0 ? Number((t.kastRounds / t.rounds * 100).toFixed(1)) : 0;
    return {
      ...t,
      kd,
      adr,
      hsPct,
      kastPct,
      sourceRating: null,
      editionId: 'CJ7'
    };
  });

  return cj7RowsCache;
}

/**
 * Agrega o ranking histórico das Copas.
 */
export async function getHistoricalRanking(options = {}) {
  const archive = await loadArchiveData();
  const cj7Rows = await loadCj7Rows(archive);

  const selectedEditionId = options.editionId && options.editionId !== 'all'
    ? options.editionId.toUpperCase().replace('COPA_JUNGE_', 'CJ').replace('COPA-', 'CJ').replace('CJ0', 'CJ')
    : null;

  const editions = archive.editions.map(ed => {
    if (ed.id === 'CJ7') {
      return {
        ...ed,
        label: ed.label || 'Copa Junge 7',
        players: cj7Rows
      };
    }
    return {
      ...ed,
      label: ed.label || `Copa Junge ${ed.id.replace('CJ', '')}`
    };
  });

  const activeEditions = selectedEditionId
    ? editions.filter(e => e.id.toUpperCase() === selectedEditionId)
    : editions;

  const finishedEditions = editions.filter(e => e.podium?.status === 'verified');
  const byId = new Map();

  for (const edition of activeEditions) {
    const rows = edition.players || [];
    for (const player of rows) {
      let group = byId.get(player.id);
      if (!group) {
        group = { id: player.id, name: player.name, entries: [] };
        byId.set(player.id, group);
      }
      group.entries.push({ ...player, editionId: edition.id, editionLabel: edition.label });
      // Último nome registrado prevalece para exibição
      group.name = player.name;
    }
  }

  let aggregated = Array.from(byId.values()).map(group => {
    const row = {
      id: group.id,
      name: group.name,
      editionsCount: group.entries.length,
      editionsPlayed: group.entries.map(e => e.editionId),
      awards: []
    };

    for (const key of tallies) {
      row[key] = group.entries.reduce((sum, e) => sum + (e[key] || 0), 0);
    }

    // Podiums
    for (const ed of finishedEditions) {
      const champ = ed.podium?.champion?.players || [];
      const runner = ed.podium?.runnerUp?.players || [];
      const isChamp = champ.includes(group.id);
      const isRunner = !isChamp && runner.includes(group.id);
      if (isChamp || isRunner) {
        row.awards.push({
          editionId: ed.id,
          editionLabel: ed.label,
          editionNum: ed.id.replace('CJ', ''),
          champion: isChamp,
          isMvp: ed.podium?.mvp === group.id
        });
      }
    }

    row.titles = row.awards.filter(a => a.champion).length;
    row.runnerUps = row.awards.filter(a => !a.champion).length;

    // Ratios
    row.kd = row.deaths > 0 ? Number((row.kills / row.deaths).toFixed(2)) : row.kills;
    row.killsPerRound = row.rounds > 0 ? Number((row.kills / row.rounds).toFixed(2)) : 0;
    row.deathsPerRound = row.rounds > 0 ? Number((row.deaths / row.rounds).toFixed(2)) : 0;
    row.assistsPerRound = row.rounds > 0 ? Number((row.assists / row.rounds).toFixed(2)) : 0;
    row.killsPerEdition = Number((row.kills / row.editionsCount).toFixed(1));
    row.deathsPerEdition = Number((row.deaths / row.editionsCount).toFixed(1));
    row.assistsPerEdition = Number((row.assists / row.editionsCount).toFixed(1));
    row.roundsPerEdition = Number((row.rounds / row.editionsCount).toFixed(1));

    row.adr = row.rounds > 0 ? Number((row.damage / row.rounds).toFixed(1)) : 0;
    row.hsPct = row.kills > 0 ? Number((row.headshots / row.kills * 100).toFixed(1)) : 0;
    row.kastPct = row.rounds > 0 ? Number((row.kastRounds / row.rounds * 100).toFixed(1)) : 0;

    row.leo3 = calculateLeo3Rating(group.entries);

    // Se tiver apenas 1 edição e rating de fonte
    if (group.entries.length === 1 && group.entries[0].sourceRating) {
      row.sourceRating = Number(Number(group.entries[0].sourceRating).toFixed(2));
    }

    return row;
  });

  // Filtros
  if (options.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    aggregated = aggregated.filter(p => {
      if (p.name.toLowerCase().includes(q)) return true;
      const nicks = archive.nicknames?.[p.id] || [];
      return nicks.some(n => n.toLowerCase().includes(q));
    });
  }

  if (options.minRounds && Number(options.minRounds) > 0) {
    const mr = Number(options.minRounds);
    aggregated = aggregated.filter(p => p.rounds >= mr);
  }

  if (options.minCups && Number(options.minCups) > 0) {
    const mc = Number(options.minCups);
    aggregated = aggregated.filter(p => p.editionsCount >= mc);
  }

  // Ordenação
  const sortKey = options.sortBy || (selectedEditionId ? 'sourceRating' : 'leo3');
  const sortDir = options.sortDir === 'asc' ? 1 : -1;

  aggregated.sort((a, b) => {
    let vA = a[sortKey];
    let vB = b[sortKey];
    if (vA === undefined || vA === null) vA = 0;
    if (vB === undefined || vB === null) vB = 0;
    if (typeof vA === 'string') {
      return sortDir * vA.localeCompare(vB, 'pt-BR');
    }
    return sortDir * (vA - vB);
  });

  // Destaques / Highlights
  const bestKillsPlayer = [...aggregated].sort((a, b) => b.kills - a.kills)[0];
  const bestRatingPlayer = [...aggregated].filter(p => p.rounds >= 50).sort((a, b) => (b.leo3 || 0) - (a.leo3 || 0))[0];

  return {
    rows: aggregated,
    totalPlayers: byId.size,
    filteredCount: aggregated.length,
    editionsAvailable: editions.map(e => ({ id: e.id, label: e.label })),
    selectedEditionId: selectedEditionId || 'all',
    highlights: {
      totalEditions: activeEditions.length,
      eligiblePlayers: aggregated.length,
      topFragger: bestKillsPlayer ? { name: bestKillsPlayer.name, kills: bestKillsPlayer.kills } : null,
      topRating: bestRatingPlayer ? { name: bestRatingPlayer.name, rating: bestRatingPlayer.leo3 } : null
    }
  };
}

/**
 * Retorna os detalhes da carreira histórica de um jogador.
 */
export async function getPlayerCareer(playerIdOrName) {
  const archive = await loadArchiveData();
  const cj7Rows = await loadCj7Rows(archive);

  const needle = String(playerIdOrName).trim().toLowerCase();
  let matchedId = null;

  // Busca por ID direto
  for (const ed of archive.editions) {
    const rows = ed.id === 'CJ7' ? cj7Rows : (ed.players || []);
    for (const p of rows) {
      if (p.id.toLowerCase() === needle || p.name.toLowerCase() === needle) {
        matchedId = p.id;
        break;
      }
    }
    if (matchedId) break;
  }

  // Busca por nicknames
  if (!matchedId) {
    for (const [id, aliases] of Object.entries(archive.nicknames || {})) {
      if (aliases.some(a => a.toLowerCase() === needle)) {
        matchedId = id;
        break;
      }
    }
  }

  if (!matchedId) return null;

  const editionsPlayed = [];
  let canonicalName = needle;

  for (const ed of archive.editions) {
    const rows = ed.id === 'CJ7' ? cj7Rows : (ed.players || []);
    const p = rows.find(x => x.id === matchedId);
    if (p) {
      canonicalName = p.name;
      const isChamp = (ed.podium?.champion?.players || []).includes(matchedId);
      const isRunner = !isChamp && (ed.podium?.runnerUp?.players || []).includes(matchedId);
      const isMvp = ed.podium?.mvp === matchedId;

      const kd = p.deaths > 0 ? Number((p.kills / p.deaths).toFixed(2)) : p.kills;
      const adr = p.rounds > 0 ? Number(((p.damage || 0) / p.rounds).toFixed(1)) : (p.adr || 0);
      const hsPct = p.kills > 0 ? Number(((p.headshots || 0) / p.kills * 100).toFixed(1)) : (p.hsPct || 0);

      editionsPlayed.push({
        editionId: ed.id,
        editionLabel: ed.label || `Copa Junge ${ed.id.replace('CJ', '')}`,
        name: p.name,
        stats: {
          ...p,
          kd,
          adr,
          hsPct
        },
        awards: {
          champion: isChamp,
          runnerUp: isRunner,
          mvp: isMvp
        }
      });
    }
  }

  return {
    id: matchedId,
    name: canonicalName,
    aliases: archive.nicknames?.[matchedId] || [],
    editions: editionsPlayed,
    totalTitles: editionsPlayed.filter(e => e.awards.champion).length,
    totalRunnerUps: editionsPlayed.filter(e => e.awards.runnerUp).length,
    totalMvps: editionsPlayed.filter(e => e.awards.mvp).length
  };
}
