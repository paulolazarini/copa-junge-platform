// Optional test-only fallback when native macOS PostgreSQL cannot allocate IPC.
// Install @electric-sql/pglite@0.5.10 outside the repo and pass its module file URL.
// This does not replace native PostgreSQL/PostgREST verification before release.
import {Worker} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
export function startWasmDatabase(){
 const memory=new SharedArrayBuffer(8*1024*1024),control=new Int32Array(memory,0,2),bytes=new Uint8Array(memory,8);
 const worker=new Worker(`
  const {parentPort,workerData}=require('node:worker_threads');
  const control=new Int32Array(workerData.memory,0,2),bytes=new Uint8Array(workerData.memory,8);
  let db;
  const ready=import(workerData.module).then(async({PGlite})=>{db=await PGlite.create();});
  parentPort.on('message',async({sql,close})=>{
   let value;
   try{await ready;if(close){await db.close();value={output:''};}else{
    const results=await db.exec(sql);
    const scalar=v=>v===null?'':typeof v==='boolean'?(v?'t':'f'):typeof v==='object'?JSON.stringify(v):String(v);
    value={output:results.flatMap(r=>r.rows.map(row=>Object.values(row).map(scalar).join('|'))).join('\\n')};
   }}catch(error){try{if(db)await db.exec('rollback;reset role;');}catch{}value={error:error.message};}
   const encoded=new TextEncoder().encode(JSON.stringify(value));bytes.set(encoded);Atomics.store(control,1,encoded.length);Atomics.store(control,0,1);Atomics.notify(control,0);
  });
 `,{eval:true,workerData:{memory,module:process.env.APOSTUCA_PGLITE_MODULE}});
 worker.unref();
 function call(message){Atomics.store(control,0,0);worker.postMessage(message);if(Atomics.wait(control,0,0,60000)==='timed-out')throw Error('WASM SQL timeout');const value=JSON.parse(new TextDecoder().decode(bytes.slice(0,Atomics.load(control,1))));if(value.error)throw Error(value.error);return value.output.trim();}
 const sql=query=>call({sql:query});
 const cleanup=()=>{call({close:true});void worker.terminate();};
 try{
  sql(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
  grant usage on schema auth to anon,authenticated;grant execute on all functions in schema auth to anon,authenticated;`);
  for(const name of ['apostuca','apostuca-open-odds','apostuca-fixed-quantities'])sql(readFileSync(new URL(`../../supabase/migrate-${name}.sql`,import.meta.url),'utf8'));
 }catch(error){cleanup();throw error;}
 return{sql,cleanup};
}
