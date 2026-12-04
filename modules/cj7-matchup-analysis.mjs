import { normalizeNickname, teamAnalysis } from './cj7-team-analysis.mjs';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const mean = values => {
  const known = values.filter(finite);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

export const CJ7_MAP_POOL = Object.freeze([
  { id: 'de_mirage', name: 'Mirage' },
  { id: 'de_inferno', name: 'Inferno' },
  { id: 'de_nuke', name: 'Nuke' },
  { id: 'de_dust2', name: 'Dust II' },
  { id: 'de_ancient', name: 'Ancient' },
  { id: 'de_anubis', name: 'Anubis' },
  { id: 'de_cache', name: 'Cache' }
]);

export function matchupAnalysis(teamA, rosterA, teamB, rosterB) {
  const analysisA = teamAnalysis(rosterA);
  const analysisB = teamAnalysis(rosterB);

  const mapsA = new Map(analysisA.maps.map(m => [m.id, m]));
  const mapsB = new Map(analysisB.maps.map(m => [m.id, m]));

  const mapComparisons = CJ7_MAP_POOL.map(mapMeta => {
    const a = mapsA.get(mapMeta.id) || { winRate: null, rating: null, adr: null, matches: 0 };
    const b = mapsB.get(mapMeta.id) || { winRate: null, rating: null, adr: null, matches: 0 };
    const wrA = finite(a.winRate) ? a.winRate : 50;
    const wrB = finite(b.winRate) ? b.winRate : 50;
    const delta = wrA - wrB;
    let advantage = 'equal';
    if (delta >= 6) advantage = 'teamA';
    else if (delta <= -6) advantage = 'teamB';

    return {
      id: mapMeta.id,
      name: mapMeta.name,
      teamA: { winRate: a.winRate, rating: a.rating, adr: a.adr, matches: a.matches },
      teamB: { winRate: b.winRate, rating: b.rating, adr: b.adr, matches: b.matches },
      delta,
      advantage
    };
  });

  const validForVeto = mapComparisons.filter(m => m.teamA.winRate !== null && m.teamB.winRate !== null);

  const sortedForBanA = [...validForVeto].sort((m1, m2) => {
    const danger1 = (m1.teamB.winRate - m1.teamA.winRate) + (100 - m1.teamA.winRate) * 0.5;
    const danger2 = (m2.teamB.winRate - m2.teamA.winRate) + (100 - m2.teamA.winRate) * 0.5;
    return danger2 - danger1;
  });
  const banA = sortedForBanA[0] || mapComparisons[0];
  const banAReason = `O Time ${teamB.name} possui ${banA.teamB.winRate != null ? banA.teamB.winRate.toFixed(1) + '%' : 'alto aproveitamento'} (Rating ${(banA.teamB.rating || 0).toFixed(2)}), enquanto o Time ${teamA.name} tem menor rendimento (${banA.teamA.winRate != null ? banA.teamA.winRate.toFixed(1) + '%' : 'baixo'}). Permaban prioritário para cortar o melhor trunfo adversário.`;

  const sortedForPickA = [...validForVeto].sort((m1, m2) => {
    const strength1 = (m1.teamA.winRate - m1.teamB.winRate) + m1.teamA.winRate * 0.5;
    const strength2 = (m2.teamA.winRate - m2.teamB.winRate) + m2.teamA.winRate * 0.5;
    return strength2 - strength1;
  });
  const pickA = sortedForPickA[0] || mapComparisons[1];
  const pickAReason = `O Time ${teamA.name} ostenta ${pickA.teamA.winRate != null ? pickA.teamA.winRate.toFixed(1) + '%' : 'bom'} de vitórias e Rating ${(pickA.teamA.rating || 0).toFixed(2)}, explorando a fragilidade adversária de ${pickA.teamB.winRate != null ? pickA.teamB.winRate.toFixed(1) + '%' : 'baixo WR'} do Time ${teamB.name}.`;

  const sortedForBanB = [...validForVeto].sort((m1, m2) => {
    const danger1 = (m1.teamA.winRate - m1.teamB.winRate) + (100 - m1.teamB.winRate) * 0.5;
    const danger2 = (m2.teamA.winRate - m2.teamB.winRate) + (100 - m2.teamB.winRate) * 0.5;
    return danger2 - danger1;
  });
  const banB = sortedForBanB[0] || mapComparisons[0];
  const banBReason = `O Time ${teamA.name} tem ${banB.teamA.winRate != null ? banB.teamA.winRate.toFixed(1) + '%' : 'alto aproveitamento'} (Rating ${(banB.teamA.rating || 0).toFixed(2)}), contra ${banB.teamB.winRate != null ? banB.teamB.winRate.toFixed(1) + '%' : 'baixo WR'} do Time ${teamB.name}. Ban crucial para neutralizar o mapa mais forte do adversário.`;

  const sortedForPickB = [...validForVeto].sort((m1, m2) => {
    const strength1 = (m1.teamB.winRate - m1.teamA.winRate) + m1.teamB.winRate * 0.5;
    const strength2 = (m2.teamB.winRate - m2.teamA.winRate) + m2.teamB.winRate * 0.5;
    return strength2 - strength1;
  });
  const pickB = sortedForPickB[0] || mapComparisons[1];
  const pickBReason = `O Time ${teamB.name} atinge ${pickB.teamB.winRate != null ? pickB.teamB.winRate.toFixed(1) + '%' : 'alto aproveitamento'} de vitórias contra ${pickB.teamA.winRate != null ? pickB.teamA.winRate.toFixed(1) + '%' : 'baixo WR'} do adversário; melhor escolha de mapa para impor seu ritmo.`;

  const entriesA = rosterA.filter(p => p.scout?.playstyle?.archetype === 'Entry Fragger');
  const supportsA = rosterA.filter(p => p.scout?.playstyle?.archetype === 'Suporte Utilitário');
  const anchorsA = rosterA.filter(p => p.scout?.playstyle?.archetype === 'Clutcher / Âncora');

  const entriesB = rosterB.filter(p => p.scout?.playstyle?.archetype === 'Entry Fragger');
  const supportsB = rosterB.filter(p => p.scout?.playstyle?.archetype === 'Suporte Utilitário');
  const anchorsB = rosterB.filter(p => p.scout?.playstyle?.archetype === 'Clutcher / Âncora');

  const adviceA = [];
  const adviceB = [];

  if (entriesA.length > entriesB.length) {
    adviceA.push(`Acelere o ritmo no início do round: com ${entriesA.length} Entry Fraggers (${entriesA.map(p => p.nickname).join(', ')}), seu time tem maior iniciativa agressiva que o Time ${teamB.name} (${entriesB.length ? entriesB.map(p => p.nickname).join(', ') : 'sem entry de ofício'}).`);
    adviceB.push(`Desacelere as entradas agressivas do Time ${teamA.name}: use molotovs profundas e granadas de contenção nos primeiros 15 segundos para punir os avanços dos entries adversários.`);
  } else if (entriesB.length > entriesA.length) {
    adviceB.push(`Acelere o ritmo no primeiro contato: aproveite seus ${entriesB.length} Entry Fraggers (${entriesB.map(p => p.nickname).join(', ')}) para buscar o first kill contra a postura mais passiva do Time ${teamA.name}.`);
    adviceA.push(`Aguarde o primeiro ímpeto do Time ${teamB.name}: eles têm ${entriesB.length} entries velozes; jogue em contra-flash e posições recuadas para garantir a troca de eliminações.`);
  } else {
    adviceA.push(`Equilíbrio nos duelos inaugurais: ambos os times possuem ${entriesA.length} entry(ies). O time que coordenar o segundo homem de troca vencerá a abertura.`);
    adviceB.push(`Equilíbrio nos duelos inaugurais: sincronize pop-flashes com a entrada para desempatar a taxa de abertura contra o Time ${teamA.name}.`);
  }

  if (supportsA.length > supportsB.length) {
    adviceA.push(`Domínio de utilitários: com ${supportsA.length} Suporte(s) Utilitário(s), invista em execuções táticas completas com smokes de fechamento e flashes por cima de paredes.`);
    adviceB.push(`Cuidado com as execuções cheias de utilitários do Time ${teamA.name}: force duelos antecipados antes que eles montem o paredão de granadas.`);
  } else if (supportsB.length > supportsA.length) {
    adviceB.push(`Vantagem de utilitários: abuse de execuções coordenadas e retakes preparados com seu volume de granadas.`);
    adviceA.push(`Ataque rápido ou pick agressivo: o Time ${teamB.name} tem mais suportes e ganha força se tiver tempo para preparar granadas; quebre o setup deles com timing adiantado.`);
  } else {
    adviceA.push(`Paridade em suporte: valorize granadas para o pós-plant e retenção de bomb no lado defensivo.`);
    adviceB.push(`Paridade em suporte: não desperdice utilitários nos primeiros segundos se não houver contato real.`);
  }

  if (anchorsA.length > anchorsB.length) {
    adviceA.push(`Força no late-round e âncoras: com ${anchorsA.length} âncoras/clutchers (${anchorsA.map(p => p.nickname).join(', ')}), seu time tem solidez para fechar situações de desvantagem e segurar bombs no pós-plant.`);
    adviceB.push(`Evite rounds longos e situações de 2v2/1v1: o Time ${teamA.name} tem especialistas em clutch; priorize eliminações rápidas e jogadas em grupo.`);
  } else if (anchorsB.length > anchorsA.length) {
    adviceB.push(`Confiança nos clutches: seu time tem ${anchorsB.length} âncoras/clutchers; mantenha a calma em situações de pós-plant e jogue pelo tempo de detonação.`);
    adviceA.push(`Não deixe a partida ir para o clutch: o Time ${teamB.name} possui ${anchorsB.length} clutchers experientes; busque fechar os rounds com trades limpos antes do pós-plant.`);
  } else {
    adviceA.push(`Foco na disciplina de mira no late-round: evite peek desnecessário após plantar a bomba.`);
    adviceB.push(`Foco na disciplina de mira no late-round: jogue em conjunto nos retakes.`);
  }

  return {
    teamA: { ...teamA, analysis: analysisA },
    teamB: { ...teamB, analysis: analysisB },
    maps: mapComparisons,
    vetoA: { ban: banA, banReason: banAReason, pick: pickA, pickReason: pickAReason },
    vetoB: { ban: banB, banReason: banBReason, pick: pickB, pickReason: pickBReason },
    adviceA,
    adviceB
  };
}
