// Local-only synthetic API backed by an ephemeral PostgreSQL instance.
// No production URLs, real identities or actual proposals are used.
import http from 'node:http';
import {writeFileSync,rmSync,readFileSync} from 'node:fs';
import {startDatabase,seed,userIds,asUser,commandSQL,jsonResult,quote} from './db-harness.mjs';
import {installSources,installCentral} from '../notifications/source-fixture.mjs';
if(process.env.APOSTUCA_INVITES_TEST==='1'&&(process.env.APOSTUCA_FIXED_TEST!=='1'||process.env.PORTAL_NOTIFICATIONS_TEST!=='1'))throw Error('Invite QA requires fixed and central-notification fixtures.');
const db=startDatabase({fixed:process.env.APOSTUCA_FIXED_TEST==='1'});
let publicSources;
try{
seed(db);
if(process.env.PORTAL_NOTIFICATIONS_TEST==='1'){publicSources=installSources(db);installCentral(db);db.sql(`insert into fantasy_private.admins values('${userIds[0]}')`);}
if(process.env.APOSTUCA_NOTIFICATIONS_TEST==='1'&&!publicSources)db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-notifications.sql',import.meta.url),'utf8'));
if(process.env.APOSTUCA_INVITES_TEST==='1'){db.sql(readFileSync(new URL('../../supabase/migrate-apostuca-exclusive-invites.sql',import.meta.url),'utf8'));db.sql('update apostuca_private.invite_limits set per_author_day=100,per_pair_day=10,pair_cooldown_seconds=1');}
}catch(error){db.cleanup();throw error;}
const port=Number(process.env.APOSTUCA_API_PORT||4318);
const configPath=new URL('../../apostuca/config.local.json',import.meta.url);
writeFileSync(configPath,JSON.stringify({url:`http://127.0.0.1:${port}`,publishableKey:'synthetic-public-local'}));
function userFromRequest(req){const token=req.headers.authorization?.replace('Bearer ','');const match=/^synthetic-([123])$/.exec(token||'');return match?userIds[Number(match[1])-1]:null;}
let failNextCommand=false,logoutCalls=0;
const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin',process.env.APOSTUCA_WEB_ORIGIN||'http://127.0.0.1:4317');res.setHeader('Access-Control-Allow-Headers','Content-Type,apikey,Authorization');res.setHeader('Access-Control-Allow-Methods','POST,GET,OPTIONS');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 res.setHeader('Content-Type','application/json');
 let body='';for await(const chunk of req)body+=chunk;
 try{const payload=body?JSON.parse(body):{};const u=userFromRequest(req);let result;
 if(publicSources&&req.url==='/test/counters')result={logoutCalls};
 else if(req.url==='/test/fail-next'){failNextCommand=true;result={synthetic:true};}
 else if(publicSources&&req.url==='/rest/v1/rpc/portal_notifications')result=jsonResult(db.sql(asUser(u,`select public.portal_notifications(${payload.p_before?"'"+String(payload.p_before).replaceAll("'","''")+"'::timestamptz":'null'},${payload.p_before_key?"'"+String(payload.p_before_key).replaceAll("'","''")+"'::text":'null'})`)));
 else if(publicSources&&req.url==='/rest/v1/rpc/portal_notification_read')result=db.sql(asUser(u,`select public.portal_notification_read('${String(payload.p_key).replaceAll("'","''")}',${payload.p_read===true})`)).split('\n').at(-1)==='t';
 else if(publicSources&&req.url==='/rest/v1/rpc/fantasy_admin')result=jsonResult(db.sql(asUser(u,`select public.fantasy_admin('open',${Number(payload.p_round)},'{}','${String(payload.p_key).replaceAll("'","''")}','Synthetic global notification test')`)));
 else if(publicSources&&req.url==='/rest/v1/rpc/cj7_pickem_publish_seeds')result=jsonResult(db.sql(asUser(u,`select public.cj7_pickem_publish_seeds('${JSON.stringify(payload.p_seeds).replaceAll("'","''")}')`,{email:u===userIds[0]?publicSources.adminEmail:'synthetic@example.invalid'})));
 else if(req.url==='/rest/v1/rpc/apostuca_notifications')result=jsonResult(db.sql(asUser(u,`select public.apostuca_notifications(${payload.p_before?"'"+String(payload.p_before).replaceAll("'","''")+"'::timestamptz":'null'},${payload.p_before_id?"'"+String(payload.p_before_id).replaceAll("'","''")+"'::uuid":'null'})`)));
 else if(req.url==='/rest/v1/rpc/apostuca_notification_read')result=db.sql(asUser(u,`select public.apostuca_notification_read('${String(payload.p_id).replaceAll("'","''")}'::uuid,${payload.p_read===true})`)).split('\n').at(-1)==='t';
 else if(process.env.APOSTUCA_INVITES_TEST==='1'&&req.url==='/rest/v1/rpc/apostuca_invite_users')result=jsonResult(db.sql(asUser(u,`select public.apostuca_invite_users(${quote(payload.p_query||'')})`)));
 else if(req.url==='/rest/v1/rpc/apostuca_state')result=jsonResult(db.sql(asUser(u,'select public.apostuca_state()')));
 else if(req.url==='/rest/v1/rpc/apostuca_command'){if(failNextCommand){failNextCommand=false;throw new Error('Falha sintética do servidor. Tente novamente.');}if(process.env.APOSTUCA_TEST_DELAY_MS)await new Promise(resolve=>setTimeout(resolve,Number(process.env.APOSTUCA_TEST_DELAY_MS)));result=jsonResult(db.sql(commandSQL(u,payload.p_action,payload.p_payload,payload.p_request_key)));}
 else if(req.url.startsWith('/auth/v1/token')){const i=['alfa@example.invalid','beta@example.invalid','gama@example.invalid'].indexOf(payload.email);if(i<0||payload.password!=='synthetic-test-only')throw new Error('Credenciais sintéticas inválidas.');result={access_token:`synthetic-${i+1}`,refresh_token:'synthetic-refresh',expires_in:3600,user:{id:userIds[i],user_metadata:{username:['teste_alfa','teste_beta','teste_gama'][i]},email:payload.email}};}
 else if(req.url.startsWith('/auth/v1/logout')){logoutCalls++;result={};}
 else{res.writeHead(404);res.end('{}');return;}
 res.end(JSON.stringify(result));}catch(error){res.writeHead(400);res.end(JSON.stringify({message:error.message.split('\n').find(s=>s.includes('ERROR:'))?.split('ERROR:')[1].trim()||error.message}));}
});
server.once('error',error=>{console.error(error.message);rmSync(configPath,{force:true});db.cleanup();process.exit(1);});
server.listen(port,'127.0.0.1',()=>console.log(`Synthetic Apostuca API http://127.0.0.1:${port}; ephemeral database; test accounts alfa/beta/gama@example.invalid`));
function cleanup(){server.close();rmSync(configPath,{force:true});db.cleanup();process.exit(0);}process.on('SIGTERM',cleanup);process.on('SIGINT',cleanup);
