-- LOCAL TEMPLATE, NOT A MIGRATION / NOT APPLIED. No secret literal or creation here.
-- Requires explicit approval of production SQL, pg_cron/pg_net enablement if absent,
-- and creating a dedicated 256-bit worker token, stored in function secrets and Vault.
-- Does not mint/rotate any key here. Never give cron service_role, anon or user JWTs.
-- The placeholder Vault name must exist; no cron job is created if it is absent.
begin;
do $$begin
 if not exists(select 1 from pg_extension where extname='pg_cron')
 or not exists(select 1 from pg_extension where extname='pg_net') then
  raise exception 'Scheduler extensions must be reviewed/enabled first';
 end if;
 if not exists(select 1 from vault.secrets where name='apostuca_email_worker_token') then
  raise exception 'Approved dedicated worker token must be configured in Vault first';
 end if;
 if exists(select 1 from cron.job where jobname in ('apostuca-email-worker','apostuca-email-retention')) then
  raise exception 'Job exists; inspect its definition before an explicit replacement';
 end if;
end$$;
select cron.schedule('apostuca-email-worker','*/5 * * * *',$job$
 select net.http_post(
  url := 'https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-worker',
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
   (select decrypted_secret from vault.decrypted_secrets where name='apostuca_email_worker_token')),
  body := '{}'::jsonb,
  timeout_milliseconds := 60000
 )
 from apostuca_mail_private.settings
 where id and delivery_enabled and content_approved and activated_at is not null;
$job$);
-- Privacy maintenance is independent of delivery gates, so pausing email cannot stop erasure.
-- Keep canonical notification IDs/fingerprint/provider correlation to prevent replay after purge.
select cron.schedule('apostuca-email-retention','17 3 * * *',$job$
 -- Retire expired retries even during a delivery pause; never steal a live lease.
 update apostuca_mail_private.outbox o
 set state=case when o.attempts=0 then 'suppressed' else 'uncertain' end,reason='expired_or_retry_limit',
 lease_token=null,lease_until=null,updated_at=clock_timestamp()
 from apostuca_private.notifications n where n.id=o.notification_id and o.state in ('queued','retry','leased')
 and (o.lease_until is null or o.lease_until<clock_timestamp())
 and (o.attempts>=5 or n.created_at<=clock_timestamp()-interval '12 hours');
 update apostuca_mail_private.outbox set frozen_payload=null
 where frozen_payload is not null and state in ('accepted','suppressed','dead','uncertain')
 and updated_at<clock_timestamp()-interval '30 days';
$job$);
commit;
-- Rollback after review: select cron.unschedule('apostuca-email-worker');
-- Keep apostuca-email-retention active while stored payloads remain, even when delivery is OFF.
-- Keep runtime/code/bank gates OFF until a separate, reviewed activation release.
