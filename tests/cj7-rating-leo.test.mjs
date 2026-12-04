import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateLeo,emptyLeo,normalizeLeo,mergeLeo,leoPlayerDetails,withLeoRows} from '../services/cj7-rating-leo.mjs';
import {statsRows} from '../services/cj7-stats.mjs';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const faceit=read('../data/cj7-stats.json'),demos=read('../data/cj7-demo-stats.json');
function fixture(){return {...emptyLeo(),updatedAt:'2026-10-20T00:00:00Z',maps:demos.maps.filter(m=>m.round===1).map(m=>({...m,players:m.players.map((p,i)=>({steamId64:p.steamId64,rounds:20,kills:i+10,deaths:i+8,assists:i,damage:1000+i,kastRounds:12+i%5}))}))};}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('exact workbook formula, percent conversion, impact and no intermediate rounding',()=>{
 const r=calculateLeo({rounds:20,kills:16,deaths:12,assists:6,damage:1600,kastRounds:15});
 near(r.impact,2.13*.8+.42*.3-.41);
 near(r.leoRating,.405022*.8-.6*.6+.524246*.75+.3*r.impact+.00490341*80+.11);
 near(r.kast,75);near(r.adr,80);
 near(calculateLeo({rounds:20,kills:20,assists:5,deaths:15,kastRounds:15,damage:1600}).leoRating,1.3979793);
});
test('zero rounds, unknowns, negative or nonfinite input remain null; valid observed zero is calculated',()=>{
 const base={rounds:20,kills:0,deaths:0,assists:0,damage:0,kastRounds:0};
 near(calculateLeo(base).leoRating,-.013);
 for(const key of Object.keys(base))for(const value of [null,undefined,-1,Infinity,NaN])assert.equal(calculateLeo({...base,[key]:value}).leoRating,null);
 assert.equal(calculateLeo({...base,rounds:0}).kast,null);
 assert.equal(calculateLeo({...base,kastRounds:21}).leoRating,null);
});
test('normalization whitelists exact30 identities, provenance, season and schema; idempotent upsert',()=>{
 const raw=fixture(),n=normalizeLeo(raw,faceit,demos);assert.equal(n.maps.flatMap(m=>m.players).length,58);
 assert.deepEqual(normalizeLeo(n,faceit,demos),n);assert.deepEqual(mergeLeo(n,n,faceit,demos),n);
 for(const change of [r=>r.updatedAt='<img src=x onerror=alert(1)>',r=>r.updatedAt='invalid',r=>r.edition='SEASON_2',r=>r.window='cleanup',r=>r.kastDefinitionId='hlTV',r=>r.definitionId='other',r=>r.maps.push(r.maps[0]),r=>r.maps[0].mapIndex=99,r=>r.maps[0].provenance={demoSha256:'bad'},r=>r.maps[0].players.push(r.maps[0].players[0]),r=>r.maps[0].players[0].steamId64='76561198256300365',r=>r.maps[0].players[0].steamId64=76561198002148532,r=>r.maps[0].players.shift(),r=>r.maps[0].players[0].rounds=0,r=>r.maps[0].players[0].damage=1.5]){
  const copy=structuredClone(raw);change(copy);assert.throws(()=>normalizeLeo(copy,faceit,demos));
 }
});
test('round audit validates tri-state OR, conserves positive counts and retains simultaneous T uncertainty',()=>{
 const raw=fixture(),p=raw.maps[0].players[0];
 p.roundsAudit=Array.from({length:p.rounds},(_,i)=>({roundNumber:i+1,K:i<p.kastRounds,A:false,S:false,T:i===0?null:false,kastRound:i<p.kastRounds}));
 const n=normalizeLeo(raw,faceit,demos),out=n.maps.find(m=>m.matchId===raw.maps[0].matchId&&m.mapIndex===raw.maps[0].mapIndex).players.find(v=>v.steamId64===p.steamId64);
 assert.equal(out.roundsAudit[0].T,null);assert.equal(out.roundsAudit[0].kastRound,true);
 for(const mutate of [r=>r.roundsAudit[0].kastRound=false,r=>r.roundsAudit.push(r.roundsAudit[0]),r=>r.roundsAudit[0].K='true',r=>r.kastRounds++,r=>r.roundsAudit[0].roundNumber=0]){
  const copy=structuredClone(raw);mutate(copy.maps[0].players[0]);assert.throws(()=>normalizeLeo(copy,faceit,demos));
 }
});
test('individual denominators and sum aggregation respect unequal maps, filtered records, aliases and no-play',()=>{
 const raw=fixture(),rows=statsRows(faceit,{round:1}),p=rows.find(p=>p.records.length===2);
 const observations=raw.maps.flatMap(m=>m.players.filter(v=>v.steamId64===p.id));observations[0].rounds=10;observations[0].kastRounds=5;observations[1].rounds=20;observations[1].kastRounds=18;
 const normalized=normalizeLeo(raw,faceit,demos),r=leoPlayerDetails(normalized,p);
 assert.equal(r.rounds,30);near(r.kast,100*23/30);
 near(r.leoRating,calculateLeo(Object.fromEntries(['rounds','kills','deaths','assists','damage','kastRounds'].map(k=>[k,observations.reduce((n,v)=>n+v[k],0)]))).leoRating);
 assert.notEqual(r.leoRating,(r.observations[0].leoRating+r.observations[1].leoRating)/2);
 assert.equal(leoPlayerDetails(normalized,{...p,records:[p.records[0]]}).expectedMaps,1);
 const noPlay=rows.find(p=>!p.hasParticipation);assert.equal(noPlay.id,'76561198002148532');assert.equal(leoPlayerDetails(normalized,noPlay).leoRating,null);
 const alias=statsRows(faceit,{query:'rogeriN'});assert.equal(alias.length,1);assert.equal(alias[0].id,'76561198119199965');
});
test('partial coverage and null measurements never produce an available aggregate',()=>{
 const raw=fixture(),p=statsRows(faceit,{round:1}).find(p=>p.records.length===2);raw.maps=raw.maps.filter(m=>!m.players.some(v=>v.steamId64===p.id)||m.mapIndex===1);
 assert.equal(leoPlayerDetails(normalizeLeo(raw,faceit,demos),p).leoRating,null);
 const full=fixture();full.maps.find(m=>m.players.some(v=>v.steamId64===p.id)).players.find(v=>v.steamId64===p.id).kastRounds=null;
 assert.equal(leoPlayerDetails(normalizeLeo(full,faceit,demos),p).kast,null);
});
test('sorting keeps null last in both directions and all FACEIT values and source bytes intact',()=>{
 const rows=statsRows(faceit,{round:1}),before=JSON.stringify(rows),n=normalizeLeo(fixture(),faceit,demos);
 for(const direction of ['asc','desc']){
  const sorted=withLeoRows(rows,n,{sort:'leoRating',direction});assert.equal(sorted.length,30);assert.equal(sorted.at(-1).id,'76561198002148532');
  const known=sorted.filter(p=>p.leoRating!==null);assert.ok(known.every((p,i)=>!i||(direction==='asc'?p.leoRating>=known[i-1].leoRating:p.leoRating<=known[i-1].leoRating)));
  for(const p of sorted){const original=rows.find(v=>v.id===p.id);for(const key of ['kills','deaths','assists','adr','rating','records'])assert.deepEqual(p[key],original[key]);}
 }
 assert.equal(JSON.stringify(rows),before);
});

test('Leo ordering uses full numeric precision, alphabetical ties, stable ID and nulls last',()=>{
 const records=[{matchId:'sort-fixture',mapIndex:1,map:'de_nuke'}];
 const counts={rounds:20,kills:20,deaths:10,assists:5,damage:1000,kastRounds:15};
 const rows=[{id:'b',nickname:'Zulu',records},{id:'c',nickname:'Alpha',records},{id:'a',nickname:'Alpha',records},{id:'d',nickname:'Aardvark',records},{id:'n',nickname:'Absent',records:[]}];
 const fixture={maps:[{...records[0],players:rows.filter(p=>p.id!=='n').map(p=>({steamId64:p.id,...counts,damage:p.id==='b'?1001:1000}))}]};
 const desc=withLeoRows(rows,fixture,{sort:'leoRating',direction:'desc'});
 assert.deepEqual(desc.map(p=>p.id),['b','d','a','c','n']);
 assert.equal(desc[0].leoRating.toFixed(2),desc[1].leoRating.toFixed(2));
 assert.ok(desc[0].leoRating>desc[1].leoRating);
 assert.deepEqual(withLeoRows([...rows].reverse(),fixture,{sort:'leoRating',direction:'asc'}).map(p=>p.id),['d','a','c','b','n']);
 const manual=statsRows(faceit,{sort:'kills',direction:'asc'});
 assert.deepEqual(withLeoRows(manual,emptyLeo(),{sort:'kills',direction:'asc'}).map(p=>p.id),manual.map(p=>p.id));
});
