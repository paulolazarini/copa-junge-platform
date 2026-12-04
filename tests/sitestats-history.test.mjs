// tests/sitestats-history.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateLeo3Rating,
  getHistoricalRanking,
  getPlayerCareer,
  loadArchiveData
} from '../src/lib/history/sitestats-history.mjs';

test('loadArchiveData carrega arquivo completo com 7 edições', async () => {
  const archive = await loadArchiveData();
  assert.ok(archive);
  assert.strictEqual(archive.editions.length, 7);
  assert.deepStrictEqual(archive.editions.map(e => e.id), ['CJ1', 'CJ2', 'CJ3', 'CJ4', 'CJ5', 'CJ6', 'CJ7']);
  assert.ok(Object.keys(archive.nicknames || {}).length > 20);
});

test('calculateLeo3Rating calcula rating Léo 3.0 com fórmula calibrada', () => {
  const sampleEntries = [
    { editionId: 'CJ5', kills: 397, deaths: 211, assists: 100, rounds: 346, damage: 39425, kastRounds: 274 }
  ];
  const rating = calculateLeo3Rating(sampleEntries);
  assert.ok(rating > 1.5, `Rating esperado > 1.50, recebido ${rating}`);
  assert.strictEqual(typeof rating, 'number');
});

test('getHistoricalRanking agrega ranking de todas as edições', async () => {
  const result = await getHistoricalRanking();
  assert.ok(result);
  assert.ok(result.rows.length >= 50, `Esperado >= 50 jogadores no ranking geral, recebido ${result.rows.length}`);
  
  // Verifica se jogadores clássicos aparecem
  const names = result.rows.map(r => r.name.toLowerCase());
  assert.ok(names.some(n => n.includes('roxu')), 'Roxu deve estar no ranking geral');
  assert.ok(names.some(n => n.includes('junge')), 'Junge deve estar no ranking geral');
  assert.ok(names.some(n => n.includes('bob')), 'Bob deve estar no ranking geral');

  // Verifica destaques
  assert.ok(result.highlights.eligiblePlayers > 0);
  assert.ok(result.highlights.topFragger?.kills > 800, 'Top fragger deve ter mais de 800 kills');
});

test('getHistoricalRanking filtra por edição específica', async () => {
  const cj1Result = await getHistoricalRanking({ editionId: 'CJ1' });
  assert.strictEqual(cj1Result.rows.length, 20, 'Copa 1 deve ter 20 jogadores');

  const cj4Result = await getHistoricalRanking({ editionId: 'CJ4' });
  assert.strictEqual(cj4Result.rows.length, 30, 'Copa 4 deve ter 30 jogadores');
});

test('getPlayerCareer retorna histórico de carreira e títulos', async () => {
  const career = await getPlayerCareer('rhandreco');
  assert.ok(career);
  assert.ok(career.editions.length >= 3, 'rhandreco deve ter pelo menos 3 edições registradas');
  assert.ok(career.totalTitles >= 2, 'rhandreco é pelo menos bicampeão');
  assert.ok(career.totalMvps >= 2, 'rhandreco tem MVPs registrados');
});
