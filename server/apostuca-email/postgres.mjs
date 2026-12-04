import {createEmailStore} from './adapter.mjs';
// Driver injected by the Deno entrypoint (pinned npm:postgres); no global pool or URL logging.
export function createPostgresStoreFactory({postgres,getEnv}){
 return async()=>{
  const url=getEnv('SUPABASE_DB_URL');
  if(typeof url!=='string'||!/^postgres(?:ql)?:\/\//.test(url))throw Error('database_not_configured');
  const sql=postgres(url,{ssl:{rejectUnauthorized:true},max:1,prepare:false,connect_timeout:5,idle_timeout:2,max_lifetime:60,
   connection:{application_name:'apostuca-email',statement_timeout:5000}});
  return {store:createEmailStore(async(statement,args)=>({rows:await sql.unsafe(statement,args)})),close:()=>sql.end({timeout:1})};
 };
}
