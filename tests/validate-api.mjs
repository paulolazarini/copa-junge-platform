/**
 * tests/validate-api.mjs
 * Runner de validação e testes automatizados da camada de dados services/api.js
 */

import {
  api,
  ApiClient,
  CacheManager,
  calculateKD,
  calculateADR,
  calculateWinrate,
  calculateStreaks,
  normalizePlayerStats,
  identifySeasonRecords
} from '../services/api.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  const offlineFetch = async () => { throw new Error('Rede desativada nesta suíte'); };
  globalThis.fetch = offlineFetch;
  console.log('🚀 Iniciando Validação da Camada de Dados (services/api.js)...\n');

  // ==========================================
  // 1. TESTES DE CÁLCULO E NORMALIZAÇÃO
  // ==========================================
  console.log('📋 Testando Funções Matemáticas e de Normalização...');

  assert(calculateKD(25, 10) === 2.5, 'calculateKD(25, 10) deve ser 2.5');
  assert(calculateKD(15, 0) === 15.0, 'calculateKD com 0 mortes não deve dividir por zero');
  assert(calculateKD(0, 10) === 0, 'calculateKD com 0 kills deve ser 0');

  assert(calculateADR(1850, 20) === 92.5, 'calculateADR(1850, 20) deve ser 92.5');
  assert(calculateADR(0, 0) === 0, 'calculateADR(0, 0) deve ser 0');

  assert(calculateWinrate(32, 50) === 64.0, 'calculateWinrate(32, 50) deve ser 64.0');
  assert(calculateWinrate(0, 0) === 0, 'calculateWinrate(0, 0) deve ser 0');

  const streak1 = calculateStreaks([true, true, false, true, true, true]);
  assert(streak1.currentStreak === 3, 'Streak atual positivo de 3 vitórias consecutivas');
  assert(streak1.longestWinStreak === 3, 'Maior streak de 3 vitórias');

  const streak2 = calculateStreaks([true, true, true, true, false, false]);
  assert(streak2.currentStreak === -2, 'Streak atual negativo de 2 derrotas consecutivas');
  assert(streak2.longestWinStreak === 4, 'Maior streak histórico de 4 vitórias preservado');

  const normalized = normalizePlayerStats({
    nickname: 'Coldzera',
    totalKills: 100,
    totalDeaths: 50,
    matchesPlayed: 5,
    wins: 4,
    totalDamage: 4500,
    totalRounds: 50,
    totalKnifeKills: 3
  });
  assert(normalized.nickname === 'Coldzera', 'Preserva nickname');
  assert(normalized.kd === 2.0, 'Calcula K/D normalizado');
  assert(normalized.winRate === 80.0, 'Calcula Winrate normalizado');
  assert(normalized.adr === 90.0, 'Calcula ADR normalizado');
  assert(normalized.pot === 3, 'Atribui pote padrão se omitido');

  // ==========================================
  // 2. TESTES DE RECORDES DA TEMPORADA
  // ==========================================
  console.log('\n🏆 Testando Identificação de Recordes da Temporada...');

  const samplePlayers = [
    { nickname: 'PlayerA', totalKills: 1500, adr: 80, clutchWins: 10, totalKnifeKills: 1, headshotPercentage: 40, pentaKills: 1, matchesPlayed: 50 },
    { nickname: 'PlayerB', totalKills: 1200, adr: 105.4, clutchWins: 8, totalKnifeKills: 2, headshotPercentage: 35, pentaKills: 3, matchesPlayed: 45 },
    { nickname: 'PlayerC', totalKills: 900, adr: 72, clutchWins: 42, totalKnifeKills: 15, headshotPercentage: 62.5, pentaKills: 0, matchesPlayed: 80 }
  ];

  const records = identifySeasonRecords(samplePlayers);
  assert(records.topFragger.nickname === 'PlayerA', 'Artilheiro identificado: PlayerA (1500 kills)');
  assert(records.damageMaster.nickname === 'PlayerB', 'Mestre do Dano identificado: PlayerB (105.4 ADR)');
  assert(records.clutchMaster.nickname === 'PlayerC', 'Clutch Master identificado: PlayerC (42 clutches)');
  assert(records.knifeKing.nickname === 'PlayerC', 'Faca de Ouro identificada: PlayerC (15 facadas)');
  assert(records.headshotKing.nickname === 'PlayerC', 'Headshot King identificado: PlayerC (62.5% HS)');
  assert(records.ironMan.nickname === 'PlayerC', 'Guerreiro (Iron Man) identificado: PlayerC (80 partidas)');

  // ==========================================
  // 3. TESTES DO CACHE RESILIENTE
  // ==========================================
  console.log('\n💾 Testando Gerenciador de Cache & Fallback em Memória...');

  const cache = new CacheManager();
  cache.set('test_key', { foo: 'bar' }, 1000);
  assert(cache.get('test_key')?.foo === 'bar', 'Cache armazena e recupera objeto com sucesso');

  cache.remove('test_key');
  assert(cache.get('test_key') === null, 'Cache remove chave com sucesso');

  cache.set('expired_key', { temp: true }, 5); // 5ms
  await new Promise(r => setTimeout(r, 20));
  assert(cache.get('expired_key') === null, 'Cache expira entradas após ultrapassar o TTL');

  const provenanceClient = new ApiClient({ baseUrl: 'https://fixture.invalid', useMockFallback: false });
  const fixturePath = `/cache-provenance-${Date.now()}`;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ value: 'network' }) });
  const networkResult = await provenanceClient.request(fixturePath);
  const networkCache = await provenanceClient.request(fixturePath);
  assert(networkResult.source === 'network', 'Resposta online registra proveniência de rede');
  assert(networkCache.source === 'cache' && networkCache.cachedSource === 'network', 'Cache preserva a origem de rede');

  const legacyPath = `${fixturePath}-legacy`;
  provenanceClient.cache.set(`GET_${legacyPath}_`, { value: 'unknown' }, 60000);
  const refreshedLegacy = await provenanceClient.request(legacyPath);
  assert(refreshedLegacy.source === 'network', 'Cache legado sem origem é descartado e consultado novamente');
  globalThis.fetch = offlineFetch;

  const mockPath = `${fixturePath}-mock`;
  const mockClient = new ApiClient({ baseUrl: 'https://fixture.invalid' });
  const firstMock = await mockClient.request(mockPath, {}, 60000, { value: 'demo' });
  const secondMock = await mockClient.request(mockPath, {}, 60000, { value: 'demo' });
  assert(firstMock.source === 'mock_fallback' && secondMock.source === 'mock_fallback', 'Fallback mock não vira cache sem proveniência');

  // ==========================================
  // 4. TESTES DOS ADAPTADORES CANÔNICOS DA API
  // ==========================================
  console.log('\n🌐 Testando Adaptadores dos 6 Endpoints Canônicos...');

  // 4.1 getSeasons
  const seasonsRes = await api.getSeasons();
  assert(seasonsRes.data && seasonsRes.data.seasons, '1. getSeasons retorna objeto com seasons');
  assert(seasonsRes.data.seasons.SEASON_2 !== undefined, 'getSeasons inclui SEASON_2');

  // 4.2 getHubStats
  const hubRes = await api.getHubStats('SEASON_2');
  assert(Array.isArray(hubRes.players), '2. getHubStats retorna lista normalizada de players');
  assert(hubRes.players.length > 0, 'getHubStats contém jogadores');
  assert(hubRes.records && hubRes.records.topFragger, 'getHubStats calcula recordistas da temporada');
  
  // Teste de Cache Hit
  const hubCached = await api.getHubStats('SEASON_2');
  assert(hubCached.source === 'mock_fallback', 'Fallback de getHubStats não é promovido a cache');

  // 4.3 getMatchResults
  const matchesRes = await api.getMatchResults('SEASON_2');
  assert(Array.isArray(matchesRes.matches), '3. getMatchResults retorna lista de confrontos');
  assert(matchesRes.matches.length > 0, 'getMatchResults contém partidas registradas');
  assert(matchesRes.season === 'SEASON_2', 'getMatchResults retorna a temporada solicitada');

  // 4.4 getMatchStats
  const matchDetail = await api.getMatchStats('1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb');
  assert(matchDetail.match && matchDetail.match.matchId === '1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb', '4. getMatchStats retorna scoreboard da partida');
  assert(matchDetail.match.maps && matchDetail.match.maps.length > 0, 'getMatchStats possui detalhes dos mapas jogados');

  // 4.5 getMapStats
  const mapStatsRes = await api.getMapStats('SEASON_2');
  assert(mapStatsRes.mapStats && (mapStatsRes.mapStats.mostPlayedMap || mapStatsRes.mapStats.mostPlayed), '5. getMapStats retorna estatísticas e mapa mais jogado');


  // 4.6 getScheduleStats
  const scheduleRes = await api.getScheduleStats('SEASON_2');
  assert(scheduleRes.scheduleStats && Array.isArray(scheduleRes.scheduleStats.heatmap), '6. getScheduleStats retorna matriz de heatmap');
  assert(scheduleRes.scheduleStats.heatmap.length === 7, 'Heatmap possui 7 dias da semana');

  // 4.7 getClipsMatches
  const clipsMatchesRes = await api.getClipsMatches('SEASON_2');
  assert(Array.isArray(clipsMatchesRes.matches), '7. getClipsMatches retorna lista de partidas com clipes');
  assert(clipsMatchesRes.matches.length > 0, 'getClipsMatches contém partidas registradas');
  assert(clipsMatchesRes.matches[0].matchId !== undefined, 'getClipsMatches contém matchId válido');
  assert(clipsMatchesRes.season === 'SEASON_2', 'getClipsMatches retorna a temporada solicitada');

  // 4.8 getClips
  const clipsRes = await api.getClips('1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb');
  assert(Array.isArray(clipsRes.clips), '8. getClips retorna galeria de clipes Allstar.gg');
  assert(clipsRes.clips.length > 0, 'getClips contém clipes da partida');
  assert(clipsRes.clips[0].clipUrl && clipsRes.clips[0].clipUrl.includes('allstar.gg'), 'getClips entrega URL válida da Allstar.gg');

  const nestedClipSentinel = { id: 'v2-nested-clips-sentinel' };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ data: { clips: [nestedClipSentinel] } }) });
  let nestedClips;
  try {
    nestedClips = await api.getClips('v2-nested-clips-sentinel', { bypassCache: true });
  } finally {
    globalThis.fetch = offlineFetch;
  }
  assert(nestedClips.source === 'network', 'getClips lê fixture aninhada pela resposta de rede');
  assert(Array.isArray(nestedClips.clips) && nestedClips.clips[0] === nestedClipSentinel, 'getClips extrai a sentinela de data.clips');
  assert(globalThis.fetch === offlineFetch, 'Fixture de getClips restaura o stub offline');

  // 4.9 getTournamentBracket (Playoffs da Copa Junge)
  const bracketRes = await api.getTournamentBracket('COPA_JUNGE_7');
  assert(bracketRes.season === 'COPA_JUNGE_7', '9. getTournamentBracket retorna a temporada solicitada');
  assert(bracketRes.type === 'tournament', 'getTournamentBracket identifica tipo torneio fechado');
  assert(bracketRes.groups && bracketRes.groups.groupA && bracketRes.groups.groupB, 'getTournamentBracket contém tabelas dos Grupos A e B');
  assert(bracketRes.groups.groupA.length === 4, 'Grupo A possui 4 times');
  assert(bracketRes.playoffs && bracketRes.playoffs.grandFinal, 'getTournamentBracket contém árvore e Grande Final de Playoffs');
  assert(bracketRes.playoffs.champion === 'Pynarol', 'Identifica campeão dos Playoffs');

  // 4.10 getAdminPlayers (com Bearer Token)
  const adminPlayersRes = await api.getAdminPlayers();
  assert(Array.isArray(adminPlayersRes.players), '10. getAdminPlayers retorna lista de jogadores de backoffice');
  assert(adminPlayersRes.players.length > 0, 'getAdminPlayers contém atletas');
  assert(adminPlayersRes.players[0].pot !== undefined, 'getAdminPlayers contém informações de potes');

  // 4.11 manageAdminPlayer (Mutação de potes via POST com Bearer Token)
  const updatePotRes = await api.manageAdminPlayer({
    action: 'updatePot',
    nickname: 'daftzera',
    pot: 1
  });
  assert(updatePotRes.success === true, '11. manageAdminPlayer atualiza pote com sucesso via POST');
  const updatedPlayer = updatePotRes.players.find(p => p.nickname === 'daftzera');
  assert(updatedPlayer && updatedPlayer.pot === 1, 'Pote de daftzera atualizado para 1');

  // 4.12 getHiddenMatches
  const hiddenRes = await api.getHiddenMatches();
  assert(Array.isArray(hiddenRes.hiddenMatches), '12. getHiddenMatches retorna array de partidas desconsideradas');
  assert(hiddenRes.data?.success === true || hiddenRes.success === true, 'getHiddenMatches responde com sucesso da API');

  // ==========================================
  // 5. TESTE DE RESILIÊNCIA OFFLINE (MOCK FALLBACK)
  // ==========================================
  console.log('\n🛡️ Testando Resiliência Offline & Mock Fallback Automático...');
  const offlineClient = new ApiClient({ baseUrl: 'http://localhost:59999/unreachable' });
  const offlineSeasons = await offlineClient.getSeasons({ bypassCache: true });
  assert(offlineSeasons.source === 'mock_fallback', 'Cliente com endpoint inacessível ativa mock_fallback de forma transparente');
  assert(offlineSeasons.data && offlineSeasons.data.seasons.SEASON_2 !== undefined, 'Dados de mock entregam estrutura idêntica da API');
  assert(offlineSeasons.data.seasons.COPA_JUNGE_5?.status === 'finished', 'Fallback preserva a edição histórica CJ5 como finalizada');
  assert(offlineSeasons.data.seasons.SEASON_0?.status === 'finished', 'Fallback preserva a Season 0 como finalizada');

  const offlineClips = await offlineClient.getClips('1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb', { bypassCache: true });
  assert(offlineClips.source === 'mock_fallback', 'Offline fallback funciona para getClips');
  assert(offlineClips.clips.length > 0, 'Offline fallback entrega clipes da partida');

  const offlineBracket = await offlineClient.getTournamentBracket('COPA_JUNGE_7', { bypassCache: true });
  assert(offlineBracket.source === 'mock_fallback', 'Offline fallback funciona para getTournamentBracket');
  assert(offlineBracket.groups.groupA.length === 4, 'Offline fallback preserva estrutura de grupos de torneio');

  const offlineCj6Client = new ApiClient({ baseUrl: 'http://localhost:59999/unreachable' });
  const offlineCj6Bracket = await offlineCj6Client.getTournamentBracket('COPA_JUNGE_6', { bypassCache: true });
  assert(offlineCj6Bracket.source === 'mock_fallback' && offlineCj6Bracket.season === 'COPA_JUNGE_6', 'Fallback CJ6 mantém temporada e proveniência mock');
  assert(offlineCj6Bracket.bracket.status === 'pending_source', 'Fallback CJ6 indica fonte pendente');
  assert(offlineCj6Bracket.groups === null && offlineCj6Bracket.playoffs === null, 'Fallback CJ6 não fornece grupos nem playoffs');
  assert(!Object.prototype.hasOwnProperty.call(offlineCj6Bracket.bracket, 'champion'), 'Fallback CJ6 não fornece campeão');

  const offlineHidden = await offlineClient.getHiddenMatches({ bypassCache: true });
  assert(offlineHidden.source === 'mock_fallback', 'Offline fallback funciona para getHiddenMatches');
  assert(offlineHidden.hiddenMatches.length > 0, 'Offline fallback entrega partidas ocultadas mockadas');

  // ==========================================
  // SUMÁRIO DOS TESTES
  // ==========================================
  console.log('\n----------------------------------------');
  console.log(`Relatório Final de Testes: ${passed} passaram, ${failed} falharam.`);
  console.log('----------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Erro crítico na execução da suíte de testes:', err);
  process.exit(1);
});
