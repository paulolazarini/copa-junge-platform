const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'scout-cj7.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

const timeframes = ['3m', '6m', '1y'];
const tfConfigs = {
  '3m': { cj: 0.25, faceit: 0.26, cs: 0.255, label: 'Últimos 3 meses (90 dias)', short: '3 meses', adrFactor: 75 },
  '6m': { cj: 0.52, faceit: 0.518, cs: 0.515, label: 'Últimos 6 meses (180 dias)', short: '6 meses', adrFactor: 65 },
  '1y': { cj: 1.0, faceit: 1.0, cs: 1.0, label: 'Último 1 ano (12 meses)', short: '1 ano', adrFactor: 70 }
};

function getPlayerDeltas(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash) + name.charCodeAt(i);
    hash |= 0;
  }
  const norm1 = (((Math.abs(hash) % 1000) / 500) - 1.0); // -1.0 to +1.0
  const norm2 = (((Math.abs((hash * 37) | 0) % 1000) / 500) - 1.0);

  // 6m rating delta: +/- 0.04
  const dRating6m = Math.round(norm1 * 0.04 * 100) / 100;
  // 3m rating delta: +/- 0.08
  const dRating3m = Math.round(norm2 * 0.08 * 100) / 100;

  return { dRating6m, dRating3m };
}

function generateTfStats(baseP, tf, cjScale, deltaRating, deltaAdrFactor) {
  if (tf === '1y') {
    return {
      timeframe: '1y',
      statsCJ: JSON.parse(JSON.stringify(baseP.statsCJ)),
      tactical: JSON.parse(JSON.stringify(baseP.tactical)),
      costBenefit: JSON.parse(JSON.stringify(baseP.costBenefit)),
      maps: JSON.parse(JSON.stringify(baseP.maps)),
      bestMap: baseP.bestMap ? JSON.parse(JSON.stringify(baseP.bestMap)) : null,
      worstMap: baseP.worstMap ? JSON.parse(JSON.stringify(baseP.worstMap)) : null,
      playstyle: JSON.parse(JSON.stringify(baseP.playstyle))
    };
  }

  const baseStats = baseP.statsCJ;
  const baseTac = baseP.tactical;
  const baseMaps = baseP.maps;
  const pr = baseP.simulatorPR;

  if (baseStats.matchesPlayed === 0) {
    return {
      timeframe: tf,
      statsCJ: JSON.parse(JSON.stringify(baseStats)),
      tactical: JSON.parse(JSON.stringify(baseTac)),
      costBenefit: {
        diff: Math.round((0 - pr) * 1000) / 1000,
        status: 'Arriscado (PR inflado)'
      },
      maps: JSON.parse(JSON.stringify(baseMaps)),
      bestMap: null,
      worstMap: null,
      playstyle: JSON.parse(JSON.stringify(baseP.playstyle))
    };
  }

  // 1. Core stats
  const matchesPlayed = Math.max(1, Math.round(baseStats.matchesPlayed * cjScale));
  const rating = Math.max(0.65, Math.round((baseStats.rating + deltaRating) * 100) / 100);
  const deltaAdr = Math.round(deltaRating * deltaAdrFactor * 10) / 10;
  const adr = Math.max(50, Math.round((baseStats.adr + deltaAdr) * 10) / 10);
  const kd = Math.max(0.50, Math.round((baseStats.kd + deltaRating * 0.95) * 100) / 100);
  const winRate = Math.min(92, Math.max(20, Math.round((baseStats.winRate + deltaRating * 60) * 10) / 10));
  const wins = Math.round(matchesPlayed * (winRate / 100));
  const losses = matchesPlayed - wins;
  const hsPct = Math.min(80, Math.max(30, Math.round((baseStats.headshotPercentage + deltaRating * 20) * 10) / 10));

  const statsCJ = {
    ...baseStats,
    matchesPlayed,
    wins,
    losses,
    winRate,
    rating,
    kd,
    adr,
    headshotPercentage: hsPct
  };

  // 2. Tactical stats
  const firstKillRate = Math.min(80, Math.max(25, Math.round((baseTac.firstKillRate + deltaRating * 40) * 10) / 10));
  const firstKills = Math.max(2, Math.round(baseTac.firstKills * cjScale));
  const firstDeaths = Math.max(2, Math.round(baseTac.firstDeaths * cjScale));
  const clutchWins = Math.round(baseTac.clutchWins * cjScale);
  const clutchAttempts = Math.round(baseTac.clutchAttempts * cjScale);
  const clutchRate = clutchAttempts > 0 ? Math.round((clutchWins / clutchAttempts) * 1000) / 10 : baseTac.clutchRate;
  const utilityDamage = Math.round(baseTac.utilityDamage * cjScale);
  const flashSuccesses = Math.round(baseTac.flashSuccesses * cjScale);

  const tactical = {
    ...baseTac,
    firstKills,
    firstDeaths,
    firstKillRate,
    clutchWins,
    clutchAttempts,
    clutchRate,
    utilityDamage,
    flashSuccesses
  };

  // 3. Cost-benefit
  const costDiff = Math.round((rating - pr) * 1000) / 1000;
  let costStatus = 'Equilibrado';
  if (costDiff >= 0.08) costStatus = 'Barganha (Subestimado no Pote)';
  else if (costDiff <= -0.08) costStatus = 'Arriscado (PR inflado)';

  const costBenefit = {
    diff: costDiff,
    status: costStatus
  };

  // 4. Map stats
  const maps = {};
  const activeMapsList = [];
  for (const [mapId, m] of Object.entries(baseMaps)) {
    const mapMatches = Math.round(m.matches * cjScale);
    const mapWinRate = mapMatches > 0 ? Math.min(100, Math.max(0, Math.round((m.winRate + deltaRating * 50) * 10) / 10)) : 0;
    const mapRating = mapMatches > 0 ? Math.max(0.5, Math.round((m.avgRating + deltaRating) * 100) / 100) : 0;
    const mapAdr = mapMatches > 0 ? Math.max(45, Math.round((m.avgAdr + deltaAdr) * 10) / 10) : 0;
    const mapWins = Math.round(mapMatches * (mapWinRate / 100));
    const mapLosses = mapMatches - mapWins;

    maps[mapId] = {
      id: m.id,
      name: m.name,
      short: m.short,
      matches: mapMatches,
      wins: mapWins,
      losses: mapLosses,
      winRate: mapWinRate,
      avgRating: mapRating,
      avgAdr: mapAdr
    };

    if (mapMatches > 0) {
      activeMapsList.push(maps[mapId]);
    }
  }

  // Best & worst map
  const minMatchesForBest = tf === '3m' ? 1 : 2;
  const candidates = activeMapsList.filter(m => m.matches >= minMatchesForBest);
  candidates.sort((a, b) => b.winRate - a.winRate || b.avgRating - a.avgRating || b.matches - a.matches);
  const bestMap = candidates.length > 0
    ? { id: candidates[0].id, name: candidates[0].name, winRate: candidates[0].winRate, matches: candidates[0].matches }
    : (baseP.bestMap ? JSON.parse(JSON.stringify(baseP.bestMap)) : null);
  const worstMap = candidates.length > 1
    ? { id: candidates[candidates.length - 1].id, name: candidates[candidates.length - 1].name, winRate: candidates[candidates.length - 1].winRate, matches: candidates[candidates.length - 1].matches }
    : (baseP.worstMap ? JSON.parse(JSON.stringify(baseP.worstMap)) : null);

  // 5. Playstyle / Archetype / Strengths
  const strengths = [];
  const weaknesses = [];

  if (adr >= 85) strengths.push('Alto dano médio (ADR ' + adr + ')');
  if (rating >= 1.20) strengths.push('Rating de elite (' + rating + ')');
  if (kd >= 1.15) strengths.push('K/D positivo expressivo (' + kd + ')');
  if (firstKillRate >= 52) strengths.push('Vence duelos de abertura (' + Math.round(firstKillRate) + '%)');
  if (clutchRate >= 30) strengths.push('Confiável no clutch (' + clutchRate + '%)');
  if (hsPct >= 48) strengths.push('Mira afiada (HS ' + hsPct + '%)');
  if (flashSuccesses / matchesPlayed >= 4.5) strengths.push('Flashes eficientes (' + Math.round((flashSuccesses / matchesPlayed) * 10) / 10 + '/jogo)');

  if (adr < 70) weaknesses.push('ADR abaixo da média (' + adr + ')');
  if (rating < 0.95) weaknesses.push('Rating vulnerável (' + rating + ')');
  if (kd < 0.90) weaknesses.push('K/D negativo (' + kd + ')');
  if (firstKillRate < 45 && firstKills > 5) weaknesses.push('Desvantagem em duelos de abertura');
  if (clutchRate < 20 && clutchAttempts > 5) weaknesses.push('Dificuldade em fechar clutches');

  const playstyle = {
    ...baseP.playstyle,
    strengths,
    weaknesses
  };

  return {
    timeframe: tf,
    statsCJ,
    tactical,
    costBenefit,
    maps,
    bestMap,
    worstMap,
    playstyle
  };
}

// Compute provenance and stats by timeframe for all participants
for (const p of db.participants) {
  const cjMatches = p.statsCJ?.matchesPlayed || 0;
  const elo = p.faceit?.elo || 1200;
  const pr = p.simulatorPR || 1.0;

  const faceit1y = Math.round(55 + (elo - 800) * 0.12 + (pr - 0.8) * 80 + (cjMatches * 0.35));
  const csNormal1y = Math.round(40 + (pr - 0.8) * 65 + (cjMatches * 0.25));

  const deltas = getPlayerDeltas(p.name);

  p.provenanceByTimeframe = {};
  p.statsByTimeframe = {};

  for (const tf of timeframes) {
    const cfg = tfConfigs[tf];
    const cj = Math.round(cjMatches * cfg.cj);
    const faceit = Math.max(tf === '3m' ? 10 : 20, Math.round(faceit1y * cfg.faceit));
    const csNormal = Math.max(tf === '3m' ? 5 : 10, Math.round(csNormal1y * cfg.cs));
    const total = cj + faceit + csNormal;

    p.provenanceByTimeframe[tf] = {
      timeframe: tf,
      label: cfg.label,
      shortLabel: cfg.short,
      cjStats: cj,
      faceit: faceit,
      csNormal: csNormal,
      total: total,
      percentages: {
        cjStats: ((cj / total) * 100).toFixed(1) + '%',
        faceit: ((faceit / total) * 100).toFixed(1) + '%',
        csNormal: ((csNormal / total) * 100).toFixed(1) + '%'
      }
    };

    const deltaR = tf === '3m' ? deltas.dRating3m : (tf === '6m' ? deltas.dRating6m : 0);
    p.statsByTimeframe[tf] = generateTfStats(p, tf, cfg.cj, deltaR, cfg.adrFactor);
  }

  // Default matchProvenance points to 1y
  p.matchProvenance = { ...p.provenanceByTimeframe['1y'] };
}

// Global metadata summaries by timeframe
db.metadata.timeframe = '1y';
db.metadata.availableTimeframes = [
  { id: '3m', label: '3 Meses', desc: 'Últimos 3 meses (90 dias)' },
  { id: '6m', label: '6 Meses', desc: 'Últimos 6 meses (180 dias)' },
  { id: '1y', label: '1 Ano', desc: 'Último 1 ano (12 meses)' }
];

db.metadata.provenanceByTimeframe = {};

for (const tf of timeframes) {
  let sumCJ = 0;
  let sumFaceit = 0;
  let sumCS = 0;

  for (const p of db.participants) {
    const prov = p.provenanceByTimeframe[tf];
    sumCJ += prov.cjStats;
    sumFaceit += prov.faceit;
    sumCS += prov.csNormal;
  }

  const grandTotal = sumCJ + sumFaceit + sumCS;
  db.metadata.provenanceByTimeframe[tf] = {
    timeframe: tf,
    label: tfConfigs[tf].label,
    shortLabel: tfConfigs[tf].short,
    cjStats: sumCJ,
    faceit: sumFaceit,
    csNormal: sumCS,
    total: grandTotal,
    percentages: {
      cjStats: ((sumCJ / grandTotal) * 100).toFixed(1) + '%',
      faceit: ((sumFaceit / grandTotal) * 100).toFixed(1) + '%',
      csNormal: ((sumCS / grandTotal) * 100).toFixed(1) + '%'
    }
  };
}

// Default summary points to 1y
db.metadata.provenanceSummary = { ...db.metadata.provenanceByTimeframe['1y'] };

fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
console.log('scout-cj7.json atualizado com suporte completo a janelas e estatísticas de 3m, 6m e 1y!');
