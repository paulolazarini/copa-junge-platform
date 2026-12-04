import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {prepareAttempt,renderMessage} from '../../server/apostuca-email/delivery.mjs';
const now=Date.now(),at=ms=>new Date(now+ms).toISOString(),id='10000000-0000-4000-8000-000000000001';
function input(){return {now,from:'Copa Junge <noreply@copajunge.games>',job:{kind:'invite',notificationId:id,recipientId:id,proposalId:id,createdAt:at(-1000),proposalCreatedAt:at(-1000),inviteEffectiveAt:at(-5000),inviteExpiresAt:at(60000),invitationMatched:true,activatedAt:at(-5000),rulesEffectiveAt:at(-5000),rulesVersion:'fictional-points-v1',rulesAcknowledgedAt:at(-2000),actorRulesAcknowledgedAt:at(-1000),firstAttemptAt:at(0),attempts:1},account:{id,email:'synthetic@example.invalid',emailConfirmedAt:at(-5000),anonymous:false,deleted:false},preference:{userId:id,enabled:true,suppressed:false,version:'apostuca-email-v1',consentedAt:at(-3000),inviteVersion:'apostuca-email-invites-v1',inviteRulesVersion:'fictional-points-v1',inviteConsentedAt:at(-2000)}};}
test('invitation generic template resolves exactly one opted-in canonical recipient without private terms',()=>{
 const data=input();data.job.inviteeEmail='untrusted@example.invalid';data.job.statement='PRIVATE TEXT';const plan=prepareAttempt(data);
 assert.equal(plan.state,'prepared_local_only');assert.deepEqual(plan.body.to,['synthetic@example.invalid']);assert.match(plan.body.text,/convite exclusivo/);assert.match(plan.body.text,/Revise os termos/);
 assert.ok(!JSON.stringify(plan.body).includes('PRIVATE TEXT'));assert.ok(!JSON.stringify(plan.body).includes('untrusted@example.invalid'));assert.ok(!JSON.stringify(plan.body).includes('fictíc'));
 assert.throws(()=>renderMessage({kind:'invite_declined',proposalId:id}));
});
test('existing email consent alone does not enable invitation scope; late or missing rules consent cannot backfill',()=>{
 for(const patch of [{inviteVersion:undefined},{inviteRulesVersion:undefined},{inviteRulesVersion:'old'},{inviteConsentedAt:null},{inviteConsentedAt:at(0)},{inviteConsentedAt:at(-6000)},{enabled:false},{suppressed:true}]){
  const data=input();Object.assign(data.preference,patch);assert.equal(prepareAttempt(data).state,'suppressed');
 }
});
test('invitation source mismatch, old proposal, missing/late actor acknowledgement and expiration all fail closed',()=>{
 for(const patch of [{invitationMatched:false},{invitationMatched:undefined},{proposalCreatedAt:at(-6000)},{actorRulesAcknowledgedAt:undefined},{actorRulesAcknowledgedAt:at(0)},{inviteExpiresAt:at(0)},{inviteExpiresAt:null}]){
  const data=input();Object.assign(data.job,patch);assert.equal(prepareAttempt(data).state,'suppressed');
 }
});
test('invitation retry keeps same notification key/body and rechecks opt-out and account replacement',()=>{
 const data=input(),first=prepareAttempt(data);data.job.attempts=2;data.job.frozenFingerprint=first.fingerprint;
 const retry=prepareAttempt(data);assert.equal(retry.idempotencyKey,first.idempotencyKey);assert.deepEqual(retry.body,first.body);
 data.preference.enabled=false;assert.equal(prepareAttempt(data).state,'suppressed');data.preference.enabled=true;data.account.email='replacement@example.invalid';assert.equal(prepareAttempt(data).reason,'immutable_payload_changed');
});
test('read-only V6 invitation contract fixture is pinned to the release candidate hash',()=>{
 const bytes=readFileSync(new URL('./fixtures/exclusive-invites.sql',import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'341031a5d2714ff236066ec30f3e15bc32c3f41211c19a4569f8817d24f07f6d');
});
