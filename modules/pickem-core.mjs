export const CJ7_PICKEM_DEADLINE = '2026-10-18T19:00:00-03:00';

export const CJ7_TEAMS = Object.freeze([
  {id:'jubalecsttv',name:'NATUS VINTCHERE',captain:'JubalecsTTV',pr:5568,logo:'/assets/teams/cj7/natus-vintchere.png'},
  {id:'iagolas',name:'GNUS GLADIATORS',captain:'iAgoLas',pr:5544,logo:'/assets/teams/cj7/gnus-gladiators.png'},
  {id:'imb4',name:'SEMXOCAH',captain:'imb4',pr:5532,logo:'/assets/teams/cj7/semxocah.png'},
  {id:'daftzera',name:'REFLUXO',captain:'daftzera',pr:5531,logo:'/assets/teams/cj7/refluxo.png'},
  {id:'lbasqueira',name:'PINA',captain:'LBasqueira',pr:5514,logo:'/assets/teams/cj7/pina.png'},
  {id:'umone1',name:'LUMINOIA',captain:'umone1',pr:5449,logo:'/assets/teams/cj7/luminoia.png'},
]);

export const CJ7_GROUP_MATCHES = Object.freeze([
  ['r1-1','imb4','iagolas','2026-10-18T19:00:00-03:00'],
  ['r1-2','lbasqueira','jubalecsttv','2026-10-18T21:00:00-03:00'],
  ['r1-3','umone1','daftzera','2026-10-19T21:00:00-03:00'],
  ['r2-1','jubalecsttv','daftzera','2026-10-25T19:00:00-03:00'],
  ['r2-2','iagolas','umone1','2026-10-25T21:00:00-03:00'],
  ['r2-3','imb4','lbasqueira','2026-10-26T21:00:00-03:00'],
  ['r3-1','lbasqueira','umone1','2026-11-08T19:00:00-03:00'],
  ['r3-2','iagolas','daftzera','2026-11-08T21:00:00-03:00'],
  ['r3-3','imb4','jubalecsttv','2026-11-09T21:00:00-03:00'],
  ['r4-1','lbasqueira','daftzera','2026-11-15T19:00:00-03:00'],
  ['r4-2','imb4','umone1','2026-11-15T21:00:00-03:00'],
  ['r4-3','iagolas','jubalecsttv','2026-11-16T21:00:00-03:00'],
  ['r5-1','jubalecsttv','umone1','2026-11-22T19:00:00-03:00'],
  ['r5-2','imb4','daftzera','2026-11-22T21:00:00-03:00'],
  ['r5-3','iagolas','lbasqueira','2026-11-23T21:00:00-03:00'],
].map(([id,home,away,scheduledAt]) => Object.freeze({id,round:Number(id[1]),home,away,scheduledAt})));

export const CJ7_ROUND_LABELS = Object.freeze(['18 e 19 out','25 e 26 out','08 e 09 nov','15 e 16 nov','22 e 23 nov']);
export const CJ7_PLAYOFFS = Object.freeze([
  {id:'semifinal1',label:'Semifinal 1',date:'2026-11-29',time:'19:00',home:'2º colocado',away:'3º colocado'},
  {id:'semifinal2',label:'Semifinal 2',date:'2026-11-30',time:'21:00',home:'1º colocado',away:'4º colocado'},
  {id:'final',label:'Final CJ7',date:'2026-12-06',time:'21:00',home:'Vencedor da semifinal 1',away:'Vencedor da semifinal 2'},
]);
export const CJ7_PLAYOFF_PICKEM_DEADLINE = new Date(Date.parse(`${CJ7_PLAYOFFS[0].date}T${CJ7_PLAYOFFS[0].time}:00-03:00`) - 30*60*1000).toISOString();

const teamsById = new Map();
CJ7_TEAMS.forEach(team => {
  teamsById.set(team.id, team);
  teamsById.set(team.name.toLowerCase(), team);
  if (team.captain) teamsById.set(team.captain.toLowerCase(), team);
});

export function isValidPlayoffSeeds(seeds) {
  return Array.isArray(seeds) && seeds.length === 4 && new Set(seeds).size === 4 && seeds.every(id => teamsById.has(id));
}

export function officialSemifinals(seeds) {
  if (!isValidPlayoffSeeds(seeds)) return [];
  return [
    {id:'semifinal1',label:'Semifinal 1',home:seeds[1],away:seeds[2]},
    {id:'semifinal2',label:'Semifinal 2',home:seeds[0],away:seeds[3]},
  ];
}

export function emptyPickem() {
  return {
    group:Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,null])),
    groupTieOrder:[],
    playoffs:{semifinal1:null,semifinal2:null,champion:null},
  };
}

function calculateTeamTotals(picks, maxRound = 5) {
  const totals = new Map(CJ7_TEAMS.map(team => [team.id,{wins:0,draws:0,losses:0,points:0}]));
  for (const match of CJ7_GROUP_MATCHES) {
    if (match.round > maxRound) continue;
    const winner = picks?.group?.[match.id];
    if (winner === 'draw') {
      totals.get(match.home).points++;
      totals.get(match.home).draws++;
      totals.get(match.away).points++;
      totals.get(match.away).draws++;
    } else if (winner === match.home) {
      totals.get(match.home).wins++;
      totals.get(match.home).points += 2;
      totals.get(match.away).losses++;
    } else if (winner === match.away) {
      totals.get(match.away).wins++;
      totals.get(match.away).points += 2;
      totals.get(match.home).losses++;
    }
  }
  return totals;
}

function compareTeamIds(a,b) {
  return a.localeCompare(b,'en');
}

function sameTeamSet(candidate, expected) {
  if (!Array.isArray(candidate) || candidate.length !== expected.length) return false;
  if (candidate.some(id => typeof id !== 'string') || new Set(candidate).size !== candidate.length) return false;
  return [...candidate].sort(compareTeamIds).every((id,index) => id === [...expected].sort(compareTeamIds)[index]);
}

function tieBlocksFromTotals(totals) {
  const teamsByPoints = new Map();
  for (const [id,stats] of totals) {
    if (!teamsByPoints.has(stats.points)) teamsByPoints.set(stats.points,[]);
    teamsByPoints.get(stats.points).push(id);
  }
  return [...teamsByPoints.entries()]
    .filter(([,teamIds]) => teamIds.length > 1)
    .map(([points,teamIds]) => ({points,teamIds:[...teamIds].sort(compareTeamIds)}));
}

function matchingTieOrder(picks, block) {
  if (!Array.isArray(picks?.groupTieOrder)) return null;
  const saved = picks.groupTieOrder.find(item => item?.points === block.points && sameTeamSet(item?.teams,block.teamIds));
  return saved?.teams || null;
}

function normalizeGroupTieOrder(value, currentBlocks) {
  if (!Array.isArray(value)) return [];
  const usedPoints = new Set();
  const result = [];
  for (const saved of value) {
    if (!Number.isInteger(saved?.points) || !Array.isArray(saved.teams)) continue;
    const block = currentBlocks.find(item => item.points === saved.points && sameTeamSet(saved.teams,item.teamIds));
    if (!block || usedPoints.has(block.points)) continue;
    usedPoints.add(block.points);
    result.push({points:block.points,teams:[...saved.teams]});
  }
  return result;
}

function automaticTieOrder(block) {
  return block.teamIds.slice().sort((idA,idB) => {
    const nameA = CJ7_TEAMS.find(team => team.id === idA)?.name || idA;
    const nameB = CJ7_TEAMS.find(team => team.id === idB)?.name || idB;
    return nameA.localeCompare(nameB,'pt-BR',{sensitivity:'base'});
  });
}

function tieResolution(picks, block, autoResolveTies = false) {
  const manualOrder = matchingTieOrder(picks,block);
  if (manualOrder) return {order:manualOrder,source:'manual'};
  return {order:automaticTieOrder(block),source:autoResolveTies ? 'automatic' : null};
}

function projectStandingsFor(picks, maxRound = 5, {autoResolveTies = false} = {}) {
  const totals = calculateTeamTotals(picks,maxRound);
  const teamsByPoints = new Map();
  for (const team of CJ7_TEAMS) {
    const row = {...team,...totals.get(team.id)};
    if (!teamsByPoints.has(row.points)) teamsByPoints.set(row.points,[]);
    teamsByPoints.get(row.points).push(row);
  }
  return [...teamsByPoints.entries()]
    .sort(([pointsA],[pointsB]) => pointsB-pointsA)
    .flatMap(([points,rows]) => {
      const tied = rows.length > 1;
      const block = tied ? {points,teamIds:rows.map(row => row.id)} : null;
      const resolution = block ? tieResolution(picks,block,autoResolveTies) : null;
      const displayOrder = resolution?.order || rows.map(row => row.id);
      const rowById = new Map(rows.map(row => [row.id,row]));
      return displayOrder.map(id => ({
        ...rowById.get(id),
        tieStatus:tied ? (resolution.source === 'manual' ? 'ordered' : resolution.source || 'pending') : 'none',
        tieSource:tied ? (resolution.source || 'pending') : 'none',
        tiePoints:tied ? points : null,
        tieSize:tied ? rows.length : 1,
      }));
    });
}

export function projectStandings(picks, options = {}) {
  return projectStandingsFor(picks,5,options);
}

export function projectStandingsUpToRound(picks, maxRound = 5, options = {}) {
  const round = Number.isFinite(Number(maxRound)) ? Math.max(0,Number(maxRound)) : 5;
  return projectStandingsFor(picks,round,options);
}

export function getGroupTieBlocks(picks, maxRound = 5, options = {}) {
  const blocks = tieBlocksFromTotals(calculateTeamTotals(picks,maxRound));
  return blocks.map(block => {
    const resolution = tieResolution(picks,block,options.autoResolveTies);
    return {
      ...block,
      order:resolution.order,
      ordered:Boolean(resolution.source),
      manualOrder:resolution.source === 'manual',
      automatic:resolution.source === 'automatic',
    };
  });
}

export function groupTieResolutionSummary(picks, options = {}) {
  const complete = isGroupStageComplete(picks);
  const blocks = complete ? getGroupTieBlocks(picks,5,options) : [];
  return {
    complete,
    blocks,
    pendingCount:blocks.filter(block => !block.ordered).length,
    automaticCount:blocks.filter(block => block.automatic).length,
    manualCount:blocks.filter(block => block.manualOrder).length,
  };
}

export function setGroupTieOrder(picks, points, teamIds) {
  const blocks = tieBlocksFromTotals(calculateTeamTotals(picks));
  const block = blocks.find(item => item.points === points && sameTeamSet(teamIds,item.teamIds));
  if (!block || !Array.isArray(teamIds) || teamIds.length < 2) return false;
  const existing = Array.isArray(picks.groupTieOrder) ? picks.groupTieOrder : [];
  picks.groupTieOrder = normalizeGroupTieOrder([
    ...existing.filter(item => item?.points !== points),
    {points,teams:[...teamIds]},
  ],blocks);
  return Boolean(matchingTieOrder(picks,block));
}

export function validateGroupTieOrders(picks, options = {}) {
  if (validateGroupPicks(picks).length) return [];
  return getGroupTieBlocks(picks,5,options)
    .filter(block => !block.ordered)
    .map(block => `Defina a ordem dos ${block.teamIds.length} times empatados com ${block.points} pontos.`);
}

export function isGroupStageComplete(picks) {
  return validateGroupPicks(picks).length === 0;
}

export function projectedSemifinals(picks, options = {}) {
  if (!isGroupStageComplete(picks) || validateGroupTieOrders(picks,options).length) return [];
  const standings = projectStandings(picks,options);
  return [
    {id:'semifinal1',label:'Semifinal 1',home:standings[1].id,away:standings[2].id},
    {id:'semifinal2',label:'Semifinal 2',home:standings[0].id,away:standings[3].id},
  ];
}

export function projectedFinal(picks) {
  const first = picks?.playoffs?.semifinal1;
  const second = picks?.playoffs?.semifinal2;
  return first && second && first !== second ? {home:first,away:second} : null;
}

export function getRoundDeadline(roundNumber, fantasyRounds = null) {
  if (Array.isArray(fantasyRounds)) {
    const fr = fantasyRounds.find(r => r.number === roundNumber);
    if (fr?.deadline) return fr.deadline;
  }
  const roundMatches = CJ7_GROUP_MATCHES.filter(m => m.round === roundNumber);
  if (roundMatches.length > 0) {
    return roundMatches[0].scheduledAt;
  }
  return CJ7_PICKEM_DEADLINE;
}

export function isRoundLocked(roundNumber, fantasyRounds = null, now = Date.now()) {
  if (Array.isArray(fantasyRounds)) {
    const fr = fantasyRounds.find(r => r.number === roundNumber);
    if (fr && fr.deadline) {
      return now >= Date.parse(fr.deadline);
    }
  }
  const dl = getRoundDeadline(roundNumber, fantasyRounds);
  return now >= Date.parse(dl);
}

export function isGroupTieOrderLocked(fantasyRounds = null, now = Date.now()) {
  return isRoundLocked(5, fantasyRounds, now);
}

export function validateGroupPicks(picks, options = {}) {
  const { fantasyRounds = null, now = Date.now(), filterOpenRounds = false } = options;
  const errors = [];
  for (const match of CJ7_GROUP_MATCHES) {
    const val = picks?.group?.[match.id];
    if (filterOpenRounds) {
      const locked = isRoundLocked(match.round, fantasyRounds, now);
      if (locked) {
        if (val !== null && val !== undefined && ![match.home, match.away, 'draw'].includes(val)) {
          errors.push(`Escolha o resultado de ${match.id}.`);
        }
        continue;
      }
    }
    if (![match.home, match.away, 'draw'].includes(val)) {
      errors.push(`Escolha o resultado de ${match.id}.`);
    }
  }
  return errors;
}

export function validatePlayoffPicks(picks, seeds) {
  const semifinals = officialSemifinals(seeds);
  if (!semifinals.length) return ['Os quatro classificados oficiais ainda não foram definidos.'];
  const errors = [];
  for (const match of semifinals) {
    const winner = picks?.playoffs?.[match.id];
    if (winner !== match.home && winner !== match.away) errors.push(`Escolha o vencedor de ${match.label}.`);
  }
  const final = projectedFinal(picks);
  if (!final || (picks?.playoffs?.champion !== final.home && picks?.playoffs?.champion !== final.away)) errors.push('Escolha o campeão da CJ7.');
  return errors;
}

export function validatePickem(picks, seeds) {
  const groupErrors = [...validateGroupPicks(picks),...validateGroupTieOrders(picks)];
  if (seeds === undefined) {
    if (groupErrors.length) return groupErrors;
    const semis = projectedSemifinals(picks);
    return validatePlayoffPicks(picks,[semis[1].home,semis[0].home,semis[0].away,semis[1].away]);
  }
  return [...groupErrors,...validatePlayoffPicks(picks,seeds)];
}

export function normalizePickem(value, seeds) {
  const picks = emptyPickem();
  if (!value || typeof value !== 'object') return picks;
  for (const match of CJ7_GROUP_MATCHES) {
    const winner = value.group?.[match.id];
    if ([match.home,match.away,'draw'].includes(winner)) picks.group[match.id] = winner;
  }
  picks.groupTieOrder = normalizeGroupTieOrder(value.groupTieOrder,tieBlocksFromTotals(calculateTeamTotals(picks)));
  const semifinals = seeds === undefined
    ? (isGroupStageComplete(picks) && !validateGroupTieOrders(picks).length ? projectedSemifinals(picks) : [])
    : officialSemifinals(seeds);
  if (!semifinals.length) return picks;
  for (const match of semifinals) {
    const winner = value.playoffs?.[match.id];
    if (winner === match.home || winner === match.away) picks.playoffs[match.id] = winner;
  }
  const final = projectedFinal(picks);
  const champion = value.playoffs?.champion;
  if (final && (champion === final.home || champion === final.away)) picks.playoffs.champion = champion;
  return picks;
}

export function teamName(id) {
  if (!id) return '—';
  return (teamsById.get(id.toLowerCase?.() ?? id) || teamsById.get(id))?.name || '—';
}

export function teamLogo(id) {
  if (!id) return '';
  return (teamsById.get(id.toLowerCase?.() ?? id) || teamsById.get(id))?.logo || '';
}

export function teamCaptain(id) {
  if (!id) return '';
  return (teamsById.get(id.toLowerCase?.() ?? id) || teamsById.get(id))?.captain || '';
}

export function groupResultName(id) {
  return id === 'draw' ? 'Empate (1–1)' : teamName(id);
}

export function isPickemComplete(picks, seeds) {
  return validatePickem(picks,seeds).length === 0;
}
