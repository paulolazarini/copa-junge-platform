import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CJ7_PICKEM_DEADLINE,
  CJ7_TEAMS,
  CJ7_GROUP_MATCHES,
  CJ7_ROUND_LABELS,
  CJ7_PLAYOFFS,
  emptyPickem,
  getGroupTieBlocks,
  projectStandings,
  isGroupStageComplete,
  projectedSemifinals,
  projectedFinal,
  validatePickem,
  normalizePickem,
  setGroupTieOrder,
  teamName,
  isPickemComplete
} from '../../modules/pickem-core.mjs';

// ==========================================
// 1. ESTRUTURA, CALENDÁRIO E DEADLINE
// ==========================================
test('pickem: 15 partidas no round-robin e deadline igual à R1-1', () => {
  assert.equal(CJ7_GROUP_MATCHES.length, 15);
  assert.equal(CJ7_TEAMS.length, 6);
  assert.equal(CJ7_ROUND_LABELS.length, 5);

  const r1Match1 = CJ7_GROUP_MATCHES[0];
  assert.equal(r1Match1.id, 'r1-1');
  assert.equal(r1Match1.scheduledAt, '2026-10-18T19:00:00-03:00');
  assert.equal(CJ7_PICKEM_DEADLINE, '2026-10-18T19:00:00-03:00');

  const diffMs = Date.parse(r1Match1.scheduledAt) - Date.parse(CJ7_PICKEM_DEADLINE);
  assert.equal(diffMs, 0);
});

test('pickem: cada equipe joga exatamente 5 partidas no grupo', () => {
  for (const team of CJ7_TEAMS) {
    const games = CJ7_GROUP_MATCHES.filter(m => m.home === team.id || m.away === team.id);
    assert.equal(games.length, 5, `Equipe ${team.id} deve ter 5 partidas`);
  }
});

test('pickem: cada rodada tem exatamente 3 partidas', () => {
  for (let r = 1; r <= 5; r++) {
    const roundGames = CJ7_GROUP_MATCHES.filter(m => m.round === r);
    assert.equal(roundGames.length, 3, `Rodada ${r} deve ter 3 partidas`);
  }
});

// ==========================================
// 2. PROJECT STANDINGS & DESEMPATE
// ==========================================
test('projectStandings: pontos por mapa e empate sem posição definida por PR', () => {
  const picks = emptyPickem();
  // Sem resultados, os seis times empatam em zero e a exibição não usa PR.
  const initial = projectStandings(picks);
  assert.ok(initial.every(team => team.tieStatus === 'pending'));
  assert.deepEqual(initial.map(team => team.name),initial.map(team => team.name).slice().sort((a,b) => a.localeCompare(b,'pt-BR',{sensitivity:'base'})));

  // Atribuir vitórias
  picks.group['r1-1'] = 'imb4';
  picks.group['r1-2'] = 'lbasqueira';
  const updated = projectStandings(picks);
  const imb4 = updated.find(t => t.id === 'imb4');
  assert.equal(imb4.wins, 1);
  assert.equal(imb4.points, 2);
});

// ==========================================
// 3. PROJEÇÃO DE PLAYOFFS E CHAVEAMENTO
// ==========================================
test('projectedSemifinals: semi 1 é 2º x 3º e semi 2 é 1º x 4º', () => {
  const picks = emptyPickem();
  assert.deepEqual(projectedSemifinals(picks),[]);
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  for (const tie of getGroupTieBlocks(picks)) setGroupTieOrder(picks,tie.points,tie.order);
  const semis = projectedSemifinals(picks);
  assert.equal(semis.length,2);
  assert.equal(semis[0].home, projectStandings(picks)[1].id);
  assert.equal(semis[0].away, projectStandings(picks)[2].id);
  assert.equal(semis[1].home, projectStandings(picks)[0].id);
  assert.equal(semis[1].away, projectStandings(picks)[3].id);
});

test('projectedFinal: finalista só é válido se semifinalistas forem distintos e preenchidos', () => {
  const picks = emptyPickem();
  assert.equal(projectedFinal(picks), null);

  picks.playoffs.semifinal1 = 'iagolas';
  picks.playoffs.semifinal2 = 'jubalecsttv';
  const final = projectedFinal(picks);
  assert.deepEqual(final, { home: 'iagolas', away: 'jubalecsttv' });

  // Semifinalistas iguais (impossível no chaveamento real) -> null
  picks.playoffs.semifinal2 = 'iagolas';
  assert.equal(projectedFinal(picks), null);
});

// ==========================================
// 4. VALIDAÇÃO, COMPLETUDE E NORMALIZAÇÃO
// ==========================================
test('validatePickem & isPickemComplete: palpite vazio retorna 15 erros de fase de grupos', () => {
  const picks = emptyPickem();
  assert.equal(isPickemComplete(picks), false);
  const errors = validatePickem(picks);
  assert.equal(errors.length, 15);
});

test('validatePickem: palpite de grupo completo mas sem playoffs acusa erro de playoffs', () => {
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  assert.equal(isGroupStageComplete(picks), true);
  assert.equal(isPickemComplete(picks), false);
  for (const tie of getGroupTieBlocks(picks)) setGroupTieOrder(picks,tie.points,tie.order);

  const errors = validatePickem(picks);
  assert.ok(errors.some(e => e.includes('Semifinal 1')));
  assert.ok(errors.some(e => e.includes('Semifinal 2')));
  assert.ok(errors.some(e => e.includes('campeão da CJ7')));
});

test('normalizePickem: limpa dados inválidos, times inexistentes e playoffs inconsistentes', () => {
  assert.deepEqual(normalizePickem(null), emptyPickem());
  assert.deepEqual(normalizePickem('invalido'), emptyPickem());

  const dirty = {
    group: {
      'r1-1': 'imb4', // válido (home)
      'r1-2': 'time_inexistente', // inválido
      'partida_inexistente': 'iagolas',
    },
    playoffs: {
      semifinal1: 'jubalecsttv', // inválido pois grupo não está completo
    }
  };

  const clean = normalizePickem(dirty);
  assert.equal(clean.group['r1-1'], 'imb4');
  assert.equal(clean.group['r1-2'], null);
  assert.equal(clean.group['partida_inexistente'], undefined);
  assert.equal(clean.playoffs.semifinal1, null); // limpo porque grupo não está completo
});

test('teamName: retorna nome oficial ou travessão se inexistente', () => {
  assert.equal(teamName('jubalecsttv'), 'NATUS VINTCHERE');
  assert.equal(teamName('inexistente'), '—');
  assert.equal(teamName(null), '—');
});
