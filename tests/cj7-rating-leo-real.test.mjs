import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {normalizeLeo,mergeLeo,withLeoRows} from '../services/cj7-rating-leo.mjs';
import {buildLeoSnapshot} from '../services/cj7-rating-leo-import.mjs';
import {statsRows} from '../services/cj7-stats.mjs';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const raw=read('../data/cj7-rating-leo.json'),faceit=read('../data/cj7-stats.json'),demos=read('../data/cj7-demo-stats.json');

test('real10 maps,98 official observations and2169 individual rounds retain audited live numerators',()=>{
 const normalized=normalizeLeo(raw,faceit,demos),players=normalized.maps.flatMap(m=>m.players);
 assert.equal(normalized.maps.length,10);assert.equal(players.length,98);
 assert.deepEqual(Object.fromEntries(['rounds','kills','assists','deaths','damage'].map(k=>[k,players.reduce((n,p)=>n+p[k],0)])),{rounds:2169,kills:1519,assists:534,deaths:1515,damage:168780});
 assert.equal(players.flatMap(p=>p.roundsAudit).length,2169);
 assert.equal(players.flatMap(p=>p.roundsAudit).filter(r=>r.T===null).length,1);
 assert.equal(players.flatMap(p=>p.roundsAudit).filter(r=>r.kastRound===null).length,0);
 assert.deepEqual(mergeLeo(normalized,normalized,faceit,demos),normalized);
 assert.doesNotMatch(JSON.stringify(raw),/QGZERA|76561198256300365|startTick|logicalEndTick|onerror/);
 const rows=withLeoRows(statsRows(faceit),normalized,{sort:'leoRating'});assert.equal(rows.length,30);assert.equal(rows.filter(p=>p.leoRating!==null).length,5);
 assert.equal(rows.find(p=>p.id==='76561198002148532').leoRating,null);
 assert.equal(createHash('sha256').update(readFileSync(new URL('../data/cj7-rating-leo.json',import.meta.url))).digest('hex'),'a5618e7d15adf9204b926286f05f3abc681b7801d2564bb70e316c7b896ce010');
 assert.equal(createHash('sha256').update(readFileSync(new URL('../data/cj7-stats.json',import.meta.url))).digest('hex'),'857d2dc9b76d7e0489161431f60374d0447fea578524c1afdc390ccd03cae2df'); // Preserve the reviewed FACEIT primary snapshot.
});

function sourceFixture(){
 const sourceHashes={kast:'a'.repeat(64),logical:'b'.repeat(64),kastRounds:'c'.repeat(64),inputRounds:'d'.repeat(64)};
 const kastRounds=raw.maps.flatMap(m=>m.players.flatMap(p=>p.roundsAudit.map(r=>({...r,matchId:m.matchId,mapIndex:m.mapIndex,map:m.map,steamId64:p.steamId64,official:true,eligible:true,startTick:1,logicalEndTick:2}))));
 const kast={edition:raw.edition,definitionId:raw.kastDefinitionId,tradeWindowSeconds:5,maps:raw.maps.map(m=>({...m,players:m.players.map(p=>({steamId64:p.steamId64,eligibleRounds:p.rounds,kastRounds:p.kastRounds,knownKastRounds:p.kastRounds,unresolvedRounds:0}))}))};
 const logical={edition:raw.edition,definitionId:'cj7-logical-live-kad-effective-enemy-hp-v1',window:'logical-live-round-inclusive-end',createdAt:raw.updatedAt,provenance:{KASTDefinitionId:raw.kastDefinitionId,KASTSourceSha256:sourceHashes.kast},maps:raw.maps.map(m=>({...m,provenance:{...m.provenance,KASTWindowMatched:true},players:m.players.map(p=>({...p,roundsPlayed:p.rounds}))}))};
 const inputRounds=kastRounds.map(r=>{
  const p=raw.maps.find(m=>m.matchId===r.matchId&&m.mapIndex===r.mapIndex).players.find(p=>p.steamId64===r.steamId64);
  return {...r,kastRoundReference:r.kastRound,live:Object.fromEntries(['kills','assists','deaths','damage'].map(k=>[k,r.roundNumber===1?p[k]:0]))};
 });
 return {kast,logical,kastRounds,inputRounds,sourceHashes};
}
test('JSON adapter joins per-round evidence, rejects mismatched windows/identity/counts, and whitelists output',()=>{
 const inputs=sourceFixture(),n=buildLeoSnapshot(inputs,faceit,demos);assert.deepEqual(n.maps,normalizeLeo(raw,faceit,demos).maps);
 for(const mutate of [r=>r.kastRounds.push(r.kastRounds[0]),r=>r.inputRounds.pop(),r=>r.inputRounds[0].live.damage=null,r=>r.logical.window='cleanup',r=>r.logical.provenance.KASTSourceSha256='bad',r=>r.kastRounds[0].steamId64='76561198256300365',r=>r.kastRounds[0].logicalEndTick=99,r=>r.logical.maps[0].players[0].kills++,r=>r.logical.maps[0].players[0].roundsPlayed++,r=>r.logical.maps[0].provenance.KASTWindowMatched=false]){
  const copy=structuredClone(inputs);mutate(copy);assert.throws(()=>buildLeoSnapshot(copy,faceit,demos));
 }
});
