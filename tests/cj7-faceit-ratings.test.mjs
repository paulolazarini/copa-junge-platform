import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeOfficialRatings,applyOfficialRatings,officialRatingAggregate} from '../services/cj7-faceit-ratings.mjs';
import {statsRows,normalizeMatch,EDITION} from '../services/cj7-stats.mjs';
const j=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const data=j('../data/cj7-stats.json'),source=j('../data/cj7-faceit-ratings.json');

test('58 official map ratings and 89 series are linked to existing 30-roster and source evidence',()=>{
 const n=normalizeOfficialRatings(source,data);
 assert.equal(n.matches.length,17);assert.equal(n.matches.flatMap(m=>m.maps.flatMap(m=>m.players)).length,58);assert.equal(n.matches.flatMap(m=>m.seriesRatings).length,169);
 assert.doesNotMatch(JSON.stringify(n),/QGZERA|76561198256300365/);
 assert.deepEqual(normalizeOfficialRatings(n,data),n);assert.deepEqual(applyOfficialRatings(data,n),data);
 const ratedMatches=new Set(n.matches.map(m=>m.matchId));
 const values=data.matches.filter(m=>ratedMatches.has(m.matchId)).flatMap(m=>m.maps.flatMap(m=>m.players));assert.equal(values.filter(p=>p.statscjRating!==undefined&&p.rating!==p.statscjRating).length,337);
 assert.equal(values.filter(p=>p.rating===null).length,280);
});
test('source, URL, timestamp, participation, duplicates, series and map coverage fail closed',()=>{
 const mapped=r=>r.matches.find(m=>m.maps.length);
 for(const mutate of [r=>r.sourceKind='statscj',r=>r.metric='Rating Leo',r=>r.edition='SEASON_2',r=>r.referenceSha256='fake',r=>r.matches.push(r.matches[0]),r=>r.matches[0].source='https://evil.invalid',r=>r.matches[0].observedAt='<img src=x onerror=alert(1)>',r=>mapped(r).maps.pop(),r=>{mapped(r).maps[0].index=2},r=>mapped(r).maps[0].source+='&fake=1',r=>mapped(r).maps[0].players.pop(),r=>mapped(r).maps[0].players[0].playerId='76561198256300365',r=>r.matches[0].seriesRatings.pop(),r=>r.matches[0].seriesRatings.push(r.matches[0].seriesRatings[0]),r=>mapped(r).maps[0].players[0].rating=null,r=>r.matches[0].seriesRatings[0].rating=-1]){
  const copy=structuredClone(source);mutate(copy);assert.throws(()=>normalizeOfficialRatings(copy,data));
 }
});
test('complete MD2 uses exact all-map official value; single-map filter uses official map, not a reconstructed series',()=>{
 const by=name=>statsRows(data,{round:1}).find(p=>p.nickname===name);
 const roxu=by('Roxu__');assert.equal(roxu.rating,1.29);assert.equal(roxu.ratingBasis,'official-series');
 const leo=by('Leo1800');assert.equal(leo.rating,1.07);assert.notEqual(leo.rating,(.72*20+1.32*29)/49);assert.notEqual(leo.rating,(.72+1.32)/2);
 assert.equal(statsRows(data,{round:1,map:'de_cache',query:'Leo1800'})[0].rating,.72);
 assert.equal(statsRows(data,{round:1,map:'de_cache',query:'Leo1800'})[0].ratingBasis,'official-map');
 assert.equal(by('LEON1D4S').rating,1.49);
 assert.equal(statsRows(data,{round:1,query:'rogeriN-xddd'})[0].id,'76561198119199965');
 assert.equal(statsRows(data,{round:1,query:'rogeriN-xddd'})[0].rating,.98);
 assert.equal(by('jungee-').hasParticipation,false);
});
test('multiple complete series average once per match; a missing official series stays pending',()=>{
 const match=data.matches[0],p=statsRows(data).find(p=>p.records.some(r=>r.matchId===match.matchId)),records=p.records;
 assert.equal(officialRatingAggregate([{match:{...match,seriesRatings:[]},records}]).rating,null);
 assert.equal(officialRatingAggregate([{match:{...match,ratingSource:null},records}]).rating,null);
 const r1=statsRows(data,{round:1,query:'Pauletovski'})[0],r2=statsRows(data,{round:2,query:'Pauletovski'})[0],r3=statsRows(data,{round:3,query:'Pauletovski'})[0],r4=statsRows(data,{round:4,query:'Pauletovski'})[0],r5=statsRows(data,{round:5,query:'Pauletovski'})[0],all=statsRows(data,{query:'Pauletovski'})[0];
 assert.equal(all.ratingBasis,'official-match-average');assert.equal(all.rating,(r1.rating+r2.rating+r3.rating+r4.rating+r5.rating)/5);
 assert.equal(all.matches,5);assert.equal(all.maps,10);
 const pending=structuredClone(source);const pendingMatch=pending.matches.find(m=>m.matchId==='1-53532e21-cdad-42ab-9d65-acabe3c08549');pendingMatch.seriesRatings[0].rating=null;pendingMatch.seriesRatings[0].status='awaiting-official-series';
 const applied=applyOfficialRatings(data,pending),id=pendingMatch.seriesRatings[0].playerId;assert.equal(statsRows(applied).find(p=>p.id===id).rating,null);
 assert.ok(applied.matches.find(m=>m.matchId===pendingMatch.matchId).maps.every(m=>m.players.find(p=>p.playerId===id).rating!==null));
});
test('a reviewed series without map ratings preserves the existing map metrics',()=>{
 const match=source.matches.find(m=>m.maps.length===0),before=data.matches.find(m=>m.matchId===match.matchId);
 assert.equal(match.seriesRatings.length,10);
 assert.deepEqual(applyOfficialRatings(data,source).matches.find(m=>m.matchId===match.matchId).maps,before.maps);
 const partial=structuredClone(source);partial.matches.find(m=>m.matchId===match.matchId).maps=[{index:before.maps[0].index,map:before.maps[0].name,source:match.source+'?matchRound='+before.maps[0].index,players:[]}];
 assert.throws(()=>normalizeOfficialRatings(partial,data),/Incomplete map coverage/);
});
test('unverified StatsCJ raw.rating is retained as legacy reference and cannot populate official rating',()=>{
 const match=data.matches.find(m=>m.maps.every(m=>m.players.length===10));
 const raw={success:true,data:{matchId:match.matchId,finishedAt:match.finishedAt,maps:match.maps.map(map=>({map:map.name,scoreA:map.score[0],scoreB:map.score[1],...Object.fromEntries(match.teams.map((team,i)=>['team'+(i?'B':'A'),map.players.filter(p=>data.roster.find(r=>r.id===p.playerId).team===team).map(p=>({...p,playerId:data.roster.find(r=>r.id===p.playerId).faceitIds[0],rating:7.77}))]))}))}};
 const n=normalizeMatch(raw,{edition:EDITION,matchId:match.matchId,round:match.round,teams:match.teams},data.roster);
 assert.ok(n.maps.every(m=>m.players.every(p=>p.rating===null&&p.statscjRating===7.77)));
 assert.equal(n.source.startsWith('https://www.statscj.com/'),true);
});

test('observed zero for a player who acted is not absence; unknown series is not absence either',()=>{
 const copy=structuredClone(source),p=copy.matches.find(m=>m.matchId==='1-53532e21-cdad-42ab-9d65-acabe3c08549').seriesRatings[0];p.rating=0;
 const zero=statsRows(applyOfficialRatings(data,copy),{round:1}).find(r=>r.id===p.playerId);
 assert.equal(zero.hasParticipation,true);assert.equal(zero.rating,0);assert.equal(zero.ratingBasis,'official-series');assert.equal(zero.records.length,2);
 p.rating=null;p.status='awaiting-official-series';
 const pending=statsRows(applyOfficialRatings(data,copy),{round:1}).find(r=>r.id===p.playerId);
 assert.equal(pending.hasParticipation,true);assert.equal(pending.rating,null);assert.equal(pending.records.length,2);
 const absent=statsRows(data,{round:1}).find(r=>r.id==='76561198002148532');assert.equal(absent.hasParticipation,false);assert.equal(absent.rating,null);assert.equal(absent.records.length,0);
});
