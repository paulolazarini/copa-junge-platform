export function calculateCommunityOdds(entries, matches) {
  if (!Array.isArray(entries) || !Array.isArray(matches)) return [];
  return matches.map(match => {
    const isPlayoff = match?.type === 'playoff' || match?.stage === 'playoffs' || ['semifinal1', 'semifinal2', 'final', 'champion'].includes(match?.id);
    const votes = { home: 0, away: 0, draw: 0 };
    for (const entry of entries) {
      if (isPlayoff) {
        const pick = entry?.picks?.playoffs?.[match.id];
        if (pick === match.home) votes.home++;
        else if (pick === match.away) votes.away++;
      } else {
        const pick = entry?.picks?.group?.[match.id];
        if (pick === match.home) votes.home++;
        else if (pick === match.away) votes.away++;
        else if (pick === 'draw') votes.draw++;
      }
    }
    const totalVotes = votes.home + votes.away + votes.draw;
    const decisiveVotes = votes.home + votes.away;
    const outcomes = Object.fromEntries(Object.entries(votes).map(([outcome, count]) => [outcome, {
      votes: count,
      share: totalVotes && count ? count / totalVotes : null,
      decimalOdds: totalVotes && count ? totalVotes / count : null,
    }]));

    // Porcentagem de vitória relativa entre os dois times no confronto específico (Head-to-Head win share)
    const winShare = {
      home: decisiveVotes && votes.home ? votes.home / decisiveVotes : null,
      away: decisiveVotes && votes.away ? votes.away / decisiveVotes : null,
    };

    const winPct = {
      home: decisiveVotes > 0 && winShare.home !== null ? Math.round(winShare.home * 100) : null,
      away: decisiveVotes > 0 && winShare.home !== null ? (100 - Math.round(winShare.home * 100)) : null,
    };

    const sharePct = {
      home: totalVotes > 0 && outcomes.home.share !== null ? Math.round(outcomes.home.share * 100) : null,
      draw: totalVotes > 0 && outcomes.draw.share !== null ? Math.round(outcomes.draw.share * 100) : null,
      away: totalVotes > 0 && outcomes.away.share !== null ? Math.round(outcomes.away.share * 100) : null,
    };

    return {
      matchId: match.id,
      totalVotes,
      decisiveVotes,
      outcomes,
      winShare,
      winPct,
      sharePct,
    };
  });
}

export function calculateMatchWinProbability(matchOdds) {
  if (!matchOdds) return { homeWinPct: null, awayWinPct: null, homeSharePct: null, awaySharePct: null, drawSharePct: null, totalVotes: 0, decisiveVotes: 0 };
  const homeVotes = matchOdds.outcomes?.home?.votes || 0;
  const awayVotes = matchOdds.outcomes?.away?.votes || 0;
  const drawVotes = matchOdds.outcomes?.draw?.votes || 0;
  const totalVotes = matchOdds.totalVotes || (homeVotes + awayVotes + drawVotes);
  const decisiveVotes = homeVotes + awayVotes;

  const homeWinPct = decisiveVotes > 0 ? Math.round((homeVotes / decisiveVotes) * 100) : null;
  const awayWinPct = decisiveVotes > 0 && homeWinPct !== null ? (100 - homeWinPct) : null;

  const homeSharePct = totalVotes > 0 ? Math.round((homeVotes / totalVotes) * 100) : null;
  const awaySharePct = totalVotes > 0 ? Math.round((awayVotes / totalVotes) * 100) : null;
  const drawSharePct = totalVotes > 0 ? Math.round((drawVotes / totalVotes) * 100) : null;

  return {
    homeWinPct,
    awayWinPct,
    homeSharePct,
    awaySharePct,
    drawSharePct,
    totalVotes,
    decisiveVotes,
  };
}

const ALIAS_MAP = {
  semxocah: 'imb4',
  gnus: 'iagolas',
  natus: 'jubalecsttv',
  pina: 'lbasqueira',
  refluxo: 'daftzera',
  luminoia: 'umone1',
};
const canon = (id) => (id ? ALIAS_MAP[id] || id : '');

/**
 * Projeta as probabilidades de vitória nos confrontos dos Playoffs:
 * 1. Se houver palpites de playoffs abertos/disponíveis nas entradas públicas, calcula direto deles.
 * 2. Se os palpites de playoffs estiverem mascarados até o deadline, usa o histórico de palpites
 *    do confronto direto da fase de grupos entre as duas equipes como referência do duelo.
 * @param {any[]} entries
 * @param {{ top4?: any[]; groupMatches?: readonly any[] | any[] }} [options]
 */
export function calculatePlayoffOdds(entries, { top4 = [], groupMatches = [] } = {}) {
  const playoffOdds = {
    semi1: { homePct: null, awayPct: null, totalVotes: 0, source: null },
    semi2: { homePct: null, awayPct: null, totalVotes: 0, source: null },
    final: { homePct: null, awayPct: null, totalVotes: 0, source: null },
  };

  if (!Array.isArray(entries) || !Array.isArray(top4) || top4.length < 4) return playoffOdds;
  const team1 = canon(top4[0]?.id);
  const team2 = canon(top4[1]?.id);
  const team3 = canon(top4[2]?.id);
  const team4 = canon(top4[3]?.id);

  const computeH2H = (idA, idB) => {
    if (!idA || !idB || !Array.isArray(groupMatches)) return null;
    const directMatch = groupMatches.find(m => {
      const h = canon(m.home);
      const a = canon(m.away);
      return (h === idA && a === idB) || (h === idB && a === idA);
    });
    if (!directMatch) return null;
    let votesA = 0;
    let votesB = 0;
    for (const e of entries) {
      const pick = canon(e?.picks?.group?.[directMatch.id]);
      if (pick === idA) votesA++;
      else if (pick === idB) votesB++;
    }
    const decisive = votesA + votesB;
    if (decisive === 0) return null;
    const pctA = Math.round((votesA / decisive) * 100);
    return { homePct: pctA, awayPct: 100 - pctA, totalVotes: decisive, source: 'group_h2h' };
  };

  // 1. Verificar se há palpites de playoffs explícitos nos registros
  let s1Votes2 = 0;
  let s1Votes3 = 0;
  let s2Votes1 = 0;
  let s2Votes4 = 0;

  for (const e of entries) {
    const s1 = canon(e?.picks?.playoffs?.semifinal1);
    const s2 = canon(e?.picks?.playoffs?.semifinal2);
    if (s1 === team2) s1Votes2++;
    else if (s1 === team3) s1Votes3++;
    if (s2 === team1) s2Votes1++;
    else if (s2 === team4) s2Votes4++;
  }

  if (s1Votes2 + s1Votes3 > 0) {
    const total = s1Votes2 + s1Votes3;
    const pct = Math.round((s1Votes2 / total) * 100);
    playoffOdds.semi1 = { homePct: pct, awayPct: 100 - pct, totalVotes: total, source: 'playoffs' };
  } else {
    const h2h = computeH2H(team2, team3);
    if (h2h) playoffOdds.semi1 = h2h;
  }

  if (s2Votes1 + s2Votes4 > 0) {
    const total = s2Votes1 + s2Votes4;
    const pct = Math.round((s2Votes1 / total) * 100);
    playoffOdds.semi2 = { homePct: pct, awayPct: 100 - pct, totalVotes: total, source: 'playoffs' };
  } else {
    const h2h = computeH2H(team1, team4);
    if (h2h) playoffOdds.semi2 = h2h;
  }

  return playoffOdds;
}
