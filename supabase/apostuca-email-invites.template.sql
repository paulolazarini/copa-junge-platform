-- LOCAL CANDIDATE ONLY, NOT APPLIED. Requires V6 invites FIRST, then email preparation.
-- No historical consent/backfill, no sending/cron/credential creation, no term version change.
begin;
do $$begin
 if to_regclass('apostuca_private.invitations') is null
 or to_regclass('apostuca_mail_private.preferences') is null then
  raise exception 'Install V6 exclusive invitations, then email preparation, before this candidate';
 end if;
 if position('decline_invite' in pg_get_functiondef('apostuca_private.email_base_command(text,jsonb,uuid)'::regprocedure))=0
 or position('invitee_id' in pg_get_functiondef('apostuca_private.email_base_command(text,jsonb,uuid)'::regprocedure))=0
 or position('email_base_command' in pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure))=0 then
  raise exception 'Email wrapper must wrap V6, not an older command; review installation order';
 end if;
end$$;
alter table apostuca_mail_private.settings add column invite_rules_effective_at timestamptz not null default clock_timestamp();
alter table apostuca_mail_private.preferences
 add column invite_consent_version text,
 add column invite_consented_at timestamptz,
 add column invite_rules_version text,
 add constraint invite_email_consent_check check(
  (invite_consent_version is null and invite_consented_at is null and invite_rules_version is null)
  or (invite_consent_version is not null and invite_consented_at is not null and invite_rules_version is not null
   and invite_consent_version='apostuca-email-invites-v1' and invite_rules_version='fictional-points-v1'));
-- Legacy opt-out must also revoke the extended scope; old clients cannot silently revive it.
create function apostuca_mail_private.clear_disabled_invite_consent() returns trigger
language plpgsql set search_path='' as $$begin
 if not new.enabled then new.invite_consent_version:=null;new.invite_consented_at:=null;new.invite_rules_version:=null;end if;
 return new;
end$$;
revoke all on function apostuca_mail_private.clear_disabled_invite_consent() from public,anon,authenticated;
create trigger apostuca_email_invite_consent_off before insert or update on apostuca_mail_private.preferences
 for each row execute function apostuca_mail_private.clear_disabled_invite_consent();

-- New endpoint extends scope only after a fresh explicit save; legacy endpoint remains unchanged.
create function apostuca_mail_private.preferences_with_invites(p_enabled boolean default null,p_version text default null,
 p_invite_version text default null,p_rules_version text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); result jsonb; pref apostuca_mail_private.preferences;begin
 -- Base owns verified-account check, current Auth identity, atomic opt-out of the whole queue.
 result:=apostuca_mail_private.preferences(p_enabled,p_version);
 if p_enabled is true then
  if p_invite_version is distinct from 'apostuca-email-invites-v1' or p_rules_version is distinct from 'fictional-points-v1' then
   raise exception 'Confirme os avisos e a regra de Pastucas.';
  end if;
  update apostuca_mail_private.preferences set invite_consent_version=p_invite_version,invite_rules_version=p_rules_version,
   invite_consented_at=coalesce(invite_consented_at,clock_timestamp()) where user_id=u;
 elsif p_enabled is false then
  update apostuca_mail_private.preferences set invite_consent_version=null,invite_consented_at=null,invite_rules_version=null where user_id=u;
 end if;
 select * into pref from apostuca_mail_private.preferences where user_id=u;
 return result||jsonb_build_object('invites_enabled',coalesce(pref.enabled and pref.invite_consent_version='apostuca-email-invites-v1' and pref.invite_rules_version='fictional-points-v1',false));
end$$;
revoke all on function apostuca_mail_private.preferences_with_invites(boolean,text,text,text) from public,anon;
grant execute on function apostuca_mail_private.preferences_with_invites(boolean,text,text,text) to authenticated;
create function public.apostuca_email_preferences_with_invites(p_enabled boolean default null,p_version text default null,
 p_invite_version text default null,p_rules_version text default null) returns jsonb
language sql security invoker set search_path='' as $$select apostuca_mail_private.preferences_with_invites(p_enabled,p_version,p_invite_version,p_rules_version)$$;
revoke all on function public.apostuca_email_preferences_with_invites(boolean,text,text,text) from public,anon;
grant execute on function public.apostuca_email_preferences_with_invites(boolean,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
