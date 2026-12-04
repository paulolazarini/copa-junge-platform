import {readSession,sessionFetch} from './auth-session.js';
import {validateConfig,createFantasyClient} from './fantasy.js';
export function createApostucaClient(config,options={}) {
  config=validateConfig(config,options.origin||globalThis.location?.origin||config.url);
  const rawRequest=options.fetch||globalThis.fetch.bind(globalThis);
  const request=(input,init)=>{if(new URL(input instanceof Request?input.url:input).origin!==config.url)throw new Error('Apostuca não permite outra origem de API.');return rawRequest(input,init);};
  const session=options.session||(()=>readSession(globalThis.localStorage,{refresh:false}));
  async function rpc(name,args={}) {
    const token=session()?.access_token;
    if (!['apostuca_state','apostuca_meter','apostuca_public_proposal'].includes(name) && !token) throw new Error('Entre com sua conta Copa Junge.');
    let response;
    try {response=await sessionFetch(`${config.url}/rest/v1/rpc/${name}`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:`Bearer ${token||config.publishableKey}`},body:JSON.stringify(args),signal:AbortSignal.timeout(15000)},request,{config});}
    catch {throw new Error('Não foi possível confirmar a operação. Atualize antes de tentar novamente.');}
    const data=await response.json();
    if (!response.ok) throw new Error(data.message || 'Apostuca indisponível no momento.');
    return data;
  }
  return {publicProposal:id=>rpc('apostuca_public_proposal',{p_id:id}),meter:()=>rpc('apostuca_meter',{p_edition:'COPA_JUNGE_7'}),resultsOverview:()=>rpc('apostuca_results_overview'),resultDetail:id=>rpc('apostuca_result_detail',{p_proposal_id:id}),resultQueue:(before=null,beforeId=null)=>rpc('apostuca_result_queue',{p_before:before,p_before_id:beforeId}),resultCommand:(action,payload,key)=>rpc('apostuca_result_command',{p_action:action,p_payload:payload,p_request_key:key}),inviteUsers:query=>rpc('apostuca_invite_users',{p_query:query}),notifications:(before=null,beforeId=null)=>rpc('apostuca_notifications',{p_before:before,p_before_id:beforeId}),notificationRead:(id,read)=>rpc('apostuca_notification_read',{p_id:id,p_read:read}),state:()=>rpc('apostuca_state'),command:(action,payload,requestKey)=>rpc('apostuca_command',{p_action:action,p_payload:payload,p_request_key:requestKey}),auth:createFantasyClient(config,{fetch:request,session})};
}
export async function loadApostucaClient() {
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const response=await fetch(local?'/apostuca/config.local.json':'/apostuca/config.json',{cache:'no-store'});
  if (!response.ok) throw new Error('Apostuca em preparação. As propostas estarão disponíveis após a abertura.');
  const input=await response.json();
  // Local preview must NEVER reach a remote database, even via allowRemote.
  if (local && !['localhost','127.0.0.1','[::1]'].includes(new URL(input.url).hostname)) throw new Error('Apostuca local exige banco local.');
  const config=validateConfig(input,location.origin);
  globalThis.CJ7SupabaseConfig=config;
  return createApostucaClient(config);
}
