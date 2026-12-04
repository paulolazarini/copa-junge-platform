import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {buildPlayerRows,filterPlayerRows} from '../modules/fantasy-public-model.mjs';
import {renderPlayersTable} from '../modules/fantasy-players.mjs';
import {createFantasyPublicClient} from '../services/fantasy-public.js';
import {publicFixture} from './fantasy-public-fixture.mjs';
const partial={edition:'COPA_JUNGE_7',round:1,rows:[{playerKey:'p0',rating:0,status:'confirmed-absent',reason:'Ausência confirmada',maps:[]},{playerKey:'p1',rating:1.125,status:'available',maps:[]},{playerKey:'p2',rating:null,status:'awaiting-game',maps:[]}]};
test('current rows preserve partial rating, explicit zero, missing prices and pending valuation',()=>{
 const s=publicFixture();s.players[0].current_price=null;const rows=buildPlayerRows(s,partial);
 assert.equal(rows[0].rating,0);assert.equal(rows[0].state,'confirmed-absent');assert.equal(rows[0].price,null);
 assert.equal(rows[1].rating,1.125);assert.equal(rows[1].variation,null);assert.equal(rows[2].rating,null);
 assert.equal(rows[2].state,'awaiting-game');assert.equal(rows[4].state,'pending');
});
test('historical round uses homologated version and round prices, never current price or stale partial',()=>{
 const s=publicFixture(2);s.players[0].current_price=25;const current=buildPlayerRows(s,partial);assert.equal(current[0].price,25);assert.equal(current[0].rating,null);
 const previous=buildPlayerRows(s,partial,1);assert.equal(previous[0].price,11);assert.equal(previous[0].rating,0);assert.equal(previous[0].variation,1);assert.equal(previous[0].state,'official');
 assert.equal(current[0].history.length,2);s.history[0].version=0;assert.equal(buildPlayerRows(s,partial,1)[0].rating,null);assert.equal(buildPlayerRows(s,partial,1)[0].state,'official-missing');
});
test('future/other-edition previews, duplicate history and missing records cannot invent notes',()=>{
 const s=publicFixture();assert.equal(buildPlayerRows(s,{...partial,edition:'SEASON_2'})[0].rating,null);
 s.history=[];assert.equal(buildPlayerRows(s)[0].rating,null);assert.equal(buildPlayerRows(s)[0].history[0].price,null);
 assert.throws(()=>buildPlayerRows(s,null,7));s.history=publicFixture().history;s.history.push(s.history[0]);assert.throws(()=>buildPlayerRows(s));
});
test('search accents, team filter and numerical ordering keep missing values last in both directions',()=>{
 const rows=buildPlayerRows(publicFixture(),partial);assert.equal(filterPlayerRows(rows,{search:'alvaro'})[0].nickname,'Álvaro');
 assert.equal(filterPlayerRows(rows,{team:'Time B'}).length,2);
 assert.equal(filterPlayerRows(rows,{sort:'rating'})[0].rating,0);assert.equal(filterPlayerRows(rows,{sort:'-rating'})[0].rating,1.125);
 assert.equal(filterPlayerRows(rows,{sort:'rating'}).at(-1).rating,null);assert.equal(filterPlayerRows(rows,{sort:'-rating'}).at(-1).rating,null);
 assert.equal(filterPlayerRows(rows,{sort:'-price'})[0].price,14);assert.equal(filterPlayerRows(rows,{search:'nobody'}).length,0);
});
test('expanded row has accessible controls, distinguishes official/partial and escapes source content',()=>{
 const rows=buildPlayerRows(publicFixture(),partial);rows[0].nickname='<img onerror=alert(1)>';const html=renderPlayersTable(rows,new Set(['p0']));
 assert.match(html,/aria-expanded="true"/);assert.match(html,/aria-controls="fantasy-player-history-p0"/);assert.match(html,/Apuração parcial/);assert.match(html,/0,00/);assert.match(html,/Aguardando homologação/);assert.ok(!html.includes('<img onerror'));
});
test('public client uses credential-free GET and public key, no session or closing RPC',async()=>{
 let call;const s=publicFixture();const client=createFantasyPublicClient({url:'https://fixture.invalid',publishableKey:'public-fixture'},async(url,opts)=>{call={url,opts};return{ok:true,json:async()=>s};});
 assert.equal(await client(),s);assert.equal(call.opts.method,'GET');assert.equal(call.opts.credentials,'omit');assert.equal(call.opts.headers.Authorization,'Bearer public-fixture');assert.ok(call.url.endsWith('/rpc/fantasy_public_stats'));
 const source=readFileSync(new URL('../services/fantasy-public.js',import.meta.url),'utf8');assert.ok(!/fantasy_state|fantasy_lock|readSession|localStorage|sessionFetch/.test(source));
 await assert.rejects(createFantasyPublicClient({url:'x',publishableKey:'x'},async()=>({ok:false}))());
});

test('popularity renders zero picks with valid denominators and explicit no-lineup state',async()=>{
 const {aggregateFantasyPopularity}=await import('../modules/fantasy-popularity.mjs');const {renderPopularityTable}=await import('../modules/fantasy-players.mjs');
 const s=publicFixture();s.players.push({player_key:'zero',nickname:'Zero'});s.popularity.eligible_player_keys.push('zero');
 assert.match(renderPopularityTable(aggregateFantasyPopularity(s)),/0 de 2/);assert.match(renderPopularityTable(aggregateFantasyPopularity(s)),/0,00%/);
 s.popularity.valid_lineups=0;s.popularity.rows=[];const html=renderPopularityTable(aggregateFantasyPopularity(s));assert.match(html,/Nenhuma escalação válida/);assert.match(html,/0 de 0/);assert.ok(!/NaN|Infinity/.test(html));
});

test('athlete monetary estimates are backend fields, separate from homologated variation and never summed with historical rating',()=>{
 const s=publicFixture();const projection={schema_version:1,season:'CJ7',round_number:1,partial:{collected_at:'2026-10-19T16:15:08Z'},rows:[
  {player_key:'p0',round_rating:0,base_price:10,projected_price:9,estimated_variation:-1,maintenance_rating:.8,status:'confirmed-absent'},
  {player_key:'p1',round_rating:1.125,base_price:11,projected_price:12.5,estimated_variation:1.5,maintenance_rating:.8,status:'partial'},
  {player_key:'p2',round_rating:null,base_price:12,projected_price:null,estimated_variation:null,maintenance_rating:.8,status:'awaiting-rating'}]};
 const rows=buildPlayerRows(s,partial,1,projection);assert.equal(rows[0].projectedPrice,9);assert.equal(rows[0].estimatedVariation,-1);assert.equal(rows[0].variation,null);
 assert.equal(rows[1].projectedPrice,12.5);assert.equal(rows[1].rating,1.125);assert.equal(rows[2].rating,null);assert.equal(rows[2].projectedPrice,null);
 const html=renderPlayersTable(rows);assert.match(html,/Valor projetado/);assert.match(html,/Δ estimado/);assert.match(html,/12,50/);
 assert.equal(filterPlayerRows(rows,{sort:'-estimatedVariation'})[0].playerKey,'p1');
 assert.equal(buildPlayerRows(s,partial,1,{...projection,round_number:2})[0].projectedPrice,null);
});

test('round 2 partial projection shows reviewed ratings while the remaining game stays pending',()=>{
 const s=publicFixture(2);const projection={season:'CJ7',round_number:2,partial:{matches:2,total_matches:3,maps:4},rows:[
  {player_key:'p0',round_rating:1.47,projected_price:12,estimated_variation:1,status:'partial'},
  {player_key:'p1',round_rating:null,projected_price:null,estimated_variation:null,status:'awaiting-game'}]};
 const rows=buildPlayerRows(s,null,2,projection);
 assert.equal(rows[0].rating,1.47);assert.equal(rows[0].estimatedVariation,1);assert.equal(rows[0].variation,null);
 assert.equal(rows[1].state,'awaiting-game');assert.equal(rows[1].rating,null);
 assert.equal(buildPlayerRows(s,null,1,projection)[0].rating,0);
});
