import {readSession,sessionFetch,getSupabaseConfig} from './auth-session.js';
import {validateConfig} from './fantasy.js';
export function createApostucaEmailClient(config=getSupabaseConfig(),options={}){
 const origin=options.origin||globalThis.location?.origin||config.url;config=validateConfig(config,origin);
 const local=h=>['localhost','127.0.0.1','[::1]'].includes(h);
 if(local(new URL(origin).hostname)&&!local(new URL(config.url).hostname))throw Error('Preferências locais exigem banco local.');
 const session=options.session||(()=>readSession(globalThis.localStorage,{refresh:false})),request=options.fetch||globalThis.fetch.bind(globalThis);
 async function preferences(enabled=null){
  const s=session(),owner=s?.user?.id;if(!owner||!s.access_token)throw Error('Entre com sua conta.');
  const guarded=(url,init)=>{if(session()?.user?.id!==owner)throw Error('Sessão alterada.');return request(url,init);};
  const response=await sessionFetch(`${config.url}/rest/v1/rpc/apostuca_email_preferences_with_invites`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:`Bearer ${s.access_token}`},body:JSON.stringify({p_enabled:enabled,p_version:enabled===true?'apostuca-email-v1':null,p_invite_version:enabled===true?'apostuca-email-invites-v1':null,p_rules_version:enabled===true?'fictional-points-v1':null}),signal:AbortSignal.timeout(10000)},guarded,{config});
  if(!response.ok)throw Error('Não foi possível salvar suas preferências.');const data=await response.json();if(typeof data?.enabled!=='boolean'||typeof data?.verified!=='boolean'||typeof data?.sending_enabled!=='boolean')throw Error('Preferência inválida.');return data;
 }
 return {get:()=>preferences(),set:enabled=>{if(typeof enabled!=='boolean')throw Error('Preferência inválida.');return preferences(enabled);}};
}
