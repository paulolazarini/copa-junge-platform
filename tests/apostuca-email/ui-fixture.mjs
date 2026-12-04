// Synthetic loopback-only UI gateway; no DB/remote auth/Resend. Do not deploy this fixture.
import http from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';
const root=path.resolve(new URL('../..',import.meta.url).pathname),port=Number(process.env.EMAIL_UI_PORT||4537);let enabled=false,invites=false;
const account={id:'10000000-0000-4000-8000-000000000001',email:'synthetic@example.invalid',user_metadata:{username:'teste_alfa'}};
const source=await readFile(path.join(root,'conta/index.html'),'utf8');const header=source.match(/<header class="portal-header">[\s\S]*?<\/header>/)[0],section=source.match(/<section id="apostuca-email-preferences"[\s\S]*?<\/section>/)[0];
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,`http://127.0.0.1:${port}`);
 if(url.pathname==='/'){
  res.setHeader('Content-Type','text/html');res.end(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles/design-system.css"><link rel="stylesheet" href="/styles/dashboard.css"><link rel="stylesheet" href="/styles/account.css"><title>Preferências sintéticas locais</title></head><body>${header}<main class="shell account-shell">${section}</main><script>window.CJ7SupabaseConfig={url:location.origin,publishableKey:'synthetic-public'};localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-1',expires_at:Date.now()+3600000,user:${JSON.stringify(account)}}));</script><script type="module" src="/modules/portal-header.js"></script><script type="module" src="/modules/apostuca-email-account.js"></script></body></html>`);return;
 }
 if(url.pathname==='/rest/v1/rpc/apostuca_email_preferences_with_invites'){
  if(req.headers.authorization!=='Bearer synthetic-1'){res.writeHead(401);res.end('{}');return;}
  let text='';for await(const chunk of req)text+=chunk;const input=JSON.parse(text);
  if(Object.keys(input).some(k=>!['p_enabled','p_version','p_invite_version','p_rules_version'].includes(k))||(input.p_enabled!==null&&typeof input.p_enabled!=='boolean')||(input.p_enabled===true&&(input.p_version!=='apostuca-email-v1'||input.p_invite_version!=='apostuca-email-invites-v1'||input.p_rules_version!=='fictional-points-v1'))){res.writeHead(400);res.end('{}');return;}
  if(typeof input.p_enabled==='boolean'){enabled=input.p_enabled;invites=enabled;}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({enabled,invites_enabled:invites,verified:true,suppressed:false,sending_enabled:false,version:'apostuca-email-v1'}));return;
 }
 if(url.pathname==='/auth/v1/user'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(account));return;}
 if(url.pathname.startsWith('/rest/')){res.setHeader('Content-Type','application/json');res.end('false');return;}
 const target=path.resolve(root,'.'+url.pathname);if(!target.startsWith(root+path.sep)||!/[.](?:js|mjs|css|json|svg|png|webp|woff2?)$/.test(target)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',target.endsWith('.css')?'text/css':/[.]m?js$/.test(target)?'text/javascript':target.endsWith('.svg')?'image/svg+xml':target.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(target));
 }catch{res.writeHead(404);res.end();}});
server.listen(port,'127.0.0.1',()=>console.log(`Synthetic UI on http://127.0.0.1:${port}; no PostgreSQL, no sends`));
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));process.on('SIGINT',()=>server.close(()=>process.exit(0)));
