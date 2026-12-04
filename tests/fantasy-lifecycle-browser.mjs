// Local synthetic fixture only. No production connection, credentials or database.
import http from 'node:http';import{readFileSync,statSync}from'node:fs';import{resolve,extname}from'node:path';import{fileURLToPath}from'node:url';import{publicFixture}from'./fantasy-public-fixture.mjs';
const root=resolve(fileURLToPath(new URL('../',import.meta.url))),port=Number(process.env.PORT||3199),catalog=JSON.parse(readFileSync(resolve(root,'data/fantasy-cj7-v3.json'))).players;
const requests=[];let pending=0;const waiters=[];
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,`http://localhost:${port}`),path=url.pathname;requests.push({method:req.method,path});
 const json=value=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 if(path==='/test/requests')return json(requests);
 if(path==='/test/status')return json({pending});
 if(path==='/test/drain'){if(pending)waiters.push(()=>json({pending:0}));else json({pending:0});return;}
 if(path==='/test/preload'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<script type="module">import "/services/fantasy-public.js";window.legacyLoaded=true;</script>');return;}
 if(path==='/services/fantasy-public.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'public,max-age=31536000,immutable'});res.end('export const loadFantasyPublicStats=async()=>({legacy:true});');return;}
 if(path==='/fantasy/config.local.json')return json({url:`http://localhost:${port}`,publishableKey:'synthetic-ui-fixture'});
 if(path==='/api/seasons'){const seasons=JSON.parse(readFileSync(resolve(root,'data/portal-seasons.json')));return json({success:true,data:{seasons:Object.fromEntries(seasons.map(s=>[s.key,s]))}});}
 if(path.startsWith('/rest/v1/rpc/')){
  const data=publicFixture();data.players=catalog.map(p=>({player_key:p.player_key,nickname:p.nickname,real_team:p.real_team,pot:p.pot,initial_price:p.price,current_price:p.price}));data.history=[];
  const result=path.endsWith('fantasy_public_stats')?data:path.endsWith('fantasy_public_ranking')?{schema_version:1,season:'CJ7',server_now:new Date().toISOString(),round_number:1,partial:null,rows:[]}:path.endsWith('fantasy_public_athlete_projection')?{schema_version:1,season:'CJ7',round_number:1,partial:null,rows:[]}:null;
  if(!result){res.writeHead(404);res.end();return;}
  pending++;setTimeout(()=>{json(result);if(--pending===0)for(const resolve of waiters.splice(0))resolve();},500);return;
 }
 let file=resolve(root,'.'+decodeURIComponent(path));if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}
 try{
  if(path.startsWith('/fantasy'))file=resolve(root,'fantasy/index.html');
  if(statSync(file).isDirectory())file=resolve(file,'index.html');
  let body=readFileSync(file);
  if(file.endsWith('/fantasy/index.html')){
   let html=body.toString().replace(/<script\b[^>]*src="(?:https:\/\/browser\.sentry-cdn\.com\/[^\"]+|\/services\/sentry-init\.js)"[^>]*><\/script>/g,'');
   if(url.searchParams.get('remove')==='before')html=html.replace(/(<script type="module" src="[^"]*fantasy-entry-[^"]+">)/,'<script>document.getElementById("fantasy-main")?.remove();</script>$1');
   body=Buffer.from(html);
  }
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log(`Synthetic lifecycle fixture http://localhost:${port}`));
process.on('SIGINT',()=>server.close(()=>process.exit()));process.on('SIGTERM',()=>server.close(()=>process.exit()));
