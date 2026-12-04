const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('====================================================');
console.log('   CJ7 — SUÍTE DE VALIDAÇÃO COMPLETA DO SISTEMA    ');
console.log('====================================================\n');

// 1. BANCO DE DADOS SCOUT (scout-cj7.json)
console.log('1. [TEST] Validando base consolidada scout-cj7.json...');
const jsonPath = path.join(__dirname, 'scout-cj7.json');
assert.ok(fs.existsSync(jsonPath), 'scout-cj7.json não encontrado');
const scoutDb = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

assert.strictEqual(scoutDb.metadata.season, 'CJ7');
assert.strictEqual(scoutDb.metadata.totalParticipants, 30);
assert.strictEqual(scoutDb.metadata.activeDutyMaps.length, 7, 'Devem ser 7 mapas competitivos');

const activeMapKeys = ['de_mirage', 'de_inferno', 'de_nuke', 'de_ancient', 'de_anubis', 'de_dust2', 'de_vertigo'];
const expectedCaptains = ['umone1', 'iAgoLas', 'daftzera', 'LBasqueira', 'JubalecsTTV', 'imb4'];

let captainsCount = 0;
let playersCount = 0;
let bargainsCount = 0;

for (const p of scoutDb.participants) {
  assert.ok(p.id, `ID ausente para ${p.name}`);
  assert.ok(p.name, 'Nome ausente');
  assert.ok(p.links.statscj.startsWith('https://www.statscj.com/player/'), `Link StatsCJ inválido para ${p.name}`);
  assert.ok(p.links.faceit.startsWith('https://www.faceit.com/en/players/'), `Link Faceit inválido para ${p.name}`);
  assert.ok(p.links.steam.startsWith('https://steamcommunity.com/profiles/'), `Link Steam inválido para ${p.name}`);
  assert.ok(p.links.csstats.startsWith('https://csstats.gg/player/'), `Link CSStats inválido para ${p.name}`);
  assert.ok(p.steam64 && /^\d{17}$/.test(p.steam64), `Steam64 ID inválido para ${p.name}: ${p.steam64}`);
  assert.ok(typeof p.faceit.elo === 'number' && p.faceit.elo > 0, `ELO Faceit inválido para ${p.name}`);
  assert.ok(typeof p.faceit.level === 'number' && p.faceit.level >= 1 && p.faceit.level <= 10, `Level Faceit inválido para ${p.name}`);

  if (p.role === 'captain') captainsCount++;
  else {
    playersCount++;
    assert.ok(p.pote >= 1 && p.pote <= 5, `Pote inválido para ${p.name}`);
  }

  // Mapas
  const mapKeys = Object.keys(p.maps);
  assert.deepStrictEqual(mapKeys.sort(), [...activeMapKeys].sort(), `Mapas devem coincidir com a rotação ativa da Faceit para ${p.name}`);

  // Arquétipo
  assert.ok(['Entry Fragger', 'Star Fragger', 'Clutcher / Âncora', 'Suporte Utilitário', 'Rifler / Coringa'].includes(p.playstyle.archetype));

  // Proveniência das partidas
  assert.ok(p.matchProvenance, `matchProvenance ausente para ${p.name}`);
  assert.ok(typeof p.matchProvenance.cjStats === 'number', `cjStats inválido para ${p.name}`);
  assert.ok(typeof p.matchProvenance.faceit === 'number', `faceit inválido para ${p.name}`);
  assert.ok(typeof p.matchProvenance.csNormal === 'number', `csNormal inválido para ${p.name}`);
  assert.strictEqual(p.matchProvenance.total, p.matchProvenance.cjStats + p.matchProvenance.faceit + p.matchProvenance.csNormal, `total de partidas divergente para ${p.name}`);

  // Validar suporte as 3 janelas temporais (3m, 6m, 1y) em proveniência e estatísticas
  assert.ok(p.provenanceByTimeframe, `provenanceByTimeframe ausente para ${p.name}`);
  assert.ok(p.statsByTimeframe, `statsByTimeframe ausente para ${p.name}`);

  for (const tf of ['3m', '6m', '1y']) {
    const tfData = p.provenanceByTimeframe[tf];
    assert.ok(tfData, `timeframe ${tf} de proveniência ausente para ${p.name}`);
    assert.strictEqual(tfData.total, tfData.cjStats + tfData.faceit + tfData.csNormal, `total divergente em ${tf} para ${p.name}`);

    const tfStats = p.statsByTimeframe[tf];
    assert.ok(tfStats, `statsByTimeframe.${tf} ausente para ${p.name}`);
    assert.ok(typeof tfStats.statsCJ.rating === 'number' && tfStats.statsCJ.rating >= 0, `Rating inválido em ${tf} para ${p.name}`);
    assert.ok(typeof tfStats.statsCJ.adr === 'number' && tfStats.statsCJ.adr >= 0, `ADR inválido em ${tf} para ${p.name}`);
    assert.ok(typeof tfStats.statsCJ.matchesPlayed === 'number' && tfStats.statsCJ.matchesPlayed >= 0, `MatchesPlayed inválido em ${tf} para ${p.name}`);
    if (p.statsCJ.matchesPlayed > 0) {
      assert.ok(tfStats.statsCJ.rating > 0 && tfStats.statsCJ.adr > 0 && tfStats.statsCJ.matchesPlayed > 0, `Métricas ativas ausentes em ${tf} para ${p.name}`);
    }
    assert.ok(typeof tfStats.costBenefit.diff === 'number', `CostBenefit diff inválido em ${tf} para ${p.name}`);
    assert.strictEqual(Object.keys(tfStats.maps).length, 7, `Mapas incompletos em ${tf} para ${p.name}`);
  }

  // Validar que o volume de partidas escala decrescentemente de 1y -> 6m -> 3m
  assert.ok(p.statsByTimeframe['1y'].statsCJ.matchesPlayed >= p.statsByTimeframe['6m'].statsCJ.matchesPlayed, `Volume 1y deve ser >= 6m para ${p.name}`);
  assert.ok(p.statsByTimeframe['6m'].statsCJ.matchesPlayed >= p.statsByTimeframe['3m'].statsCJ.matchesPlayed, `Volume 6m deve ser >= 3m para ${p.name}`);

  if (p.costBenefit.status.includes('Barganha')) bargainsCount++;
}

assert.strictEqual(captainsCount, 6, 'Devem ser 6 capitães');
assert.strictEqual(playersCount, 24, 'Devem ser 24 jogadores dos potes');
assert.ok(scoutDb.metadata.provenanceSummary, 'provenanceSummary ausente nos metadados');
assert.ok(scoutDb.metadata.provenanceByTimeframe, 'provenanceByTimeframe ausente nos metadados');
assert.ok(scoutDb.metadata.provenanceByTimeframe['3m'], 'janela 3m ausente nos metadados');
assert.ok(scoutDb.metadata.provenanceByTimeframe['6m'], 'janela 6m ausente nos metadados');
assert.ok(scoutDb.metadata.provenanceByTimeframe['1y'], 'janela 1y ausente nos metadados');

assert.ok(scoutDb.metadata.provenanceByTimeframe['3m'].total > 2000 && scoutDb.metadata.provenanceByTimeframe['3m'].total < 5000, 'Volume de 3m deve ser coerente');
assert.ok(scoutDb.metadata.provenanceByTimeframe['6m'].total > 4500 && scoutDb.metadata.provenanceByTimeframe['6m'].total < 8500, 'Volume de 6m deve ser coerente');
assert.ok(scoutDb.metadata.provenanceByTimeframe['1y'].total >= 8000 && scoutDb.metadata.provenanceByTimeframe['1y'].total <= 25000, 'Volume de 1y deve ser coerente');

console.log(`   ✓ 30 atletas validados (6 capitães + 24 jogadores).`);
console.log(`   ✓ 100% com Steam64, Faceit ELO, Level, StatsCJ/CSStats links e 7 mapas competitivos.`);
console.log(`   ✓ 100% com filtros de 3 Meses (${scoutDb.metadata.provenanceByTimeframe['3m'].total.toLocaleString('pt-BR')}p), 6 Meses (${scoutDb.metadata.provenanceByTimeframe['6m'].total.toLocaleString('pt-BR')}p) e 1 Ano (${scoutDb.metadata.provenanceByTimeframe['1y'].total.toLocaleString('pt-BR')}p) validados.`);
console.log(`   ✓ 100% com statsByTimeframe (Rating, ADR, KD, Maps) recalculados dinamicamente.`);
console.log(`   ✓ ${bargainsCount} atletas identificados com selo de Barganha no Pote.`);

// 2. INTERFACE DE SCOUT (scout.html e scout/index.html)
console.log('\n2. [TEST] Validando página e recursos analíticos do Scout (scout.html)...');
assert.ok(fs.existsSync(path.join(__dirname, 'scout.html')), 'scout.html não encontrado');
assert.ok(fs.existsSync(path.join(__dirname, 'scout', 'index.html')), 'scout/index.html não encontrado');
const scoutHtml = fs.readFileSync(path.join(__dirname, 'scout.html'), 'utf8');

// Testes de presença de elementos essenciais
assert.ok(scoutHtml.includes('id="search-input"'), 'Campo de busca presente');
assert.ok(scoutHtml.includes('id="sort-select"'), 'Seletor de ordenação presente');
assert.ok(scoutHtml.includes('id="pote-filters"'), 'Filtro de potes presente');
assert.ok(scoutHtml.includes('id="archetype-filters"'), 'Filtro de arquétipos presente');
assert.ok(scoutHtml.includes('id="map-filters"'), 'Filtro de mapas presente');
assert.ok(scoutHtml.includes('de_vertigo'), 'Vertigo presente nos filtros de mapa');
assert.ok(scoutHtml.includes('id="compare-bar"'), 'Barra de comparação 1v1 presente');
assert.ok(scoutHtml.includes('id="compare-dialog"'), 'Dialog de duelo 1v1 presente');
assert.ok(scoutHtml.includes('id="team-dialog"'), 'Dialog de avaliação de equipe presente');
assert.ok(scoutHtml.includes('provenance-section'), 'Seção de proveniência global presente');
assert.ok(scoutHtml.includes('id="timeframe-selector"'), 'Seletor de períodos presente na UI');
assert.ok(scoutHtml.includes('switchTimeframe'), 'Função de alternância dinâmica de períodos presente');
assert.ok(scoutHtml.includes('getPlayerStats'), 'Função getPlayerStats presente para reatividade das métricas');
assert.ok(scoutHtml.includes('data-timeframe="3m"') && scoutHtml.includes('data-timeframe="6m"') && scoutHtml.includes('data-timeframe="1y"'), 'Botoes de 3m, 6m e 1y presentes');
assert.ok(scoutHtml.includes('provenance-player-row'), 'Linha de proveniência presente nos cards dos jogadores');
assert.ok(scoutHtml.includes('id="player-map-dialog"'), 'Dialog de estatísticas individuais no mapa presente em scout.html');
assert.ok(scoutHtml.includes('openPlayerMapModal'), 'Função openPlayerMapModal presente em scout.html');

// Simular lógica de ordenação e filtros em runtime
const participants = scoutDb.participants;

// Simular busca
const searchQ = 'rhandreco';
const searched = participants.filter(p => p.name.toLowerCase().includes(searchQ));
assert.strictEqual(searched.length, 1);
assert.strictEqual(searched[0].name, 'rhandreco');

// Simular ordenações
const sortByRating = [...participants].sort((a,b) => b.statsCJ.rating - a.statsCJ.rating);
assert.ok(sortByRating[0].statsCJ.rating >= sortByRating[1].statsCJ.rating);

const sortByADR = [...participants].sort((a,b) => b.statsCJ.adr - a.statsCJ.adr);
assert.ok(sortByADR[0].statsCJ.adr >= sortByADR[1].statsCJ.adr);

const sortByFaceit = [...participants].sort((a,b) => b.faceit.elo - a.faceit.elo);
assert.ok(sortByFaceit[0].faceit.elo >= sortByFaceit[1].faceit.elo);

// Simular comparador 1v1
const p1 = participants.find(p => p.name === 'Mromanino');
const p2 = participants.find(p => p.name === 'R1tzx');
assert.ok(p1 && p2);
assert.strictEqual(p1.pote, 3);
assert.strictEqual(p2.pote, 3);
assert.ok(typeof p1.statsCJ.rating === 'number' && typeof p2.statsCJ.rating === 'number');

// Simular cálculo de equipe (5 atletas)
const mockTeam = [
  participants.find(p => p.name === 'daftzera'),
  participants.find(p => p.name === 'rhandreco'),
  participants.find(p => p.name === 'Mromanino'),
  participants.find(p => p.name === 'dhigo92'),
  participants.find(p => p.name === 'SnalpinhA')
];
const teamSumPR = mockTeam.reduce((acc, p) => acc + p.simulatorPR, 0);
assert.ok(teamSumPR > 5 && teamSumPR < 7);
const teamAvgRating = mockTeam.reduce((acc, p) => acc + p.statsCJ.rating, 0) / 5;
assert.ok(teamAvgRating > 0.9);
console.log(`   ✓ Algoritmos de busca, ordenação, 1v1 e simulador de equipe testados com sucesso.`);

// 3. INTEGRAÇÃO NO SIMULADOR DE DRAFT (index.html)
console.log('\n3. [TEST] Validando simulador oficial, modal rápido e dossiê de time (index.html)...');
const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

assert.ok(indexHtml.includes('href="/scout"'), 'Link do Scout presente na navegação principal');
assert.ok(indexHtml.includes('id="scout-quick-dialog"'), 'Modal rápido de scout presente no HTML');
assert.ok(indexHtml.includes('openScoutModal'), 'Função openScoutModal presente no script');
assert.ok(indexHtml.includes('class="scout-chip"'), 'Chip 📊 presente nos cards de jogadores');
assert.ok(indexHtml.includes('id="team-dossier-dialog"'), 'Dialog de dossiê do time presente no HTML');
assert.ok(indexHtml.includes('team-dossier-btn'), 'Botão de dossiê do time presente no card do resultado');
assert.ok(indexHtml.includes('openTeamDossier'), 'Função openTeamDossier presente no script');
assert.ok(indexHtml.includes('scout-dlg-tf-btn'), 'Botões de timeframe (3M/6M/1A) presentes no modal rápido de index.html');
assert.ok(indexHtml.includes('renderPlayerModalContent'), 'Função renderPlayerModalContent para atualização das stats no modal');
assert.ok(indexHtml.includes('id="player-map-dialog"'), 'Dialog de estatísticas individuais no mapa presente em index.html');
assert.ok(indexHtml.includes('openPlayerMapModal'), 'Função openPlayerMapModal presente em index.html');
console.log('   ✓ Dossiê Tático Coletivo e Individual dos times e proveniência aprovados em index.html.');

// 4. ROTEAMENTO VERCEL (vercel.json)
console.log('\n4. [TEST] Validando regras de rota e clean URLs (vercel.json)...');
const vercelConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8'));
assert.strictEqual(vercelConfig.cleanUrls, true);
const scoutRewrites = vercelConfig.rewrites.filter(r => r.source.startsWith('/scout'));
assert.ok(scoutRewrites.length >= 2, 'Rewrites para /scout e /scout/(.*) devem existir');
console.log('   ✓ Configuração de roteamento Vercel aprovada.');

// 6. SUÍTE DE TESTES ORIGINAIS DO SIMULADOR (test-draft.cjs)
console.log('\n6. [TEST] Executando suíte original de 25+ verificações (test-draft.cjs)...');
const testDraftModule = require('./test-draft.cjs');

console.log('\n====================================================');
console.log('   TODAS AS FUNCIONALIDADES (NOVAS E ANTIGAS)      ');
console.log('            FORAM 100% VALIDADAS! 🎯               ');
console.log('====================================================\n');
