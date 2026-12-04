import {GATE} from './delivery.mjs';
export function buildResendRequest(plan){
 if(plan?.state!=='prepared_local_only'||!/^apostuca\/email\/v1\/[a-f0-9-]{36}$/i.test(plan.idempotencyKey||''))throw Error('invalid_delivery_plan');
 return {url:'https://api.resend.com/emails',method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':plan.idempotencyKey},body:JSON.stringify(plan.body)};
}
// Exists for eventual reviewed activation; hard gate checked BEFORE key access or HTTP.
export function createResendTransport({getApiKey,request=globalThis.fetch}={}){
 return {async send(plan){
  if(!GATE.enabled)throw Error('email_delivery_disabled');
  const key=getApiKey?.();if(typeof key!=='string'||!key)throw Error('sending_credential_unavailable');
  try{const input=buildResendRequest(plan);const response=await request(input.url,{method:input.method,headers:{...input.headers,Authorization:`Bearer ${key}`},body:input.body,signal:AbortSignal.timeout(15000)});let data;try{data=await response.json()}catch{return {type:'network_unknown'}}
   const header=response.headers.get('retry-after');const retryAfterMs=header?(/^\d+$/.test(header)?Number(header)*1000:Math.max(0,Date.parse(header)-Date.now())):0;
   return {type:'http',status:response.status,retryAfterMs,emailId:data?.id,code:typeof data?.name==='string'?data.name:undefined};
  }catch{return {type:'network_unknown'}}
 }};
}
