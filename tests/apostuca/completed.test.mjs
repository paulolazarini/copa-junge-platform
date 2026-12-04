import test from 'node:test';
import assert from 'node:assert/strict';
import {areaFromURL,inResultArea,winnerSide,finalLabel} from '../../modules/apostuca-completed.mjs';
const proposal={state:'accepted',creator:{username:'Mesmo_nome'},taker:{username:'Mesmo_nome'}};
test('final status is required; accepted, pending and disputed stay ongoing',()=>{
 for(const result of [null,{status:'pending',outcome:'creator'},{status:'disputed',outcome:'taker'}]){
  assert.equal(inResultArea(proposal,result,'accepted'),true);
  assert.equal(inResultArea(proposal,result,'completed'),false);
  assert.equal(winnerSide(proposal,result),null);
 }
});
test('homologated outcomes select stable participant sides even with equal names',()=>{
 for(const outcome of ['creator','taker','draw','inconclusive','cancelled']){
  const result={status:'final',outcome};
  assert.equal(inResultArea(proposal,result,'accepted'),false);
  assert.equal(inResultArea(proposal,result,'completed'),outcome!=='cancelled');
  assert.equal(inResultArea(proposal,result,'cancelled'),outcome==='cancelled');
  assert.equal(winnerSide(proposal,result),['creator','taker'].includes(outcome)?outcome:null);
 }
 assert.equal(winnerSide({...proposal,taker:null},{status:'final',outcome:'taker'}),null);
 assert.equal(winnerSide({...proposal,state:'cancelled'},{status:'final',outcome:'creator'}),null);
 assert.match(finalLabel({outcome:'draw'}),/sem vencedor/);
 assert.match(finalLabel({outcome:'cancelled'}),/sem vencedor/);
});
test('cancellation stays separate and expiration never implies finalization',()=>{
 assert.equal(inResultArea({...proposal,state:'cancelled'},null,'cancelled'),true);
 assert.equal(inResultArea({...proposal,state:'expired'},null,'completed'),false);
});
test('deep links validate area without discarding season or proposal context',()=>{
 for(const season of ['COPA_JUNGE_7','COPA_JUNGE_6']){
  const url=new URL(`https://example.invalid/apostuca?season=${season}&area=completed`);
  assert.equal(areaFromURL(url), 'completed');assert.equal(url.searchParams.get('season'),season);
 }
 assert.equal(areaFromURL('https://example.invalid/apostuca?area=invalid'),'open');
});
