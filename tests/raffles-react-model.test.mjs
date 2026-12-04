// Rifas React: células, payloads e RPCs iguais ao legado (modules/raffles.js + services/cj7-raffles.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as m from '../src/lib/raffles/model.mjs';

test('estado das células', () => {
  const r = {status: 'finished', winning_number: 7};
  assert.equal(m.cellState({number: 7, status: 'confirmed'}, r, new Set(), 'u'), 'winner');
  assert.equal(m.cellState({number: 3, status: 'reserved', user_id: 'u'}, {status: 'active'}, new Set(), 'u'), 'my-reserved');
  assert.equal(m.cellState({number: 3, status: 'free'}, {status: 'active'}, new Set([3]), 'u'), 'selected');
  assert.deepEqual(m.visibleNumbers([{number: 1, status: 'free'}, {number: 2, status: 'confirmed'}], true, new Set()).map(n => n.number), [1]);
  assert.deepEqual(m.parseManualNumbers('1, 2,x, 30'), [1, 2, 30]);
});

test('payloads iguais ao legado', () => {
  const p = m.createPayload({title: ' T ', prize: 'P', cause: ' ', description: 'D', pix_key: 'k', pix_beneficiary_name: 'n', contact_info: 'c', draw_location: '', price: '10.5', total: '70', draw_date: ''});
  assert.deepEqual(p, {title: 'T', prize: 'P', cause: null, description: 'D', pix_key: 'k', pix_beneficiary_name: 'n', contact_info: 'c', draw_location: 'Ao vivo no Discord', price_per_number: 10.5, total_numbers: 70, draw_date: null, image_url: null});
  const legacy = readFileSync(new URL('../modules/raffles.js', import.meta.url), 'utf8');
  for (const k of ['title', 'prize', 'cause', 'description', 'pix_key', 'pix_beneficiary_name', 'contact_info', 'draw_location', 'price_per_number', 'total_numbers', 'draw_date', 'image_url']) assert.match(legacy, new RegExp(`\\b${k}\\b`));
  assert.equal(m.editPayload({title: 'a'}).reason, 'Atualização pelo organizador');
  const svc = readFileSync(new URL('../services/cj7-raffles.mjs', import.meta.url), 'utf8');
  for (const rpc of ['cj7_raffle_list', 'cj7_raffle_get', 'cj7_raffle_create', 'cj7_raffle_reserve_numbers', 'cj7_raffle_manual_assign', 'cj7_raffle_confirm_numbers', 'cj7_raffle_release_numbers', 'cj7_raffle_update_details', 'cj7_raffle_draw_winner']) assert.match(svc, new RegExp(rpc));
});
