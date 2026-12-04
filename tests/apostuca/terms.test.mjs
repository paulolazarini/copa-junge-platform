import test from 'node:test';
import assert from 'node:assert/strict';
import {pastryTerms,escapeHtml,safeAvatar} from '../../modules/apostuca-terms.mjs';
test('creator receives base on victory; delivers base × odds on defeat, without deposit',()=>{
 assert.deepEqual(pastryTerms('2','1,5'),{base:'2',odds:'1.5',creator_due:'3'});
 assert.equal(pastryTerms('10','1.1').creator_due,'11');
 assert.equal(pastryTerms('1000000','0.000001').creator_due,'1');
});
test('no rounding, fractional final amounts and unbounded/invalid input rejected',()=>{
 for(const [base,odds] of [['1','1.5'],['2.5','2'],['0','1'],['2','0'],['2','NaN'],['2','Infinity'],['2','1e2'],['1000001','1'],['2','1000000'],['2','0.0000001']])assert.throws(()=>pastryTerms(base,odds));
});
test('public identity rendering escapes HTML and rejects executable/non Steam avatar URLs',()=>{
 assert.equal(escapeHtml('<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;');
 for(const url of ['javascript:alert(1)','http://a.steamstatic.com/a','https://evilsteamstatic.com/a','https://a.steamstatic.com@evil.com/a'])assert.equal(safeAvatar(url),'');
 assert.equal(safeAvatar('https://avatars.steamstatic.com/example.jpg'),'https://avatars.steamstatic.com/example.jpg');
});

test('open odds have no initial quantity and both multiplier directions show exact obligations',async()=>{
 const {openOddsTerms}=await import('../../modules/apostuca-terms.mjs');
 const open=openOddsTerms('3','taker');assert.equal(open.base,null);assert.equal(open.creator_due,null);assert.equal(open.taker_due,null);
 assert.deepEqual([openOddsTerms('3','taker','10').taker_due,openOddsTerms('3','taker','10').creator_due],['10','30']);
 assert.deepEqual([openOddsTerms('3','creator','10').taker_due,openOddsTerms('3','creator','10').creator_due],['30','10']);
 assert.equal(openOddsTerms('1000000','creator').odds,'1000000');
 assert.equal(openOddsTerms('0,000001','creator','1000000').taker_due,'1');
 for(const args of [['0','taker'],['3','other'],['Infinity','creator'],['1.5','taker','1'],['3','creator','1000000'],['3','creator','0']])assert.throws(()=>openOddsTerms(...args));
});
