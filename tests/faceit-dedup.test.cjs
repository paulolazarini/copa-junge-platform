/**
 * tests/faceit-dedup.test.cjs
 * Testes unitários para o módulo de deduplicação global de lobbies Faceit e normalização de mapas
 */

const assert = require('assert');
const {
  CANONICAL_MAPS,
  isValidGuidV4,
  isFaceitMatchId,
  normalizeMapName,
  deduplicateFaceitMatches,
  aggregateGlobalMetrics
} = require('../scripts/faceit-dedup.cjs');

console.log('--- Iniciando testes de Faceit Lobbies e Deduplicação ---');

// 1. Validação de GUID v4
assert.strictEqual(isValidGuidV4('f4314c0b-4b8d-4af2-b0d0-0f913bd23aac'), true);
assert.strictEqual(isValidGuidV4('96e39c6f-0b9c-455d-9890-7926d4cc84c2'), true);
assert.strictEqual(isValidGuidV4('invalid-guid'), false);
assert.strictEqual(isValidGuidV4(''), false);
assert.strictEqual(isValidGuidV4(null), false);
console.log('✓ Validação de GUID v4 aprovada.');

// 2. Validação de Match ID com prefixo '1-' (Faceit CS2 Room)
assert.strictEqual(isFaceitMatchId('1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb'), true);
assert.strictEqual(isFaceitMatchId('1-e6abe398-97c2-493a-8b2c-b4b35d337da5'), true);
assert.strictEqual(isFaceitMatchId('67bbba8b-b6bf-45fb-9e4a-abb97c795bdb'), false); // sem prefixo 1-
assert.strictEqual(isFaceitMatchId('match-12345'), false);
assert.strictEqual(isFaceitMatchId(null), false);
console.log('✓ Detecção de prefixo 1- para lobbies Faceit aprovada.');

// 3. Normalização de mapas da rotação canônica da Faceit
const expectedMaps = ['de_mirage', 'de_inferno', 'de_ancient', 'de_dust2', 'de_anubis', 'de_nuke', 'de_cache', 'de_vertigo'];
for (const m of expectedMaps) {
  assert.strictEqual(normalizeMapName(m), m, `Mapa canônico ${m} deve normalizar para ele mesmo`);
}

// Aliases e variações
assert.strictEqual(normalizeMapName('mirage'), 'de_mirage');
assert.strictEqual(normalizeMapName('MIRAGE'), 'de_mirage');
assert.strictEqual(normalizeMapName('dust2'), 'de_dust2');
assert.strictEqual(normalizeMapName('Dust II'), 'de_dust2');
assert.strictEqual(normalizeMapName('d2'), 'de_dust2');
assert.strictEqual(normalizeMapName('inferno'), 'de_inferno');
assert.strictEqual(normalizeMapName('nuke'), 'de_nuke');
assert.strictEqual(normalizeMapName('ancient'), 'de_ancient');
assert.strictEqual(normalizeMapName('anubis'), 'de_anubis');
assert.strictEqual(normalizeMapName('cache'), 'de_cache');
assert.strictEqual(normalizeMapName('vertigo'), 'de_vertigo');
assert.strictEqual(normalizeMapName('workshop/12345/de_inferno.vpk'), 'de_inferno');
console.log('✓ Normalização de aliases e caminhos de mapas canônicos aprovada.');

// 4. Descarte estrito de mapas de aquecimento e testes
const warmupMaps = [
  'aim_botz',
  'aim_redline',
  'am_warmup_v2',
  'warmup_server',
  'test_room',
  'training_aim',
  'workshop_aim',
  'fy_iceworld',
  'awp_india',
  'surf_utopia',
  'kz_comp',
  'bhop_easy',
  'cs_office',
  'cs_italy'
];
for (const wm of warmupMaps) {
  assert.strictEqual(normalizeMapName(wm), null, `Mapa de aquecimento/teste ${wm} deve ser descartado (null)`);
  const obj = normalizeMapName(wm, { returnObject: true });
  assert.strictEqual(obj.isDiscarded, true, `${wm} deve marcar isDiscarded = true`);
}
console.log('✓ Descarte de mapas de aquecimento, treino e teste aprovado.');

// 5. Teste de Deduplicação de Lobbies Faceit quando múltiplos atletas jogam na mesma sala
const mockRawMatches = [
  // Sala 1: LBasqueira e umone1 jogam juntos no mesmo lobby (mapa de_mirage)
  {
    matchId: '1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb',
    playerId: '282387ce-89ff-47c5-a192-8ac4d6ee6c5e',
    nickname: 'LBasqueira',
    map: 'de_mirage',
    rounds: 24,
    kills: 22,
    win: true
  },
  {
    matchId: '1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb', // MESMO MATCH ID!
    playerId: 'f4314c0b-4b8d-4af2-b0d0-0f913bd23aac',
    nickname: 'umone1',
    map: 'de_mirage',
    rounds: 24,
    kills: 19,
    win: true
  },

  // Sala 2: Três atletas (rhandreco, LEON1D4S, Roxu__) na mesma partida (mapa de_ancient)
  {
    matchId: '1-a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    playerId: 'a2937361-bf0b-48b3-a5c4-e1f3b906ac64',
    nickname: 'rhandreco',
    map: 'ancient',
    rounds: 22,
    kills: 25,
    win: true
  },
  {
    matchId: '1-a1b2c3d4-e5f6-7890-abcd-ef1234567890', // MESMO MATCH ID!
    playerId: 'b3028039-2d17-4a5e-a43b-506b19d7d952',
    nickname: 'LEON1D4S',
    map: 'de_ancient',
    rounds: 22,
    kills: 20,
    win: true
  },
  {
    matchId: '1-a1b2c3d4-e5f6-7890-abcd-ef1234567890', // MESMO MATCH ID!
    playerId: '5412ce50-08e8-476a-ac22-89ac98d90550',
    nickname: 'Roxu__',
    map: 'de_ancient',
    rounds: 22,
    kills: 18,
    win: true
  },

  // Sala 3: Partida solo de iAgoLas
  {
    matchId: '1-99887766-5544-3322-1100-aabbccddeeff',
    playerId: '0e0c4429-2870-4c62-a4ea-b69190b5153b',
    nickname: 'iAgoLas',
    map: 'de_inferno',
    rounds: 21,
    kills: 23,
    win: false
  },

  // Sala 4: Partida de aquecimento (deve ser descartada)
  {
    matchId: '1-warmup-match-001',
    playerId: '0e0c4429-2870-4c62-a4ea-b69190b5153b',
    nickname: 'iAgoLas',
    map: 'aim_botz',
    rounds: 10,
    kills: 50,
    win: true
  }
];

const dedupResult = deduplicateFaceitMatches(mockRawMatches);
assert.strictEqual(dedupResult.totalRawRecords, 7, 'Total de registros brutos deve ser 7');
assert.strictEqual(dedupResult.discardedWarmupCount, 1, 'Deve descartar 1 partida de aquecimento');
assert.strictEqual(dedupResult.totalUniqueMatches, 3, 'Deve restar exatamente 3 partidas únicas (Lobby 1, Lobby 2, Lobby 3)');
assert.strictEqual(dedupResult.duplicateCount, 3, 'Foram eliminadas 3 duplicatas redundantes de lobbies compartilhados');
assert.strictEqual(dedupResult.multiAthleteLobbiesCount, 2, '2 salas tiveram múltiplos atletas (Lobby 1 com 2 e Lobby 2 com 3)');

// Verificar mapa e participantes do Lobby 1
const lobby1 = dedupResult.uniqueMatches.find(m => m.matchId === '1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb');
assert.ok(lobby1, 'Lobby 1 deve existir');
assert.strictEqual(lobby1.participatingAthletes.length, 2, 'Lobby 1 deve conter 2 atletas agregados');
assert.strictEqual(lobby1.isMultiAthleteLobby, true);
assert.strictEqual(lobby1.canonicalMap, 'de_mirage');

// Verificar distribuição de mapas: cada partida deve contar APENAS 1 VEZ
assert.strictEqual(dedupResult.mapDistribution['de_mirage'], 1, 'Mirage deve contar exatamente 1 vez');
assert.strictEqual(dedupResult.mapDistribution['de_ancient'], 1, 'Ancient deve contar exatamente 1 vez (mesmo com 3 atletas nela)');
assert.strictEqual(dedupResult.mapDistribution['de_inferno'], 1, 'Inferno deve contar exatamente 1 vez');
console.log('✓ Deduplicação global de lobbies e contagem única de mapas aprovada.');

// 6. Teste de Agregação de Métricas Globais
const metrics = aggregateGlobalMetrics(mockRawMatches);
assert.strictEqual(metrics.totalUniqueMatches, 3);
assert.strictEqual(metrics.totalRoundsDisputed, 67, 'Total de rounds: 24 + 22 + 21 = 67 (nunca duplicado)');
assert.strictEqual(metrics.duplicateRecordsSaved, 3);
console.log('✓ Agregação de métricas globais aprovada.');

console.log('\nTODOS OS TESTES DE DEDUPLICAÇÃO FACEIT PASSARAM COM SUCESSO! 🛡️⚡');
