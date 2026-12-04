import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CJ7_GROUP_MATCHES,
  emptyPickem,
  getRoundDeadline,
  isRoundLocked,
  isGroupTieOrderLocked,
  validateGroupPicks,
} from '../modules/pickem-core.mjs';

test('1. CJ-009: isRoundLocked respeita deadlines e mantém rodadas futuras abertas mesmo com status FECHADA no Pastola', () => {
  const fantasyRounds = [
    { number: 1, deadline: '2026-10-18T18:30:00-03:00', status: 'FINALIZADA' },
    { number: 2, deadline: '2026-10-25T18:30:00-03:00', status: 'ABERTA' },
    { number: 3, deadline: '2026-11-08T18:30:00-03:00', status: 'FECHADA' },
    { number: 4, deadline: '2026-11-15T18:30:00-03:00', status: 'FECHADA' },
    { number: 5, deadline: '2026-11-22T18:30:00-03:00', status: 'FECHADA' },
  ];

  const beforeR2 = Date.parse('2026-10-22T12:00:00-03:00');
  const afterR2 = Date.parse('2026-10-25T19:00:00-03:00');
  const afterR3 = Date.parse('2026-11-08T19:00:00-03:00');

  // R1 tem deadline passado -> locked
  assert.equal(isRoundLocked(1, fantasyRounds, beforeR2), true);

  // R2 antes do deadline -> open
  assert.equal(isRoundLocked(2, fantasyRounds, beforeR2), false);

  // R2 depois do deadline -> locked
  assert.equal(isRoundLocked(2, fantasyRounds, afterR2), true);

  // R3 tem status FECHADA no Pastola, mas deadline futuro -> ABERTA no Pickem
  assert.equal(isRoundLocked(3, fantasyRounds, beforeR2), false);
  assert.equal(isRoundLocked(3, fantasyRounds, afterR2), false);

  // R4 e R5 com status FECHADA e deadlines futuros -> ABERTAS
  assert.equal(isRoundLocked(4, fantasyRounds, beforeR2), false);
  assert.equal(isRoundLocked(5, fantasyRounds, beforeR2), false);

  // R3 após seu deadline -> locked
  assert.equal(isRoundLocked(3, fantasyRounds, afterR3), true);
});

test('2. CJ-009 Decisão (c): desempate manual editável até o fechamento da Rodada 5', () => {
  const fantasyRoundsR1Closed = [
    { number: 1, deadline: '2026-10-18T18:30:00-03:00', status: 'FINALIZADA' },
    { number: 2, deadline: '2026-10-25T18:30:00-03:00', status: 'ABERTA' },
    { number: 3, deadline: '2026-11-08T18:30:00-03:00', status: 'ABERTA' },
    { number: 4, deadline: '2026-11-15T18:30:00-03:00', status: 'ABERTA' },
    { number: 5, deadline: '2026-11-22T18:30:00-03:00', status: 'ABERTA' },
  ];

  const beforeR5 = Date.parse('2026-10-22T12:00:00-03:00');
  const afterR5 = Date.parse('2026-11-23T12:00:00-03:00');

  // Durante a R2/R3/R4: R1 fechada, mas groupTieOrder NÃO está bloqueado
  assert.equal(isGroupTieOrderLocked(fantasyRoundsR1Closed, beforeR5), false);

  // Após o fechamento da Rodada 5: groupTieOrder é bloqueado
  assert.equal(isGroupTieOrderLocked(fantasyRoundsR1Closed, afterR5), true);
});

test('3. CJ-009 Decisão (a) e (b): validação permite entrada tardia e exige apenas rodadas abertas', () => {
  const fantasyRounds = [
    { number: 1, deadline: '2026-10-18T18:30:00-03:00', status: 'FINALIZADA' },
    { number: 2, deadline: '2026-10-25T18:30:00-03:00', status: 'ABERTA' },
    { number: 3, deadline: '2026-11-08T18:30:00-03:00', status: 'ABERTA' },
    { number: 4, deadline: '2026-11-15T18:30:00-03:00', status: 'ABERTA' },
    { number: 5, deadline: '2026-11-22T18:30:00-03:00', status: 'ABERTA' },
  ];
  const now = Date.parse('2026-10-22T12:00:00-03:00');

  // Novo participante na R2 com jogos da R1 vazios (null) e R2..R5 preenchidos
  const latePicks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) {
    if (match.round >= 2) {
      latePicks.group[match.id] = match.home;
    }
  }

  // Com filterOpenRounds=true, os jogos nulos da R1 fechada NÃO geram erro
  const errors = validateGroupPicks(latePicks, { fantasyRounds, now, filterOpenRounds: true });
  assert.equal(errors.length, 0, 'Novo participante pós-R1 deve validar com sucesso');

  // Se esquecer de preencher um jogo da R2 (aberta), gera erro
  latePicks.group['r2-1'] = null;
  const errorsMissingOpen = validateGroupPicks(latePicks, { fantasyRounds, now, filterOpenRounds: true });
  assert.ok(errorsMissingOpen.includes('Escolha o resultado de r2-1.'), 'Deve exigir jogos de rodadas abertas');
});

test('4. CJ-009: migration 20261022113000_cj7_pickem_round_locks_and_late_entries.sql é válida', () => {
  const migrationPath = path.resolve('supabase/migrations/20261022113000_cj7_pickem_round_locks_and_late_entries.sql');
  assert.ok(fs.existsSync(migrationPath), 'Migration SQL deve existir');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.ok(sql.includes('cj7_private.cj7_pickem_save_stage_core'), 'Deve atualizar save_stage_core');
  assert.ok(sql.includes('cj7_private.mask_open_round_picks'), 'Deve conter função de máscara de picks abertos');
  assert.ok(sql.includes('public.cj7_pickem_public_entries'), 'Deve atualizar view pública');
  assert.ok(sql.includes('A rodada % já está fechada para alterações'), 'Deve conter mensagem amigável de bloqueio de rodada');
  assert.ok(sql.includes('Group tie order is locked after round 5'), 'Deve conter trava de desempate manual na R5');
});

test('5. CJ-009: nova migration 20261022130000_cj7_pickem_future_rounds_open_by_deadline.sql é válida', () => {
  const migrationPath = path.resolve('supabase/migrations/20261022130000_cj7_pickem_future_rounds_open_by_deadline.sql');
  assert.ok(fs.existsSync(migrationPath), 'Nova migration SQL deve existir');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.ok(sql.includes('cj7_private.cj7_pickem_save_stage_core'), 'Deve atualizar save_stage_core');
  assert.ok(sql.includes('cj7_private.mask_open_round_picks'), 'Deve conter função de máscara de picks abertos');
  assert.ok(sql.includes('public.cj7_pickem_public_entries'), 'Deve atualizar view pública');
  assert.ok(sql.includes('clock_timestamp() >= v_round_record.deadline'), 'Trava somente por deadline');
  assert.ok(!sql.includes("v_round_record.status <> 'ABERTA'"), 'Não deve bloquear por status FECHADA de rodadas futuras');
});
