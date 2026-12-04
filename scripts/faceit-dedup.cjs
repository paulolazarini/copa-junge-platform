/**
 * scripts/faceit-dedup.cjs
 * 
 * Módulo de Deduplicação Global de Lobbies Faceit e Normalização de Mapas
 * Especializado para o ecossistema Copa Junge / Faceit CS2 API.
 * 
 * Funcionalidades:
 * 1. Normalização estrita de mapas da rotação ativa da Faceit (de_mirage, de_inferno,
 *    de_ancient, de_dust2, de_anubis, de_nuke, de_cache / de_vertigo).
 * 2. Descarte de mapas de aquecimento, teste, workshop ou treino (aim_*, warmup*, am_*, etc.).
 * 3. Validação de Faceit Match IDs (prefixo '1-' característico de salas Faceit CS2).
 * 4. Deduplicação global por match_id para evitar duplicação de métricas quando múltiplos
 *    atletas da CJ jogam na mesma sala/lobby.
 * 5. Agregação global consolidada de partidas, rounds e distribuição de mapas.
 */

// 1. Rotação Oficial e Canônica de Mapas Faceit CS2
const CANONICAL_MAPS = {
  de_mirage: { id: 'de_mirage', name: 'Mirage', short: 'MIR' },
  de_inferno: { id: 'de_inferno', name: 'Inferno', short: 'INF' },
  de_ancient: { id: 'de_ancient', name: 'Ancient', short: 'ANC' },
  de_dust2: { id: 'de_dust2', name: 'Dust II', short: 'D2' },
  de_anubis: { id: 'de_anubis', name: 'Anubis', short: 'ANB' },
  de_nuke: { id: 'de_nuke', name: 'Nuke', short: 'NUK' },
  de_cache: { id: 'de_cache', name: 'Cache', short: 'CCH' },
  de_vertigo: { id: 'de_vertigo', name: 'Vertigo', short: 'VTG' }
};

// Aliases para mapeamento sem ambiguidade
const MAP_ALIASES = {
  'mirage': 'de_mirage',
  'de_mirage': 'de_mirage',
  'mir': 'de_mirage',

  'inferno': 'de_inferno',
  'de_inferno': 'de_inferno',
  'inf': 'de_inferno',

  'ancient': 'de_ancient',
  'de_ancient': 'de_ancient',
  'anc': 'de_ancient',

  'dust2': 'de_dust2',
  'de_dust2': 'de_dust2',
  'd2': 'de_dust2',
  'dust_2': 'de_dust2',
  'de_dust_2': 'de_dust2',
  'dust ii': 'de_dust2',
  'dust-2': 'de_dust2',

  'anubis': 'de_anubis',
  'de_anubis': 'de_anubis',
  'anb': 'de_anubis',

  'nuke': 'de_nuke',
  'de_nuke': 'de_nuke',
  'nuk': 'de_nuke',

  'cache': 'de_cache',
  'de_cache': 'de_cache',
  'cch': 'de_cache',

  'vertigo': 'de_vertigo',
  'de_vertigo': 'de_vertigo',
  'vtg': 'de_vertigo'
};

// Padrões de mapas de aquecimento, treino, workshop ou testes que DEVEM ser descartados
const DISCARD_PATTERNS = [
  /^aim_/i,
  /^am_/i,
  /^warmup/i,
  /^warm_up/i,
  /^test/i,
  /^testing/i,
  /^practice/i,
  /^training/i,
  /^workshop/i,
  /^fy_/i,
  /^awp_/i,
  /^surf_/i,
  /^kz_/i,
  /^bhop_/i,
  /^mg_/i,
  /^gg_/i,
  /^ar_/i,
  /^cs_office/i,
  /^cs_italy/i,
  /^cs_militia/i,
  /^cs_assault/i
];

/**
 * Valida se um GUID v4 é estritamente válido (36 caracteres, formato 8-4-4-4-12)
 * @param {string} guid 
 * @returns {boolean}
 */
function isValidGuidV4(guid) {
  if (typeof guid !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(guid.trim());
}

/**
 * Verifica se um matchId pertence ao formato Faceit CS2 (prefixo '1-' seguido de UUID)
 * @param {string} matchId 
 * @returns {boolean}
 */
function isFaceitMatchId(matchId) {
  if (typeof matchId !== 'string') return false;
  const clean = matchId.trim();
  // Formato Faceit Match Room: 1-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx ou prefixo 1-
  if (clean.startsWith('1-')) {
    const rawUuid = clean.slice(2);
    return isValidGuidV4(rawUuid) || rawUuid.length >= 10;
  }
  return false;
}

/**
 * Normaliza o identificador do mapa para o ID canônico oficial.
 * Descarta mapas de teste, aquecimento ou não competitivos.
 * 
 * @param {string} rawMap Nome bruto do mapa
 * @param {Object} [options] Opções de normalização
 * @param {boolean} [options.returnObject=false] Retorna objeto completo em vez de string
 * @returns {string|Object|null} ID canônico (ex: 'de_mirage') ou null se descartado/inválido
 */
function normalizeMapName(rawMap, options = {}) {
  const returnObject = options.returnObject === true;

  if (!rawMap || typeof rawMap !== 'string') {
    return returnObject ? { isCanonical: false, isDiscarded: true, reason: 'missing_or_invalid' } : null;
  }

  let cleaned = rawMap.trim().toLowerCase();

  // Se vier com caminho de arquivo ou workshop (ex: 'workshop/12345/de_mirage.vpk')
  if (cleaned.includes('/')) {
    cleaned = cleaned.split('/').pop();
  }
  if (cleaned.endsWith('.vpk') || cleaned.endsWith('.bsp')) {
    cleaned = cleaned.replace(/\.(vpk|bsp)$/, '');
  }

  // Verificar se cai em padrão de mapa de aquecimento ou teste para descarte imediato
  for (const pattern of DISCARD_PATTERNS) {
    if (pattern.test(cleaned)) {
      return returnObject ? {
        id: cleaned,
        isCanonical: false,
        isDiscarded: true,
        reason: 'warmup_or_test_map'
      } : null;
    }
  }

  // Tentar casamento direto ou por alias
  const canonicalId = MAP_ALIASES[cleaned] || (CANONICAL_MAPS[cleaned] ? cleaned : null);

  if (canonicalId && CANONICAL_MAPS[canonicalId]) {
    const meta = CANONICAL_MAPS[canonicalId];
    return returnObject ? {
      id: meta.id,
      name: meta.name,
      short: meta.short,
      isCanonical: true,
      isDiscarded: false
    } : meta.id;
  }

  // Mapa desconhecido / não pertencente à rotação canônica da Faceit
  return returnObject ? {
    id: cleaned,
    isCanonical: false,
    isDiscarded: true,
    reason: 'non_canonical_rotation'
  } : null;
}

/**
 * Extrai o ID da partida de uma estrutura arbitrária de partida.
 * @param {Object|string} match 
 * @returns {string|null}
 */
function extractMatchId(match) {
  if (typeof match === 'string') return match.trim();
  if (!match || typeof match !== 'object') return null;
  return (match.matchId || match.match_id || match.id || match.roomId || match.room_id || null);
}

/**
 * Extrai o mapa de uma estrutura de partida.
 * @param {Object} match 
 * @returns {string|null}
 */
function extractMapName(match) {
  if (!match || typeof match !== 'object') return null;
  if (typeof match.map === 'string') return match.map;
  if (typeof match.i1 === 'string') return match.i1;
  if (Array.isArray(match.maps) && match.maps.length > 0) {
    const first = match.maps[0];
    if (typeof first === 'string') return first;
    if (first && typeof first.map === 'string') return first.map;
  }
  return null;
}

/**
 * Extrai o número total de rounds de uma partida.
 * @param {Object} match 
 * @returns {number}
 */
function extractRoundsCount(match) {
  if (!match || typeof match !== 'object') return 0;
  if (typeof match.rounds === 'number' && match.rounds > 0) return match.rounds;
  if (typeof match.round_count === 'number' && match.round_count > 0) return match.round_count;
  if (match.scoreA != null && match.scoreB != null) {
    return (Number(match.scoreA) || 0) + (Number(match.scoreB) || 0);
  }
  if (Array.isArray(match.maps) && match.maps.length > 0) {
    const m = match.maps[0];
    if (m && m.scoreA != null && m.scoreB != null) {
      return (Number(m.scoreA) || 0) + (Number(m.scoreB) || 0);
    }
  }
  return 0;
}

/**
 * Deduplica globalmente partidas Faceit (jogos fora do Hub ou agregados de múltiplos atletas).
 * Garante que quando múltiplos atletas jogam na mesma sala (match_id com prefixo 1-),
 * a partida conte estritamente 1 vez nas métricas agregadas globais.
 * 
 * @param {Array<Object>} rawMatches Lista bruta de registros de partidas de jogadores
 * @param {Object} [options] Opções de configuração
 * @param {boolean} [options.discardNonCanonical=true] Descartar partidas em mapas de teste/aquecimento
 * @param {Array<Object>|Map<string, Object>} [options.knownAthletes] Atletas conhecidos da CJ7 para rastreamento
 * @returns {Object} Resultado detalhado da deduplicação e métricas consolidadas
 */
function deduplicateFaceitMatches(rawMatches, options = {}) {
  const discardNonCanonical = options.discardNonCanonical !== false;
  const knownAthletes = options.knownAthletes || null;

  // Mapa de lookup de atletas conhecidos por GUID
  const athleteMap = new Map();
  if (Array.isArray(knownAthletes)) {
    for (const a of knownAthletes) {
      const id = a.id || a.faceitId || a.guid;
      if (id) athleteMap.set(id.toLowerCase(), a);
    }
  } else if (knownAthletes instanceof Map) {
    for (const [k, v] of knownAthletes.entries()) {
      athleteMap.set(k.toLowerCase(), v);
    }
  }

  if (!Array.isArray(rawMatches)) {
    return {
      totalRawRecords: 0,
      totalUniqueMatches: 0,
      duplicateCount: 0,
      multiAthleteLobbiesCount: 0,
      discardedWarmupCount: 0,
      uniqueMatches: [],
      lobbiesByAthleteCount: {},
      athleteLobbyCooccurrences: [],
      mapDistribution: {}
    };
  }

  const uniqueMatchesMap = new Map();
  let discardedWarmupCount = 0;
  let rawCount = rawMatches.length;

  for (const record of rawMatches) {
    const matchId = extractMatchId(record);
    if (!matchId) continue;

    const rawMap = extractMapName(record);
    const normalizedMap = normalizeMapName(rawMap);

    // Descarte de mapas não competitivos / teste / aquecimento
    if (discardNonCanonical && rawMap && !normalizedMap) {
      discardedWarmupCount++;
      continue;
    }

    const key = matchId.trim().toLowerCase();

    // Extrair dados do atleta associado a este registro (se houver)
    const athleteId = record.playerId || record.player_id || record.faceitId || record.athleteId || null;
    const athleteNick = record.nickname || record.player_nickname || record.name || null;
    const athleteRecord = athleteId ? {
      playerId: athleteId,
      nickname: athleteNick,
      team: record.team || record.teamSide || null,
      kills: record.kills ?? null,
      deaths: record.deaths ?? null,
      adr: record.adr ?? null,
      rating: record.rating ?? null,
      win: record.win ?? null
    } : null;

    if (!uniqueMatchesMap.has(key)) {
      // Primeira ocorrência desta sala/partida Faceit
      const matchObj = {
        matchId: matchId,
        isFaceitLobby: isFaceitMatchId(matchId),
        map: normalizedMap || rawMap,
        canonicalMap: normalizedMap,
        rounds: extractRoundsCount(record),
        finishedAt: record.finishedAt || record.finished_at || record.date || null,
        faceitUrl: record.faceitUrl || (isFaceitMatchId(matchId) ? `https://www.faceit.com/en/cs2/room/${matchId}` : null),
        participatingAthletes: [],
        rawOccurrences: 1,
        sourceMatch: record
      };

      if (athleteRecord) {
        matchObj.participatingAthletes.push(athleteRecord);
      } else if (Array.isArray(record.participatingAthletes)) {
        matchObj.participatingAthletes.push(...record.participatingAthletes);
      }

      uniqueMatchesMap.set(key, matchObj);
    } else {
      // Duplicata encontrada: múltiplos atletas na mesma sala Faceit!
      const existing = uniqueMatchesMap.get(key);
      existing.rawOccurrences++;

      // Atualizar contagem de rounds se o registro existente não possuía
      if ((!existing.rounds || existing.rounds === 0) && extractRoundsCount(record) > 0) {
        existing.rounds = extractRoundsCount(record);
      }

      // Adicionar atleta aos participantes da mesma sala se ainda não estiver presente
      if (athleteRecord) {
        const alreadyIn = existing.participatingAthletes.some(
          a => a.playerId && athleteRecord.playerId && a.playerId.toLowerCase() === athleteRecord.playerId.toLowerCase()
        );
        if (!alreadyIn) {
          existing.participatingAthletes.push(athleteRecord);
        }
      }
    }
  }

  // Montar lista deduplicada e compilar estatísticas de lobbies compartilhados
  const uniqueMatches = Array.from(uniqueMatchesMap.values());
  const lobbiesByAthleteCount = {};
  const cooccurrencesMap = new Map();
  const mapDistribution = {};

  // Inicializar mapa de distribuição com todos os mapas canônicos zerados
  for (const mId of Object.keys(CANONICAL_MAPS)) {
    mapDistribution[mId] = 0;
  }

  let multiAthleteLobbiesCount = 0;

  for (const m of uniqueMatches) {
    const athleteCount = m.participatingAthletes.length;
    m.athleteCount = athleteCount;
    m.isMultiAthleteLobby = athleteCount > 1;

    if (athleteCount > 1) {
      multiAthleteLobbiesCount++;
    }

    lobbiesByAthleteCount[athleteCount] = (lobbiesByAthleteCount[athleteCount] || 0) + 1;

    // Registrar distribuição de mapas (somente 1 vez por partida única!)
    if (m.canonicalMap && mapDistribution[m.canonicalMap] != null) {
      mapDistribution[m.canonicalMap]++;
    }

    // Registrar pares de atletas na mesma sala
    if (athleteCount >= 2) {
      for (let i = 0; i < athleteCount; i++) {
        for (let j = i + 1; j < athleteCount; j++) {
          const a1 = m.participatingAthletes[i];
          const a2 = m.participatingAthletes[j];
          const n1 = a1.nickname || a1.playerId;
          const n2 = a2.nickname || a2.playerId;
          const pairKey = [n1, n2].sort().join(' & ');
          
          cooccurrencesMap.set(pairKey, (cooccurrencesMap.get(pairKey) || 0) + 1);
        }
      }
    }
  }

  const athleteLobbyCooccurrences = Array.from(cooccurrencesMap.entries())
    .map(([pair, count]) => ({ pair, matchesTogether: count }))
    .sort((a, b) => b.matchesTogether - a.matchesTogether);

  const duplicateCount = rawCount - uniqueMatches.length - discardedWarmupCount;

  return {
    totalRawRecords: rawCount,
    totalUniqueMatches: uniqueMatches.length,
    duplicateCount: Math.max(0, duplicateCount),
    multiAthleteLobbiesCount,
    discardedWarmupCount,
    uniqueMatches,
    lobbiesByAthleteCount,
    athleteLobbyCooccurrences,
    mapDistribution
  };
}

/**
 * Agrega métricas globais consolidadas garantindo unicidade de partidas Faceit.
 * 
 * @param {Array<Object>} rawMatches 
 * @param {Object} [options] 
 * @returns {Object} Métricas globais consolidadas
 */
function aggregateGlobalMetrics(rawMatches, options = {}) {
  const dedup = deduplicateFaceitMatches(rawMatches, options);

  const totalRounds = dedup.uniqueMatches.reduce((acc, m) => acc + (m.rounds || 0), 0);
  const totalDuration = dedup.uniqueMatches.reduce((acc, m) => acc + (m.duration || 0), 0);

  const canonicalMatches = dedup.uniqueMatches.filter(m => m.canonicalMap != null);

  const redundancyRate = dedup.totalRawRecords > 0 
    ? ((dedup.duplicateCount / dedup.totalRawRecords) * 100).toFixed(1) + '%'
    : '0.0%';

  return {
    totalRawRecords: dedup.totalRawRecords,
    totalUniqueMatches: dedup.totalUniqueMatches,
    duplicateRecordsSaved: dedup.duplicateCount,
    redundancyRate,
    multiAthleteLobbiesCount: dedup.multiAthleteLobbiesCount,
    discardedWarmupCount: dedup.discardedWarmupCount,
    totalRoundsDisputed: totalRounds,
    averageRoundsPerMatch: dedup.totalUniqueMatches > 0 
      ? Math.round((totalRounds / dedup.totalUniqueMatches) * 10) / 10 
      : 0,
    canonicalMapDistribution: dedup.mapDistribution,
    topCooccurrences: dedup.athleteLobbyCooccurrences.slice(0, 10),
    uniqueMatchesSummary: dedup.uniqueMatches.map(m => ({
      matchId: m.matchId,
      map: m.canonicalMap || m.map,
      rounds: m.rounds,
      athleteCount: m.athleteCount,
      athletes: m.participatingAthletes.map(a => a.nickname || a.playerId)
    }))
  };
}

module.exports = {
  CANONICAL_MAPS,
  MAP_ALIASES,
  DISCARD_PATTERNS,
  isValidGuidV4,
  isFaceitMatchId,
  normalizeMapName,
  deduplicateFaceitMatches,
  aggregateGlobalMetrics
};
