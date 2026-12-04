import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
import{buildPitchRoundScores,pitchPlayerScore,renderPitchRoundScore,loadPitchRoundScores}from'../modules/fantasy-pitch-round-score.mjs';
import{publicFixture}from'./fantasy-public-fixture.mjs';import{renderPublicPitch}from'../modules/fantasy-ranking-pitch.mjs';
const source=()=>{const data=publicFixture(1);data.server_now=new Date().toISOString();return data;};
const projection=()=>({schema_version:1,season:'CJ7',round_number:1,partial:{collected_at:new Date(Date.now()-1000).toISOString()},rows:[{player_key:'p0',round_rating:1.2345,historical_rating:9,status:'partial'},{player_key:'p1',round_rating:0,status:'confirmed-absent'},{player_key:'p2',round_rating:null,status:'awaiting-game'},{player_key:'p3',round_rating:null,status:'awaiting-rating'},{player_key:'p4',round_rating:0,status:'partial'}]});
const player=(data,i,captain=false)=>({...data.players[i],is_captain:captain});
test('pitch uses the canonical individual round note, explicit zero, awaiting game and unknown rating states',()=>{
 const data=source(),scores=buildPitchRoundScores(data,projection(),1);
 assert.equal(pitchPlayerScore(scores,player(data,0),1).rating,1.2345);
 const captain=renderPitchRoundScore(scores,player(data,0,true),1);assert.match(captain,/1,23 pts/);assert.ok(!captain.includes('2,47'));assert.match(captain,/capitão 2× aplicado somente ao total/);assert.match(captain,/Parcial · R1/);assert.ok(!captain.includes('9,00'));
 assert.match(renderPitchRoundScore(scores,player(data,1),1),/0,00 pts/);assert.match(renderPitchRoundScore(scores,player(data,1),1),/Ausência confirmada/);
 assert.match(renderPitchRoundScore(scores,player(data,2),1),/>A jogar</);assert.match(renderPitchRoundScore(scores,player(data,3),1),/>Sem nota</);assert.match(renderPitchRoundScore(scores,player(data,4),1),/0,00 pts/);
 assert.match(renderPitchRoundScore(null,player(data,0),1),/>A apurar</);assert.ok(!renderPitchRoundScore(null,player(data,0),1).includes('0,00'));
});
test('homologated version replaces the same round partial, including zero, without mixing accumulated or another round',()=>{
 const data=publicFixture(2);data.players.forEach(p=>p.current_price=42);data.history.find(h=>h.round_number===1&&h.player_key==='p1').rating=1.75;
 const scores=buildPitchRoundScores(data,{...projection(),rows:[{broken:true},{broken:true}]},1);assert.match(renderPitchRoundScore(scores,player(data,1),1),/1,75 pts/);assert.match(renderPitchRoundScore(scores,player(data,1),1),/Homologada · R1/);assert.match(renderPitchRoundScore(scores,player(data,0),1),/0,00 pts/);
 data.history.find(h=>h.round_number===1&&h.player_key==='p1').version=0;assert.match(renderPitchRoundScore(buildPitchRoundScores(data,projection(),1),player(data,1),1),/>Sem nota</);
 assert.match(renderPitchRoundScore(scores,player(data,1),2),/>A apurar</);
});
test('public lineup matches exact catalog name and team; private field uses athlete key; invalid/ambiguous sources fail closed',()=>{
 const data=source(),p=projection(),scores=buildPitchRoundScores(data,p,1);
 const publicPlayer={nickname:data.players[0].nickname,real_team:data.players[0].real_team,is_captain:true};assert.equal(pitchPlayerScore(scores,publicPlayer,1).rating,1.2345);
 assert.equal(pitchPlayerScore(scores,{...publicPlayer,real_team:'wrong'},1),null);assert.equal(pitchPlayerScore(scores,{...publicPlayer,nickname:'wrong'},1),null);
 assert.equal(pitchPlayerScore({...scores,rows:[...scores.rows,scores.rows[0]]},publicPlayer,1),null);
 assert.throws(()=>buildPitchRoundScores(data,{...p,rows:[...p.rows,p.rows[0]]},1));assert.throws(()=>buildPitchRoundScores(data,{...p,rows:p.rows.map(r=>({...r,status:'awaiting-game',round_rating:0}))},1));
 const other=buildPitchRoundScores(data,{...p,round_number:2},1);assert.match(renderPitchRoundScore(other,publicPlayer,1),/>A apurar</);
});
test('public score loaders tolerate missing partial but reject stale stats and preserve official notes',async()=>{
 const data=source();const scores=await loadPitchRoundScores(1,async()=>data,async()=>{throw Error('offline');});assert.equal(scores.round,1);assert.match(renderPitchRoundScore(scores,player(data,0),1),/A apurar/);
 await assert.rejects(()=>loadPitchRoundScores(1,async()=>({...data,server_now:'2020-01-01T00:00:00Z'}),async()=>projection()));
});
test('Ranking and Meu time share one badge, do not change frozen payload, totals or captain arithmetic',()=>{
 const data=source(),scores=buildPitchRoundScores(data,projection(),1);const lineup={status:'available',round_number:1,players:data.players.map((p,i)=>({nickname:p.nickname,real_team:p.real_team,is_captain:i===0}))};
 const before=JSON.stringify(lineup),html=renderPublicPitch(lineup,scores);assert.equal(JSON.stringify(lineup),before);assert.equal((html.match(/class="fantasy-pitch-round-score"/g)||[]).length,5);assert.equal((html.match(/Capitão · 2×/g)||[]).length,1);
 const app=readFileSync(new URL('../modules/fantasy.js',import.meta.url),'utf8'),ranking=readFileSync(new URL('../modules/fantasy-user-ranking.mjs',import.meta.url),'utf8');assert.match(app,/renderPitchRoundScore\(pitchScores/);assert.match(app,/renderFantasyScoreSummary\(scoreSummary/);assert.match(ranking,/renderPublicPitch\(pitch.lineup,pitch.scores\)/);
 const module=readFileSync(new URL('../modules/fantasy-pitch-round-score.mjs',import.meta.url),'utf8');assert.ok(!/scoreLineup|playerRatings\(|nextPrice|historical_rating|official_points/.test(module));
});
