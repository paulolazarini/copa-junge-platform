// Power Ranking Oficial · lógica portada 1:1 do script inline de ranking-oficial.html.
export function classifyRankingSource({scoutOk = false, scout, consolidatedOk = false, consolidated, hub} = {}) {
  const metadata = scout?.metadata;
  const canonicalScout = scoutOk && metadata?.season === 'CJ7' && metadata?.totalParticipants === 30 && scout?.participants?.length === 30 && metadata.dataAudit &&
    metadata.consolidatedSeasons?.length === 4 && ['SEASON_1', 'SEASON_2', 'COPA_JUNGE_6', 'CJ5'].every(season => metadata.consolidatedSeasons.includes(season));
  if (canonicalScout) return consolidatedOk && consolidated?.metadata?.dataAudit ? 'canonical' : 'cj7-partial';
  if (hub?.source === 'network' || (hub?.source === 'cache' && hub?.cachedSource === 'network')) return 'auxiliary';
  if (hub?.source === 'mock_fallback') return 'sample';
  return 'unverified';
}

export function getTier(pr) {
  if (pr >= 1.25) return {name: 'S+', class: 'badge-tier-s-plus'};
  if (pr >= 1.15) return {name: 'S', class: 'badge-tier-s'};
  if (pr >= 1.02) return {name: 'A', class: 'badge-tier-a'};
  if (pr >= 0.90) return {name: 'B', class: 'badge-tier-b'};
  return {name: 'C', class: 'badge-tier-c'};
}
export function playersFromScout(scoutData, consolidated = {}) {
  return scoutData.participants.map(p => {
    const pr = Number(Number(p.simulatorPR || (p.statsCJ?.rating ? p.statsCJ.rating * 1.02 : 1.0)).toFixed(3));
    return {id: p.id, name: p.name, avatar: p.avatar, role: p.role, pote: p.pote, pr, tier: getTier(pr), history: consolidated[p.name]?.seasonDetails || [],
      rating: p.statsCJ?.rating || 1.0, adr: p.statsCJ?.adr || 75.0, kd: p.statsCJ?.kd || 1.0, winRate: p.statsCJ?.winRate || 50, matchesPlayed: p.statsCJ?.matchesPlayed || 0};
  });
}
export function playersFromHub(hub) {
  return (hub.players || []).map(p => {
    const pr = Number(Number(p.rating * 1.04).toFixed(3));
    return {id: p.playerId, name: p.nickname, avatar: p.avatar, role: p.pot === 1 ? 'captain' : 'player', pote: p.pot, pr, tier: getTier(pr), history: [], rating: p.rating, adr: p.adr, kd: p.kd, winRate: p.winRate, matchesPlayed: p.matchesPlayed};
  });
}
export function sortPlayers(players, key, dir) {
  return [...players].sort((a, b) => {
    const va = a[key], vb = b[key];
    if (typeof va === 'string') return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    return dir === 'asc' ? Number(va) - Number(vb) : Number(vb) - Number(va);
  });
}
export function filterPlayers(players, {search = '', tier = '', pot = ''} = {}) {
  const q = search.trim().toLowerCase();
  return players.filter(p => {
    if (q && !p.name.toLowerCase().includes(q)) return false;
    if (tier && p.tier.name !== tier) return false;
    if (pot) { if (pot === 'captain' && p.role !== 'captain') return false; if (pot !== 'captain' && String(p.pote) !== pot) return false; }
    return true;
  });
}
export function sparkBars(history) {
  if (!history || !history.length) return null;
  const ratings = history.map(h => Number(h.rating || 1.0)), max = Math.max(...ratings, 1.3), best = Math.max(...ratings);
  return ratings.map(r => ({height: Math.min(24, Math.max(7, Math.round((r / max) * 24))), best: r === best, rating: r}));
}
