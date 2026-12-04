import {readSession,sessionFetch,getSupabaseConfig} from './auth-session.js';
import {validateConfig} from './fantasy.js';
export function createPortalNotificationsClient(config=getSupabaseConfig(),options={}) {
 const origin=options.origin||globalThis.location?.origin||config.url;
 config=validateConfig(config,origin);
 const local=host=>['localhost','127.0.0.1','[::1]'].includes(host);
 if(local(new URL(origin).hostname)&&!local(new URL(config.url).hostname))throw new Error('Notificações locais exigem banco local.');
 const request=options.fetch||globalThis.fetch.bind(globalThis),session=options.session||(()=>readSession(globalThis.localStorage,{refresh:false}));
 async function rpc(name,args){
  const actor=session(),token=actor?.access_token,owner=actor?.user?.id;if(!token)throw new Error('Entre com sua conta Copa Junge.');
  const guardedRequest=(input,init)=>{const current=session();if(!current?.access_token||(owner?current.user?.id!==owner:current.access_token!==token))throw new Error('Sessão alterada.');return request(input,init);};
  const response=await sessionFetch(`${config.url}/rest/v1/rpc/${name}`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:`Bearer ${token}`},body:JSON.stringify(args),signal:AbortSignal.timeout(15000)},guardedRequest,{config});
  const data=await response.json();if(!response.ok)throw new Error('Não foi possível atualizar suas notificações.');return data;
 }
 return{notifications:(before=null,key=null)=>rpc('portal_notifications',{p_before:before,p_before_key:key}),notificationRead:(key,read)=>rpc('portal_notification_read',{p_key:key,p_read:read})};
}
