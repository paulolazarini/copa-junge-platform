import test from 'node:test';
import assert from 'node:assert/strict';
import {statsViewFromUrl,statsViewUrl} from '../modules/cj7-stats-view.mjs';

test('edition URL without an explicit view always defaults to Times',()=>{
 assert.equal(statsViewFromUrl('/stats?season=COPA_JUNGE_7'),'team');
 for(const value of ['teams','team','unknown',''])assert.equal(statsViewFromUrl(`/stats?season=COPA_JUNGE_7&view=${value}`),'team');
});

test('explicit Table links survive serialization and reload',()=>{
 const href=statsViewUrl('https://www.copajunge.games/stats?season=COPA_JUNGE_7','table');
 assert.equal(href,'/stats?season=COPA_JUNGE_7&view=table');
 assert.equal(statsViewFromUrl(href),'table');
 assert.equal(statsViewFromUrl(statsViewUrl(href,'team')),'team');
});

test('view links preserve the edition, other query parameters and anchor without mutating the input',()=>{
 const input=new URL('https://www.copajunge.games/stats?season=COPA_JUNGE_7&other=a%26b#stats-main');
 const original=input.href;
 const target=new URL(statsViewUrl(input,'table'),input);
 assert.equal(target.searchParams.get('season'),'COPA_JUNGE_7');
 assert.equal(target.searchParams.get('other'),'a&b');
 assert.equal(target.hash,'#stats-main');
 assert.equal(input.href,original);
});

test('back/forward URL states resolve deterministically without any stored preference',()=>{
 const initial='/stats?season=COPA_JUNGE_7';
 const table=statsViewUrl(initial,'table');
 const teams=statsViewUrl(table,'team');
 assert.deepEqual([initial,table,teams,table,initial,table,teams].map(statsViewFromUrl),['team','table','team','table','team','table','team']);
});
