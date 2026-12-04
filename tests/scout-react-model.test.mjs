import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterPlayers, kpis, teamAnalysis, skills, mapStatus } from '../src/lib/scout/model.mjs';

const db = JSON.parse(readFileSync(new URL('../public/scout-cj7.json', import.meta.url)));
const P = db.participants;

test('filtros/ordenação seguem as regras do legado', () => {
  assert.equal(filterPlayers(P, {}).length, 30);
  assert.ok(filterPlayers(P, { pote: 'captains' }).every(p => p.role === 'captain'));
  assert.ok(filterPlayers(P, { pote: '1' }).every(p => p.role !== 'captain' && String(p.pote) === '1'));
  const byPr = filterPlayers(P, {});
  for (let i = 1; i < byPr.length; i++) assert.ok(byPr[i - 1].simulatorPR >= byPr[i].simulatorPR);
  for (const p of filterPlayers(P, { map: 'de_mirage', tf: '1y' })) { const m = (p.statsByTimeframe?.['1y'] || p).maps.de_mirage; assert.ok(m.matches >= 2 && m.winRate >= 50); }
});

test('KPIs e diagnóstico de equipe', () => {
  const k = kpis(P, '1y');
  assert.match(k.avgRating, /^\d\.\d\d$/); assert.ok(k.bargain);
  const t = teamAnalysis(P.slice(0, 5), '1y');
  assert.equal(t.total, t.cj + t.faceit + t.cs); assert.ok(t.best.avgWr >= t.ban.avgWr); assert.ok(t.diagnostics.length >= 2);
  assert.equal(teamAnalysis([], '1y'), null);
});

test('radar normalizado 35–98 e status de mapa', () => {
  for (const s of skills(P[0].statsByTimeframe?.['1y'] || P[0])) assert.ok(s.score >= 35 && s.score <= 98);
  assert.equal(mapStatus({ matches: 1, winRate: 90 }, '1y'), 'neutral');
  assert.equal(mapStatus({ matches: 1, winRate: 90 }, '3m'), 'strong');
  assert.equal(mapStatus({ matches: 5, winRate: 40 }, '1y'), 'weak');
});
