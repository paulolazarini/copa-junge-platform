-- Local reviewed candidate only. NOT APPLIED. Delivery hard-off; no provider/SMTP changes.
-- All work happens asynchronously AFTER the canonical notification transaction commits.
begin;
create schema apostuca_mail_private;
revoke all on schema apostuca_mail_private from public,anon,authenticated;
create table apostuca_mail_private.settings (
 id boolean primary key default true check(id),
 delivery_enabled boolean not null default false check(not delivery_enabled),
 content_approved boolean not null default false check(not content_approved),
 rules_effective_at timestamptz not null default clock_timestamp(),
 activated_at timestamptz -- Null: no backlog/activation point selected.
);
insert into apostuca_mail_private.settings(id) values(true);
create table apostuca_mail_private.preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 consent_version text check(consent_version='apostuca-email-v1'),
 consented_at timestamptz,
 suppressed boolean not null default false,
 check(not enabled or (consent_version is not null and consented_at is not null))
);
-- Only explicit acknowledgements on fresh mutations, never historical backfill.
create table apostuca_mail_private.rules_acceptances (
 proposal_id uuid not null references apostuca_private.proposals(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 rules_version text not null check(rules_version='fictional-points-v1'),
 acknowledged_at timestamptz not null,
 primary key(proposal_id,user_id)
);
create table apostuca_mail_private.webhook_receipts (
 webhook_id text primary key,provider_id text not null,kind text not null,received_at timestamptz not null default clock_timestamp()
);
create table apostuca_mail_private.outbox (
 notification_id uuid primary key references apostuca_private.notifications(id) on delete cascade,
 state text not null default 'queued' check(state in ('queued','leased','retry','accepted','suppressed','dead','uncertain')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 first_attempt_at timestamptz,
 next_attempt_at timestamptz not null default clock_timestamp(),
 lease_token uuid,
 lease_until timestamptz,
 frozen_payload jsonb, -- Server-only snapshot including destination; purge after terminal retention.
 frozen_fingerprint text,
 provider_id text,
 reason text, -- Only stable reason codes from planner, never raw provider messages.
 updated_at timestamptz not null default clock_timestamp(),
 check((lease_token is null)=(lease_until is null))
);
create unique index apostuca_mail_provider_unique on apostuca_mail_private.outbox(provider_id) where provider_id is not null;
create index apostuca_mail_due on apostuca_mail_private.outbox(next_attempt_at) where state in ('queued','retry','leased');
alter table apostuca_mail_private.settings enable row level security;
alter table apostuca_mail_private.rules_acceptances enable row level security;
alter table apostuca_mail_private.webhook_receipts enable row level security;
alter table apostuca_mail_private.preferences enable row level security;
alter table apostuca_mail_private.outbox enable row level security;
revoke all on all tables in schema apostuca_mail_private from public,anon,authenticated;

-- Preserve the V5 business command; wrapper only records explicit rules for FRESH requests.
do $$begin
 if to_regprocedure('apostuca_private.email_base_command(text,jsonb,uuid)') is not null then raise exception 'Email preparation already installed'; end if;
 if to_regprocedure('apostuca_private.notify_event()') is null then raise exception 'Install persistent notifications first'; end if;
end$$;
alter function apostuca_private.command(text,jsonb,uuid) rename to email_base_command;
revoke all on function apostuca_private.email_base_command(text,jsonb,uuid) from public,anon,authenticated;
create function apostuca_private.command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; accepted boolean:=false; replay boolean; ack_at timestamptz:=clock_timestamp();begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_payload ?| array['fictional_rules_version','fictional_rules_confirmed'] then
  if p_payload->>'fictional_rules_version' is distinct from 'fictional-points-v1' or p_payload->'fictional_rules_confirmed' is distinct from 'true'::jsonb then raise exception 'Confirme as regras de pontos fictícios.'; end if;
  accepted:=true;
 end if;
 -- Same per-user/request advisory lock as canonical V5; duplicates cannot retroactively consent.
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request_key::text,0));
 select exists(select 1 from apostuca_private.requests where actor_id=u and request_key=p_request_key) into replay;
 result:=apostuca_private.email_base_command(p_action,p_payload-'fictional_rules_version'-'fictional_rules_confirmed',p_request_key);
 if accepted and not replay then
  insert into apostuca_mail_private.rules_acceptances(proposal_id,user_id,rules_version,acknowledged_at)
  select p.id,u,'fictional-points-v1',ack_at from apostuca_private.proposals p cross join apostuca_mail_private.settings s
  where p.id=(result->>'proposal_id')::uuid and p.created_at>=s.rules_effective_at
  on conflict(proposal_id,user_id) do nothing;
 end if;
 return result;
end$$;
revoke all on function apostuca_private.command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.command(text,jsonb,uuid) to authenticated;
create function apostuca_mail_private.preferences(p_enabled boolean default null,p_version text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pref apostuca_mail_private.preferences; verified boolean;begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or not exists(select 1 from auth.users where id=u and deleted_at is null and not coalesce(is_anonymous,false)) then raise exception 'Authentication required' using errcode='42501'; end if;
 select email_confirmed_at is not null into verified from auth.users where id=u;
 if p_enabled is not null then
  if p_enabled and (p_version is distinct from 'apostuca-email-v1' or not verified) then raise exception 'Confirme seu e-mail e aceite os avisos.'; end if;
  insert into apostuca_mail_private.preferences(user_id,enabled,consent_version,consented_at)
  values(u,p_enabled,case when p_enabled then 'apostuca-email-v1' end,case when p_enabled then clock_timestamp() end)
  on conflict(user_id) do update set enabled=excluded.enabled,consent_version=excluded.consent_version,
  consented_at=case when apostuca_mail_private.preferences.enabled and excluded.enabled
   and apostuca_mail_private.preferences.consent_version=excluded.consent_version then apostuca_mail_private.preferences.consented_at else excluded.consented_at end;
  if not p_enabled then
   update apostuca_mail_private.outbox o set state='suppressed',reason='opted_out',lease_token=null,lease_until=null,updated_at=clock_timestamp()
   from apostuca_private.notifications n where n.id=o.notification_id and n.recipient_id=u and o.state in ('queued','retry','leased');
  end if;
 end if;
 select * into pref from apostuca_mail_private.preferences where user_id=u;
 return jsonb_build_object('enabled',coalesce(pref.enabled,false),'suppressed',coalesce(pref.suppressed,false),'verified',verified,'sending_enabled',false,'version','apostuca-email-v1');
end$$;
create function public.apostuca_email_preferences(p_enabled boolean default null,p_version text default null) returns jsonb
language sql security invoker set search_path='' as $$select apostuca_mail_private.preferences(p_enabled,p_version)$$;
grant usage on schema apostuca_mail_private to authenticated;
revoke all on function apostuca_mail_private.preferences(boolean,text),public.apostuca_email_preferences(boolean,text) from public,anon;
grant execute on function apostuca_mail_private.preferences(boolean,text),public.apostuca_email_preferences(boolean,text) to authenticated;
create or replace function public.apostuca_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
language sql security invoker set search_path='' as $$select apostuca_private.command(p_action,p_payload,p_request_key)$$;
notify pgrst,'reload schema';
commit;
