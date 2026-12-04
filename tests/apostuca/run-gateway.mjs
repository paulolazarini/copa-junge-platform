// Disposable LOCAL gateway using already-cached images. Never pulls or installs.
// Generates only internal test credentials, never prints them, and always tears down its project.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {randomBytes,createHmac,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {createApostucaClient} from '../../services/apostuca.js';
const dir=mkdtempSync('/tmp/apostuca-gateway-'), project=`apostuca-gateway-${process.pid}`;
const base='http://127.0.0.1:54371';
const password=randomBytes(24).toString('hex'), jwtSecret=randomBytes(32).toString('hex');
const userPassword=randomBytes(18).toString('hex');
const secrets=[password,jwtSecret,userPassword];
const sanitize=s=>secrets.reduce((text,value)=>text.replaceAll(value,'[redacted-local-test]'),String(s)).replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[redacted-test-jwt]');
function sign(payload){const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),b=Buffer.from(JSON.stringify(payload)).toString('base64url');return `${h}.${b}.${createHmac('sha256',jwtSecret).update(`${h}.${b}`).digest('base64url')}`;}
const publicKey=sign({role:'anon',iss:'supabase',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600});
secrets.push(publicKey);
const compose={services:{
 db:{image:'pgvector/pgvector:pg16',pull_policy:'never',environment:{POSTGRES_USER:'postgres',POSTGRES_PASSWORD:password,POSTGRES_DB:'postgres'},tmpfs:['/var/lib/postgresql/data:rw,size=512m'],healthcheck:{test:['CMD-SHELL','pg_isready -U postgres'],interval:'1s',timeout:'3s',retries:30}},
 auth:{image:'public.ecr.aws/supabase/gotrue:v2.197.0',pull_policy:'never',depends_on:{db:{condition:'service_healthy'}},environment:{GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:base,GOTRUE_SITE_URL:'http://127.0.0.1:4317',GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgres://supabase_auth_admin:${password}@db:5432/postgres`,GOTRUE_JWT_SECRET:jwtSecret,GOTRUE_JWT_EXP:'120',GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_DISABLE_SIGNUP:'false',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true',GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED:'true',GOTRUE_LOG_LEVEL:'warn'}},
 rest:{image:'public.ecr.aws/supabase/postgrest:v16.4',pull_policy:'never',depends_on:{db:{condition:'service_healthy'}},environment:{PGRST_DB_URI:`postgres://authenticator:${password}@db:5432/postgres`,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:jwtSecret,PGRST_OPENAPI_MODE:'disabled',PGRST_LOG_LEVEL:'warn'}},
 gateway:{image:'public.ecr.aws/supabase/kong:2.8.1',pull_policy:'never',depends_on:['auth','rest'],networks:['default','frontend'],ports:['127.0.0.1:54371:8000'],volumes:[`${dir}/kong.json:/tmp/kong.json:ro`],environment:{KONG_DATABASE:'off',KONG_DECLARATIVE_CONFIG:'/tmp/kong.json',KONG_PROXY_LISTEN:'0.0.0.0:8000',KONG_ADMIN_LISTEN:'off',KONG_PROXY_ACCESS_LOG:'off',KONG_LOG_LEVEL:'error'}}
},networks:{default:{internal:true},frontend:{}}};
writeFileSync(`${dir}/compose.json`,JSON.stringify(compose),{mode:0o600});
writeFileSync(`${dir}/kong.json`,JSON.stringify({_format_version:'2.1',services:[{name:'auth',url:'http://auth:9999/',routes:[{name:'auth',paths:['/auth/v1/'],strip_path:true}]},{name:'rest',url:'http://rest:3000/',routes:[{name:'rest',paths:['/rest/v1/'],strip_path:true}]}]}),{mode:0o644});
function docker(args,input){const result=spawnSync('docker',['compose','-p',project,'-f',`${dir}/compose.json`,...args],{encoding:'utf8',input,maxBuffer:2*1024*1024});if(result.status!==0)throw new Error(sanitize(result.stderr||result.stdout));return result.stdout;}
function sql(query){return docker(['exec','-T','db','psql','-U','postgres','-d','postgres','-X','-q','-v','ON_ERROR_STOP=1','-At','-f','-'],query).trim();}
async function http(path,{method='POST',body,token=publicKey,headers={}}={}){const url=new URL(path,base);assert.equal(url.origin,base);const response=await fetch(url,{method,headers:{apikey:publicKey,Authorization:`Bearer ${token}`,'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});let data;try{data=await response.json();}catch{data=null;}return{status:response.status,data};}
async function ready(path,method='GET',body){let last;for(let i=0;i<40;i++){try{last=await http(path,{method,body});if(last.status===200)return;}catch{}await new Promise(resolve=>setTimeout(resolve,500));}throw new Error(`Local readiness failed for ${path}: ${last?.status}`);}
const results=[];
async function check(name,fn){await fn();results.push({name,passed:true});console.log(`PASS: ${name}`);}
let started=false;
try{
 docker(['up','-d','--pull','never','--no-build','--wait','db']);started=true;
 sql(`create role anon nologin;create role authenticated nologin;create role authenticator noinherit login password '${password}';grant anon,authenticated to authenticator;create role supabase_auth_admin noinherit login password '${password}';grant all privileges on database postgres to supabase_auth_admin;create schema if not exists auth authorization supabase_auth_admin;alter role supabase_auth_admin set search_path=auth;
 create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
 alter function auth.uid() owner to supabase_auth_admin;alter function auth.jwt() owner to supabase_auth_admin;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;`);
 docker(['up','-d','--pull','never','--no-build','auth','rest','gateway']);
 await ready('/auth/v1/health');
 // GoTrue's base Auth migration may install the legacy per-claim helper.
 // Restore the canonical JSON-claims-compatible Supabase helper for PostgREST 16.
 sql(`create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid$$;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;`);
 sql(readFileSync(new URL('../../supabase/migrate-apostuca.sql',import.meta.url),'utf8'));
 sql(readFileSync(new URL('../../supabase/migrate-apostuca-open-odds.sql',import.meta.url),'utf8'));
 const matchId='30000000-0000-4000-8000-000000000001';
 sql(`update apostuca_private.settings set enabled=true;insert into apostuca_private.matches(id,title,starts_at,closes_at,outcomes)values('${matchId}','Alfa × Beta · GATEWAY TEST',clock_timestamp()+interval '2 days',clock_timestamp()+interval '1 day',array['Alfa vence','Beta vence']);notify pgrst,'reload schema';`);
 await ready('/rest/v1/rpc/apostuca_state','POST',{});
 let alpha,beta;
 await check('real GoTrue signup/password login creates only synthetic users',async()=>{
  const a=await http('/auth/v1/signup',{body:{email:'alfa@apostuca.example.invalid',password:userPassword,data:{username:'gateway_alfa'}}});assert.equal(a.status,200);assert.ok(a.data.access_token);alpha=a.data;
  const b=await http('/auth/v1/signup',{body:{email:'beta@apostuca.example.invalid',password:userPassword,data:{username:'gateway_beta'}}});assert.equal(b.status,200);assert.ok(b.data.access_token);beta=b.data;
  const login=await http('/auth/v1/token?grant_type=password',{body:{email:'alfa@apostuca.example.invalid',password:userPassword}});assert.equal(login.status,200);alpha=login.data;
 });
 const command=(actor,action,payload,key=randomUUID())=>http('/rest/v1/rpc/apostuca_command',{token:actor.access_token,body:{p_action:action,p_payload:payload,p_request_key:key}});
 const deadline=new Date(Date.now()+3600000).toISOString();
 const terms={kind:'free',statement:'Caiosergio será MVP da rodada 2',criterion:'Usar a publicação oficial de MVP da rodada 2; sem conclusão não há obrigação.',closes_at:deadline,base:'2',odds:'1.5'};
 let proposal;
 await check('gateway denies guest mutations, forged identity and self acceptance',async()=>{
  const guest=await command({access_token:publicKey},'create',terms);assert.ok([401,403].includes(guest.status));assert.equal(guest.data.code,'42501');
  assert.equal((await command(alpha,'create',{...terms,user_id:beta.user.id})).status,400);
  const created=await command(alpha,'create',terms);assert.equal(created.status,200);proposal=created.data;
  assert.equal((await command(alpha,'accept',{proposal_id:proposal.proposal_id,term_id:proposal.term_id})).status,400);
 });
 await check('real PostgREST validates JWT signature and expiration',async()=>{
  const payload=JSON.parse(Buffer.from(alpha.access_token.split('.')[1],'base64url').toString());
  const expired=sign({...payload,exp:Math.floor(Date.now()/1000)-60});
  assert.equal((await http('/rest/v1/rpc/apostuca_state',{token:expired,body:{}})).status,401);
  const parts=alpha.access_token.split('.');parts[1]=Buffer.from(JSON.stringify({...payload,sub:beta.user.id})).toString('base64url');
  assert.equal((await http('/rest/v1/rpc/apostuca_state',{token:parts.join('.'),body:{}})).status,401);
 });
 await check('RPC retries with same key are idempotent and cannot change immutable terms',async()=>{
  const key=randomUUID();const first=await command(beta,'accept',{proposal_id:proposal.proposal_id,term_id:proposal.term_id},key);assert.equal(first.status,200);
  const repeat=await command(beta,'accept',{proposal_id:proposal.proposal_id,term_id:proposal.term_id},key);assert.equal(repeat.status,200);assert.deepEqual(repeat.data,first.data);
  assert.equal((await command(beta,'accept',{proposal_id:proposal.proposal_id,term_id:randomUUID()},key)).status,400);
  assert.equal((await command(alpha,'counter',{proposal_id:proposal.proposal_id,statement:'Mudar o texto depois de aceitar',criterion:'Outro critério para o mesmo evento.',closes_at:deadline,base:'4',odds:'1.5'})).status,400);
  assert.equal(sql(`select count(*) from apostuca_private.events where proposal_id='${proposal.proposal_id}' and kind='accept'`),'1');
 });
 await check('concurrent real authenticated takers produce one acceptance and one audit event',async()=>{
  const gamma=await http('/auth/v1/signup',{body:{email:'gama@apostuca.example.invalid',password:userPassword,data:{username:'gateway_gama'}}});assert.equal(gamma.status,200);
  const created=await command(alpha,'create',terms);assert.equal(created.status,200);const p=created.data;
  const attempts=await Promise.all([command(beta,'accept',{proposal_id:p.proposal_id,term_id:p.term_id}),command(gamma.data,'accept',{proposal_id:p.proposal_id,term_id:p.term_id})]);
  assert.equal(attempts.filter(x=>x.status===200).length,1);assert.equal(attempts.filter(x=>x.status===400).length,1);
  assert.equal(sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
 });
 await check('private schema/tables and private profile fields are not exposed by gateway',async()=>{
  const denied=await http('/rest/v1/proposals',{method:'GET',token:alpha.access_token,headers:{'Accept-Profile':'apostuca_private'}});assert.equal(denied.status,406);
  assert.equal((await http('/rest/v1/users',{method:'GET',token:alpha.access_token})).status,404);
  const state=await http('/rest/v1/rpc/apostuca_state',{body:{}});assert.equal(state.status,200);const row=state.data.proposals.find(p=>p.id===proposal.proposal_id);
  assert.deepEqual(Object.keys(row.creator).sort(),['avatar','username']);assert.equal(row.creator.username,'gateway_alfa');assert.equal(row.taker.username,'gateway_beta');
  const serialized=JSON.stringify(state.data);assert.ok(!serialized.includes(alpha.user.id));assert.ok(!serialized.includes(beta.user.id));assert.ok(!serialized.includes('@apostuca.example.invalid'));
 });
 await check('open odds gateway: both directions, private offers and recipient-only counter acceptance',async()=>{
  for(const side of ['creator','taker']){
   const open={...terms,contract_version:'pastries-open-odds-v4',multiplier_side:side,odds:'3'};delete open.base;
   const created=await command(alpha,'create',open);assert.equal(created.status,200);const p=created.data;
   assert.equal((await command(beta,'accept',{proposal_id:p.proposal_id,term_id:p.term_id})).status,400);
   const offer=await command(beta,'offer',{proposal_id:p.proposal_id,base:'10'});assert.equal(offer.status,200);
   const row=(await http('/rest/v1/rpc/apostuca_state',{token:alpha.access_token,body:{}})).data.proposals.find(x=>x.id===p.proposal_id);
   const term=row.terms.find(t=>t.id===offer.data.term_id);assert.equal(term.taker_due,side==='creator'?'30':'10');assert.equal(term.creator_due,side==='creator'?'10':'30');
   assert.equal((await command(beta,'accept',{proposal_id:p.proposal_id,term_id:term.id})).status,400);
   const counter=await command(alpha,'counter',{proposal_id:p.proposal_id,term_id:term.id,base:'7',odds:'2',multiplier_side:'creator',statement:terms.statement,criterion:terms.criterion,closes_at:deadline});assert.equal(counter.status,200);
   assert.equal((await command(alpha,'accept',{proposal_id:p.proposal_id,term_id:counter.data.term_id})).status,400);
   assert.equal((await command(beta,'accept',{proposal_id:p.proposal_id,term_id:counter.data.term_id})).status,200);
  }
 });
 await check('open odds gateway: competing private offers freeze exactly one agreement',async()=>{
  const gamma=await http('/auth/v1/signup',{body:{email:'delta@apostuca.example.invalid',password:userPassword,data:{username:'gateway_delta'}}});assert.equal(gamma.status,200);
  const open={...terms,contract_version:'pastries-open-odds-v4',multiplier_side:'taker',odds:'3'};delete open.base;
  const created=await command(alpha,'create',open),p=created.data;
  const x=await command(beta,'offer',{proposal_id:p.proposal_id,base:'10'}),y=await command(gamma.data,'offer',{proposal_id:p.proposal_id,base:'20'});assert.equal(x.status,200);assert.equal(y.status,200);
  const anonymous=(await http('/rest/v1/rpc/apostuca_state',{body:{}})).data.proposals.find(row=>row.id===p.proposal_id);assert.equal(anonymous.terms.length,1);
  const mine=(await http('/rest/v1/rpc/apostuca_state',{token:beta.access_token,body:{}})).data.proposals.find(row=>row.id===p.proposal_id);assert.ok(!mine.terms.some(t=>t.id===y.data.term_id));
  assert.equal((await command(gamma.data,'accept',{proposal_id:p.proposal_id,term_id:x.data.term_id})).status,400);
  const results=await Promise.all([command(alpha,'accept',{proposal_id:p.proposal_id,term_id:x.data.term_id}),command(alpha,'accept',{proposal_id:p.proposal_id,term_id:y.data.term_id})]);assert.equal(results.filter(r=>r.status===200).length,1);
  assert.equal(sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='accept'`),'1');
 });
 await check('justified cancellation: accepted participant, private ownership, idempotency and preserved terms',async()=>{
  const outsider=await http('/auth/v1/signup',{body:{email:'outsider@apostuca.example.invalid',password:userPassword,data:{username:'gateway_outsider'}}});assert.equal(outsider.status,200);
  const open={...terms,contract_version:'pastries-open-odds-v4',multiplier_side:'creator',odds:'3'};delete open.base;
  const p=(await command(alpha,'create',open)).data,offer=await command(beta,'offer',{proposal_id:p.proposal_id,base:'10'});assert.equal(offer.status,200);
  assert.equal((await command(beta,'cancel',{proposal_id:p.proposal_id,reason:'Ainda não há acordo.'})).status,400);
  assert.equal((await command(outsider.data,'offer',{proposal_id:p.proposal_id,base:'20'})).status,200);
  assert.equal((await command(alpha,'accept',{proposal_id:p.proposal_id,term_id:offer.data.term_id})).status,200);
  assert.equal((await command(outsider.data,'cancel',{proposal_id:p.proposal_id,reason:'Não participo deste acordo.'})).status,400);
  assert.equal((await command(beta,'cancel',{proposal_id:p.proposal_id,reason:'   '})).status,400);
  const payload={proposal_id:p.proposal_id,reason:'Mudança de planos <img onerror=alert(1)>'},key=randomUUID();
  const cancelled=await command(beta,'cancel',payload,key);assert.equal(cancelled.status,200);assert.deepEqual((await command(beta,'cancel',payload,key)).data,cancelled.data);
  const row=(await http('/rest/v1/rpc/apostuca_state',{token:alpha.access_token,body:{}})).data.proposals.find(row=>row.id===p.proposal_id);assert.equal(row.state,'cancelled');assert.equal(row.agreed_term_id,offer.data.term_id);assert.equal(row.cancelled_by.username,'gateway_beta');assert.equal(row.cancelled_reason,payload.reason);assert.equal(row.taker.username,'gateway_beta');assert.equal(row.terms.find(t=>t.id===offer.data.term_id).taker_due,'30');
  for(const token of [publicKey,outsider.data.access_token]){const hidden=(await http('/rest/v1/rpc/apostuca_state',{token,body:{}})).data.proposals.find(row=>row.id===p.proposal_id);assert.equal(hidden.state,'cancelled');assert.equal(hidden.cancelled_reason,payload.reason);if(token===publicKey)assert.equal(hidden.terms.length,2);}
  const mine=(await http('/rest/v1/rpc/apostuca_state',{token:beta.access_token,body:{}})).data.proposals.find(row=>row.id===p.proposal_id);assert.equal(mine.cancelled_reason,payload.reason);
  assert.equal(sql(`select count(*) from apostuca_private.events where proposal_id='${p.proposal_id}' and kind='cancel'`),'1');
 });
 await check('real GoTrue refresh recovers an expired client token on configured local gateway',async()=>{
  const payload=JSON.parse(Buffer.from(alpha.access_token.split('.')[1],'base64url').toString());const expired=sign({...payload,exp:Math.floor(Date.now()/1000)-60});
  const store=new Map([['cj7_supabase_auth_session',JSON.stringify({user:alpha.user,access_token:expired,refresh_token:alpha.refresh_token,expires_at:Date.now()-60000})]]);
  globalThis.localStorage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
  const client=createApostucaClient({url:base,publishableKey:publicKey});const response=await client.state();assert.ok(response.proposals.some(p=>p.is_creator));
  const current=JSON.parse(store.get('cj7_supabase_auth_session'));assert.notEqual(current.access_token,expired);alpha={...alpha,...current};
  await client.auth.logout();assert.equal(store.get('cj7_supabase_auth_session'),undefined);
  const revoked=await http('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:current.refresh_token}});assert.ok([400,401].includes(revoked.status));
  delete globalThis.localStorage;
 });
 writeFileSync(new URL('../../docs/apostuca/open-odds-gateway-evidence.json',import.meta.url),JSON.stringify({environment:'Disposable loopback-only Docker stack; cached images; PostgreSQL + GoTrue + PostgREST + Kong; synthetic users only',images:{postgres:'pgvector/pgvector:pg16',auth:'public.ecr.aws/supabase/gotrue:v2.197.0',rest:'public.ecr.aws/supabase/postgrest:v16.4',gateway:'public.ecr.aws/supabase/kong:2.8.1'},results,limitations:['JWT expiration case uses a deliberately expired token signed only with the disposable local test key.','No production environment, real account, external email, payment or result settlement was used.']},null,2)+'\n');
 console.log(`Gateway checks passed: ${results.length}`);
}catch(error){console.error(sanitize(error.stack||error));try{console.error(sanitize(docker(['logs','--no-color','--tail','16','auth','rest','gateway'])).split('\n').map(line=>line.length>1000?line.slice(0,150)+' … '+line.slice(-450):line).join('\n'));}catch{}process.exitCode=1;}
finally{delete globalThis.localStorage;if(started){try{docker(['down','--volumes','--remove-orphans']);}catch(error){console.error(sanitize(error.message));process.exitCode=1;}}rmSync(dir,{recursive:true,force:true});}
