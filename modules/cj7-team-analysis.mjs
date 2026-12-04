export const normalizeNickname = value => String(value ?? '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]/g,'');
const finite = value => typeof value === 'number' && Number.isFinite(value);
const mean = values => {
  const known = values.filter(finite);
  return known.length ? known.reduce((sum,value) => sum+value,0)/known.length : null;
};
const sum = values => {
  const known = values.filter(finite);
  return known.length ? known.reduce((total,value) => total+value,0) : null;
};

export function teamAnalysis(roster) {
  const known = roster.filter(player => player.scout);
  const roles = {};
  for (const player of known) {
    const role = player.scout.playstyle?.archetype;
    if (role) roles[role] = (roles[role] || 0)+1;
  }
  const insights = [];
  if (!roles['Entry Fragger']) insights.push('Sem entry de ofício: definir quem faz o primeiro contato e quem garante a troca.');
  else if (roles['Entry Fragger'] >= 2) insights.push('Mais de um entry: coordenar o primeiro contato e a segunda entrada para evitar exposição simultânea.');
  else insights.push('Um entry de ofício: os demais jogadores podem preparar flashes e acompanhar a troca.');
  if (!roles['Suporte Utilitário']) insights.push('Sem suporte de ofício: distribuir explicitamente as granadas e flashes de execução.');
  else insights.push(`${roles['Suporte Utilitário']} suporte(s) utilitário(s): combinar flashes com as entradas e preservar utilitários para o pós-plant.`);
  if (!roles['Clutcher / Âncora']) insights.push('Sem âncora de ofício: definir os responsáveis por segurar os bombs e fechar rounds.');
  else if (roles['Clutcher / Âncora'] >= 2) insights.push('Múltiplas âncoras: há opções para segurar os dois bombs; ajustar as rotações para não perder iniciativa.');
  if (known.length < roster.length) insights.push(`Leitura parcial: há dados de ${known.length}/${roster.length} jogadores.`);

  const mapsById = new Map();
  for (const player of known) {
    for (const map of Object.values(player.scout.maps || {})) {
      if (!finite(map.matches) || map.matches <= 0) continue;
      if (map.id === 'de_vertigo' || map.id === 'de_overpass') continue;
      if (!mapsById.has(map.id)) mapsById.set(map.id,[]);
      mapsById.get(map.id).push(map);
    }
  }
  const maps = [...mapsById].map(([id,entries]) => {
    const matches = sum(entries.map(map => map.matches));
    const wins = entries.every(map => finite(map.wins)) ? sum(entries.map(map => map.wins)) : null;
    return {id,name:entries[0].name,matches,coverage:entries.length,
      winRate:wins === null ? null : wins/matches*100,
      rating:mean(entries.map(map => map.avgRating)),adr:mean(entries.map(map => map.avgAdr))};
  }).sort((a,b) => (b.winRate ?? -1)-(a.winRate ?? -1) || b.matches-a.matches);
  const firstKills = sum(known.map(player => player.scout.tactical?.firstKills));
  const firstDeaths = sum(known.map(player => player.scout.tactical?.firstDeaths));
  return {roles,insights,maps,coverage:known.length,
    rating:mean(known.map(player => player.scout.statsCJ?.rating)),
    adr:mean(known.map(player => player.scout.statsCJ?.adr)),
    elo:mean(known.map(player => player.scout.faceit?.elo)),
    firstKills,firstDeaths,openingRate:firstKills === null || firstDeaths === null || firstKills+firstDeaths === 0 ? null : firstKills/(firstKills+firstDeaths)*100,
    clutches:sum(known.map(player => player.scout.tactical?.clutchWins))};
}
