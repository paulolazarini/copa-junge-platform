// Pure message planning and hard gate. No credentials, SDK or network in this module.
import {createHash} from 'node:crypto';
export const GATE=Object.freeze({enabled:false,contentEligibility:'fictional_points_confirmed',providerApprovalClaimed:false,productCopyAligned:true});
export async function runEmailDelivery(){return {state:'disabled',reason:'local_preparation_only',claimed:0,sent:0};}
export const MAX_ATTEMPTS=5;
export const RETRY_WINDOW_MS=12*60*60*1000; // Strictly below Resend's 24-hour idempotency retention.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MESSAGES=Object.freeze({invite:'Você recebeu um convite exclusivo no Apostuca. Revise os termos antes de decidir.',offer:'Você recebeu uma oferta no Apostuca.',counter:'Você recebeu uma contraproposta no Apostuca.',accept:'Os termos foram aceitos no Apostuca.',cancel:'Uma proposta ou acordo foi cancelado no Apostuca.'});
const ORIGIN='https://www.copajunge.games';
const sha=value=>createHash('sha256').update(value).digest('hex');
const safeEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(value)&&!/[\r\n]/.test(value);
// Trusted server configuration only. Allows reusing the Auth sender once its metadata is confirmed.
// This validates the verified domain/shape, never grants provider or user approval by itself.
export function isCopaJungeSender(value){
 if(typeof value!=='string')return false;
 const display=/^[A-Za-zÀ-ÿ0-9 ._-]{1,80} <([^<>\r\n]+)>$/.exec(value);
 const address=display?display[1]:value;
 return safeEmail(address)&&address.toLowerCase().endsWith('@copajunge.games');
}
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function validTime(value){return typeof value==='string'&&Number.isFinite(Date.parse(value));}
export function renderMessage({kind,proposalId}){
 if(!Object.hasOwn(MESSAGES,kind)||!UUID.test(proposalId))throw new Error('invalid_notification');
 const message=MESSAGES[kind]+' Pastucas: sem valor monetário, prêmio ou obrigação real.',link=`${ORIGIN}/apostuca?season=COPA_JUNGE_7&proposal=${encodeURIComponent(proposalId)}`,preferences=`${ORIGIN}/conta`;
 return {subject:'Apostuca: atualização na sua conta',text:`${message}\nConsulte os detalhes após entrar na sua conta: ${link}\nVocê solicitou estes avisos. Gerencie ou desative os e-mails nas preferências da conta: ${preferences}\nPrévia local. Envio desativado.`,html:`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Apostuca</title></head><body style="margin:0;background:#0A0A0F;color:#FFFFFF;font-family:Arial,sans-serif"><main style="max-width:560px;margin:auto;padding:24px"><h1>Apostuca</h1><p>${message}</p><p><a style="color:#FF8A50" href="${escape(link)}">Consultar na sua conta Copa Junge</a></p><p>Você solicitou estes avisos. <a style="color:#FF8A50" href="${preferences}">Gerenciar ou desativar os e-mails</a></p><p>Prévia local. Envio desativado.</p></main></body></html>`};
}
// Pure planning, never sends. account is resolved server-side from source.recipientId.
// Preference settings UI/endpoints and durable worker adapter are explicit activation dependencies.
export function prepareAttempt({job,account,preference,from,now=Date.now()}){
 const suppress=reason=>({state:'suppressed',reason});
 if(!job||!UUID.test(job.notificationId)||!UUID.test(job.recipientId)||!UUID.test(job.proposalId)||!Object.hasOwn(MESSAGES,job.kind)||!validTime(job.createdAt)||Date.parse(job.createdAt)>now)return suppress('invalid_source');
 if(job.kind==='invite'&&(job.invitationMatched!==true||!validTime(job.inviteEffectiveAt)||!validTime(job.inviteExpiresAt)||Date.parse(job.inviteExpiresAt)<=now||!validTime(job.proposalCreatedAt)||Date.parse(job.proposalCreatedAt)<Date.parse(job.inviteEffectiveAt)))return suppress('invalid_invitation');
 if(job.rulesVersion!=='fictional-points-v1'||!validTime(job.actorRulesAcknowledgedAt)||Date.parse(job.createdAt)<Date.parse(job.actorRulesAcknowledgedAt)||!validTime(job.activatedAt)||Date.parse(job.createdAt)<Date.parse(job.activatedAt)||now-Date.parse(job.createdAt)>=RETRY_WINDOW_MS||!validTime(job.rulesEffectiveAt)||!validTime(job.proposalCreatedAt)||!validTime(job.rulesAcknowledgedAt)||Date.parse(job.proposalCreatedAt)<Date.parse(job.rulesEffectiveAt)||Date.parse(job.rulesAcknowledgedAt)<Date.parse(job.rulesEffectiveAt)||Date.parse(job.createdAt)<Date.parse(job.rulesAcknowledgedAt))return suppress('pre_fictional_rules');
 if(!Number.isInteger(job.attempts)||job.attempts<1||job.attempts>MAX_ATTEMPTS||!validTime(job.firstAttemptAt)||now<Date.parse(job.firstAttemptAt)||now>=Date.parse(job.firstAttemptAt)+RETRY_WINDOW_MS)return suppress('expired_attempt');
 if(!account||account.id!==job.recipientId||account.anonymous!==false||account.deleted!==false||!validTime(account.emailConfirmedAt)||Date.parse(account.emailConfirmedAt)>now||!safeEmail(account.email))return suppress('unverified_recipient');
 if(!preference||preference.userId!==account.id||preference.enabled!==true||preference.suppressed!==false||!validTime(preference.consentedAt)||Date.parse(preference.consentedAt)>Date.parse(job.createdAt)||preference.version!=='apostuca-email-v1')return suppress('no_current_consent');
 if(job.kind==='invite'&&(preference.inviteVersion!=='apostuca-email-invites-v1'||preference.inviteRulesVersion!=='fictional-points-v1'||!validTime(preference.inviteConsentedAt)||Date.parse(preference.inviteConsentedAt)<Date.parse(job.inviteEffectiveAt)||Date.parse(preference.inviteConsentedAt)>Date.parse(job.createdAt)))return suppress('no_invite_consent');
 if(!isCopaJungeSender(from))return suppress('unapproved_sender');
 const body={from,to:[account.email],...renderMessage({kind:job.kind,proposalId:job.proposalId})};
 const fingerprint=sha(JSON.stringify(body));
 if(job.frozenFingerprint&&fingerprint!==job.frozenFingerprint)return suppress('immutable_payload_changed');
 return {state:'prepared_local_only',idempotencyKey:`apostuca/email/v1/${job.notificationId}`,body,fingerprint};
}
// Sanitized structured result; never persist raw provider errors, recipient or request bodies in logs.
export function settleAttempt(job,result,now=Date.now()){
 const ambiguous=result?.type==='network_unknown'||(result?.type==='http'&&result.status>=500);
 if(result?.type==='http'&&result.status>=200&&result.status<300&&typeof result.emailId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(result.emailId))return {state:'accepted',providerId:result.emailId,reason:'provider_accepted'};
 if(result?.type==='http'&&result.status>=200&&result.status<300)return {state:'uncertain',reason:'invalid_success_response'};
 const transient=ambiguous||(result?.type==='http'&&[408,429].includes(result.status))||(result?.type==='http'&&result.status===409&&result.code==='concurrent_idempotent_requests');
 if(!transient)return {state:'dead',reason:'permanent_or_invalid_response'};
 const deadline=Date.parse(job.firstAttemptAt)+RETRY_WINDOW_MS;
 const backoff=[60,300,900,3600,7200][Math.min(Math.max(job.attempts-1,0),4)]*1000;
 const retryAfter=Number.isFinite(result?.retryAfterMs)&&result.retryAfterMs>=0?result.retryAfterMs:0;
 const delay=Math.max(backoff,retryAfter);
 if(!Number.isInteger(job.attempts)||job.attempts<1||job.attempts>=MAX_ATTEMPTS||!Number.isFinite(deadline)||now+delay>=deadline)return {state:ambiguous?'uncertain':'dead',reason:'retry_limit'};
 return {state:'retry',reason:ambiguous?'provider_outcome_unknown':'provider_temporarily_unavailable',nextAttemptAt:new Date(now+delay).toISOString()};
}
