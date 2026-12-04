import {createHmac,timingSafeEqual} from 'node:crypto';
import {Buffer} from 'node:buffer';
// Standard Webhooks/Svix protocol, raw bytes, v1 HMAC-SHA256, five-minute replay tolerance.
// No secret is read from environment or persisted here; production route is not registered.
export function verifyResendWebhook({body,headers,secret,now=Date.now()}){
 const get=name=>headers instanceof Headers?headers.get(name):headers?.[name];
 const id=get('svix-id'),timestamp=get('svix-timestamp'),signatures=get('svix-signature');
 if(typeof body!=='string'||Buffer.byteLength(body)>65536||typeof secret!=='string'||!/^whsec_[A-Za-z0-9+/]{20,}={0,2}$/.test(secret)||!/^[-a-zA-Z0-9_]{1,200}$/.test(id||'')||!/^\d{1,12}$/.test(timestamp||'')||Math.abs(now/1000-Number(timestamp))>300||typeof signatures!=='string'||signatures.length>2048)throw Error('invalid_webhook');
 const key=Buffer.from(secret.slice(6),'base64');if(key.length<16||key.length>128)throw Error('invalid_webhook');
 const expected=createHmac('sha256',key).update(`${id}.${timestamp}.${body}`).digest();
 const valid=signatures.split(' ').some(value=>{if(!/^v1,[A-Za-z0-9+/]{43}=$/.test(value))return false;const signature=Buffer.from(value.slice(3),'base64');return signature.length===expected.length&&timingSafeEqual(signature,expected);});
 if(!valid)throw Error('invalid_webhook');let event;try{event=JSON.parse(body)}catch{throw Error('invalid_webhook')}
 if(!['email.delivered','email.bounced','email.complained','email.suppressed'].includes(event?.type)||typeof event?.data?.email_id!=='string'||!/^[-a-zA-Z0-9_]{1,128}$/.test(event.data.email_id))return {id,ignored:true};
 return {id,kind:event.type,providerId:event.data.email_id};
}
export function createWebhookHandler({store,secret}){
 return async request=>{
  if(request.method!=='POST')return new Response(null,{status:405});
  // Bounded streaming preserves signed bytes while refusing oversized requests.
  const reader=request.body?.getReader();if(!reader)return new Response(null,{status:400});const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();return new Response(null,{status:413});}chunks.push(value);}
  }catch{return new Response(null,{status:400});}
  let event;try{event=verifyResendWebhook({body:Buffer.concat(chunks).toString('utf8'),headers:request.headers,secret})}catch{return new Response(null,{status:400})}
  try{if(!event.ignored)await store.webhook(event);return new Response(null,{status:204})}catch{return new Response(null,{status:503})}
 };
}
