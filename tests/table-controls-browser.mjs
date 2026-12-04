// Local-only UI fixture: serves real pages/components, synthetic public GETs.
// No credentials, session, production connection, mutation or database.
import http from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicFixture} from './fantasy-public-fixture.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),port=3196;
const ranking={schema_version:1,season:'CJ7',server_now:'2026-10-19T17:00:00Z',round_number:1,partial:{revision:1,matches:2,total_matches:3,maps:4,collected_at:'2026-10-19T16:15:08Z'},rows:['Equipe de nome longo','Outro time','Terceiro'].map((username,i)=>({username,official_position:i+1,official_points:0,official_patrimony:90,partial_position:i+1,round_points:4.1-i,partial_points:4.1-i,estimated_patrimony:91.5-i,estimated_variation:1.5-i}))};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
http.createServer((req,res)=>{
 const path=new URL(req.url,`http://127.0.0.1:${port}`).pathname;
 const json=value=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 if(path==='/fantasy/config.local.json')return json({url:`http://127.0.0.1:${port}`,publishableKey:'synthetic-ui-fixture'});
 if(path==='/rest/v1/rpc/fantasy_public_stats')return json(publicFixture(2));
 if(path==='/rest/v1/rpc/fantasy_public_ranking')return json(ranking);
 if(path==='/rest/v1/rpc/fantasy_public_athlete_projection')return json({schema_version:1,season:'CJ7',round_number:2,partial:null,rows:[]});
 if(path==='/api/seasons'){const seasons=JSON.parse(readFileSync(resolve(root,'data/portal-seasons.json')));return json({success:true,data:{seasons:Object.fromEntries(seasons.map(s=>[s.key,s]))}});}
 let file=resolve(root,`.${decodeURIComponent(path)}`);
 if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
 try{if(statSync(file).isDirectory())file=resolve(file,'index.html');res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(readFileSync(file));}
 catch{res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log(`SYNTHETIC control QA only: http://127.0.0.1:${port}`));
