// Backend PostgreSQL descartável. Somente IDs, sessões e propostas sintéticos.
import http from'node:http';import{readFileSync,writeFileSync,rmSync}from'node:fs';
import{startDatabase,seed,userIds,commandSQL,jsonResult,asUser,quote}from'./db-harness.mjs';
const db=startDatabase({fixed:true}),config=new URL('../../apostuca/config.local.json',import.meta.url),calls=[];let server,closed=false;
function cleanup(){if(closed)return;closed=true;server?.close();rmSync(config,{force:true});db.cleanup();}
process.on('SIGINT',()=>{cleanup();process.exit(0)});process.on('SIGTERM',()=>{cleanup();process.exit(0)});
try{
 seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');for(const f of['notifications','exclusive-invites','email-preparation'])db.sql(readFileSync(new URL(`../../supabase/migrate-apostuca-${f}.sql`,import.meta.url),'utf8'));db.sql(readFileSync(new URL('../../supabase/apostuca-email-invites.template.sql',import.meta.url),'utf8'));for(const f of['public-proposal','results','meter'])db.sql(readFileSync(new URL(`../../supabase/migrate-apostuca-${f}.sql`,import.meta.url),'utf8'));
 const[a,b,c]=userIds,admin='10000000-0000-4000-8000-000000000099';db.sql(`insert into auth.users(id,email,raw_user_meta_data)values('${admin}','admin@example.com','{"username":"admin_sintetico"}')`);
 const cmd=(u,action,payload)=>jsonResult(db.sql(commandSQL(u,action,{...payload,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));
 const rc=(u,action,payload)=>jsonResult(db.sql(asUser(u,`select public.apostuca_result_command(${quote(action)},${quote(JSON.stringify(payload))}::jsonb,'${crypto.randomUUID()}')`)));
 const items=[];for(let i=0;i<5;i++){const p=cmd(a,'create',{kind:'free',contract_version:'pastries-fixed-quantities-v5',statement:['Equipe Alfa vence o confronto sintético','Mais de dois mapas na série sintética','Melhor desempenho na rodada sintética','Empate no confronto de demonstração','Proposta de teste ainda em aberto'][i],criterion:'Conferir somente o placar sintético local. Não existe resultado real.',closes_at:new Date(Date.now()+86400000).toISOString(),taker_quantity:'3',creator_quantity:'2'});items.push(p);if(i===4)continue;if(i===0){const o=cmd(c,'counter',{proposal_id:p.proposal_id,term_id:p.term_id,taker_quantity:'99',creator_quantity:'88',statement:'Contraproposta privada de teste não aceita',criterion:'Critério privado sintético sem acesso de terceiros.',closes_at:new Date(Date.now()+3600000).toISOString()});cmd(a,'reject',{proposal_id:p.proposal_id,term_id:o.term_id});}cmd(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id});if(i>0){const r=rc(a,'propose',{proposal_id:p.proposal_id,outcome:i===3?'draw':'creator',reason:'Resultado sintético para validar a interface local.'});if(i===2)rc(b,'dispute',{proposal_id:p.proposal_id,result_id:r.result_id,reason:'Dúvida sintética para revisão do Admin local.'});if(i===3)rc(b,'confirm',{proposal_id:p.proposal_id,result_id:r.result_id});}}
 const tokens={'synthetic-1':a,'synthetic-2':b,'synthetic-3':c,'synthetic-admin':admin};
 server=http.createServer(async(req,res)=>{res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:4357');res.setHeader('Access-Control-Allow-Headers','Content-Type,apikey,Authorization');res.setHeader('Access-Control-Allow-Methods','POST,GET,OPTIONS');res.setHeader('Content-Type','application/json');if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}let body='';for await(const chunk of req)body+=chunk;
  const u=tokens[req.headers.authorization?.replace('Bearer ','')]||null;
  try{if(req.url==='/test/state'){res.end(JSON.stringify({items,calls}));return;}if(req.url==='/auth/v1/user'){res.end(JSON.stringify({id:u,email:u===admin?'admin@example.com':'synthetic@example.invalid',user_metadata:{username:'QA'}}));return;}
   const x=body?JSON.parse(body):{};let sql;const rpc=req.url?.split('/').at(-1);switch(rpc){
    case'apostuca_public_proposal':sql=`select public.apostuca_public_proposal(${quote(x.p_id)})`;break;
    case'apostuca_state':sql='select public.apostuca_state()';break;
    case'apostuca_meter':sql=`select public.apostuca_meter(${quote(x.p_edition)})`;break;
    case'apostuca_results_overview':sql='select public.apostuca_results_overview()';break;
    case'apostuca_result_queue':sql=`select public.apostuca_result_queue(${x.p_before?quote(x.p_before):'null'},${x.p_before_id?quote(x.p_before_id):'null'})`;break;
    case'apostuca_result_detail':sql=`select public.apostuca_result_detail(${quote(x.p_proposal_id)})`;break;
    case'apostuca_result_command':calls.push({rpc,actor:u,args:x});sql=`select public.apostuca_result_command(${quote(x.p_action)},${quote(JSON.stringify(x.p_payload))}::jsonb,${quote(x.p_request_key)})`;break;
    case'apostuca_notifications':sql='select public.apostuca_notifications()';break;
    case'apostuca_notification_read':sql=`select to_jsonb(public.apostuca_notification_read(${quote(x.p_id)},${x.p_read===true?'true':'false'}))`;break;
    default:res.end(JSON.stringify({items:[],unread_count:0}));return;
   }
   const output=db.sql(asUser(u,sql));let result;try{result=jsonResult(output);}catch{result=JSON.parse(output.split('\n').at(-1));}res.end(JSON.stringify(result));
  }catch(error){res.writeHead(400);res.end(JSON.stringify({message:error.message}));}
 });
 writeFileSync(config,JSON.stringify({url:'http://127.0.0.1:4358',publishableKey:'synthetic-public-local'}));server.listen(4358,'127.0.0.1',()=>console.log('Fixture sintética PostgreSQL pronta em4358; sem produção.'));
}catch(error){cleanup();throw error;}
