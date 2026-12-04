import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {renderUserRanking,sortRankingRows} from '../modules/fantasy-user-ranking.mjs';import {createFantasyRankingClient,createFantasyAthleteProjectionClient} from '../services/fantasy-public.js';
const row={username:'public_name',official_position:1,official_points:0,official_patrimony:90,partial_position:1,round_points:4.1,partial_points:4.1,estimated_patrimony:91.5,estimated_variation:1.5};
const data={schema_version:1,season:'CJ7',server_now:'2026-10-19T17:00:00Z',round_number:1,partial:{revision:1,matches:2,total_matches:3,maps:4,collected_at:'2026-10-19T16:15:08Z'},rows:[row]};
test('ranking renders only server totals and clear partial valuation, coverage and timestamp',()=>{
 const html=renderUserRanking(data);assert.match(html,/Apuração parcial/);assert.ok(!html.includes("Como ler a parcial"));assert.ok(!html.includes("Somente ratings conhecidos"));assert.match(html,/2\/3 confrontos/);assert.match(html,/4 mapas/);assert.match(html,/91,50/);assert.match(html,/\+1,50/);assert.match(html,/4,10/);
 assert.ok(!/player_key|is_captain|snapshot_id/.test(html));
});
test('missing snapshot keeps totals absent and official mode remains separate',()=>{
 const missing={...row,username:'no_snapshot',partial_position:null,round_points:null,partial_points:null,estimated_patrimony:null,estimated_variation:null};
 assert.match(renderUserRanking({...data,rows:[row,missing]}),/Sem projeção disponível/);
 const html=renderUserRanking({...data,partial:null,rows:[row]},'official');assert.match(html,/Classificação homologada/);assert.ok(!html.includes('91,50'));assert.match(html,/90,00/);
});
test('privacy whitelist, edition and HTML escaping fail closed',()=>{
 assert.throws(()=>renderUserRanking({...data,rows:[{...row,players:['private-choice']}]}));assert.throws(()=>renderUserRanking({...data,season:'SEASON_2'}));
 assert.ok(renderUserRanking({...data,rows:[{...row,username:'<img onerror=1>'}]}).includes('&lt;img'));
});
test('public ranking and athlete projection clients are GET-only, without session credentials',async()=>{
 for(const [factory,endpoint] of [[createFantasyRankingClient,'fantasy_public_ranking'],[createFantasyAthleteProjectionClient,'fantasy_public_athlete_projection']]){
  let call;const client=factory({url:'https://fixture.invalid',publishableKey:'public-fixture'},async(url,options)=>{call={url,options};return{ok:true,json:async()=>data};});
  await client();assert.ok(call.url.endsWith(endpoint));assert.equal(call.options.method,'GET');assert.equal(call.options.credentials,'omit');assert.equal(call.options.headers.Authorization,'Bearer public-fixture');
 }
 const source=readFileSync(new URL('../modules/fantasy-user-ranking.mjs',import.meta.url),'utf8');assert.ok(!/scoreLineup|nextPrice|fantasy_state|fantasy_admin|fantasy_lock/.test(source));
});

test('ranking groups valuation under wealth, keeps explicit signs and a concise partial status',()=>{
 const negative={...row,username:'long public name',estimated_variation:-1.4};
 const html=renderUserRanking({...data,rows:[negative]});
 assert.match(html,/class="num fantasy-ranking-points"/);assert.match(html,/fantasy-ranking-wealth/);assert.match(html,/is-negative/);assert.match(html,/-1,40/);
 assert.ok(!html.includes("fantasy-ranking-explainer"));assert.match(html,/Apuração parcial/);assert.match(html,/Coleta revisada/);assert.match(html,/estimado · pastucas/);
 assert.ok(!html.includes('fantasy-ranking-delta is-positive'));assert.equal((html.match(/scope="col"/g)||[]).length,5);
 const official=renderUserRanking(data,'official');assert.ok(!official.includes('fantasy-ranking-delta'));assert.ok(!official.includes('projeção incompleta'));
});

test('canonical positions one through three keep descending emphasis across ordering and shared ties',()=>{
 const rows=Array.from({length:5},(_,i)=>({...row,username:`team_${i+1}`,partial_position:i+1,official_position:5-i}));
 const html=renderUserRanking({...data,rows:[...rows].reverse()});
 assert.equal((html.match(/data-ranking-emphasis=/g)||[]).length,3);
 for(let i=1;i<=3;i++)assert.match(html,new RegExp(`data-ranking-emphasis="${i}"[\\s\\S]*?team_${i}`));
 assert.ok(html.indexOf('team_1')<html.indexOf('team_5'));
 const official=renderUserRanking({...data,rows},'official');assert.ok(official.indexOf('team_5')<official.indexOf('team_1'));
 const tied=renderUserRanking({...data,rows:rows.map(r=>({...r,partial_position:1}))});assert.equal((tied.match(/data-ranking-emphasis="1"/g)||[]).length,5);
 const missing=renderUserRanking({...data,rows:rows.map(r=>({...r,partial_position:null}))});assert.ok(!missing.includes('data-ranking-emphasis='));
 assert.ok(!/premia|vencedor|campeão|troféu/i.test(html));
});

test('participant avatar consumes only optional explicit public URL, with safe initials fallback',async()=>{
 const {safeRankingAvatar}=await import('../modules/fantasy-user-ranking.mjs');
 const good='https://avatars.steamstatic.com/synthetic.jpg';assert.equal(safeRankingAvatar(good),good);
 const html=renderUserRanking({...data,rows:[{...row,avatar_url:good,username:'Álvaro Silva'}]});
 assert.match(html,/fantasy-ranking-identity/);assert.match(html,/Álvaro Silva/);assert.match(html,/>ÁS<\/span>/);assert.match(html,/loading="lazy"/);assert.match(html,/referrerpolicy="no-referrer"/);
 for(const url of [null,'javascript:alert(1)','data:image/png;base64,x','http://avatars.steamstatic.com/a.jpg','https://avatars.steamstatic.com.evil.test/a.jpg','https://evilsteamstatic.com/a.jpg','https://user:pass@avatars.steamstatic.com/a.jpg','https://avatars.steamstatic.com:8443/a.jpg','https://avatars.steamstatic.com/a.jpg?token=secret','https://avatars.steamstatic.com/a.svg','https://private.invalid/avatar.jpg']){
  assert.equal(safeRankingAvatar(url),'');assert.ok(!renderUserRanking({...data,rows:[{...row,avatar_url:url}]}).includes('<img '));
 }
 const fallback=renderUserRanking({...data,rows:[row]});assert.ok(!fallback.includes('<img '));assert.match(fallback,/>PN<\/span>/);
 assert.throws(()=>renderUserRanking({...data,rows:[{...row,email:'private@example.invalid'}]}));
 const source=readFileSync(new URL('../modules/fantasy-user-ranking.mjs',import.meta.url),'utf8');assert.ok(!/user_metadata|localStorage|auth\.users/.test(source));
});

test('ranking identifies its creator separately from the team name and escapes public metadata',()=>{
 const html=renderUserRanking({...data,rows:[{...row,owner_username:'Álvaro',avatar_url:'https://avatars.steamstatic.com/synthetic.jpg'}]});
 assert.match(html,/public_name/);assert.match(html,/por @Álvaro/);assert.match(html,/>ÁL<\/span>/);
 const escaped=renderUserRanking({...data,rows:[{...row,owner_username:'<private>'}]});
 assert.match(escaped,/por @&lt;private&gt;/);assert.ok(!escaped.includes('<private>'));
 assert.match(renderUserRanking(data),/Criador indisponível/);
});

test('redundant global preview is unmounted while players data and score summaries remain connected',()=>{
 const page=readFileSync(new URL('../fantasy/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../modules/fantasy.js',import.meta.url),'utf8');
 const players=readFileSync(new URL('../modules/fantasy-players.mjs',import.meta.url),'utf8');
 const preview=readFileSync(new URL('../modules/fantasy-round-preview.mjs',import.meta.url),'utf8');
 assert.ok(!page.includes('id="fantasy-round-preview"'));assert.ok(!page.includes('aria-labelledby="fantasy-preview-title"'));
 assert.ok(!page.includes('src="/modules/fantasy-round-preview.mjs"'));assert.ok(!app.includes("$('fantasy-round-preview')"));
 assert.ok(!preview.includes("getElementById('fantasy-round-preview')"));
 assert.match(players,/buildRoundPreview/);assert.match(players,/loadFantasyAthleteProjection/);assert.match(app,/renderFantasyScoreSummary/);
 assert.match(page,/area=jogadores/);assert.match(renderUserRanking(data),/Apuração parcial/);
});


test('header sorting is numerical, locale-aware, null-last, deterministic and preserves canonical places',()=>{
 const rows=[
  {...row,username:'Zulu',partial_position:1,partial_points:10,estimated_patrimony:-1},
  {...row,username:'Álvaro',partial_position:2,partial_points:2,estimated_patrimony:0},
  {...row,username:'beta',partial_position:3,partial_points:0,estimated_patrimony:12},
  {...row,username:'Sem nota',partial_position:4,partial_points:null,estimated_patrimony:null},
  {...row,username:'Beta',partial_position:5,partial_points:2,estimated_patrimony:12},
 ];
 const d={...data,rows};const names=(key,direction)=>sortRankingRows(d,'partial',{key,direction}).map(r=>r.username);
 assert.deepEqual(names('position','asc'),['Zulu','Álvaro','beta','Sem nota','Beta']);
 assert.deepEqual(names('points','asc'),['beta','Álvaro','Beta','Zulu','Sem nota']);
 assert.deepEqual(names('points','desc'),['Zulu','Álvaro','Beta','beta','Sem nota']);
 assert.deepEqual(names('wealth','asc'),['Zulu','Álvaro','beta','Beta','Sem nota']);
 assert.deepEqual(names('wealth','desc'),['beta','Beta','Álvaro','Zulu','Sem nota']);
 assert.deepEqual(names('username','asc'),['Álvaro','beta','Beta','Sem nota','Zulu']);
 assert.deepEqual(sortRankingRows({...d,rows:[...rows].reverse()},'partial',{key:'points',direction:'asc'}).map(r=>r.username),names('points','asc'));
 assert.deepEqual(d.rows,rows);assert.equal(sortRankingRows(d,'partial',{key:'username'})[0].partial_position,2);
 const html=renderUserRanking(d,'partial',{key:'username',direction:'asc'});
 assert.match(html,/aria-sort="ascending"[^>]*><button[^>]*name="ranking-sort-username"/);
 assert.match(html,/data-ranking-emphasis="1"[\s\S]*?Zulu/);
 assert.ok(!html.slice(html.indexOf('Sem nota')).startsWith('data-ranking-emphasis'));
 const officialRows=rows.map((r,i)=>({...r,official_position:5-i,official_points:20-i,official_patrimony:90+i}));
 assert.equal(sortRankingRows({...d,rows:officialRows},'official')[0].username,'Beta');
 assert.equal(sortRankingRows({...d,rows:officialRows},'official',{key:'points',direction:'desc'})[0].username,'Zulu');
});
