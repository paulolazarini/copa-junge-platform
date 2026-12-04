import test from 'node:test';import assert from 'node:assert/strict';
import {deliveryEnabled,renderApostucaEmailPreview} from '../../docs/apostuca/email-disabled/template.mjs';
test('local email preview stays disabled, generic and accepts only known event kinds',()=>{
 assert.equal(deliveryEnabled,false);
 for(const kind of ['offer','counter','accept','cancel']){const preview=renderApostucaEmailPreview(kind);assert.match(preview.html,/<html lang="pt-BR">/);assert.match(preview.text,/Envio desativado/);assert.doesNotMatch(JSON.stringify(preview),/recipient|email@|term_id|user_id|proposal_id/);}
 for(const value of ['<script>',null,'__proto__'])assert.throws(()=>renderApostucaEmailPreview(value));
});
