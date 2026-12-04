import {createHash,timingSafeEqual} from 'node:crypto';
import {GATE,isCopaJungeSender} from './delivery.mjs';
import {runWorker} from './worker.mjs';
import {createResendTransport} from './resend.mjs';
import {createWebhookHandler} from './webhook.mjs';

const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const digest=value=>createHash('sha256').update(value).digest();
// Dedicated 256-bit random token, stored ONLY in function secrets and the cron's Vault entry.
// It authorizes this fixed worker operation, never Supabase APIs, arbitrary SQL or data reads.
// User JWTs, anon/publishable keys, request body and caller-supplied SQL have no authority.
export function authorizedWorker(request,expected){
 const auth=request.headers.get('authorization');
 if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected)||!auth||!/^Bearer [a-f0-9]{64}$/.test(auth))return false;
 return timingSafeEqual(digest(auth.slice(7)),digest(expected));
}

export function createWorkerHttpHandler({getEnv,openStore}){
 let busy=false;
 return async request=>{
  if(request.method!=='POST')return reply(405,{error:'method_not_allowed'});
  if(!authorizedWorker(request,getEnv('APOSTUCA_EMAIL_WORKER_TOKEN')))return reply(401,{error:'unauthorized'});
  // No database, Resend configuration or network access while the reviewed code gate is OFF.
  if(!GATE.enabled)return reply(200,{state:'disabled',sent:0});
  if(busy)return reply(429,{error:'worker_busy'});
  busy=true;let connection;
  try{
   const from=getEnv('APOSTUCA_EMAIL_FROM');
   if(!isCopaJungeSender(from))return reply(503,{error:'sender_not_configured'});
   connection=await openStore();
   const transport=createResendTransport({getApiKey:()=>getEnv('RESEND_API_KEY')});
   await connection.store.purge();
   const deadline=Date.now()+30000;let processed=0;
   // Fixed small batch; ignores body/query parameters. Leases protect across instances.
   for(let i=0;i<3&&Date.now()<deadline;i++){
    const result=await runWorker({store:connection.store,transport,from});
    if(result.state==='idle')break;
    processed++;
   }
   return reply(200,{state:'completed',processed});
  }catch{return reply(503,{error:'worker_unavailable'});}
  finally{try{await connection?.close();}catch{}busy=false;}
 };
}

export function createWebhookHttpHandler({getEnv,openStore}){
 return async request=>{
  if(request.method!=='POST')return new Response(null,{status:405});
  const secret=getEnv('RESEND_WEBHOOK_SECRET');
  if(typeof secret!=='string'||!secret.startsWith('whsec_'))return new Response(null,{status:503});
  // Lazy persistence: the existing handler verifies raw signature BEFORE opening the DB.
  const store={async webhook(event){let connection;try{connection=await openStore();await connection.store.webhook(event);}finally{await connection?.close();}}};
  return createWebhookHandler({store,secret})(request);
 };
}
