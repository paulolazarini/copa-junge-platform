import test from 'node:test';
import assert from 'node:assert/strict';
import { projectionToRow, mergeWithStaticResults, upsertMatchResults, fetchMatchResultsRows, isMatchResultsTableEnabled } from '../services/cj7-match-results-store.mjs';

test('projectionToRow converte a projeção do pipeline', () => {
  const row = projectionToRow({ fixtureId: 'r2-1', matchId: '1-abc', round: 2, teams: ['imb4', 'umone1'], status: 'completed', seriesScore: [2, 0], seriesResult: 'imb4', maps: [{ index: 0, map: 'de_nuke', score: [13, 5] }], finishedAt: 1792000000 });
  assert.equal(row.fixture_id, 'r2-1');
  assert.equal(row.score_a, 2);
  assert.equal(row.winner, 'imb4');
  assert.equal(row.status, 'completed');
  assert.ok(row.finished_at.startsWith('2026'));
  assert.equal(projectionToRow({}), null);
});

test('merge: tabela vence por fixture_id, estático cobre o resto; não concluídas são ignoradas', () => {
  const stat = [{ id: 'r1-1', status: 'completed', maps: [] }, { id: 'r1-2', status: 'completed', maps: [] }];
  const out = mergeWithStaticResults(stat, [
    { fixture_id: 'r1-2', status: 'completed', team_a: 'a', team_b: 'b', round: 1, faceit_match_id: '1-00000000-0000-0000-0000-000000000000', maps: [{ map: 'de_inferno', score: [13, 9] }] },
    { fixture_id: 'r2-1', status: 'scheduled', team_a: 'a', team_b: 'b', round: 2, maps: [] },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out.find(m => m.id === 'r1-2').source, 'cj7_match_results');
  assert.equal(out.find(m => m.id === 'r1-2').maps[0].teamAScore, 13);
  assert.deepEqual(mergeWithStaticResults(stat, null), stat);
});

test('fallback: tabela ausente (404) devolve null; upsert sem chave não chama fetch', async () => {
  let called = false;
  assert.equal(await fetchMatchResultsRows({ supabaseUrl: 'https://x', publishableKey: 'k', fetchFn: async () => ({ ok: false, status: 404 }) }), null);
  const r = await upsertMatchResults({ rows: [{ fixture_id: 'r1-1' }], supabaseUrl: 'https://x', serviceKey: '', fetchFn: async () => { called = true; } });
  assert.equal(r.ok, false); assert.equal(called, false);
  assert.equal(isMatchResultsTableEnabled({}), false);
  assert.equal(isMatchResultsTableEnabled({ CJ7_MATCH_RESULTS_TABLE: '1' }), true);
});

test('rowToResult passa na validação do registro oficial (recordResult)', async () => {
  const { createRequire } = await import('node:module');
  const reg = createRequire(import.meta.url)('../modules/cj7-match-results.js');
  const { applyRowsToRegistry } = await import('../services/cj7-match-results-store.mjs');
  const row = { fixture_id: 'r3-1', edition: 'COPA_JUNGE_7', round: 3, team_a: 'imb4', team_b: 'umone1', status: 'completed', faceit_match_id: '1-11111111-2222-3333-4444-555555555555', maps: [{ map: 'de_nuke', score: [13, 5] }, { map: 'de_inferno', score: [9, 13] }] };
  assert.equal(applyRowsToRegistry(reg, [row, { ...row, fixture_id: 'r3-2', maps: [] }]), 1);
  assert.ok(reg.resultForFixture({ id: 'r3-1', home: 'imb4', away: 'umone1' }));
});
