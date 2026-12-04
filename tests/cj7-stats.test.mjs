import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {statsRows,displayMetric,normalizeMatch,upsertMatch,EDITION,METRICS} from '../services/cj7-stats.mjs';
const data=JSON.parse(readFileSync(new URL('../data/cj7-stats.json',import.meta.url)));
const manifest=JSON.parse(readFileSync(new URL('../data/cj7-stats-sources.json',import.meta.url)));
const row=(name,filters)=>statsRows(data,filters).find(p=>p.nickname===name);
function response(){const match=data.matches.find(m=>m.matchId==='1-53532e21-cdad-42ab-9d65-acabe3c08549');return {success:true,data:{matchId:match.matchId,finishedAt:match.finishedAt,maps:match.maps.map(m=>({map:m.name,scoreA:m.score[0],scoreB:m.score[1],...Object.fromEntries(match.teams.map((team,i)=>['team'+(i?'B':'A'),[...m.players.filter(p=>data.roster.find(r=>r.id===p.playerId).team===team).map(p=>({...p,mvps:p.mvpRounds,playerId:data.roster.find(r=>r.id===p.playerId).faceitIds[0],nickname:'untrusted nickname'})),...Array.from({length:i===0&&m.excludedCount?m.excludedCount:0},(_,j)=>({playerId:`sub-${j}`,nickname:'jungee-',kills:900}))]]))}))}};}
test('public snapshot contains only 30 verified CJ7 identities and 198 real player-maps',()=>{
 assert.equal(data.roster.length,30);assert.equal(new Set(data.roster.map(p=>p.id)).size,30);
 assert.equal(data.matches.length,17);assert.equal(data.matches.flatMap(m=>m.maps).length,34);
 const records=data.matches.flatMap(m=>m.maps.flatMap(m=>m.players));assert.equal(records.length,338);
 assert.equal(new Set(records.map(p=>p.playerId)).size,30);
 const r2=data.matches.find(m=>m.matchId==='1-8f78f554-9ccb-4355-8047-de13dfea8364');
 assert.equal(r2.round,2);assert.deepEqual(r2.teams,['REFLUXO','NATUS VINTCHERE']);
 assert.deepEqual(r2.maps.map(m=>[m.name,m.score,m.players.length]),[['de_cache',[13,10],10],['de_anubis',[13,6],10]]);
 assert.deepEqual(r2.maps.map(m=>m.players.reduce((n,p)=>n+p.mvpRounds,0)),[23,19]);
 const substitute=data.roster.find(p=>p.id==='76561197975307019');assert.equal(substitute.team,'GNUS GLADIATORS');
 assert.ok(r2.maps.every(m=>m.players.some(p=>p.playerId===substitute.id)));
 const r2m2=data.matches.find(m=>m.matchId==='1-63325c77-038d-4523-9bed-fa8913b6ba0a');
 assert.equal(r2m2.round,2);assert.deepEqual(r2m2.teams,['LUMINOIA','GNUS GLADIATORS']);
 assert.deepEqual(r2m2.maps.map(m=>[m.name,m.score,m.players.length]),[['de_anubis',[13,10],10],['de_ancient',[7,13],10]]);
 assert.ok(!JSON.stringify(data).includes('QGZERA'));assert.ok(!JSON.stringify(data).includes('eb5bf629-d7f0-44ff-8570-5b9d3fea3f53'));
 for(const p of data.roster)assert.ok(existsSync(new URL('..'+p.photo,import.meta.url)));
});
test('no participation remains null internally but displays zero for every metric',()=>{
 const absent=statsRows({...data,matches:[]});const p=absent.find(x=>x.id==='76561198002148532');assert.equal(p.matches,0);assert.equal(p.maps,0);assert.equal(p.kills,null);assert.equal(p.hasParticipation,false);assert.deepEqual(p.records,[]);
 for(const key of METRICS)assert.equal(displayMetric(p,key),0);
 const changed=structuredClone(data);changed.matches[0].maps[0].players[0].adr=null;
 const affected=changed.matches[0].maps[0].players[0].playerId;
 const measured=structuredClone(data);measured.matches.forEach(m=>m.maps.forEach(map=>map.players.filter(p=>p.playerId===affected).forEach(p=>p.kills=0)));const zero=statsRows(measured).find(p=>p.id===affected);assert.equal(zero.hasParticipation,true);assert.equal(zero.kills,0);assert.equal(displayMetric(zero,'kills'),0);
 const missing=statsRows(changed).find(p=>p.id===affected);assert.equal(missing.adr,null);assert.equal(displayMetric(missing,'adr'),null);
});
test('totals and denominator-aware weighting use actual maps',()=>{
 const p=row('LEON1D4S');assert.equal(p.matches,6);assert.equal(p.maps,12);assert.equal(p.kills,228);assert.equal(p.deaths,168);assert.equal(p.assists,49);
 assert.equal(p.kd,228/168);assert.equal(p.rating,(1.49+1.17+1.55+1.43+1.19+0.9)/6);assert.equal(p.ratingBasis,'official-match-average');
 const weighted=(key,weight)=>p.records.reduce((n,r)=>n+r[key]*r[weight],0)/p.records.reduce((n,r)=>n+r[weight],0);
 assert.ok(Math.abs(p.adr-weighted('adr','rounds'))<1e-12);
 assert.ok(Math.abs(p.hsPercent-weighted('hsPercent','kills'))<1e-12);
});
test('aliases resolve to official Steam identities and filters preserve roster visibility',()=>{
 const p=statsRows(data,{query:'rogeriN-xddd',round:1});assert.equal(p.length,1);assert.equal(p[0].id,'76561198119199965');assert.equal(p[0].maps,2);
 assert.equal(statsRows(data,{team:'SEMXOCAH'}).length,5);assert.equal(statsRows(data,{played:true}).length,30);
 assert.equal(statsRows(data,{map:'de_nuke',played:true}).length,20);assert.equal(statsRows(data,{round:2,played:true}).length,29);
 assert.equal(statsRows(data,{query:'does-not-exist'}).length,0);
 const sorted=statsRows(data,{round:1,sort:'kills',direction:'desc'});assert.equal(sorted[0].nickname,'LEON1D4S');
 const asc=statsRows(data,{sort:'kills',direction:'asc'});assert.ok(asc.every(p=>p.kills!==null));assert.ok(asc[0].kills<=asc[1].kills);
});
test('room replacement is idempotent and cross-season data is rejected',()=>{
 assert.deepEqual(upsertMatch(data,data.matches[0]),data);
 assert.throws(()=>upsertMatch({...data,edition:'SEASON_2'},data.matches[0]));
 const raw=response(),spec={...manifest.matches.find(m=>m.matchId===raw.data.matchId),edition:EDITION};
 const match=normalizeMatch(raw,spec,data.roster);assert.equal(match.maps[0].players.length,9);assert.equal(match.maps[0].excludedCount,1);
 assert.throws(()=>normalizeMatch(raw,{...spec,edition:'SEASON_2'},data.roster));
 const dup=structuredClone(raw);dup.data.maps[0].teamA[1]=dup.data.maps[0].teamA[0];assert.throws(()=>normalizeMatch(dup,spec,data.roster));
 const aliasedRoster=structuredClone(data.roster);const original=raw.data.maps[0].teamA[0].playerId;aliasedRoster.find(p=>p.faceitIds.includes(original)).faceitIds.push('alternate-faceit-id');const aliasDuplicate=structuredClone(raw);aliasDuplicate.data.maps[0].teamA[1].playerId='alternate-faceit-id';assert.throws(()=>normalizeMatch(aliasDuplicate,spec,aliasedRoster));
 const wrong=structuredClone(raw);wrong.data.maps[0].teamA[0].playerId=data.roster.find(p=>p.team==='PINA').faceitIds[0];assert.throws(()=>normalizeMatch(wrong,spec,data.roster));
 const malformed=structuredClone(raw);malformed.data.maps[0].teamA[0].kills='<script>';assert.throws(()=>normalizeMatch(malformed,spec,data.roster));
});
test('personal stats count only maps played for the roster team',()=>{
 const loan='1-8f78f554-9ccb-4355-8047-de13dfea8364';
 const p=row('iAgoLas');
 assert.equal(p.id,'76561197975307019');
 assert.equal(p.team,'GNUS GLADIATORS');
 assert.equal(p.matches,6);assert.equal(p.maps,12);
 assert.equal(p.kills,196);assert.equal(p.deaths,212);assert.equal(p.assists,84);assert.equal(p.mvpRounds,27);
 assert.equal(p.kd,196/212);assert.equal(p.rating,(1.248*5+0.94)/6);assert.equal(p.ratingBasis,'official-match-average');
 const weighted=(key,weight)=>p.records.reduce((n,r)=>n+r[key]*r[weight],0)/p.records.reduce((n,r)=>n+r[weight],0);
 assert.ok(Math.abs(p.adr-weighted('adr','rounds'))<1e-12);
 assert.ok(Math.abs(p.hsPercent-weighted('hsPercent','kills'))<1e-12);
 assert.deepEqual(p.records.map(r=>[r.matchId,r.map]),[
  ['1-4fbb9c20-a3a5-4a32-ab53-122bf20f32d3','de_nuke'],
  ['1-4fbb9c20-a3a5-4a32-ab53-122bf20f32d3','de_inferno'],
  ['1-53532e21-cdad-42ab-9d65-acabe3c08549','de_anubis'],
  ['1-53532e21-cdad-42ab-9d65-acabe3c08549','de_nuke'],
  ['1-63325c77-038d-4523-9bed-fa8913b6ba0a','de_anubis'],
  ['1-63325c77-038d-4523-9bed-fa8913b6ba0a','de_ancient'],
  ['1-7baab68b-ff5c-465f-af22-a7f326781429','de_cache'],
  ['1-7baab68b-ff5c-465f-af22-a7f326781429','de_anubis'],
  ['1-85f52785-8ee7-4d5c-a79b-7777f9fda77f','de_nuke'],
  ['1-85f52785-8ee7-4d5c-a79b-7777f9fda77f','de_inferno'],
  ['1-d77157b1-7d59-42b5-9d16-29957c7a5bed','de_ancient'],
  ['1-d77157b1-7d59-42b5-9d16-29957c7a5bed','de_anubis'],
 ]);
 assert.ok(p.records.every(r=>r.teams.includes('GNUS GLADIATORS')));
 const match=data.matches.find(m=>m.matchId===loan);
 assert.deepEqual(match.teams,['REFLUXO','NATUS VINTCHERE']);
 assert.ok(match.maps.every(m=>m.players.some(pl=>pl.playerId===p.id)));
 assert.equal(statsRows(data,{round:2,query:'iAgoLas'})[0].maps,2);
 assert.equal(statsRows(data,{round:2,map:'de_cache',query:'iAgoLas'})[0].hasParticipation,false);assert.equal(statsRows(data,{map:'de_cache',query:'iAgoLas'})[0].maps,1);
 for(const other of statsRows(data))assert.ok(other.records.every(r=>r.teams.includes(other.team)));
});
test('a manifest-approved substitute uses their stable identity without changing their roster team',()=>{
 const raw=response(),spec=manifest.matches.find(m=>m.matchId===raw.data.matchId);
 const substitute=data.roster.find(p=>p.team==='PINA');
 const replaced=[];
 for(const map of raw.data.maps){
  const index=map.teamA.findIndex(p=>data.roster.find(r=>r.faceitIds.includes(p.playerId))?.team===spec.teams[0]);
  replaced.push(map.teamA[index].playerId);map.teamA[index]={...map.teamA[index],playerId:substitute.faceitIds[0]};
 }
 assert.throws(()=>normalizeMatch(raw,{...spec,edition:EDITION},data.roster),/Roster team mismatch/);
 const match=normalizeMatch(raw,{...spec,edition:EDITION,substitutes:[{playerId:substitute.id,team:spec.teams[0]}]},data.roster);
 assert.equal(match.maps.length,2);
 assert.ok(match.maps.every(map=>map.players.some(p=>p.playerId===substitute.id)));
 assert.equal(substitute.team,'PINA');
 const before=statsRows(data).find(p=>p.id===substitute.id);
 const counted=statsRows(upsertMatch(data,match)).find(p=>p.id===substitute.id);
 assert.equal(counted.maps,before.maps);
 assert.equal(counted.matches,before.matches);
 assert.ok(!counted.records.some(r=>r.matchId===spec.matchId));
 assert.throws(()=>normalizeMatch(raw,{...spec,edition:EDITION,substitutes:[{playerId:substitute.id,team:spec.teams[1]}]},data.roster),/Roster team mismatch/);
 assert.throws(()=>normalizeMatch(raw,{...spec,edition:EDITION,substitutes:[{playerId:'unknown',team:spec.teams[0]}]},data.roster),/Invalid substitute/);
 for(const [index,map] of raw.data.maps.entries())map.teamA.find(p=>p.playerId===substitute.faceitIds[0]).playerId=replaced[index];
});
test('import and UI keep public, static, isolated dependencies',()=>{
 const source=readFileSync(new URL('../scripts/import-cj7-stats.mjs',import.meta.url),'utf8');
 assert.ok(!/supabase|rpc\(|fantasy/.test(source));
 const ui=readFileSync(new URL('../modules/cj7-stats.js',import.meta.url),'utf8');assert.ok(ui.includes("fetch('/data/cj7-stats.json')"));assert.ok(!/innerHTML\s*=\s*error/.test(ui));
 const header=readFileSync(new URL('../modules/portal-header.js',import.meta.url),'utf8');assert.ok(header.includes("'/stats'"));
 const html=readFileSync(new URL('../stats/index.html',import.meta.url),'utf8');assert.ok(html.includes('class="shell stats-shell"'));assert.ok(html.includes('portal-header.js'));
 for(const select of html.matchAll(/<select\b([^>]*)>/g))assert.match(select[1],/class="input"/);
});

test('HS estimate preserves precision, requires all inputs and never fabricates played-player values',()=>{
 const id=row('LEON1D4S').id;
 const change=edit=>{const copy=structuredClone(data);const records=copy.matches.flatMap(m=>m.maps.flatMap(map=>map.players.filter(p=>p.playerId===id)));edit(records);return statsRows(copy).find(p=>p.id===id);};
 assert.ok(Math.abs(row('LEON1D4S').hsPercent-6999/228)<1e-12);
 assert.equal(change(rs=>rs[0].hsPercent=null).hsPercent,null);
 assert.equal(change(rs=>rs[0].kills=null).hsPercent,null);
 const noKills=change(rs=>rs.forEach(p=>p.kills=0));assert.equal(noKills.hsPercent,null);assert.equal(noKills.hasParticipation,true);assert.equal(displayMetric(noKills,'hsPercent'),null);
 const zeroMeasured=change(rs=>rs.forEach(p=>p.hsPercent=0));assert.equal(zeroMeasured.hsPercent,0);assert.equal(zeroMeasured.hasParticipation,true);
 const ui=readFileSync(new URL('../modules/cj7-stats.js',import.meta.url),'utf8');
 assert.match(ui,/hsPercent:'HS%'/);assert.match(ui,/Aproximado: soma/);assert.match(ui,/aria-describedby="stats-hs-method"/);
 const html=readFileSync(new URL('../stats/index.html',import.meta.url),'utf8');assert.match(html,/id="stats-hs-method"/);assert.match(html,/sem headshots absolutos/);
});

test('round MVP totals are sourced, unknown openings stay unavailable, no-participation display remains zero',()=>{
 assert.equal(row('LEON1D4S').mvpRounds,34);
 assert.equal(statsRows(data).reduce((n,p)=>n+(p.mvpRounds??0),0),757);
 for(const p of statsRows(data))for(const key of ['firstKills','firstDeaths']){assert.equal(p[key],null);assert.equal(displayMetric(p,key),p.hasParticipation?null:0);}
 assert.equal(displayMetric(statsRows({...data,matches:[]}).find(p=>p.id==='76561198002148532'),'mvpRounds'),0);
 const audit=JSON.parse(readFileSync(new URL('../evidence/cj7-stats/hs-source-audit.json',import.meta.url)));
 let rounds=0;for(const source of audit.sources)for(const map of source.mvpRoundChecks){assert.deepEqual(map.mvpTotals,map.score);rounds+=map.score[0]+map.score[1];}assert.equal(rounds,87);
 const sorted=statsRows(data,{round:1,sort:'mvpRounds'});assert.equal(sorted[0].mvpRounds,9);
 for(const direction of ['asc','desc'])assert.equal(statsRows(data,{sort:'firstKills',direction}).at(-1).firstKills,null);
});

test('explicit opening counts aggregate only complete input and room replacement never doubles counts',()=>{
 const raw=response(),spec={...manifest.matches.find(m=>m.matchId===raw.data.matchId),edition:EDITION};
 const id=raw.data.maps[0].teamA[0].playerId;
 for(const [index,map] of raw.data.maps.entries()){const player=map.teamA.find(p=>p.playerId===id);player.firstKills=index+1;player.firstDeaths=2-index;}
 const imported=normalizeMatch(raw,spec,data.roster);
 const once=upsertMatch(data,imported),twice=upsertMatch(once,imported);
 const canonical=data.roster.find(p=>p.faceitIds.includes(id)).id;
 const p=statsRows(twice,{round:1}).find(p=>p.id===canonical);assert.equal(p.firstKills,3);assert.equal(p.firstDeaths,3);assert.equal(p.matches,1);assert.equal(p.maps,2);assert.equal(p.mvpRounds,6);
 raw.data.maps[1].teamA.find(p=>p.playerId===id).firstKills=null;
 assert.equal(statsRows(upsertMatch(data,normalizeMatch(raw,spec,data.roster)),{round:1}).find(p=>p.id===canonical).firstKills,null);
 raw.data.maps[0].teamA[0].firstDeaths=1000;assert.throws(()=>normalizeMatch(raw,spec,data.roster));
});

test('played players with zero deaths have unavailable KDR, never invented zero or infinity',()=>{
 const copy=structuredClone(data),id=row('LEON1D4S').id;
 copy.matches.forEach(m=>m.maps.forEach(map=>map.players.filter(p=>p.playerId===id).forEach(p=>p.deaths=0)));
 const p=statsRows(copy).find(p=>p.id===id);assert.equal(p.hasParticipation,true);assert.equal(p.kd,null);assert.equal(displayMetric(p,'kd'),null);
});

test('blind and utility totals preserve units, missing inputs and repeated import semantics',()=>{
 for(const p of statsRows(data))for(const key of ['enemiesFlashed','utilityDamage']){assert.equal(p[key],null);assert.equal(displayMetric(p,key),p.hasParticipation?null:0);}
 const raw=response(),spec={...manifest.matches.find(m=>m.matchId===raw.data.matchId),edition:EDITION};
 const id=raw.data.maps[0].teamA[0].playerId;
 raw.data.maps.forEach((map,index)=>{const p=map.teamA.find(p=>p.playerId===id);p.enemiesFlashed=30+index;p.utilityDamage=100+index*50;});
 const imported=normalizeMatch(raw,spec,data.roster),canonical=data.roster.find(p=>p.faceitIds.includes(id)).id;
 const p=statsRows(upsertMatch(upsertMatch(data,imported),imported),{round:1}).find(p=>p.id===canonical);
 assert.equal(p.enemiesFlashed,61);assert.equal(p.utilityDamage,250);assert.equal(p.maps,2);assert.equal(p.matches,1);
 raw.data.maps[1].teamA.find(p=>p.playerId===id).utilityDamage=null;
 assert.equal(statsRows(upsertMatch(data,normalizeMatch(raw,spec,data.roster)),{round:1}).find(p=>p.id===canonical).utilityDamage,null);
 raw.data.maps[0].teamA[0].enemiesFlashed=-1;assert.throws(()=>normalizeMatch(raw,spec,data.roster));
 const ui=readFileSync(new URL('../modules/cj7-stats.js',import.meta.url),'utf8');
 assert.match(ui,/TABLE_PRIMARY_METRICS=\['matches','maps','rating','kills','deaths','assists','kd','adr','hsPercent'\]/);
 assert.match(ui,/ADVANCED_METRICS=\['mvpRounds','firstKills','firstDeaths','enemiesFlashed','utilityDamage'\]/);
 assert.match(ui,/Histórico por mapa/);
});

test('R1-3 preserves reviewed sides, official identities and received map values without MD2 duplication',()=>{
 const matchId='1-7629a8de-427a-45fa-a883-d12cfcd9fd65';
 const match=data.matches.find(m=>m.matchId===matchId);
 assert.equal(data.matches.filter(m=>m.matchId===matchId).length,1);
 assert.equal(match.responseHash,'f33ff0a0e7a3e9519f56b8e45c99c914c33544708c15a5b006b74edbfe838179');
 assert.deepEqual(match.teams,['LUMINOIA','REFLUXO']);assert.equal(match.round,1);assert.equal(match.finishedAt,1792461462);
 assert.deepEqual(match.maps.map(m=>[m.index,m.name,m.score,m.rounds,m.excludedCount]),[[1,'de_cache',[7,13],20,0],[2,'de_anubis',[16,13],29,0]]);
 // Independent values from the reviewed StatsCJ response; weights differ (20/29 rounds).
 const samples=[
  ['tohru_sc',17,20,12,18,8,7,97.6,66.8,1.38,1.07,71,50,3,3],
  ['Roxu__',16,22,14,16,2,11,89.8,95.9,1.22,1.3,56,55,3,5],
  ['umone1',17,17,17,22,6,6,86.3,64.7,1.16,.83,71,71,0,2],
  ['dhigo92',12,22,14,20,4,7,61.2,84.8,.88,1.16,33,50,1,3],
  ['Leo1800',8,24,16,22,6,7,59.2,86.4,.56,1.2,50,25,0,3],
  ['Pauletovski',18,26,12,21,4,10,94.6,98.4,1.44,1.35,33,19,5,4],
  ['pedr0bear',18,13,12,23,4,10,80.4,68.8,1.39,.65,33,54,2,0],
  ['daftzera',13,25,14,16,4,1,69.6,71,.97,1.35,15,8,1,4],
  ['Mromanino',12,19,16,24,11,7,86.5,74.2,.89,.9,33,21,3,4],
  ['mwtheus',12,14,16,24,3,9,65,68.4,.82,.67,42,50,2,1],
 ];
 for(const[name,k1,k2,d1,d2,a1,a2,adr1,adr2,r1,r2,hs1,hs2,m1,m2]of samples){
  const p=row(name,{round:1});assert.ok(p.hasParticipation);assert.equal(p.matches,1);assert.equal(p.maps,2);
  assert.equal(p.kills,k1+k2);assert.equal(p.deaths,d1+d2);assert.equal(p.assists,a1+a2);assert.equal(p.mvpRounds,m1+m2);
  assert.equal(p.kd,(k1+k2)/(d1+d2));assert.equal(p.adr,(adr1*20+adr2*29)/49);assert.deepEqual(p.records.map(r=>r.statscjRating),[r1,r2]);assert.equal(p.rating,match.seriesRatings.find(r=>r.playerId===p.id).rating);assert.equal(p.ratingBasis,'official-series');assert.equal(p.hsPercent,(hs1*k1+hs2*k2)/(k1+k2));
  for(const key of ['firstKills','firstDeaths','enemiesFlashed','utilityDamage'])assert.equal(p[key],null);
  assert.deepEqual(p.records.map(r=>r.matchId),[matchId,matchId]);
 }
 assert.equal(statsRows(data,{round:1,map:'de_cache',played:true}).length,10);
 const units=data.matches.filter(m=>m.round===1).flatMap(m=>m.maps.flatMap(map=>map.players.map(p=>`${data.edition}:${m.matchId}:${map.index}:${p.playerId}`)));
 assert.equal(new Set(units).size,58);assert.deepEqual(upsertMatch(upsertMatch(data,match),match),data);
 const absent=statsRows({...data,matches:[]}).find(p=>p.id==='76561198002148532');
 assert.equal(absent.hasParticipation,false);assert.equal(absent.matches,0);assert.equal(absent.kills,null);
});
