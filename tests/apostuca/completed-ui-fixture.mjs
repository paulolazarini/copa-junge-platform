// UI-only, loopback fixture. No database, external API, mutations or real identities.
import http from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),port=4371;
let mode='normal',delay=0;const commands=[];
const date=new Date(Date.now()+86400000).toISOString();
const outcomes=['creator','taker','draw','inconclusive','cancelled',null,null,null];
const make=(i)=>{const id=`30000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,term={id:id.replace('30000000','40000000'),kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:`Confronto sintético ${i+1} · confirmação bilateral ou Admin`,criterion:'Conferir somente o resultado sintético; nenhuma aposta real.',closes_at:date,creator_outcome:'Alfa vence',taker_outcome:'Beta vence',creator_due:'7',taker_due:'3',base:null,odds:null,pricing_mode:'fixed'};return{id,kind:'free',state:i===7?'cancelled':'accepted',creator:{username:'proponente_nome_longo',avatar:'https://avatars.steamstatic.com/synthetic-completed.jpg'},taker:{username:'aceitante_nome_longo',avatar:null},is_creator:false,is_taker:false,mine:false,match:{closes_at:date},original_term_id:term.id,agreed_term_id:term.id,created_at:date,accepted_at:date,cancelled_reason:i===7?'Cancelamento sintético para QA':null,terms:[term],events:[],result:i<5?{status:'final',outcome:outcomes[i]}:null};};
const base=outcomes.map((_,i)=>make(i));
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,`http://127.0.0.1:${port}`),json=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v));};
 if(url.pathname==='/test/mode'){mode=url.searchParams.get('mode')||'normal';delay=Number(url.searchParams.get('delay')||0);json({mode,delay});return;}
 if(url.pathname==='/test/commands'){json(commands);return;}
 if(url.pathname==='/apostuca/config.local.json'){json({url:`http://127.0.0.1:${port}`,publishableKey:'synthetic-public-local'});return;}
 if(url.pathname.startsWith('/rest/v1/rpc/')){
  let body='';for await(const chunk of req)body+=chunk;
  const path=url.pathname,actor=req.headers.authorization==='Bearer synthetic-1';
  if(path.endsWith('apostuca_state')){
   const responseMode=mode,responseDelay=delay;await new Promise(r=>setTimeout(r,responseDelay));
   if(responseMode==='error'){json({message:'Falha sintética de consulta'},503);return;}
   const proposals=responseMode==='empty'?[]:base.map((p,i)=>{const v={...p,is_creator:actor,mine:actor};if(responseMode==='legacy')delete v.result;return v;});
   json({enabled:responseMode!=='maintenance',server_now:new Date().toISOString(),matches:[],proposals:responseMode==='maintenance'?[]:proposals});return;
  }
  if(path.endsWith('apostuca_results_overview')){json({is_admin:false,items:actor?base.slice(0,7).map((p,i)=>({proposal_id:p.id,status:i<5?'final':i===5?'pending':'disputed',outcome:i<5?outcomes[i]:null})):[]});return;}
  if(path.endsWith('apostuca_public_proposal')){const id=JSON.parse(body).p_id;json({enabled:true,server_now:new Date().toISOString(),proposal:base.find(p=>p.id===id)||null});return;}
  if(path.endsWith('apostuca_command')||path.endsWith('apostuca_result_command')){commands.push({path,body});json({message:'Fixture não permite mutações'},400);return;}
  json({unread_count:0,items:[]});return;
 }
 if(url.pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
 const file=resolve(root,'.'+(url.pathname==='/apostuca'||url.pathname==='/apostuca/'?'/apostuca/index.html':url.pathname));
 if(!file.startsWith(root)||!existsSync(file)){res.writeHead(404);res.end();return;}
 try{const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'}[extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime});res.end(readFileSync(file));}catch{res.writeHead(404);res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log(`Synthetic UI fixture: http://127.0.0.1:${port}; no database or production access`));
process.on('SIGINT',()=>server.close());process.on('SIGTERM',()=>server.close());
