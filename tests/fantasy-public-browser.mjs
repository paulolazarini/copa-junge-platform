// Local-only synthetic public API for browser QA. No official reads/writes or production fallback.
import http from 'node:http';import {readFileSync} from 'node:fs';import {publicFixture} from './fantasy-public-fixture.mjs';
const catalog=JSON.parse(readFileSync(new URL('../data/fantasy-cj7-v3.json',import.meta.url))).players;
let stage=1;const requests=[];
function fixture(){
 const d=publicFixture(stage);d.players=catalog.map(p=>({player_key:p.player_key,nickname:p.nickname,real_team:p.real_team,pot:p.pot,initial_price:p.price,current_price:p.price+(stage===2?1:0)}));
 d.history=d.rounds.filter(r=>r.number<=stage).flatMap(r=>d.players.map(p=>({player_key:p.player_key,round_number:r.number,version:r.version,status:r.status,price_before:p.initial_price,price_after:r.status==='FINALIZADA'?p.initial_price+1:null,variation:r.status==='FINALIZADA'?1:null,rating:r.status==='FINALIZADA'?1.2:null})));
 d.popularity.eligible_player_keys=d.players.map(p=>p.player_key);
 d.popularity.rows=d.players.slice(0,5).map((p,i)=>({player_key:p.player_key,nickname:p.nickname,picked:2,captains:i<2?1:0,selected_percent:100,captain_percent:i<2?50:0}));
 return d;
}
const server=http.createServer((req,res)=>{
 const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'http://localhost:3197','Access-Control-Allow-Headers':'apikey,authorization','Access-Control-Allow-Methods':'GET,OPTIONS'};
 if(req.method==='OPTIONS'){res.writeHead(204,headers);res.end();return;}
 if(req.url==='/test/stage/2'&&req.method==='POST'){stage=2;res.writeHead(200,headers);res.end('{}');return;}
 if(req.url==='/test/requests'){res.writeHead(200,headers);res.end(JSON.stringify(requests));return;}
 requests.push({method:req.method,url:req.url});
 if(req.method!=='GET'||req.url!=='/rest/v1/rpc/fantasy_public_stats'){res.writeHead(403,headers);res.end('{}');return;}
 res.writeHead(200,headers);res.end(JSON.stringify(fixture()));
});
server.listen(3198,'127.0.0.1',()=>console.log('SYNTHETIC public stats QA gateway http://127.0.0.1:3198'));
