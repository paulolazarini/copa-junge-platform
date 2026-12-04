// Local-only fixture. Every external fetch is synthetic; no email can be sent.
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
const root=process.cwd();
const injection=`<script>
window._authCalls=[];
const localFetch=window.fetch.bind(window);
const fixtureUser={id:'synthetic-user',email:'fixture@example.invalid',user_metadata:{username:'fixture'}};
window.fetch=async(input,init={})=>{
 const u=new URL(input instanceof Request?input.url:input,location.origin);
 if(u.origin===location.origin)return localFetch(input,init);
 window._authCalls.push({path:u.pathname,method:init.method||'GET'});
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 if(u.pathname==='/auth/v1/verify'){
  const body=JSON.parse(init.body);
  if(window._otpFixture==='offline')throw new TypeError('synthetic-offline');
  if(window._otpFixture==='expired'||body.token!=='123456'||body.type!=='recovery')return json({error_code:'otp_expired'},403);
  return json({access_token:'synthetic-otp-session',refresh_token:'synthetic-otp-refresh',expires_in:3600,token_type:'bearer',user:fixtureUser});
 }
 if(u.pathname==='/auth/v1/user')return json(fixtureUser);
 return json([]);
};
</script>`;
http.createServer((req,res)=>{
 let path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!path.startsWith(root+'/')&&path!==root){res.writeHead(403).end();return;}
 try{
  if(statSync(path).isDirectory())path+='/index.html';
  let data=new URL(req.url,'http://localhost').searchParams.has('baseline')&&path.endsWith('/index.html')?execFileSync('git',['show','a66e0b4:index.html']):readFileSync(path);
  const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'}[extname(path)]||'application/octet-stream';
  if(type==='text/html')data=Buffer.from(data.toString().replace('<head>','<head>'+injection));
  res.writeHead(200,{'Content-Type':type});res.end(data);
 }catch{res.writeHead(404).end();}
}).listen(4527,'127.0.0.1',()=>console.log('Synthetic-only fixture http://127.0.0.1:4527'));
