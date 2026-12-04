import {scanSQL,claimSQL,freezeSQL,finishSQL,contextSQL,retireSQL,purgeSQL} from './storage.mjs';
const iso=value=>value instanceof Date?value.toISOString():value;
export function createEmailStore(query,{simulation=false}={}){
 const rows=async(sql,args=[])=>{const result=await query(sql,args);return result.rows||[];};
 return {
 simulation,
 retire:()=>rows(retireSQL),scan:()=>rows(scanSQL),purge:()=>rows(purgeSQL),
 claim:async token=>{const row=(await rows(claimSQL,[token]))[0];return row?{...row,first_attempt_at:iso(row.first_attempt_at)}:null;},
 context:async(id,token)=>{const r=(await rows(contextSQL,[id,token]))[0];if(!r)return null;return {serverNow:iso(r.server_now),job:{notificationId:r.id,recipientId:r.recipient_id,proposalId:r.proposal_id,kind:r.kind,invitationMatched:r.invitation_matched===true,inviteEffectiveAt:iso(r.invite_rules_effective_at),inviteExpiresAt:iso(r.invite_expires_at),createdAt:iso(r.created_at),rulesVersion:r.rules_version,rulesAcknowledgedAt:iso(r.acknowledged_at),actorRulesAcknowledgedAt:iso(r.actor_acknowledged_at),rulesEffectiveAt:iso(r.rules_effective_at),activatedAt:iso(r.activated_at),proposalCreatedAt:iso(r.proposal_created_at)},account:{id:r.recipient_id,email:r.email,emailConfirmedAt:iso(r.email_confirmed_at),anonymous:r.is_anonymous===true,deleted:r.deleted_at!==null},preference:{userId:r.recipient_id,enabled:r.enabled,suppressed:r.suppressed,version:r.consent_version,consentedAt:iso(r.consented_at),inviteVersion:r.invite_consent_version,inviteConsentedAt:iso(r.invite_consented_at),inviteRulesVersion:r.invite_rules_version}};},
 freeze:async(id,token,body,fingerprint)=>(await rows(freezeSQL,[id,token,JSON.stringify(body),fingerprint])).length===1,
 finish:async(id,token,result)=>(await rows(finishSQL,[id,token,result.state,result.reason,result.providerId||null,result.nextAttemptAt||null])).length===1,
 reconcile:()=>rows(reconcileSQL),
 webhook:async event=>{await rows(`insert into apostuca_mail_private.webhook_receipts(webhook_id,provider_id,kind) values($1,$2,$3) on conflict(webhook_id) do nothing`,[event.id,event.providerId,event.kind]);await rows(reconcileSQL);},
 };
}
// Provider IDs are joined to our private outbox; callback to/email/user fields are never trusted.
// A webhook arriving before provider_id is stored remains pending for next reconciliation.
export const reconcileSQL=`with affected as (
 select distinct n.recipient_id from apostuca_mail_private.webhook_receipts r
 join apostuca_mail_private.outbox o on o.provider_id=r.provider_id
 join apostuca_private.notifications n on n.id=o.notification_id
 where r.kind in ('email.bounced','email.complained','email.suppressed')
)
insert into apostuca_mail_private.preferences(user_id,suppressed) select recipient_id,true from affected
on conflict(user_id) do update set suppressed=true`;
