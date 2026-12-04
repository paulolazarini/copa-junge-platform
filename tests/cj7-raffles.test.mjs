import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  formatCurrency,
  formatDrawDate,
  formatNumberLabel,
  buildWhatsAppShareUrl,
  drawRandomNumberUnbiased,
  calculateSalesProgress,
  createInMemoryRafflesStore
} from '../services/cj7-raffles.mjs';
import {startDatabase, asUser, quote, jsonResult} from './apostuca/db-harness.mjs';

const readText = relPath => readFileSync(new URL('../' + relPath, import.meta.url), 'utf8');

test('CJ-006 Paridade Estrita de HTML: rifas.html e rifas/index.html são 100% idênticos', () => {
  const rootHtml = readText('rifas.html');
  const indexHtml = readText('rifas/index.html');
  assert.equal(rootHtml, indexHtml, 'rifas.html e rifas/index.html devem ter conteúdo idêntico');
  assert.ok(rootHtml.includes('class="portal-header"'), 'Deve conter header canônico .portal-header');
  assert.ok(rootHtml.includes('class="shell raffles-shell"'), 'Deve utilizar o contêiner canônico .shell');
  assert.ok(rootHtml.includes('Aviso da Comunidade — Rifa Informal entre Amigos'), 'Deve conter banner de isenção legal');
  assert.ok(rootHtml.includes('id="raffle-roulette-modal"'), 'Deve conter modal de roleta ao vivo');

  const moduleJs = readText('modules/raffles.js');
  assert.ok(moduleJs.includes('btn-copy-pix'), 'Deve conter botão de cópia de chave PIX no módulo');
  assert.ok(moduleJs.includes('buildWhatsAppShareUrl'), 'Deve conter gerador de link WhatsApp no módulo');
  assert.ok(moduleJs.includes('btn-confirm-num'), 'Deve conter botão Confirmar PIX');
  assert.ok(moduleJs.includes('btn-release-num'), 'Deve conter botão Liberar');

  const css = readText('styles/raffles.css');
  assert.ok(css.includes('.raffle-reservations-actions'), 'Deve conter contêiner de ações .raffle-reservations-actions');
  assert.ok(css.includes('min-height: 44px'), 'Deve garantir min-height 44px nos botões de ação');
  assert.ok(css.includes('padding: 0.5rem 1rem'), 'Deve garantir padding unificado');
  assert.ok(css.includes('font-size: 0.875rem'), 'Deve garantir font-size unificado');
  assert.ok(css.includes('border-radius: 0.5rem'), 'Deve garantir border-radius unificado');
});

test('CJ-006 Helpers de Formatação e Regras de Negócio', () => {
  assert.equal(formatCurrency(10), 'R$\u00a010,00');
  assert.equal(formatCurrency(0), 'R$\u00a00,00');

  assert.equal(formatNumberLabel(5, 70), '05');
  assert.equal(formatNumberLabel(5, 100), '005');
  assert.equal(formatNumberLabel(42, 100), '042');

  const progress = calculateSalesProgress(35, 70);
  assert.equal(progress.percent, 50);
  assert.equal(progress.label, '50%');
  assert.equal(progress.text, '35/70 confirmados');

  const shareUrl = buildWhatsAppShareUrl({
    id: 'test-uuid-123',
    title: 'Rifa Desert Eagle',
    prize: 'Deagle Cadeia de Caracteres',
    price_per_number: 10,
    draw_location: 'Ao vivo no Discord',
    draw_date: '2026-10-28T21:00:00.000Z'
  }, 25);
  assert.ok(shareUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(shareUrl).includes('Rifa Desert Eagle'));
  assert.ok(decodeURIComponent(shareUrl).includes('Restam 25 números livres!'));
});

test('CJ-006 Teste Estatístico de Uniformidade (Zero Modulo Bias / Chi-Square)', () => {
  // Teste de amostragem em pool de 70 números (1..70)
  // Executamos 14.000 sorteios simulados. Esperado por número: 14000 / 70 = 200.
  const poolSize = 70;
  const iterations = 14000;
  const counts = new Array(poolSize + 1).fill(0);

  for (let i = 0; i < iterations; i++) {
    const num = drawRandomNumberUnbiased(poolSize);
    assert.ok(num >= 1 && num <= poolSize, `Número ${num} fora do intervalo 1..${poolSize}`);
    counts[num]++;
  }

  // Cálculo do qui-quadrado (Chi-square)
  const expected = iterations / poolSize;
  let chiSquare = 0;
  for (let i = 1; i <= poolSize; i++) {
    const diff = counts[i] - expected;
    chiSquare += (diff * diff) / expected;
  }

  // Para 69 graus de liberdade, o valor crítico para p = 0.001 é aprox 111.1
  // Uma distribuição uniforme válida fica tipicamente em 69 ± 15
  assert.ok(
    chiSquare < 111.1,
    `Chi-square ${chiSquare} excedeu o valor crítico de 111.1 para p=0.001, indicando possível viés estatístico`
  );
});

test('CJ-006 In-Memory Store: Ciclo completo, concorrência e regra de sorteio sem ganhador', async () => {
  const store = createInMemoryRafflesStore();
  const creatorId = 'user-creator-1';
  const buyerId1 = 'user-buyer-1';
  const buyerId2 = 'user-buyer-2';

  // 1. Criar rifa
  const raffle = await store.create(creatorId, 'rhandres', {
    title: 'Rifa Desert Eagle',
    prize: 'Desert Eagle | Cadeia de Caracteres',
    price_per_number: 10,
    total_numbers: 70,
    pix_key: 'rhandres@copajunge.games',
    pix_beneficiary_name: 'Rhandres Silva',
    contact_info: '@rhandres'
  });
  assert.equal(raffle.total_numbers, 70);

  // 2. Reserva atômica
  const res1 = await store.reserve(raffle.id, [14, 37], buyerId1, 'leo_joinville');
  assert.equal(res1.success, true);

  // 3. Concorrência: segundo comprador tenta pegar número 14 -> rejeição
  await assert.rejects(
    async () => {
      await store.reserve(raffle.id, [14], buyerId2, 'bagre_fiel');
    },
    /NUMBERS_ALREADY_TAKEN/
  );

  // 4. Imutabilidade de total_numbers
  await assert.rejects(
    async () => {
      await store.updateDetails(raffle.id, {total_numbers: 100}, creatorId);
    },
    /não pode ser alterada/
  );

  // 5. Autoridade: não-criador tenta confirmar números -> erro
  await assert.rejects(
    async () => {
      await store.confirm(raffle.id, [14], buyerId1);
    },
    /Apenas o criador/
  );

  // 6. Criador confirma
  const confirmRes = await store.confirm(raffle.id, [14, 37], creatorId);
  assert.equal(confirmRes.success, true);

  // 7. Sorteio de número e regra estrita de número livre
  // Se for livre, outcome deve ser 'unclaimed' e raffle NÃO deve ser finalizada
  const drawRes = await store.drawWinner(raffle.id, creatorId, 'Teste ao vivo');
  assert.ok(drawRes.round === 1);
  assert.ok(['claimed', 'unclaimed'].includes(drawRes.outcome));

  const afterDraw = await store.get(raffle.id);
  if (drawRes.outcome === 'unclaimed') {
    assert.equal(afterDraw.status, 'active', 'Rifa com número livre não pode ser finalizada');
  } else {
    assert.equal(afterDraw.status, 'finished', 'Rifa com participante sorteado deve ser finalizada');
    assert.ok(afterDraw.winner_username);
  }
});

test('CJ-006 Banco PostgreSQL: Migration, Trigger de Imutabilidade, RPCs atômicas e Sorteio Criptográfico', () => {
  const db = startDatabase({upgrade: false});
  try {
    const migrationSql = readText('supabase/migrations/20261021160000_cj7_raffles.sql');
    db.sql(migrationSql);

    const creatorId = '10000000-0000-4000-8000-000000000001';
    const buyer1Id = '10000000-0000-4000-8000-000000000002';
    const buyer2Id = '10000000-0000-4000-8000-000000000003';

    db.sql(`insert into auth.users(id,email,raw_user_meta_data) values
      ('${creatorId}', 'creator@copajunge.games', '{"username": "rhandres"}'),
      ('${buyer1Id}', 'buyer1@copajunge.games', '{"username": "leo_joinville"}'),
      ('${buyer2Id}', 'buyer2@copajunge.games', '{"username": "bagre_fiel"}');
    `);

    // 1. Criar Rifa via RPC cj7_raffle_create
    const payload = {
      title: 'Rifa da Desert Eagle Oficial',
      prize: 'Desert Eagle | Cadeia de Caracteres',
      cause: 'Joinville Weekend',
      description: 'Rifa comunitária oficial Copa Junge.',
      pix_key: 'rhandres@copajunge.games',
      pix_beneficiary_name: 'Rhandres Silva',
      contact_info: 'Discord: @rhandres',
      draw_location: 'Ao vivo no Discord',
      price_per_number: 10.00,
      total_numbers: 70,
      draw_date: '2026-10-28T21:00:00.000Z'
    };

    const createOutput = db.sql(asUser(creatorId, `select public.cj7_raffle_create(${quote(JSON.stringify(payload))}::jsonb)`));
    const raffle = jsonResult(createOutput);
    assert.ok(raffle.id, 'Rifa deve ter ID gerado');
    assert.equal(raffle.total_numbers, 70);

    // 2. Comprovar que números 1..70 foram gerados automaticamente pelo trigger
    const countGen = db.sql(`select count(*) from public.cj7_raffle_numbers where raffle_id = '${raffle.id}' and status = 'free'`);
    assert.equal(countGen, '70', 'Trigger deve ter gerado exatamente 70 números livres');

    // 3. Comprovar Imutabilidade Estrita: tentativa de UPDATE direto em total_numbers é bloqueada pelo trigger
    let immutabilityTriggerBlocked = false;
    try {
      db.sql(`update public.cj7_raffles set total_numbers = 90 where id = '${raffle.id}'`);
    } catch (err) {
      immutabilityTriggerBlocked = true;
      assert.ok(err.message.includes('não pode ser alterada'));
    }
    assert.ok(immutabilityTriggerBlocked, 'Trigger deve impedir alteração de total_numbers');

    // 4. Comprovar que RPC cj7_raffle_update_details também rejeita alteração de total_numbers
    let updateRpcBlocked = false;
    try {
      db.sql(asUser(creatorId, `select public.cj7_raffle_update_details('${raffle.id}'::uuid, '{"total_numbers": 100}'::jsonb)`));
    } catch (err) {
      updateRpcBlocked = true;
      assert.ok(err.message.includes('não pode ser alterada'));
    }
    assert.ok(updateRpcBlocked, 'RPC update_details deve rejeitar alteração de total_numbers');

    // 5. Reserva de números via RPC cj7_raffle_reserve_numbers
    const reserveOutput = db.sql(asUser(buyer1Id, `select public.cj7_raffle_reserve_numbers('${raffle.id}'::uuid, array[14, 37])`));
    const reserveRes = jsonResult(reserveOutput);
    assert.equal(reserveRes.success, true);
    assert.deepEqual(reserveRes.reserved_numbers, [14, 37]);

    // 6. Teste de Concorrência: tentativa de outro usuário reservar o número 14 já reservado
    let conflictBlocked = false;
    try {
      db.sql(asUser(buyer2Id, `select public.cj7_raffle_reserve_numbers('${raffle.id}'::uuid, array[14, 50])`));
    } catch (err) {
      conflictBlocked = true;
      assert.ok(err.message.includes('NUMBERS_ALREADY_TAKEN'));
      assert.ok(err.message.includes('14'));
    }
    assert.ok(conflictBlocked, 'Reserva de número já ocupado deve ser abortada atomicamente');

    // 7. Lançamento Manual pelo Criador (WhatsApp)
    const manualOutput = db.sql(asUser(creatorId, `select public.cj7_raffle_manual_assign('${raffle.id}'::uuid, array[1, 2], 'Ze_WhatsApp', true)`));
    const manualRes = jsonResult(manualOutput);
    assert.equal(manualRes.success, true);
    assert.equal(manualRes.username, 'Ze_WhatsApp');

    // 8. Confirmação de Pagamento pelo Criador
    const confirmOutput = db.sql(asUser(creatorId, `select public.cj7_raffle_confirm_numbers('${raffle.id}'::uuid, array[14, 37])`));
    const confirmRes = jsonResult(confirmOutput);
    assert.equal(confirmRes.success, true);
    assert.equal(confirmRes.count_updated, 2);

    // 9. Não-criador NÃO pode confirmar pagamentos
    let unauthorizedConfirmBlocked = false;
    try {
      db.sql(asUser(buyer1Id, `select public.cj7_raffle_confirm_numbers('${raffle.id}'::uuid, array[50])`));
    } catch (err) {
      unauthorizedConfirmBlocked = true;
      assert.ok(err.message.includes('Apenas o criador'));
    }
    assert.ok(unauthorizedConfirmBlocked, 'Não-criador não pode confirmar pagamentos');

    // 10. Sorteio Criptográfico com Regra Estrita do Paulo
    // Se cair em livre -> outcome = 'unclaimed', rifa NÃO finalizada, histórico gravado
    // Se cair em participante -> outcome = 'claimed', rifa finalizada
    const drawOutput = db.sql(asUser(creatorId, `select public.cj7_raffle_draw_winner('${raffle.id}'::uuid, 'Sorteio da rodada 1 ao vivo no Discord')`));
    const drawRes = jsonResult(drawOutput);
    assert.ok(drawRes.round === 1);
    assert.ok(drawRes.winning_number >= 1 && drawRes.winning_number <= 70);
    assert.ok(drawRes.seed_proof);

    const raffleDbStatus = db.sql(`select status from public.cj7_raffles where id = '${raffle.id}'`);
    if (drawRes.outcome === 'unclaimed') {
      assert.equal(raffleDbStatus, 'active', 'Rifa que teve número livre sorteado deve continuar aberta/ativa');
    } else {
      assert.equal(raffleDbStatus, 'finished', 'Rifa que teve participante sorteado deve ter status finished');
      assert.ok(drawRes.winner_username);
    }

  } finally {
    db.cleanup();
  }
});
