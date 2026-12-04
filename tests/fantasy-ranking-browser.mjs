// Synthetic local PostgreSQL gateway. Computes projections using the real SQL,
// never browser-side formulas and never a production fallback.
import http from 'node:http';import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from './fantasy-ranking-fixture.mjs';
import {prepareRankingPreview} from '../scripts/prepare-fantasy-ranking-preview.mjs';
const db=setupRankingDatabase();const j=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
db.sql(prepareRankingPreview(j('data/fantasy-round-preview-cj7-r1.json'),j('data/fantasy-cj7-v3.json').players,j('data/player-identities.json')));
const calls=[];const allowed=new Set(['fantasy_public_stats','fantasy_public_ranking','fantasy_public_athlete_projection']);
const server=http.createServer((req,res)=>{
 const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'http://localhost:3197','Access-Control-Allow-Headers':'apikey,authorization','Access-Control-Allow-Methods':'GET,OPTIONS'};
 if(req.method==='OPTIONS'){res.writeHead(204,headers);res.end();return;}
 if(req.url==='/test/requests'){res.writeHead(200,headers);res.end(JSON.stringify(calls));return;}
 const name=req.url.split('/').at(-1);calls.push({method:req.method,path:req.url});
 if(req.method!=='GET'||!allowed.has(name)){res.writeHead(403,headers);res.end('{}');return;}
 try{const output=db.sql(`set role anon;select public.${name}();reset role;`).split('\n').find(s=>s.startsWith('{'));res.writeHead(200,headers);res.end(output);}
 catch{res.writeHead(500,headers);res.end('{}');}
});
server.listen(3198,'127.0.0.1',()=>console.log('SYNTHETIC backend ranking QA: http://127.0.0.1:3198'));
let stopped=false;function stop(){if(stopped)return;stopped=true;server.close();db.cleanup();process.exit();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
