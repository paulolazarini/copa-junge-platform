-- LOCAL REVIEW ONLY. Current public labels in existing fields; no storage/Auth writes or new API grants.
-- Independent of fallback core/hook: use the same existing account UUID and username source.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if exists(select 1 from pg_proc where oid in('apostuca_private.state()'::regprocedure,'apostuca_private.public_proposal(text)'::regprocedure) and proowner<>current_user::regrole::oid) then
  raise exception 'Read core owner differs from migration role; coordinate private helper ownership before applying.';
 end if;
 if md5(pg_get_functiondef('apostuca_private.state()'::regprocedure)) is distinct from 'd4412b1b5c8bced419a24cd2caf874a0'
 or md5(pg_get_functiondef('apostuca_private.public_proposal(text)'::regprocedure)) is distinct from '57a47cca240367b0db61322fa82be422' then
  raise exception 'Apostuca read projection changed; inspect before replacing.';
 end if;
end$$;
-- Invoker-only helper, callable only inside the existing private read cores.
create function apostuca_private.display_identity(p_user uuid,p_snapshot jsonb)returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' then null else
 jsonb_build_object('username',coalesce((select normalize(btrim(u.raw_user_meta_data->>'username'),NFC)
 from auth.users u where u.id=p_user and not coalesce(u.is_anonymous,false) and u.deleted_at is null
 and normalize(btrim(u.raw_user_meta_data->>'username'),NFC)~'^[[:alnum:]_.-]{2,24}$'),p_snapshot->>'username'),
 'avatar',p_snapshot->>'avatar')end;
$$;
revoke all on function apostuca_private.display_identity(uuid,jsonb)from public,anon,authenticated;
create or replace function apostuca_private.state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled,'server_now',statement_timestamp(),
 'features',jsonb_build_object('exclusive_invites',true),
 'matches',case when s.enabled then coalesce((select jsonb_agg(to_jsonb(m) order by m.starts_at) from apostuca_private.matches m where m.closes_at>statement_timestamp()),'[]') else '[]'::jsonb end,
 'proposals',case when s.enabled then coalesce((select jsonb_agg(row_data order by created_at desc) from (
 select p.created_at,jsonb_build_object('id',p.id,'kind',p.kind,'match',p.match_snapshot||jsonb_build_object('starts_at',case when p.kind='match' then m.starts_at end,'closes_at',case when p.kind='match' then m.closes_at else p.closes_at end),'creator',apostuca_private.display_identity(p.creator_id,p.creator),'taker',apostuca_private.display_identity(p.taker_id,p.taker),
 'invitation',case when iv.proposal_id is not null then jsonb_build_object('invitee',apostuca_private.display_identity(iv.invitee_id,iv.invitee),'declined_at',iv.declined_at,'created_at',iv.created_at) end,'is_invitee',coalesce(iv.invitee_id=auth.uid(),false),
 'is_creator',p.creator_id=auth.uid(),'is_taker',p.taker_id=auth.uid(),'mine',p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid())),
 'cancelled_at',p.cancelled_at,'cancelled_by',apostuca_private.display_identity(p.cancelled_by,p.cancelled_actor),'cancelled_reason',p.cancelled_reason,'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
 'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
 'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'contract_version',t.contract_version,'pricing_mode',case when t.contract_version='pastries-fixed-quantities-v5' then 'fixed' else 'odds' end,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'kind',p.kind,'closes_at',t.closes_at,'void_policy',t.void_policy,'author',apostuca_private.display_identity(t.author_id,t.author),'is_author',t.author_id=auth.uid(),'creator_authored',t.author_id=p.creator_id,'taker_outcome',t.taker_outcome,'creator_outcome',t.creator_outcome,'base',t.base::text,'taker_due',trunc(coalesce(t.taker_quantity,t.base))::text,'multiplier_side',t.multiplier_side,'recipient',apostuca_private.display_identity(t.recipient_id,t.recipient),'is_recipient',t.recipient_id=auth.uid(),'parent_term_id',t.parent_term_id,'odds',t.odds::text,'creator_due',trunc(coalesce(t.creator_quantity,t.creator_due))::text,'created_at',t.created_at,'decision',(select d.decision from apostuca_private.decisions d where d.term_id=t.id)) order by t.created_at) from apostuca_private.terms t where t.proposal_id=p.id and (t.id=p.original_term_id or t.id=p.agreed_term_id or t.author_id=auth.uid() or t.recipient_id=auth.uid() or (t.contract_version='pastries-no-deposit-v3' and p.creator_id=auth.uid()))),'[]'),
 'events',case when p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'term_id',e.term_id,'created_at',e.created_at) order by e.id) from apostuca_private.events e where e.proposal_id=p.id and (e.term_id is null or exists(select 1 from apostuca_private.terms et where et.id=e.term_id and (et.id=p.original_term_id or et.id=p.agreed_term_id or et.author_id=auth.uid() or et.recipient_id=auth.uid())))),'[]') else '[]'::jsonb end) row_data
 from apostuca_private.proposals p left join apostuca_private.matches m on m.id=p.match_id left join apostuca_private.invitations iv on iv.proposal_id=p.id
 where p.id in (select recent.id from apostuca_private.proposals recent left join apostuca_private.matches rm on rm.id=recent.match_id where recent.state in ('open','accepted','cancelled') and (case when recent.kind='match' then rm.closes_at else recent.closes_at end)>statement_timestamp()-interval '30 days' order by recent.created_at desc limit 200) or p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid()))
 order by p.created_at desc) feed),'[]') else '[]'::jsonb end)
 from apostuca_private.settings s where id;
$$;
create or replace function apostuca_private.public_proposal(p_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare enabled_n boolean; pid uuid; proposal_n jsonb;
begin
 select enabled into enabled_n from apostuca_private.settings where id;
 if not coalesce(enabled_n,false) or p_id is null or p_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  return jsonb_build_object('enabled',coalesce(enabled_n,false),'server_now',statement_timestamp(),'proposal',null);
 end if;
 pid:=p_id::uuid;
 select jsonb_build_object(
  'id',p.id,'kind',p.kind,
  'match',jsonb_build_object('title',p.match_snapshot->>'title','outcomes',p.match_snapshot->'outcomes','starts_at',case when p.kind='match' then m.starts_at end,'closes_at',case when p.kind='match' then m.closes_at else p.closes_at end),
  'creator',apostuca_private.display_identity(p.creator_id,p.creator),
  'taker',case when p.taker is not null then apostuca_private.display_identity(p.taker_id,p.taker) end,
  'invitation',case when iv.proposal_id is not null then jsonb_build_object('invitee',apostuca_private.display_identity(iv.invitee_id,iv.invitee),'declined_at',iv.declined_at,'created_at',iv.created_at) end,
  'is_creator',false,'is_taker',false,'is_invitee',false,'mine',false,'public_only',true,
  'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
  'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
  'cancelled_at',p.cancelled_at,'cancelled_reason',p.cancelled_reason,
  'cancelled_by',case when p.cancelled_actor is not null then apostuca_private.display_identity(p.cancelled_by,p.cancelled_actor) end,
  'terms',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'contract_version',t.contract_version,'pricing_mode',case when t.contract_version='pastries-fixed-quantities-v5' then 'fixed' else 'odds' end,
   'kind',p.kind,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'closes_at',t.closes_at,'void_policy',t.void_policy,
   'creator_outcome',t.creator_outcome,'taker_outcome',t.taker_outcome,'base',t.base::text,'odds',t.odds::text,'multiplier_side',t.multiplier_side,
   'taker_due',trunc(coalesce(t.taker_quantity,t.base))::text,'creator_due',trunc(coalesce(t.creator_quantity,t.creator_due))::text,
   'author',apostuca_private.display_identity(t.author_id,t.author),
   'recipient',case when t.recipient is not null then apostuca_private.display_identity(t.recipient_id,t.recipient) end,
   'is_author',false,'is_recipient',false,'creator_authored',t.author_id=p.creator_id,'parent_term_id',null,'decision',null,'created_at',t.created_at
  ) order by t.created_at) from apostuca_private.terms t where t.proposal_id=p.id and t.id in (p.original_term_id,p.agreed_term_id)),'[]'::jsonb),
  'events','[]'::jsonb
 ) into proposal_n
 from apostuca_private.proposals p
 left join apostuca_private.matches m on m.id=p.match_id
 left join apostuca_private.invitations iv on iv.proposal_id=p.id
 where p.id=pid and p.state in ('open','accepted','cancelled')
 and (case when p.kind='match' then m.closes_at else p.closes_at end)>statement_timestamp()-interval '30 days';
 return jsonb_build_object('enabled',true,'server_now',statement_timestamp(),'proposal',proposal_n);
end$$;
notify pgrst,'reload schema';
commit;
