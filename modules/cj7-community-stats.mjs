export const CJ7_CAPTAINS = Object.freeze([
  {name:'umone1',pr:1.154},
  {name:'iAgoLas',pr:1.140},
  {name:'daftzera',pr:1.127},
  {name:'LBasqueira',pr:1.138},
  {name:'JubalecsTTV',pr:1.146},
  {name:'imb4',pr:1.103},
]);

export const CJ7_PLAYERS = Object.freeze([
  {name:'rhandreco',pr:1.594,pote:1}, {name:'nollan9',pr:1.421,pote:1},
  {name:'LEON1D4S',pr:1.409,pote:1}, {name:'Pauletovski',pr:1.423,pote:1},
  {name:'bobz1k4hs',pr:1.387,pote:1}, {name:'Snoop-D0gg',pr:1.255,pote:2},
  {name:'Roxu__',pr:1.259,pote:1}, {name:'L1TTLE-xddd',pr:0.986,pote:2},
  {name:'polippera',pr:1.144,pote:2}, {name:'Mromanino',pr:1.143,pote:3},
  {name:'R1tzx',pr:1.128,pote:3}, {name:'tohru_sc',pr:1.107,pote:3},
  {name:'dhigo92',pr:1.071,pote:4}, {name:'jungee-',pr:1.010,pote:4},
  {name:'Cissuu',pr:0.972,pote:4}, {name:'caiosergioo',pr:0.955,pote:4},
  {name:'pedr0bear',pr:0.953,pote:4}, {name:'_hoTz',pr:0.888,pote:4},
  {name:'zorKk',pr:0.887,pote:5}, {name:'KgAdOo',pr:0.883,pote:5},
  {name:'mwtheus',pr:0.885,pote:5}, {name:'MedzR',pr:0.866,pote:5},
  {name:'Leo1800',pr:0.858,pote:5}, {name:'SnalpinhA',pr:0.846,pote:5},
]);

const integer = value => Number.isSafeInteger(value);

export function validateCommunityStats(value) {
  if (!value || typeof value !== 'object' || !integer(value.total) || value.total < 0
    || !Array.isArray(value.players) || !Array.isArray(value.formations)) throw new Error('Invalid statistics');
  const validPlayer = item => item && integer(item.team) && item.team >= 0 && item.team < CJ7_CAPTAINS.length
    && integer(item.player) && item.player >= 0 && item.player < CJ7_PLAYERS.length
    && integer(item.count) && item.count >= 0 && item.count <= value.total;
  const validFormation = item => item && integer(item.team) && item.team >= 0 && item.team < CJ7_CAPTAINS.length
    && integer(item.count) && item.count > 0 && item.count <= value.total
    && Array.isArray(item.players) && item.players.length === 4 && new Set(item.players).size === 4
    && item.players.every(id => integer(id) && id >= 0 && id < CJ7_PLAYERS.length);
  if (!value.players.every(validPlayer) || !value.formations.every(validFormation)) throw new Error('Invalid statistics');
  return {total:value.total,players:value.players,formations:value.formations};
}

export function formatCommunityFrequency(count, total) {
  return new Intl.NumberFormat('pt-BR', {style:'percent',maximumFractionDigits:1}).format(total ? count / total : 0);
}

export function communityStatsView(data, captainId = 0) {
  data = validateCommunityStats(data);
  if (!integer(captainId) || !CJ7_CAPTAINS[captainId]) throw new Error('Invalid captain');
  const formations = [...data.formations].sort((a,b) => b.count - a.count);
  const likelyTeams = CJ7_CAPTAINS.map((captain, team) => {
    const candidates = formations.filter(item => item.team === team);
    const top = candidates[0] || null;
    return {
      captain, team, top,
      tied: Boolean(top && candidates.filter(item => item.count === top.count).length > 1),
      members: top ? [...top.players].sort((a,b) => {
        const order = player => player.pote === 1 ? 0 : player.pote === 5 ? 1 : 2;
        return order(CJ7_PLAYERS[a]) - order(CJ7_PLAYERS[b]) || CJ7_PLAYERS[b].pr - CJ7_PLAYERS[a].pr;
      }) : [],
    };
  });
  const counts = new Map(data.players.filter(item => item.team === captainId).map(item => [item.player,item.count]));
  const players = CJ7_PLAYERS.map((player,id) => ({player,id,count:counts.get(id) || 0}))
    .sort((a,b) => b.count - a.count || b.player.pr - a.player.pr);
  return {total:data.total,likelyTeams,players,formations:formations.filter(item => item.team === captainId).slice(0,3)};
}

export function draftViewHref(input, community) {
  const url = new URL(input, 'https://copa.junge.invalid');
  url.pathname = '/draft';
  url.searchParams.delete('tab');
  url.searchParams.set('season', 'COPA_JUNGE_7');
  if (community) url.searchParams.set('view', 'community');
  else url.searchParams.delete('view');
  return `${url.pathname}${url.search}${url.hash}`;
}

