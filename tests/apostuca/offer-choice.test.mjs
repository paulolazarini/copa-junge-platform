import test from 'node:test';
import assert from 'node:assert/strict';
import {initialOfferTerms} from '../../modules/apostuca-terms.mjs';

test('quantity-only proposal preserves the original odd and direction, ignoring injected overrides',()=>{
 for(const side of ['creator','taker']){
  const original=Object.freeze({odds:'1.5',multiplier_side:side});
  const terms=initialOfferTerms(original,{base:'2',odds:'99',multiplier_side:side==='creator'?'taker':'creator'},'proposal');
  assert.equal(terms.odds,'1.5');assert.equal(terms.multiplier_side,side);
  assert.deepEqual([terms.taker_due,terms.creator_due],side==='creator'?['3','2']:['2','3']);
  assert.throws(()=>initialOfferTerms(original,{base:'1'},'proposal'));
 }
});
test('counterproposal edits exact terms independently without changing the original',()=>{
 const original=Object.freeze({odds:'1.5',multiplier_side:'taker'});
 const terms=initialOfferTerms(original,{base:'2',odds:'4',multiplier_side:'creator'},'counter');
 assert.deepEqual([terms.taker_due,terms.creator_due],['8','2']);
 assert.deepEqual(original,{odds:'1.5',multiplier_side:'taker'});
 for(const fields of [{base:'1',odds:'1.5',multiplier_side:'taker'},{base:'2',odds:'',multiplier_side:'taker'},{base:'2',odds:'3',multiplier_side:'other'}])assert.throws(()=>initialOfferTerms(original,fields,'counter'));
 assert.throws(()=>initialOfferTerms(original,{base:'2'},'other'));
});
