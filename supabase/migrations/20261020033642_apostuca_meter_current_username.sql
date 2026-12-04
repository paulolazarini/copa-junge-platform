-- LOCAL REVIEW ONLY. Phase1: stale display labels, no generated usernames/backfill.
-- Changes only the existing private read projection. No Auth writes, email reads or grants.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regprocedure('apostuca_private.meter(text)') is null then raise exception 'Install reviewed Pastucômetro first.'; end if;
 if md5(pg_get_functiondef('apostuca_private.meter(text)'::regprocedure)) is distinct from 'cab0ce141ddeae462891501c2ab233cc' then
  raise exception 'Pastucômetro definition changed or identity patch already installed; inspect before replacing.';
 end if;
end$$;
create or replace function apostuca_private.meter(p_edition text) returns jsonb
 language plpgsql stable security definer set search_path='' as $$begin
 if p_edition is distinct from 'COPA_JUNGE_7' then raise exception 'Edição indisponível.'; end if;
 if not coalesce((select enabled from apostuca_private.settings where id),false) then return jsonb_build_object('enabled',false,'edition',p_edition,'items','[]'::jsonb); end if;
 return jsonb_build_object('enabled',true,'edition',p_edition,'server_now',statement_timestamp(),'items',coalesce((
 with agreements as (
 select p.*,q.creator_risk,q.taker_risk from apostuca_private.proposals p cross join lateral apostuca_private.agreement_quantities(p.agreed_term_id) q
 left join apostuca_private.results r on r.proposal_id=p.id
 where p.edition=p_edition and p.state='accepted' and (r.outcome is null or r.outcome<>'cancelled')
 ), sides as (
 select id,accepted_at,creator_id actor,creator person,creator_risk risk from agreements
 union all select id,accepted_at,taker_id,taker,taker_risk from agreements
 ), totals as (select actor,count(*) agreements,sum(risk) risk from sides group by actor),
 -- Current public label by immutable account UUID; historical snapshots remain unchanged.
 people as (
 select distinct on(s.actor) s.actor,
 s.person||jsonb_build_object('username',coalesce(
 case when normalize(btrim(u.raw_user_meta_data->>'username'),NFC) ~ '^[[:alnum:]_.-]{2,24}$'
 then normalize(btrim(u.raw_user_meta_data->>'username'),NFC) end,
 case when normalize(btrim(s.person->>'username'),NFC) ~ '^[[:alnum:]_.-]{2,24}$'
 then normalize(btrim(s.person->>'username'),NFC) end,
 'Jogador CJ')) person
 from sides s left join auth.users u on u.id=s.actor
 and not coalesce((to_jsonb(u)->>'is_anonymous')::boolean,false)
 and (to_jsonb(u)->>'deleted_at') is null
 order by s.actor,s.accepted_at desc,s.id desc
 ),
 realized as (select participant_id actor,sum(delta) delta from apostuca_private.realized_entries where edition=p_edition group by participant_id)
 select jsonb_agg(jsonb_build_object('public_id',md5(p_edition||':'||t.actor::text),'username',p.person->>'username','avatar',p.person->>'avatar',
 'agreements',t.agreements::text,'total_risk',t.risk::text,'realized',coalesce(r.delta,0)::text) order by coalesce(r.delta,0) desc,t.risk desc,t.agreements desc,t.actor)
 from totals t join people p using(actor) left join realized r using(actor)
 ),'[]'::jsonb));
end$$;
notify pgrst,'reload schema';
commit;
