// Lógica do Scout CJ7 (paridade 1:1 com o script inline de scout/index.html). Dados: /scout-cj7.json (idêntico ao SCOUT_DATABASE embutido).
export const ACTIVE_MAPS = [
  { id: 'de_mirage', name: 'Mirage', short: 'MIR' }, { id: 'de_inferno', name: 'Inferno', short: 'INF' },
  { id: 'de_nuke', name: 'Nuke', short: 'NUK' }, { id: 'de_ancient', name: 'Ancient', short: 'ANC' },
  { id: 'de_anubis', name: 'Anubis', short: 'ANB' }, { id: 'de_dust2', name: 'Dust II', short: 'D2' },
  { id: 'de_cache', name: 'Cache', short: 'CCH' },
];
export const TF_SHORT = { '3m': '3 Meses', '6m': '6 Meses', '1y': '1 Ano' };
export const TF_LONG = { '3m': 'Últimos 3 Meses', '6m': 'Últimos 6 Meses', '1y': 'Último 1 Ano' };
export const minMatches = tf => (tf === '3m' ? 1 : 2);

export const statsOf = (p, tf) => p.statsByTimeframe?.[tf] || p;
export const provOf = (p, tf) => p.provenanceByTimeframe?.[tf] || p.matchProvenance;
export const totalDisputed = (p, tf) => { const pr = provOf(p, tf), s = statsOf(p, tf); return pr ? pr.total : (s.mapPoolSummary?.totalMatches || s.statsCJ.matchesPlayed); };

export function filterPlayers(list, { query = '', pote = 'all', arch = 'all', map = 'all', sort = 'pr-desc', tf = '1y' }) {
  const q = query.toLowerCase().trim();
  const out = list.filter(p => {
    const s = statsOf(p, tf);
    if (q && !(p.name.toLowerCase().includes(q) || s.playstyle.archetype?.toLowerCase().includes(q) || s.playstyle.strengths?.some(x => x.toLowerCase().includes(q)))) return false;
    if (pote === 'captains' && p.role !== 'captain') return false;
    if (['1', '2', '3', '4', '5'].includes(pote) && (p.role === 'captain' || String(p.pote) !== pote)) return false;
    if (arch !== 'all' && s.playstyle.archetype !== arch) return false;
    if (map !== 'all') { const m = s.maps[map]; if (!m || m.matches < minMatches(tf) || m.winRate < 50) return false; }
    return true;
  });
  const key = {
    'pr-asc': (a, b) => a.simulatorPR - b.simulatorPR,
    'rating-desc': (a, b, A, B) => (B.statsCJ.rating || 0) - (A.statsCJ.rating || 0),
    'adr-desc': (a, b, A, B) => (B.statsCJ.adr || 0) - (A.statsCJ.adr || 0),
    'faceit-desc': (a, b) => (b.faceit.elo || 0) - (a.faceit.elo || 0),
    'fk-desc': (a, b, A, B) => (B.tactical.firstKillRate || 0) - (A.tactical.firstKillRate || 0),
    'clutch-desc': (a, b, A, B) => (B.tactical.clutchRate || 0) - (A.tactical.clutchRate || 0),
    'bargain-desc': (a, b, A, B) => B.costBenefit.diff - A.costBenefit.diff,
  }[sort] || ((a, b) => b.simulatorPR - a.simulatorPR);
  return out.sort((a, b) => key(a, b, statsOf(a, tf), statsOf(b, tf)));
}

export function kpis(list, tf) {
  let r = 0, adr = 0, best = '', diff = -999;
  for (const p of list) { const s = statsOf(p, tf); r += s.statsCJ.rating || 0; adr += s.statsCJ.adr || 0; if (s.costBenefit.diff > diff) { diff = s.costBenefit.diff; best = p.name; } }
  return { avgRating: (r / list.length).toFixed(2), avgAdr: (adr / list.length).toFixed(1), bargain: best };
}

export function mapStatus(m, tf) {
  if (m.matches >= minMatches(tf)) { if (m.winRate >= 55) return 'strong'; if (m.winRate <= 40) return 'weak'; return 'balanced'; }
  return 'neutral';
}

export function teamAnalysis(selected, tf) {
  if (!selected.length) return null;
  const S = p => statsOf(p, tf);
  const avgRating = (selected.reduce((a, b) => a + (S(b).statsCJ.rating || 0), 0) / selected.length).toFixed(2);
  const avgAdr = (selected.reduce((a, b) => a + (S(b).statsCJ.adr || 0), 0) / selected.length).toFixed(1);
  const sumPR = selected.reduce((a, b) => a + b.simulatorPR, 0).toFixed(3);
  const maps = ACTIVE_MAPS.map(({ id }) => {
    let t = 0, c = 0, name = id;
    for (const p of selected) { const m = S(p).maps[id]; if (m && m.matches > 0) { t += m.winRate; c++; name = m.name; } else if (m) name = m.name; }
    return { id, name, avgWr: c > 0 ? Math.round(t / c) : 50 };
  }).sort((a, b) => b.avgWr - a.avgWr);
  const arch = {};
  for (const p of selected) { const a = S(p).playstyle.archetype || 'Rifler / Coringa'; arch[a] = (arch[a] || 0) + 1; }
  const diag = [];
  diag.push(!arch['Entry Fragger'] ? '⚠️ Falta um Entry Fragger para garantir duelos de abertura nos bombs.' : `🎯 ${arch['Entry Fragger']}x Entry Fragger (garantia de abertura de espaço).`);
  diag.push(!arch['Clutcher / Âncora'] ? '⚠️ Falta um Clutcher/Âncora frio para fechar situações de 1v1 / 1v2.' : `🛡️ ${arch['Clutcher / Âncora']}x Clutcher/Âncora para sustentar o fim de round.`);
  if (arch['Suporte Utilitário']) diag.push(`💡 ${arch['Suporte Utilitário']}x Suporte (bom volume de flashes e dano de utilitárias).`);
  if (arch['Star Fragger']) diag.push(`⭐ ${arch['Star Fragger']}x Star Fragger (alta potência de fogo e dano por round).`);
  const sum = f => selected.reduce((a, b) => { const pr = provOf(b, tf); return a + f(pr, b); }, 0);
  const cj = sum((pr, b) => (pr ? pr.cjStats : S(b).statsCJ.matchesPlayed)), fc = sum(pr => (pr ? pr.faceit : 0)), cs = sum(pr => (pr ? pr.csNormal : 0));
  return { avgRating, avgAdr, sumPR, avgElo: Math.round(selected.reduce((a, b) => a + (b.faceit.elo || 0), 0) / selected.length), best: maps[0], second: maps[1], ban: maps[maps.length - 1], secondBan: maps[maps.length - 2], diagnostics: diag, cj, faceit: fc, cs, total: cj + fc + cs };
}

const clamp = v => Math.min(98, Math.max(35, Math.round(v)));
export function skills(s) {
  const mp = Math.max(1, s.statsCJ.matchesPlayed);
  return [
    { name: 'Abertura (Entry)', score: clamp(((s.tactical.firstKillRate || 45) - 30) * 2.3), desc: `${Number(s.tactical.firstKillRate || 0).toFixed(1)}% de First Kills`, color: '#ff7d66' },
    { name: 'Mira (Aim / HS)', score: clamp(((s.statsCJ.headshotPercentage || 45) - 25) * 2.0), desc: `${Number(s.statsCJ.headshotPercentage || 0).toFixed(1)}% HS · K/D ${Number(s.statsCJ.kd || 0).toFixed(2)}`, color: '#8ec5fc' },
    { name: 'Potência (ADR)', score: clamp(((s.statsCJ.adr || 70) - 50) * 1.9), desc: `${Number(s.statsCJ.adr || 0).toFixed(1)} dano médio/round`, color: '#ffc078' },
    { name: 'Regularidade', score: clamp(((s.statsCJ.rating || 1.0) - 0.6) * 130), desc: `Rating StatsCJ ${Number(s.statsCJ.rating || 0).toFixed(2)}`, color: '#d4f58a' },
    { name: 'Frio no Clutch', score: clamp(((s.tactical.clutchRate || 20) - 5) * 2.8), desc: `${Number(s.tactical.clutchRate || 0).toFixed(1)}% vitórias em clutch`, color: '#d1b3ff' },
    { name: 'Suporte & Flashes', score: clamp(((s.tactical.flashSuccesses / mp) * 10) + ((s.tactical.utilityDamage / mp) / 3.5)), desc: `${(s.tactical.utilityDamage || 0).toLocaleString('pt-BR')} dmg utilitária`, color: '#51cf66' },
  ];
}

export function radarPoints(scores, cx = 110, cy = 110, r = 75) {
  return scores.map((sc, i) => { const a = i * Math.PI / 3 - Math.PI / 2, d = (sc / 100) * r; return [(cx + d * Math.cos(a)).toFixed(1), (cy + d * Math.sin(a)).toFixed(1)]; });
}
