import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {CJ7_TEAMS} from '../modules/pickem-core.mjs';
const require=createRequire(import.meta.url);
const {anthemFor,renderLink}=require('../modules/cj7-anthems.js');
const expected={iagolas:'UPNSCIh1tnU',jubalecsttv:'PjeDuAltsE0',imb4:'PQaISooHsUo',lbasqueira:'vQPJ9N3oN-8',daftzera:'5pkwEwN2ZI8'};
test('maps verified titles to stable team ids, not submitted link order',()=>{
 for(const team of CJ7_TEAMS) {
  const anthem=anthemFor(team.id,'COPA_JUNGE_7');
  if(team.id==='umone1') assert.equal(anthem,null);
  else assert.equal(anthem.videoId,expected[team.id]);
 }
 assert.equal(anthemFor('competition','COPA_JUNGE_7').videoId,'HbS6aAJgMjU');
 assert.equal(new Set(Object.values(expected)).size,5);
});
test('other editions and unknown teams have no link; playback requires user action',()=>{
 for(const season of [undefined,'','SEASON_2','COPA_JUNGE_1','COPA_JUNGE_6']) assert.equal(renderLink('competition',season),'');
 assert.equal(renderLink('umone1','COPA_JUNGE_7'),'');
 assert.equal(renderLink('toString','COPA_JUNGE_7'),'');
 const link=renderLink('jubalecsttv','COPA_JUNGE_7');
 assert.match(link,/Ouvir hino/);
 assert.match(link,/aria-label="Ouvir hino de NATUS VINTCHERE no YouTube \(abre em nova aba\)"/);
 assert.match(link,/rel="noopener noreferrer"/);
 assert.doesNotMatch(link,/iframe|audio|autoplay/);
});
