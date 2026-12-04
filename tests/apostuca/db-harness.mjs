import {spawnSync,spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,appendFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export function startDatabase({upgrade=true,fixed=false}={}){
 const bin=process.env.APOSTUCA_PG_BIN||'/opt/homebrew/opt/postgresql@16/bin';
 const dir=mkdtempSync(path.join(os.tmpdir(),'apostuca-synthetic-'));
 const port=20000+process.pid%30000;
 function run(command,args,input){const r=spawnSync(path.join(bin,command),args,{input,encoding:'utf8',maxBuffer:8*1024*1024});if(r.status!==0)throw new Error(r.stderr||r.stdout);return r.stdout;}
 const args=['-X','-q','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-At'];
 const sql=query=>run('psql',[...args,'-c',query]).trim();
 function asyncSQL(query){return new Promise(resolve=>{const p=spawn(path.join(bin,'psql'),[...args,'-c',query]);let output='';p.stdout.on('data',d=>output+=d);p.stderr.on('data',d=>output+=d);p.on('close',code=>resolve({code,output}));});}
 // Disposable cluster only: keep memory small and avoid parallel-worker DSM allocations.
 run('initdb',['-D',path.join(dir,'data'),'-A','trust','--no-instructions',
  '-c','shared_buffers=16MB','-c','max_connections=20','-c','max_parallel_workers=0','-c','dynamic_shared_memory_type=mmap']);
 run('pg_ctl',['-D',path.join(dir,'data'),'-l',path.join(dir,'postgres.log'),'-o',`-k ${dir} -p ${port} -c listen_addresses=''`,'-w','start']);
 const pid=Number(readFileSync(path.join(dir,'data','postmaster.pid'),'utf8').split('\n')[0]);
 const ipc=()=>{const output=spawnSync('/usr/bin/ipcs',['-m','-a'],{encoding:'utf8'}).stdout||'';return output.split('\n').filter(line=>line.startsWith('m ')).map(line=>line.trim().split(/\s+/)).filter(parts=>Number(parts[10])===pid).map(parts=>({id:parts[1],key:parts[2],attachments:Number(parts[8])}));};
 const segment=ipc();const audit=event=>{if(process.env.APOSTUCA_DB_AUDIT)appendFileSync(process.env.APOSTUCA_DB_AUDIT,JSON.stringify({event,at:new Date().toISOString(),dir,pid,segments:event==='start'?segment:ipc()})+'\n');};audit('start');
 let cleaned=false;
 const cleanup=()=>{if(cleaned)return;run('pg_ctl',['-D',path.join(dir,'data'),'-m','fast','-w','stop']);cleaned=true;audit('stop');rmSync(dir,{recursive:true,force:true});};
 try{
 sql(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
 grant usage on schema auth to anon,authenticated; grant execute on all functions in schema auth to anon,authenticated;`);
 run('psql',[...args,'-f','-'],readFileSync(new URL('../../supabase/migrate-apostuca.sql',import.meta.url),'utf8'));
 if(upgrade)run('psql',[...args,'-f','-'],readFileSync(new URL('../../supabase/migrate-apostuca-open-odds.sql',import.meta.url),'utf8'));
 if(fixed)run('psql',[...args,'-f','-'],readFileSync(new URL('../../supabase/migrate-apostuca-fixed-quantities.sql',import.meta.url),'utf8'));
 }catch(e){cleanup();throw e;}
 return{sql,asyncSQL,cleanup,dir};
}
export const userIds=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003'];
export const matchId='20000000-0000-4000-8000-000000000001';
export const originalTerms={match_id:matchId,creator_outcome:'Equipe Alfa vence',taker_outcome:'Equipe Beta vence',base:'2',odds:'1.5'};
export const quote=value=>`'${String(value).replaceAll("'","''")}'`;
export function asUser(id,sql,claims={}){return `begin;select set_config('request.jwt.claim.sub',${quote(id||'')},true);select set_config('request.jwt.claims',${quote(JSON.stringify(claims))},true);set local role ${id?'authenticated':'anon'};${sql};commit;`;}
export function commandSQL(id,action,payload,key=crypto.randomUUID()){return asUser(id,`select public.apostuca_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,${quote(key)}::uuid)`);}
export function jsonResult(output){return JSON.parse(output.split('\n').filter(line=>line.startsWith('{')).at(-1));}
export function seed(db){db.sql(`update apostuca_private.settings set enabled=true;insert into auth.users(id,email,raw_user_meta_data) values ${userIds.map((id,i)=>`(${quote(id)},'synthetic-${i}@example.invalid',${quote(JSON.stringify({username:['teste_alfa','teste_beta','teste_gama'][i],steam_avatar_url:'https://avatars.steamstatic.com/synthetic.jpg'}))})`).join(',')};insert into apostuca_private.matches(id,title,starts_at,closes_at,outcomes) values('${matchId}','Equipe Alfa × Equipe Beta · TESTE',clock_timestamp()+interval '2 days',clock_timestamp()+interval '1 day',array['Equipe Alfa vence','Equipe Beta vence']);`);}
