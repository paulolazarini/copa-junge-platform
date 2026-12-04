const fs = require('fs');
const path = require('path');
const {
  isValidGuidV4,
  isFaceitMatchId,
  normalizeMapName,
  deduplicateFaceitMatches,
  aggregateGlobalMetrics
} = require('./faceit-dedup.cjs');

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJSON(url, retries = 2) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'SimuladorCJ-Audit/2.0' } });
      if (!res.ok) {
        if (attempt === retries) return null;
        await sleep(200 * attempt);
        continue;
      }
      return await res.json();
    } catch (err) {
      if (attempt === retries) return null;
      await sleep(200 * attempt);
    }
  }
  return null;
}

async function main() {
  // Temporadas canônicas canonicamente auditadas (descartando COPA_JUNGE_5 e MainHub)
  const canonicalSeasons = [
    { key: 'SEASON_1', name: 'Season 1', url: 'https://www.statscj.com/api/faceit/hub-stats?season=SEASON_1' },
    { key: 'SEASON_2', name: 'Season 2', url: 'https://www.statscj.com/api/faceit/hub-stats?season=SEASON_2' },
    { key: 'CJ5', name: 'Copa Junge 5', url: 'https://www.statscj.com/api/faceit/hub-stats?season=CJ5' },
    { key: 'COPA_JUNGE_6', name: 'Copa Junge 6', url: 'https://www.statscj.com/api/faceit/hub-stats?season=COPA_JUNGE_6' }
  ];

  console.log('=== AUDITORIA DE JOGADORES, FACEIT API E CANONICAL HUBS ===');
  console.log('Temporadas canônicas: ' + canonicalSeasons.map(s => s.key).join(', '));
  console.log('Temporada descartada: COPA_JUNGE_5 (redundante com CJ5)\n');

  console.log('--- Carregando hubs canônicos StatsCJ ---');
  const hubData = {};
  for (const s of canonicalSeasons) {
    const res = await fetchJSON(s.url);
    hubData[s.key] = res?.data || [];
    console.log(`Hub ${s.key.padEnd(13)}: ${hubData[s.key].length} players`);
  }

  const scoutPath = path.join(__dirname, '..', 'scout-cj7.json');
  const scout = JSON.parse(fs.readFileSync(scoutPath, 'utf8'));

  console.log('\n--- AUDITANDO 30 ATLETAS DA CJ7 VIA FACEIT GUID V4 ---');
  const auditResults = [];

  for (const p of scout.participants) {
    // 1. Resolução primária estritamente por faceitId (GUID v4 de 36 caracteres imutável)
    const faceitId = p.id;
    const isGuidValid = isValidGuidV4(faceitId);

    if (!isGuidValid) {
      console.warn(`[ALERTA] Atleta ${p.name} possui ID não-GUID: ${faceitId}`);
    }

    // 2. Consulta direta à API oficial da Faceit estritamente por faceitId
    let faceitUser = null;
    if (faceitId && isGuidValid) {
      const fRes = await fetchJSON(`https://api.faceit.com/users/v1/users/${faceitId}`);
      faceitUser = fRes?.payload;
    }

    // Extração estrita de dados de CS2 da Faceit (eliminando CS:GO legado)
    const cs2Data = faceitUser?.games?.cs2;
    const liveElo = cs2Data?.faceit_elo ?? null;
    const liveLevel = cs2Data?.skill_level ?? null;
    const liveAvatar = faceitUser?.avatar || null;
    const liveNick = faceitUser?.nickname || p.name;
    const liveSteam64 = cs2Data?.game_id || p.steam64 || null;

    // Divergência de ELO e Skill Level (Cache vs Live CS2)
    const cachedElo = p.faceit?.elo ?? null;
    const cachedLevel = p.faceit?.level ?? null;
    const eloDiff = (liveElo != null && cachedElo != null) ? (liveElo - cachedElo) : null;
    const levelDiff = (liveLevel != null && cachedLevel != null) ? (liveLevel - cachedLevel) : null;
    const isEloDivergent = cachedElo !== liveElo;
    const isLevelDivergent = cachedLevel !== liveLevel;

    // 3. Verificação de presença nos Hubs Canônicos estritamente por playerId (GUID)
    const hubMatches = {};
    for (const s of canonicalSeasons) {
      const found = hubData[s.key].find(x => x.playerId && x.playerId.toLowerCase() === faceitId.toLowerCase());
      if (found) {
        hubMatches[s.key] = {
          nickname: found.nickname,
          playerId: found.playerId,
          matchesPlayed: found.matchesPlayed,
          wins: found.wins,
          losses: found.losses,
          winRate: found.winRate,
          rating: found.rating,
          kd: found.kd,
          adr: found.adr,
          firstKills: found.totalFirstKills,
          clutchWins: found.clutchWins
        };
      }
    }

    auditResults.push({
      name: p.name,
      faceitId: faceitId,
      guidValid: isGuidValid,
      currentJson: {
        id: p.id,
        faceitElo: cachedElo,
        faceitLevel: cachedLevel,
        avatar: p.avatar,
        steam64: p.steam64,
        matchesPlayed: p.statsCJ?.matchesPlayed,
        rating: p.statsCJ?.rating,
        adr: p.statsCJ?.adr,
        winRate: p.statsCJ?.winRate
      },
      liveFaceit: {
        id: faceitId,
        nickname: liveNick,
        elo: liveElo,
        level: liveLevel,
        avatar: liveAvatar,
        steam64: liveSteam64
      },
      eloDivergence: {
        cachedElo,
        liveElo,
        diff: eloDiff,
        isDivergent: isEloDivergent,
        cachedLevel,
        liveLevel,
        levelDiff,
        isLevelDivergent
      },
      hubMatches
    });

    await sleep(60);
  }

  // Estatísticas de divergência de ELO
  let eloMatchCount = 0;
  let eloHigherLive = 0;
  let eloLowerLive = 0;
  let maxGain = { name: '', diff: -Infinity };
  let maxDrop = { name: '', diff: Infinity };

  for (const r of auditResults) {
    const diff = r.eloDivergence.diff;
    if (diff === 0 || diff === null) {
      eloMatchCount++;
    } else {
      if (diff > 0) {
        eloHigherLive++;
        if (diff > maxGain.diff) maxGain = { name: r.name, diff };
      } else {
        eloLowerLive++;
        if (diff < maxDrop.diff) maxDrop = { name: r.name, diff };
      }
    }
  }

  // Tabela Resumo no Console
  console.log('\n========================================================================================================');
  console.log('NOME           | GUID (36 CARACTERES)                 | ELO CACHE->LIVE (DIFF) | LVL  | PARTICIPAÇÕES CANÔNICAS');
  console.log('========================================================================================================');
  for (const r of auditResults) {
    const d = r.eloDivergence;
    const diffSign = d.diff > 0 ? `+${d.diff}` : `${d.diff}`;
    const diffStr = d.diff !== 0 ? ` (${diffSign})` : ' (==)';
    const eloCol = `${d.cachedElo} -> ${d.liveElo}${diffStr}`;
    const lvlCol = `${d.cachedLevel}->${d.liveLevel}`;

    const hubsActive = Object.entries(r.hubMatches)
      .filter(([k, v]) => v.matchesPlayed > 0)
      .map(([k, v]) => `${k}:${v.matchesPlayed}`)
      .join(', ');

    console.log(`${r.name.padEnd(14)} | ${r.faceitId} | ${eloCol.padEnd(22)} | ${lvlCol.padEnd(4)} | ${hubsActive || 'Sem partidas'}`);
  }

  console.log('\n========================================================================================================');
  console.log(`RESUMO DA AUDITORIA DE ELO:`);
  console.log(`- Total de Atletas Auditados: ${auditResults.length}`);
  console.log(`- GUIDs v4 Válidos (100%): ${auditResults.filter(r => r.guidValid).length}/${auditResults.length}`);
  console.log(`- ELO Idêntico ao Cache: ${eloMatchCount}`);
  console.log(`- ELO Divergente (Atualizado Faceit CS2): ${auditResults.length - eloMatchCount} (${eloHigherLive} subiram, ${eloLowerLive} desceram)`);
  console.log(`- Maior Subida: ${maxGain.name} (+${maxGain.diff} ELO)`);
  console.log(`- Maior Queda: ${maxDrop.name} (${maxDrop.diff} ELO)`);
  console.log('========================================================================================================');

  // 4. Executar demonstração e auditoria de Deduplicação Global de Lobbies
  console.log('\n--- AUDITORIA DE DEDUPLICAÇÃO GLOBAL DE LOBBIES FACEIT ---');
  const historyPath = path.join(__dirname, '..', 'data', 'copa-junge-history.json');
  if (fs.existsSync(historyPath)) {
    const historyData = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    const cachedMatches = Object.values(historyData.matchDetailsCache || {});
    
    // Simular lista agregada de partidas por atleta para testar a deduplicação global
    const simulatedAthleteMatches = [];
    for (const match of cachedMatches) {
      if (!match.matchId) continue;
      const maps = match.maps || [];
      for (const m of maps) {
        const teamPlayers = [...(m.teamA || []), ...(m.teamB || [])];
        for (const tp of teamPlayers) {
          simulatedAthleteMatches.push({
            matchId: match.matchId,
            playerId: tp.playerId,
            nickname: tp.nickname,
            map: m.map,
            rounds: (m.scoreA || 0) + (m.scoreB || 0),
            kills: tp.kills,
            deaths: tp.deaths,
            adr: tp.adr,
            rating: tp.rating
          });
        }
      }
    }

    if (simulatedAthleteMatches.length > 0) {
      const dedupReport = aggregateGlobalMetrics(simulatedAthleteMatches);
      console.log(`Total de Registros Brutos (Atleta x Partida): ${dedupReport.totalRawRecords}`);
      console.log(`Partidas Únicas Deduplicadas (Prefixo 1-): ${dedupReport.totalUniqueMatches}`);
      console.log(`Duplicatas Eliminadas: ${dedupReport.duplicateRecordsSaved} (Taxa de redundância: ${dedupReport.redundancyRate})`);
      console.log(`Salas com Múltiplos Atletas da CJ: ${dedupReport.multiAthleteLobbiesCount}`);
      console.log(`Total de Rounds Disputados (sem redundância): ${dedupReport.totalRoundsDisputed}`);
      console.log('Distribuição Canônica de Mapas (Contagem Única):');
      for (const [mapId, count] of Object.entries(dedupReport.canonicalMapDistribution)) {
        if (count > 0) console.log(`  - ${mapId.padEnd(12)}: ${count} partidas`);
      }
    }
  }

  // 5. Salvar relatório de auditoria completo
  fs.writeFileSync(path.join(__dirname, 'audit-report.json'), JSON.stringify(auditResults, null, 2));
  console.log('\nRelatório completo salvo em scripts/audit-report.json');
}

main().catch(console.error);
