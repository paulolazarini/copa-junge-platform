import assert from 'node:assert/strict';
// Synthetic process-only environment. Deno command grants NO network permission.
Deno.test('real Edge entrypoints load pinned driver; OFF worker and invalid callback cannot connect',async()=>{
 const serve=Deno.serve;let captured;
 const previous=new Map();
 const set=(name,value)=>{previous.set(name,Deno.env.get(name));Deno.env.set(name,value);};
 try{
  set('APOSTUCA_EMAIL_WORKER_TOKEN','b'.repeat(64));
  set('RESEND_WEBHOOK_SECRET','whsec_' + btoa('synthetic-local-only-not-a-secret'));
  Deno.serve=handler=>{captured=handler;return {shutdown:async()=>{}};};
  await import('../../supabase/functions/apostuca-email-worker/index.mjs');
  const worker=captured;const response=await worker(new Request('http://localhost/worker',{method:'POST',headers:{Authorization:'Bearer '+'b'.repeat(64)},body:'{}'}));
  assert.deepEqual(await response.json(),{state:'disabled',sent:0});
  await import('../../supabase/functions/apostuca-email-webhook/index.mjs');
  assert.equal((await captured(new Request('http://localhost/callback',{method:'POST',body:'{}'}))).status,400);
 }finally{
  Deno.serve=serve;for(const [name,value] of previous){if(value===undefined)Deno.env.delete(name);else Deno.env.set(name,value);}
 }
});
