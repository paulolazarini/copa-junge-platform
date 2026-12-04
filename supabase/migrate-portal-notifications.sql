-- Separate, review-only migration AFTER Apostuca notifications and existing Pastola/Pick'em schema.
-- No backfill, activation flags, scheduler, email or mutating state reads.
begin;
set local lock_timeout='5s';
do $$begin
 if to_regclass('apostuca_private.notifications') is null
 or to_regclass('public.fantasy_rounds') is null or to_regclass('public.cj7_pickem_settings') is null then
  raise exception 'Install Apostuca notifications, Pastola and two-stage Pickem before portal notifications.';
 end if;
end $$;
create schema if not exists portal_private;
revoke all on schema portal_private from public,anon,authenticated;
grant usage on schema portal_private to authenticated;
create table portal_private.notification_events(
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique,
 kind text not null check(kind in ('fantasy_market_open','pickem_playoffs_open')),
 season text not null,round_number integer,phase text,
 created_at timestamptz not null default clock_timestamp(),
 check((kind='fantasy_market_open' and season='CJ7' and round_number between 1 and 7 and phase='market')
  or (kind='pickem_playoffs_open' and season='COPA_JUNGE_7' and round_number is null and phase='playoffs'))
);
create table portal_private.notification_reads(
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null references portal_private.notification_events(id) on delete cascade,
 read_at timestamptz,primary key(user_id,event_id)
);
alter table portal_private.notification_events enable row level security;
alter table portal_private.notification_reads enable row level security;
revoke all on portal_private.notification_events,portal_private.notification_reads from public,anon,authenticated;
grant select on portal_private.notification_events,portal_private.notification_reads to authenticated;
grant insert(user_id,event_id,read_at),update(read_at) on portal_private.notification_reads to authenticated;
create policy authenticated_events on portal_private.notification_events for select to authenticated
 using((select auth.uid()) is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create policy own_reads_select on portal_private.notification_reads for select to authenticated
 using(user_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create policy own_reads_insert on portal_private.notification_reads for insert to authenticated
 with check(user_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create policy own_reads_update on portal_private.notification_reads for update to authenticated
 using(user_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false))
 with check(user_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create index portal_notification_events_created on portal_private.notification_events(created_at desc,id desc);
-- Commands already validate admin, schedule and matchups. This observer captures ONLY a real
-- committed availability transition. No RPC for observing state and no event on page load.
create function portal_private.notify_market_transition() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.season='CJ7' and new.status='ABERTA' and new.deadline>clock_timestamp()
 and exists(select 1 from public.fantasy_seasons s where s.id=new.season and not s.recalculating)
 and not exists(select 1 from public.fantasy_rounds r where r.season=new.season and r.number<new.number and r.status<>'FINALIZADA')
 and (tg_op='INSERT' or old.status is distinct from 'ABERTA' or old.deadline<=clock_timestamp()) then
  insert into portal_private.notification_events(event_key,kind,season,round_number,phase)
  values('fantasy:'||new.season||':round:'||new.number||':market-open','fantasy_market_open',new.season,new.number,'market')
  on conflict(event_key) do nothing;
 end if;
 return new;
end $$;
create function portal_private.notify_pickem_transition() returns trigger
 language plpgsql security definer set search_path='' as $$
declare valid_new boolean;valid_old boolean:=false;
begin
 valid_new:=new.id and new.playoff_pick_deadline>clock_timestamp()
  and cardinality(new.playoff_seeds)=4
  and cardinality(array(select distinct t from unnest(new.playoff_seeds) t))=4
  and new.playoff_seeds<@array['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1']::text[];
 if tg_op='UPDATE' then
  valid_old:=old.id and old.playoff_pick_deadline>clock_timestamp() and cardinality(old.playoff_seeds)=4
   and cardinality(array(select distinct t from unnest(old.playoff_seeds) t))=4
   and old.playoff_seeds<@array['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1']::text[];
 end if;
 if valid_new and not coalesce(valid_old,false) then
  insert into portal_private.notification_events(event_key,kind,season,phase)
   values('pickem:COPA_JUNGE_7:playoffs:open','pickem_playoffs_open','COPA_JUNGE_7','playoffs')
   on conflict(event_key) do nothing;
 end if;
 return new;
end $$;
revoke all on function portal_private.notify_market_transition(),portal_private.notify_pickem_transition() from public,anon,authenticated;
create trigger portal_notify_market after insert or update on public.fantasy_rounds
 for each row execute function portal_private.notify_market_transition();
create trigger portal_notify_pickem after insert or update on public.cj7_pickem_settings
 for each row execute function portal_private.notify_pickem_transition();
create function portal_private.notification_feed()
 returns table(key text,id uuid,source text,kind text,season text,round_number integer,phase text,proposal_id uuid,created_at timestamptz,read_at timestamptz)
 language sql stable security invoker set search_path='' as $$
 select 'apostuca:'||n.id,n.id,'apostuca',n.kind,'COPA_JUNGE_7',null::integer,null::text,n.proposal_id,n.created_at,n.read_at
  from apostuca_private.notifications n
 union all
 select 'portal:'||e.id,e.id,'portal',e.kind,e.season,e.round_number,e.phase,null::uuid,e.created_at,r.read_at
  from portal_private.notification_events e left join portal_private.notification_reads r on r.event_id=e.id and r.user_id=auth.uid();
$$;
create function public.portal_notifications(p_before timestamptz default null,p_before_key text default null)
 returns jsonb language sql stable security invoker set search_path='' as $$
 with feed as materialized(select * from portal_private.notification_feed())
 select jsonb_build_object('unread_count',(select count(*) from feed where read_at is null),
 'items',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc,n.key desc) from
 (select * from feed where p_before is null or (created_at,key)<(p_before,p_before_key)
 order by created_at desc,key desc limit 30)n),'[]'::jsonb))
 where auth.uid() is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
$$;
create function public.portal_notification_read(p_key text,p_read boolean)
 returns boolean language plpgsql security invoker set search_path='' as $$
declare event_uuid uuid;
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) or p_read is null then return false; end if;
 if p_key is null or p_key!~'^(apostuca|portal):[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return false; end if;
 event_uuid:=split_part(p_key,':',2)::uuid;
 if split_part(p_key,':',1)='apostuca' then
  return apostuca_private.notification_read(event_uuid,p_read);
 end if;
 insert into portal_private.notification_reads(user_id,event_id,read_at)
 select auth.uid(),id,case when p_read then clock_timestamp() end from portal_private.notification_events where id=event_uuid
 on conflict(user_id,event_id) do update set read_at=case when p_read then coalesce(portal_private.notification_reads.read_at,excluded.read_at) end;
 return found;
end $$;
revoke all on function portal_private.notification_feed(),public.portal_notifications(timestamptz,text),public.portal_notification_read(text,boolean) from public,anon;
grant execute on function portal_private.notification_feed(),public.portal_notifications(timestamptz,text),public.portal_notification_read(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
