import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldShowCJ7Sponsors, syncCJ7Sponsors} from '../modules/cj7-sponsors.mjs';

test('edition sponsors fail closed and never appear in CJ1–6 or the league', () => {
  for (const season of [undefined, null, {}, {key:'COPA_JUNGE_7'}, {key:'COPA_JUNGE_7', type:'league'}, ...Array.from({length:6}, (_,i)=>({key:`COPA_JUNGE_${i+1}`,type:'tournament'})), {key:'SEASON_2',type:'league'}]) {
    assert.equal(shouldShowCJ7Sponsors(season), false);
  }
  assert.equal(shouldShowCJ7Sponsors({key:'COPA_JUNGE_7',type:'tournament'}), true);
});

test('switching edition hides existing footer; returning reuses it without duplication', () => {
  const elements = new Map();
  const appended = [];
  const doc = {
    getElementById: id => elements.get(id),
    createElement: tag => ({tag, setAttribute(){}}),
    head: {append: node => appended.push(node)},
    body: {append: node => {appended.push(node);elements.set(node.id,node);}}
  };
  syncCJ7Sponsors(null,doc);
  assert.equal(appended.length,0);
  syncCJ7Sponsors({key:'COPA_JUNGE_7',type:'tournament'},doc);
  const footer = elements.get('cj7-sponsors');
  assert.equal(footer.hidden,false);
  assert.equal((footer.innerHTML.match(/<img /g)||[]).length,2);
  assert.doesNotMatch(footer.innerHTML,/<a\b/);
  syncCJ7Sponsors({key:'SEASON_2',type:'league'},doc);
  assert.equal(footer.hidden,true);
  syncCJ7Sponsors({key:'COPA_JUNGE_6',type:'tournament'},doc);
  assert.equal(footer.hidden,true);
  syncCJ7Sponsors({key:'COPA_JUNGE_7',type:'tournament'},doc);
  assert.equal(footer.hidden,false);
  assert.equal(appended.length,2);
});
