// Local synthetic UI fixture: public GETs and two read-only state responses. No database or production connection.
import http from 'node:http';import {readFileSync,statSync} from 'node:fs';import {resolve,extname} from 'node:path';import {fileURLToPath} from 'node:url';
import {publicFixture} from './fantasy-public-fixture.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),port=3195;
const ranking={schema_version:1,season:'CJ7',round_number:1,partial:{revision:1,matches:2,total_matches:3,maps:4,collected_at:'2026-10-19T16:15:08Z'},rows:['Time_teste','Sem_snapshot','Resposta_atrasada'].map((username,i)=>({username,official_position:i+1,official_points:0,official_patrimony:90,partial_position:i+1,round_points:4.04-i,partial_points:4.04-i,estimated_patrimony:91.5-i,estimated_variation:1.5-i}))};
const scorePlayers=['rhandreco','imb4','jungee-','Jogador_com_nome_muito_longo','mwtheus'].map((nickname,i)=>({player_key:['rhandreco','imb4','jungee-','long-name-fixture','mwtheus'][i],nickname,real_team:i===0?'JubalecsTTV':i===4?'daftzera':'imb4',pot:i+1,initial_price:10,current_price:10,price:10,rating:8,pr:1,maintenance:1,eligible:true,variation:0}));
const scoreStats=()=>{const base=publicFixture(1);return {...base,server_now:new Date().toISOString(),players:scorePlayers,history:scorePlayers.map(p=>({player_key:p.player_key,round_number:1,version:0,status:'FECHADA',price_before:10,price_after:null,rating:null,variation:null}))};};
const scoreProjection=()=>({schema_version:1,season:'CJ7',round_number:1,partial:{collected_at:new Date(Date.now()-1000).toISOString()},rows:scorePlayers.map((p,i)=>({player_key:p.player_key,nickname:p.nickname,round_rating:[1.45,null,0,1.14,null][i],status:['partial','awaiting-rating','confirmed-absent','partial','awaiting-game'][i]}))});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
http.createServer((req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`),path=url.pathname;
 const json=value=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 if(req.method==='POST'&&path==='/rest/v1/rpc/fantasy_state')return json({server_now:new Date().toISOString(),season:'CJ7',is_admin:false,current_round:scoreStats().current_round,rounds:scoreStats().rounds,players:scorePlayers,team:{username:'Time_teste',balance:40,roster_value:50,patrimony:90,start_round:1},roster:scorePlayers.map((p,i)=>({player_key:p.player_key,is_captain:i===0})),snapshot:{round_number:1,players:scorePlayers.map((p,i)=>({...p,is_captain:i===0}))},snapshots:[],ranking:[],history:[]});
 if(req.method==='POST'&&path==='/rest/v1/rpc/fantasy_my_score_summary')return json({schema_version:1,season:'CJ7',selected_round:1,official_points:0,total_with_partial:4.04,round_points:4.04,score_status:'partial',partial:{round:1}});
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 if(path==='/fantasy/config.local.json')return json({url:`http://127.0.0.1:${port}`,publishableKey:'synthetic-ui-fixture'});
 if(path==='/rest/v1/rpc/fantasy_public_ranking')return json({...ranking,server_now:new Date().toISOString()});
 if(path==='/rest/v1/rpc/fantasy_public_lineup'){
  const username=url.searchParams.get('p_username'),available=username!=='Sem_snapshot';
  const send=()=>json({schema_version:1,season:'CJ7',round_number:1,username,server_now:new Date().toISOString(),expires_at:new Date(Date.now()+30000).toISOString(),status:available?'available':'unavailable',players:available?scorePlayers.map((p,i)=>({nickname:p.nickname,real_team:p.real_team,is_captain:i===0})):null});
  return username==='Resposta_atrasada'?setTimeout(send,1200):send();
 }
 if(path==='/rest/v1/rpc/fantasy_public_stats')return json(scoreStats());
 if(path==='/rest/v1/rpc/fantasy_public_athlete_projection')return json(scoreProjection());
 if(path==='/api/seasons'){const seasons=JSON.parse(readFileSync(resolve(root,'data/portal-seasons.json')));return json({success:true,data:{seasons:Object.fromEntries(seasons.map(s=>[s.key,s]))}});}
 let file=resolve(root,`.${decodeURIComponent(path)}`);if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
 try{if(statSync(file).isDirectory())file=resolve(file,'index.html');res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(readFileSync(file));}catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log(`SYNTHETIC public lineup QA: http://127.0.0.1:${port}`));
