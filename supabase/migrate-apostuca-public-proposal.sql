-- Review-only single-ID lookup preserving the existing30-day public window. No data or write changes.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regclass('apostuca_private.invitations') is null then raise exception 'Install Apostuca V6 first.'; end if;
 if to_regprocedure('public.apostuca_public_proposal(text)') is not null then raise exception 'Public proposal lookup already installed; inspect before reapplying.'; end if;
end$$;
create function apostuca_private.public_proposal(p_id text) returns jsonb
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
  'creator',jsonb_build_object('username',p.creator->>'username','avatar',p.creator->>'avatar'),
  'taker',case when p.taker is not null then jsonb_build_object('username',p.taker->>'username','avatar',p.taker->>'avatar') end,
  'invitation',case when iv.proposal_id is not null then jsonb_build_object('invitee',jsonb_build_object('username',iv.invitee->>'username','avatar',iv.invitee->>'avatar'),'declined_at',iv.declined_at,'created_at',iv.created_at) end,
  'is_creator',false,'is_taker',false,'is_invitee',false,'mine',false,'public_only',true,
  'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
  'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
  'cancelled_at',p.cancelled_at,'cancelled_reason',p.cancelled_reason,
  'cancelled_by',case when p.cancelled_actor is not null then jsonb_build_object('username',p.cancelled_actor->>'username','avatar',p.cancelled_actor->>'avatar') end,
  'terms',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'contract_version',t.contract_version,'pricing_mode',case when t.contract_version='pastries-fixed-quantities-v5' then 'fixed' else 'odds' end,
   'kind',p.kind,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'closes_at',t.closes_at,'void_policy',t.void_policy,
   'creator_outcome',t.creator_outcome,'taker_outcome',t.taker_outcome,'base',t.base::text,'odds',t.odds::text,'multiplier_side',t.multiplier_side,
   'taker_due',trunc(coalesce(t.taker_quantity,t.base))::text,'creator_due',trunc(coalesce(t.creator_quantity,t.creator_due))::text,
   'author',jsonb_build_object('username',t.author->>'username','avatar',t.author->>'avatar'),
   'recipient',case when t.recipient is not null then jsonb_build_object('username',t.recipient->>'username','avatar',t.recipient->>'avatar') end,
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
revoke all on function apostuca_private.public_proposal(text) from public;
grant execute on function apostuca_private.public_proposal(text) to anon,authenticated;
create function public.apostuca_public_proposal(p_id text) returns jsonb
language sql stable security invoker set search_path='' as $$select apostuca_private.public_proposal(p_id)$$;
revoke all on function public.apostuca_public_proposal(text) from public;
grant execute on function public.apostuca_public_proposal(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
