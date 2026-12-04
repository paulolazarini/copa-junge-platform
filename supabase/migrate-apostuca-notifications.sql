-- Apply only AFTER the reviewed Apostuca V2/open-odds release. No backfill, email or flags.
begin;
do $$begin
 if to_regprocedure('apostuca_private.legacy_command(text,jsonb,uuid)') is null
 or not exists(select 1 from pg_attribute where attrelid='apostuca_private.terms'::regclass and attname='recipient_id' and not attisdropped) then
  raise exception 'Apostuca V2/open-odds must be installed before notifications.';
 end if;
end $$;
create table apostuca_private.notifications (
 id uuid primary key default gen_random_uuid(),
 event_id bigint not null references apostuca_private.events(id),
 recipient_id uuid not null references auth.users(id) on delete cascade,
 proposal_id uuid not null references apostuca_private.proposals(id),
 kind text not null check(kind in ('offer','counter','accept','cancel')),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz,
 unique(event_id,recipient_id)
);
alter table apostuca_private.notifications enable row level security;
revoke all on apostuca_private.notifications from public,anon,authenticated;
grant select on apostuca_private.notifications to authenticated;
grant update(read_at) on apostuca_private.notifications to authenticated;
create policy own_notifications_select on apostuca_private.notifications for select to authenticated
 using(recipient_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create policy own_notifications_read on apostuca_private.notifications for update to authenticated
 using(recipient_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) with check(recipient_id=(select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create index apostuca_notifications_inbox on apostuca_private.notifications(recipient_id,created_at desc,id);
create index apostuca_notifications_unread on apostuca_private.notifications(recipient_id) where read_at is null;
-- The event is inserted by the existing validated/serialized command. Trigger failure rolls
-- back the entire command. Retry with the command's request key never inserts a new event.
create function apostuca_private.notify_event() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.kind not in ('offer','counter','accept','cancel') then return new; end if;
 insert into apostuca_private.notifications(event_id,recipient_id,proposal_id,kind,created_at)
 select new.id,r.id,new.proposal_id,new.kind,new.created_at from (
  -- Directed V2 offers, or the legacy counter sent to the proposal creator.
  select coalesce(t.recipient_id,p.creator_id) id
   from apostuca_private.terms t join apostuca_private.proposals p on p.id=t.proposal_id
   where t.id=new.term_id and t.proposal_id=new.proposal_id and new.kind in ('offer','counter')
  union
  select p.creator_id from apostuca_private.proposals p where p.id=new.proposal_id and new.kind in ('accept','cancel')
  union
  select p.taker_id from apostuca_private.proposals p where p.id=new.proposal_id and new.kind in ('accept','cancel')
  union
  -- Cancelling an open proposal also closes private negotiations. Notify each participant
  -- independently; never expose the other recipients or their terms in the inbox.
  select t.author_id from apostuca_private.terms t where t.proposal_id=new.proposal_id and new.kind='cancel'
  union
  select t.recipient_id from apostuca_private.terms t where t.proposal_id=new.proposal_id and new.kind='cancel'
 ) r where r.id is not null and r.id<>new.actor_id
 on conflict(event_id,recipient_id) do nothing;
 return new;
end $$;
revoke all on function apostuca_private.notify_event() from public,anon,authenticated;
create trigger apostuca_notify_event after insert on apostuca_private.events
 for each row execute function apostuca_private.notify_event();
-- Invoker functions preserve RLS. Only the list response is exposed through PostgREST.
create function apostuca_private.notification_inbox(p_before timestamptz default null,p_before_id uuid default null)
 returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'unread_count',(select count(*) from apostuca_private.notifications where read_at is null),
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'proposal_id',n.proposal_id,'kind',n.kind,'created_at',n.created_at,'read_at',n.read_at) order by n.created_at desc,n.id desc)
 from (select id,proposal_id,kind,created_at,read_at from apostuca_private.notifications
 where p_before is null or (created_at,id)<(p_before,p_before_id)
 order by created_at desc,id desc limit 30) n),'[]'::jsonb))
 where auth.uid() is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
$$;
create function apostuca_private.notification_read(p_id uuid,p_read boolean)
 returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return false; end if;
 if p_read is null then return false; end if;
 update apostuca_private.notifications set read_at=case when p_read then coalesce(read_at,clock_timestamp()) else null end where id=p_id;
 return found;
end $$;
revoke all on function apostuca_private.notification_inbox(timestamptz,uuid),apostuca_private.notification_read(uuid,boolean) from public,anon;
grant execute on function apostuca_private.notification_inbox(timestamptz,uuid),apostuca_private.notification_read(uuid,boolean) to authenticated;
create function public.apostuca_notifications(p_before timestamptz default null,p_before_id uuid default null)
 returns jsonb language sql stable security invoker set search_path='' as $$select apostuca_private.notification_inbox(p_before,p_before_id)$$;
create function public.apostuca_notification_read(p_id uuid,p_read boolean)
 returns boolean language sql security invoker set search_path='' as $$select apostuca_private.notification_read(p_id,p_read)$$;
revoke all on function public.apostuca_notifications(timestamptz,uuid),public.apostuca_notification_read(uuid,boolean) from public,anon;
grant execute on function public.apostuca_notifications(timestamptz,uuid),public.apostuca_notification_read(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
