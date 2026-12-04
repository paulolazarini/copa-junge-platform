// services/copa-history.js
// Camada de serviço de histórico e arquivo das edições da Copa Junge

let historyDataCache = null;

const HALL_OF_FAME_PLAYER_ALIAS_ENTRIES = [
  ['dhigo92', 'Dhigo'],
  ['Bit', 'B1t'],
  ['b1t', 'B1t'],
  ['MESS1ASf', 'Messias'],
  ['Japa', 'JapaMarley'],
  ['MT', 'Matheusgsr1'],
  ['Leo1800', 'Léo'],
  ['jungee-', 'Junge'],
  ['junge', 'Junge'],
  ['umone1', 'Umone1'],
  ['Rhandreco', 'rhandreco'],
  ['iagok', 'iAgoLas'],
  ['Hotz', '_hoTz'],
  ['BobMarley', 'Bob Marley'],
  ['CaioSergio', 'caiosergioo'],
  ['Caopiroto', 'Cãopiroto'],
  ['Cissu', 'Cissuu'],
  ['DEDS5', 'Deds'],
  ['htn', 'Htn'],
  ['Leo', 'Léo'],
  ['PedroBear', 'pedr0bear'],
  ['Pedronn', 'Pedron'],
  ['pedronnnnN', 'Pedron'],
  ['Qg', 'QG'],
  ['Roxu', 'Roxu__'],
  ['Tohru', 'tohru_sc'],
  ['Daft', 'daftzera'],
  ['Menezes', 'meneziis'],
  ['OC_MESS1ASF', 'Messias'],
  ['Pimpaum', 'Pimpão'],
  ['pimpaum', 'Pimpão'],
  ['Rogerin', 'L1TTLE-xddd'],
  ['rogerin', 'L1TTLE-xddd'],
  ['rogeriN-xddd', 'L1TTLE-xddd'],
  ['Juba', 'Jubale'],
  ['juba', 'Jubale'],
  ['JubalecsTTV', 'Jubale'],
  ['pedroB', 'pedr0bear'],
  ['pedrob', 'pedr0bear'],
];
const HALL_OF_FAME_PLAYER_ALIASES = new Map(
  HALL_OF_FAME_PLAYER_ALIAS_ENTRIES.map(([nickname, canonical]) => [nickname.toLowerCase(), canonical])
);

export const hallOfFamePlayerName = nickname => {
  const normalized = typeof nickname === 'string' ? nickname.trim() : '';
  return HALL_OF_FAME_PLAYER_ALIASES.get(normalized.toLowerCase()) || normalized;
};

export function getHallOfFamePlayerAliases(nickname) {
  const canonical = hallOfFamePlayerName(nickname);
  return HALL_OF_FAME_PLAYER_ALIAS_ENTRIES
    .filter(([alias]) => hallOfFamePlayerName(alias) === canonical)
    .map(([alias]) => alias);
}

const uniqueHallOfFameLineup = lineup => [...new Set((lineup || []).map(hallOfFamePlayerName))];

/**
 * Carrega a base consolidada de histórico das edições.
 * @returns {Promise<Object>}
 */
export async function loadHistoryData() {
  if (historyDataCache) return historyDataCache;

  // Ambiente Node.js (testes e scripts)
  if (typeof window === 'undefined') {
    try {
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.resolve(process.cwd(), 'data', 'copa-junge-history.json');
      historyDataCache = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return historyDataCache;
    } catch (e) {
      console.warn('[CopaHistory] Fallback fs falhou:', e.message);
    }
  }

  // Ambiente Browser
  try {
    const res = await fetch('/data/copa-junge-history.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    historyDataCache = await res.json();
    return historyDataCache;
  } catch (err) {
    console.error('[CopaHistory] Falha ao carregar copa-junge-history.json:', err);
    throw err;
  }
}

/**
 * Retorna lista de edições disponíveis com metadados.
 */
export async function getEditions() {
  const data = await loadHistoryData();
  return Object.values(data.editions).map(ed => ({
    id: ed.id,
    slug: ed.slug,
    name: ed.name,
    order: ed.order,
    status: ed.status,
    format: ed.format,
    date: ed.date,
    metadata: ed.metadata,
    identityStatus: ed.identityStatus
  })).sort((a, b) => b.order - a.order);
}

/**
 * Retorna os dados completos de uma edição específica ('cj1' a 'cj7').
 * @param {string} editionId
 */
export async function getEdition(editionId) {
  const data = await loadHistoryData();
  const normalizedId = (editionId || 'cj6').toLowerCase().replace('copa-junge-', 'cj');
  const edition = data.editions[normalizedId] || data.editions['cj6'];
  const spreadsheetStats = data.spreadsheetStatsSource?.cupTabs?.[edition.id];
  return spreadsheetStats ? { ...edition, spreadsheetStats } : edition;
}

/**
 * Retorna times com os objetos de jogadores populados a partir de `players`.
 */
export async function getEditionTeamsWithStats(editionId) {
  const edition = await getEdition(editionId);
  const players = edition.players || [];
  const playerMap = new Map();
  for (const p of players) {
    playerMap.set(p.nickname.toLowerCase(), p);
    if (p.playerId) playerMap.set(String(p.playerId).toLowerCase(), p);
    if (Array.isArray(p.aliases)) {
      for (const al of p.aliases) {
        playerMap.set(String(al).toLowerCase(), p);
      }
    }
  }

  return (edition.teams || []).map(team => {
    const roster = (team.players || []).map(nick => {
      const pStats = playerMap.get(nick.toLowerCase()) || {
        nickname: nick,
        rating: 0,
        kd: 0,
        adr: 0,
        matchesPlayed: 0
      };
      const normalizedCaptain = hallOfFamePlayerName(team.captain).toLowerCase();
      return {
        ...pStats,
        nickname: nick,
        isCaptain: Boolean(team.captain) && normalizedCaptain === hallOfFamePlayerName(nick).toLowerCase()
      };
    });

    const activeRoster = roster.filter(p => p.matchesPlayed > 0);
    const avgRating = activeRoster.length > 0
      ? (activeRoster.reduce((sum, p) => sum + (p.rating || 0), 0) / activeRoster.length).toFixed(2)
      : '0.00';
    const totalWins = activeRoster.reduce((max, p) => Math.max(max, p.wins || 0), 0);
    const totalLosses = activeRoster.reduce((max, p) => Math.max(max, p.losses || 0), 0);

    return {
      ...team,
      roster,
      avgRating: Number(avgRating),
      stats: {
        matches: totalWins + totalLosses,
        wins: totalWins,
        losses: totalLosses,
        winRate: (totalWins + totalLosses > 0) ? ((totalWins / (totalWins + totalLosses)) * 100).toFixed(1) : '0.0'
      }
    };
  });
}

/**
 * Retorna jogadores da edição com opções de filtro e ordenação.
 */
export async function getEditionPlayers(editionId, options = {}) {
  const edition = await getEdition(editionId);
  let players = [...(edition.players || [])];

  // Atribuir time a cada jogador
  const teamByPlayer = new Map();
  for (const team of edition.teams || []) {
    for (const p of team.players || []) {
      teamByPlayer.set(p.toLowerCase(), { name: team.name, logo: team.logo });
    }
  }

  players = players.map(p => {
    const teamInfo = teamByPlayer.get(p.nickname.toLowerCase()) || { name: '—', logo: null };
    return {
      ...p,
      teamName: teamInfo.name,
      teamLogo: teamInfo.logo
    };
  });

  // Filtro por busca
  if (options.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    players = players.filter(p => p.nickname.toLowerCase().includes(q) || p.teamName.toLowerCase().includes(q));
  }

  // Filtro por pote
  if (options.pot && options.pot !== 'all') {
    const potNum = Number(options.pot);
    players = players.filter(p => p.pot === potNum);
  }

  // Filtro por time
  if (options.team && options.team !== 'all') {
    players = players.filter(p => p.teamName.toLowerCase() === options.team.toLowerCase());
  }

  // Filtro por mínimo de partidas
  if (options.minMatches) {
    const min = Number(options.minMatches);
    players = players.filter(p => (p.matchesPlayed || 0) >= min);
  }

  // Ordenação
  const sortKey = options.sortBy || 'rating';
  const sortDir = options.sortDir === 'asc' ? 1 : -1;

  players.sort((a, b) => {
    let valA = a[sortKey];
    let valB = b[sortKey];

    if (valA === undefined || valA === null) valA = 0;
    if (valB === undefined || valB === null) valB = 0;

    if (typeof valA === 'string') {
      return sortDir * valA.localeCompare(valB);
    }
    return sortDir * (valA - valB);
  });

  return players;
}

/**
 * Retorna confrontos/partidas da edição filtráveis.
 */
export async function getEditionMatches(editionId, filter = {}) {
  const edition = await getEdition(editionId);
  let matches = [...(edition.matches || [])];

  if (filter.team && filter.team !== 'all') {
    const t = filter.team.toLowerCase();
    matches = matches.filter(m =>
      (m.teamA && m.teamA.toLowerCase().includes(t)) ||
      (m.teamB && m.teamB.toLowerCase().includes(t))
    );
  }

  return matches;
}

/**
 * Retorna detalhes completos de scoreboard de uma partida caso esteja em cache.
 */
export async function getMatchStats(matchId) {
  const data = await loadHistoryData();
  if (data.matchDetailsCache && data.matchDetailsCache[matchId]) {
    return data.matchDetailsCache[matchId];
  }

  try {
    const res = await fetch(`https://www.statscj.com/api/faceit/match/${matchId}/stats`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
  } catch {
    return null;
  }
}

/**
 * Compila o Hall of Fame agregado de todas as edições.
 */
export async function getHallOfFame() {
  const data = await loadHistoryData();
  const editions = Object.values(data.editions);

  const champions = [];
  const mvps = [];
  const medals = new Map();
  const medalFor = nickname => {
    if (!medals.has(nickname)) {
      medals.set(nickname, {
        gold: 0,
        silver: 0,
        bronze: 0,
        titles: [],
        silverTitles: [],
        participationKeys: new Set()
      });
    }
    return medals.get(nickname);
  };

  for (const ed of editions) {
    if (ed.status === 'finished' && ed.metadata?.champion) {
      const champ = ed.metadata.champion;
      const runnerUp = ed.metadata.runnerUp;
      const championLineup = uniqueHallOfFameLineup(champ.lineup);
      const runnerUpLineup = uniqueHallOfFameLineup(runnerUp?.lineup);
      champions.push({
        editionId: ed.id,
        editionName: ed.name,
        date: ed.date || 'Data indisponível',
        teamName: champ.teamName,
        captain: hallOfFamePlayerName(champ.captain) || 'Não informado',
        logo: champ.logo,
        lineup: championLineup,
        runnerUp: runnerUp?.teamName || '—',
        runnerUpLineup,
        thirdPlace: ed.metadata.thirdPlace?.teamName || '—'
      });

      // Tabela de medalhas por jogador
      for (const p of championLineup) {
        const medal = medalFor(p);
        medal.gold++;
        medal.titles.push(`${ed.name} (${champ.teamName})`);
        medal.participationKeys.add(`${ed.id}\u0000${champ.teamName}`);
      }

      for (const p of runnerUpLineup) {
        const medal = medalFor(p);
        medal.silver++;
        medal.silverTitles.push(`${ed.name} (${runnerUp.teamName})`);
        medal.participationKeys.add(`${ed.id}\u0000${runnerUp.teamName}`);
      }

      if (ed.metadata.mvp) {
        mvps.push({
          editionId: ed.id,
          editionName: ed.name,
          ...ed.metadata.mvp,
          nickname: hallOfFamePlayerName(ed.metadata.mvp.nickname)
        });
      }
    }
  }

  const medalTable = [...medals.entries()].map(([nickname, count]) => ({
    nickname,
    gold: count.gold,
    silver: count.silver,
    bronze: count.bronze,
    titles: count.titles,
    silverTitles: count.silverTitles,
    participations: count.participationKeys.size,
  })).sort((a, b) => b.gold - a.gold
    || b.silver - a.silver
    || a.nickname.localeCompare(b.nickname, 'pt-BR'));

  return {
    champions,
    mvps,
    medalTable,
    allEditions: editions
  };
}

/**
 * Carrega o arquivo unificado do SiteStats (CJ1 a CJ7).
 */
export async function loadHistoricalArchive() {
  const { loadArchiveData } = await import('../src/lib/history/sitestats-history.mjs');
  return loadArchiveData();
}

/**
 * Retorna o ranking acumulado histórico (todas as edições ou edição específica).
 */
export async function getHistoricalAllTimeRanking(options = {}) {
  const { getHistoricalRanking } = await import('../src/lib/history/sitestats-history.mjs');
  return getHistoricalRanking(options);
}

/**
 * Retorna a carreira completa de um atleta através de todas as Copas disputadas.
 */
export async function getPlayerCareerHistory(playerIdOrNick) {
  const { getPlayerCareer } = await import('../src/lib/history/sitestats-history.mjs');
  return getPlayerCareer(playerIdOrNick);
}

