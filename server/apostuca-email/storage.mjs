// Parameterized statements for the server adapter; no connection or credential is configured here.
// Bind parameters only. Do not export these operations through the browser/Data API.
// Invitation recipient has not reviewed this proposal yet: require separate prior account
// consent to invitations AND the same Pastucas rule. Never manufacture a proposal acceptance.
const sourceEligibilitySQL=`n.kind=event.kind and event.proposal_id=n.proposal_id and (
 (n.kind='invite' and invitation.invitee_id=n.recipient_id and invitation.creator_id=event.actor_id
  and invitation.creator_id=proposal.creator_id and invitation.creator_id<>invitation.invitee_id
  and invitation.declined_at is null and proposal.state='open'
  and proposal.closes_at>clock_timestamp() and (proposal.kind='free' or exists(
   select 1 from apostuca_private.matches m where m.id=proposal.match_id
   and m.closes_at>clock_timestamp() and m.starts_at>clock_timestamp()))
  and s.invite_rules_effective_at is not null and proposal.created_at>=s.invite_rules_effective_at
  and p.invite_consent_version='apostuca-email-invites-v1' and p.invite_rules_version='fictional-points-v1'
  and p.invite_consented_at>=s.invite_rules_effective_at and n.created_at>=p.invite_consented_at)
 or
 (n.kind in ('offer','counter','accept','cancel') and eligible.rules_version='fictional-points-v1'
  and eligible.acknowledged_at>=s.rules_effective_at and n.created_at>=eligible.acknowledged_at
  and (n.kind not in ('offer','counter') or exists(
   select 1 from apostuca_private.terms t where t.id=event.term_id and t.proposal_id=n.proposal_id
   and coalesce(t.recipient_id,proposal.creator_id)=n.recipient_id)))
)`;
export const scanSQL=`
insert into apostuca_mail_private.outbox(notification_id)
select n.id from apostuca_private.notifications n
join apostuca_private.proposals proposal on proposal.id=n.proposal_id
join apostuca_private.events event on event.id=n.event_id
left join apostuca_mail_private.rules_acceptances eligible on eligible.proposal_id=proposal.id and eligible.user_id=n.recipient_id
left join apostuca_private.invitations invitation on invitation.proposal_id=proposal.id
join apostuca_mail_private.rules_acceptances actor_rules on actor_rules.proposal_id=proposal.id and actor_rules.user_id=event.actor_id
join auth.users u on u.id=n.recipient_id
join apostuca_mail_private.preferences p on p.user_id=n.recipient_id
cross join apostuca_mail_private.settings s
where s.delivery_enabled and s.content_approved and s.activated_at is not null
 and s.rules_effective_at is not null and proposal.created_at>=s.rules_effective_at
 and ${sourceEligibilitySQL} and n.created_at>=actor_rules.acknowledged_at
 and actor_rules.rules_version='fictional-points-v1'
 and n.created_at>=s.activated_at and n.created_at>=clock_timestamp()-interval '12 hours'
 and p.enabled and not p.suppressed and p.consent_version='apostuca-email-v1' and p.consented_at<=n.created_at
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.deleted_at is null
 and not exists(select 1 from apostuca_mail_private.outbox o where o.notification_id=n.id)
 and n.kind in ('offer','counter','accept','cancel','invite')
order by n.created_at,n.id limit 100
on conflict(notification_id) do nothing`;
// No high-water cursor: events allocated earlier may commit later. Dedup tombstones remain.
// Existing rows are excluded BEFORE LIMIT, so the first batch cannot starve later events.
export const claimSQL=`
with selected as (
 select o.notification_id from apostuca_mail_private.outbox o
 cross join apostuca_mail_private.settings s
 where s.delivery_enabled and s.content_approved
 and o.next_attempt_at<=clock_timestamp() and o.attempts<5
 and (o.first_attempt_at is null or o.first_attempt_at>clock_timestamp()-interval '12 hours')
 and (o.state in ('queued','retry') or (o.state='leased' and o.lease_until<clock_timestamp()))
 order by o.next_attempt_at,o.notification_id for update of o skip locked limit 1
)
update apostuca_mail_private.outbox o set state='leased',attempts=o.attempts+1,
 first_attempt_at=coalesce(o.first_attempt_at,clock_timestamp()),lease_token=$1::uuid,
 lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp()
from selected where o.notification_id=selected.notification_id returning o.*`;
// Freeze exact Resend body BEFORE a network attempt; reclaimed lease reuses snapshot and key.
export const freezeSQL=`update apostuca_mail_private.outbox set frozen_payload=$3::jsonb,frozen_fingerprint=$4
where notification_id=$1::uuid and lease_token=$2::uuid and state='leased'
 and lease_until>clock_timestamp() and frozen_payload is null returning notification_id`;
export const finishSQL=`update apostuca_mail_private.outbox
set state=$3,reason=$4,provider_id=$5,next_attempt_at=coalesce($6::timestamptz,next_attempt_at),
 lease_token=null,lease_until=null,updated_at=clock_timestamp()
where notification_id=$1::uuid and lease_token=$2::uuid and state='leased'
 and lease_until>clock_timestamp() returning notification_id`;

// Resolve target ONLY through the canonical notification FK, never a caller-supplied user/email.
export const contextSQL=`select clock_timestamp() as server_now,n.id,n.recipient_id,n.proposal_id,n.kind,n.created_at,
proposal.created_at as proposal_created_at,
case when n.kind='invite' then p.invite_rules_version else eligible.rules_version end as rules_version,
case when n.kind='invite' then p.invite_consented_at else eligible.acknowledged_at end as acknowledged_at,
actor_rules.acknowledged_at as actor_acknowledged_at,s.rules_effective_at,s.activated_at,s.invite_rules_effective_at,
least(proposal.closes_at,(select least(m.closes_at,m.starts_at) from apostuca_private.matches m where m.id=proposal.match_id)) as invite_expires_at,
(n.kind='invite' and invitation.invitee_id=n.recipient_id and invitation.creator_id=event.actor_id) as invitation_matched,
u.email,u.email_confirmed_at,u.is_anonymous,u.deleted_at,
p.enabled,p.consent_version,p.consented_at,p.suppressed,p.invite_consent_version,p.invite_consented_at,p.invite_rules_version
from apostuca_mail_private.outbox o
join apostuca_private.notifications n on n.id=o.notification_id
join apostuca_private.proposals proposal on proposal.id=n.proposal_id
join apostuca_private.events event on event.id=n.event_id
left join apostuca_mail_private.rules_acceptances eligible on eligible.proposal_id=proposal.id and eligible.user_id=n.recipient_id
left join apostuca_private.invitations invitation on invitation.proposal_id=proposal.id
join apostuca_mail_private.rules_acceptances actor_rules on actor_rules.proposal_id=proposal.id and actor_rules.user_id=event.actor_id
join auth.users u on u.id=n.recipient_id
left join apostuca_mail_private.preferences p on p.user_id=n.recipient_id
cross join apostuca_mail_private.settings s
where s.delivery_enabled and s.content_approved and o.notification_id=$1::uuid and o.lease_token=$2::uuid and o.state='leased'
 and n.created_at>=actor_rules.acknowledged_at and actor_rules.rules_version='fictional-points-v1'
 and ${sourceEligibilitySQL}
 and o.lease_until>clock_timestamp()`;
// Terminal tombstone keeps dedup; no automatic replay after provider's 24h retention.
// Clear the address/body, keeping the ID/fingerprint/provider correlation as dedup tombstones.
export const purgeSQL=`update apostuca_mail_private.outbox set frozen_payload=null
where frozen_payload is not null and state in ('accepted','suppressed','dead','uncertain')
and updated_at<clock_timestamp()-interval '30 days'`;
export const retireSQL=`update apostuca_mail_private.outbox o
set state=case when o.attempts=0 then 'suppressed' else 'uncertain' end,reason='expired_or_retry_limit',
lease_token=null,lease_until=null,updated_at=clock_timestamp()
from apostuca_private.notifications n where n.id=o.notification_id and o.state in ('queued','retry','leased')
and (o.lease_until is null or o.lease_until<clock_timestamp())
and (o.attempts>=5 or n.created_at<=clock_timestamp()-interval '12 hours')`;
