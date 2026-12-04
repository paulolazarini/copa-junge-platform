-- Candidato local: após resultados revisados. Sem backfill de resultados/email/publicação.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regprocedure('apostuca_private.result_command(text,jsonb,uuid)') is null then raise exception 'Instale resultados revisados primeiro.'; end if;
 if to_regclass('apostuca_private.realized_entries') is not null then raise exception 'Pastucômetro já instalado.'; end if;
 if exists(select 1 from apostuca_private.results where status='final') then raise exception 'Existem resultados finais: revisar contabilização histórica antes de instalar, sem backfill automático.'; end if;
 if exists(select 1 from apostuca_mail_private.settings where delivery_enabled or content_approved) then raise exception 'Email deve continuar OFF.'; end if;
end$$;
-- Todo o legado Apostuca pertence exclusivamente à CJ7, inclusive propostas livres.
alter table apostuca_private.proposals add column edition text not null default 'COPA_JUNGE_7' check(edition='COPA_JUNGE_7');
create function apostuca_private.protect_edition() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='UPDATE' and new.edition is distinct from old.edition then raise exception 'Edição imutável.'; end if;
 if new.kind='match' and not exists(select 1 from apostuca_private.matches where id=new.match_id and edition=new.edition) then raise exception 'Confronto de outra edição.'; end if;
 return new;
end$$;
revoke all on function apostuca_private.protect_edition() from public,anon,authenticated;
create trigger apostuca_edition before insert or update on apostuca_private.proposals for each row execute function apostuca_private.protect_edition();
-- Normalização explícita das três versões aceitas. V4 sem quantidade nunca é acordo.
create function apostuca_private.agreement_quantities(p_term uuid) returns table(creator_risk numeric,taker_risk numeric)
 language sql stable security definer set search_path='' as $$
 select trunc(coalesce(t.creator_quantity,t.creator_due)),trunc(coalesce(t.taker_quantity,t.base))
 from apostuca_private.terms t where t.id=p_term
 and t.contract_version in ('pastries-no-deposit-v3','pastries-open-odds-v4','pastries-fixed-quantities-v5')
 and coalesce(t.creator_quantity,t.creator_due) between 1 and 1000000
 and coalesce(t.taker_quantity,t.base) between 1 and 1000000
 and trunc(coalesce(t.creator_quantity,t.creator_due))=coalesce(t.creator_quantity,t.creator_due)
 and trunc(coalesce(t.taker_quantity,t.base))=coalesce(t.taker_quantity,t.base);
$$;
revoke all on function apostuca_private.agreement_quantities(uuid) from public,anon,authenticated;
-- Recusa incompatibilidade em vez de omitir acordos silenciosamente do ranking.
do $$begin
 if exists(select 1 from apostuca_private.proposals p where p.agreed_term_id is not null and not exists(select 1 from apostuca_private.agreement_quantities(p.agreed_term_id))) then raise exception 'Termos históricos incompatíveis: revisar antes de incluir no Pastucômetro.'; end if;
end$$;
create function apostuca_private.protect_agreed_term() returns trigger language plpgsql security definer set search_path='' as $$begin
 if exists(select 1 from apostuca_private.proposals where agreed_term_id=old.id) then raise exception 'Termos aceitos são imutáveis.'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end$$;
revoke all on function apostuca_private.protect_agreed_term() from public,anon,authenticated;
create trigger apostuca_agreed_term before update or delete on apostuca_private.terms for each row execute function apostuca_private.protect_agreed_term();
create table apostuca_private.realized_entries(
 result_id uuid not null references apostuca_private.results(id),
 participant_id uuid not null references auth.users(id),
 proposal_id uuid not null references apostuca_private.proposals(id),
 edition text not null check(edition='COPA_JUNGE_7'),
 delta numeric not null check(delta=trunc(delta) and abs(delta)<=1000000),
 created_at timestamptz not null default clock_timestamp(),
 primary key(result_id,participant_id)
);
alter table apostuca_private.realized_entries enable row level security;
revoke all on apostuca_private.realized_entries from public,anon,authenticated;
create index apostuca_realized_edition on apostuca_private.realized_entries(edition,participant_id);
create trigger apostuca_realized_immutable before update or delete on apostuca_private.realized_entries for each row execute function apostuca_private.protect_result_history();
create function apostuca_private.record_result() returns trigger language plpgsql security definer set search_path='' as $$
declare p apostuca_private.proposals;q record; amount numeric;
begin
 if new.status<>'final' then return new; end if;
 select * into strict p from apostuca_private.proposals where id=new.proposal_id;
 if p.state<>'accepted' or p.agreed_term_id<>new.term_id then raise exception 'Acordo incompatível com o resultado.'; end if;
 select * into q from apostuca_private.agreement_quantities(new.term_id);
 if not found then raise exception 'Termos incompatíveis para contabilização.'; end if;
 amount:=case new.outcome when 'creator' then q.taker_risk when 'taker' then -q.creator_risk else 0 end;
 insert into apostuca_private.realized_entries(result_id,participant_id,proposal_id,edition,delta)
 values(new.id,p.creator_id,p.id,p.edition,amount),(new.id,p.taker_id,p.id,p.edition,-amount);
 return new;
end$$;
revoke all on function apostuca_private.record_result() from public,anon,authenticated;
create trigger apostuca_record_result after insert or update on apostuca_private.results for each row when(new.status='final') execute function apostuca_private.record_result();
-- Wrappers preservam validações, locks, requests, notificações e resposta idempotente.
alter function apostuca_private.result_command(text,jsonb,uuid) rename to result_base_command;
revoke all on function apostuca_private.result_base_command(text,jsonb,uuid) from public,anon,authenticated;
create function apostuca_private.result_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$begin
 return apostuca_private.result_base_command(p_action,p_payload,p_request_key)||jsonb_build_object('accounting_enabled',true);
end$$;
revoke all on function apostuca_private.result_command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.result_command(text,jsonb,uuid) to authenticated;
alter function apostuca_private.result_detail(uuid) rename to result_base_detail;
revoke all on function apostuca_private.result_base_detail(uuid) from public,anon,authenticated;
create function apostuca_private.result_detail(p_proposal_id uuid) returns jsonb
 language plpgsql stable security definer set search_path='' as $$declare detail jsonb;begin
 detail:=apostuca_private.result_base_detail(p_proposal_id);
 -- Somente dados do acordo autorizado, nunca versões privadas.
 return detail||jsonb_build_object('accounting_enabled',true,'edition','COPA_JUNGE_7','agreement',
 (detail->'agreement')||jsonb_build_object('creator',jsonb_build_object('username',detail#>>'{agreement,creator,username}','avatar',detail#>>'{agreement,creator,avatar}'),
 'taker',jsonb_build_object('username',detail#>>'{agreement,taker,username}','avatar',detail#>>'{agreement,taker,avatar}'))||(select jsonb_build_object('creator_due',q.creator_risk::text,'taker_due',q.taker_risk::text)from apostuca_private.proposals p cross join lateral apostuca_private.agreement_quantities(p.agreed_term_id)q where p.id=p_proposal_id),
 'realized',coalesce((select jsonb_agg(jsonb_build_object('side',case when e.participant_id=p.creator_id then 'creator' else 'taker' end,'delta',e.delta::text) order by e.participant_id)
 from apostuca_private.realized_entries e join apostuca_private.proposals p on p.id=e.proposal_id where p.id=p_proposal_id),'[]'::jsonb));
end$$;
revoke all on function apostuca_private.result_detail(uuid) from public,anon;
grant execute on function apostuca_private.result_detail(uuid) to authenticated;
create function apostuca_private.meter(p_edition text) returns jsonb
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
 people as (select distinct on(actor) actor,person from sides order by actor,accepted_at desc,id desc),
 realized as (select participant_id actor,sum(delta) delta from apostuca_private.realized_entries where edition=p_edition group by participant_id)
 select jsonb_agg(jsonb_build_object('public_id',md5(p_edition||':'||t.actor::text),'username',p.person->>'username','avatar',p.person->>'avatar',
 'agreements',t.agreements::text,'total_risk',t.risk::text,'realized',coalesce(r.delta,0)::text) order by coalesce(r.delta,0) desc,t.risk desc,t.agreements desc,t.actor)
 from totals t join people p using(actor) left join realized r using(actor)
 ),'[]'::jsonb));
end$$;
revoke all on function apostuca_private.meter(text) from public;
grant execute on function apostuca_private.meter(text) to anon,authenticated;
create function public.apostuca_meter(p_edition text default 'COPA_JUNGE_7') returns jsonb language sql stable security invoker set search_path='' as $$select apostuca_private.meter(p_edition)$$;
revoke all on function public.apostuca_meter(text) from public;
grant execute on function public.apostuca_meter(text) to anon,authenticated;
create function apostuca_private.results_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 return jsonb_build_object('is_admin',apostuca_private.result_admin(),'items',coalesce((select jsonb_agg(jsonb_build_object('proposal_id',r.proposal_id,'status',r.status,'outcome',r.outcome) order by r.created_at)
 from apostuca_private.results r join apostuca_private.proposals p on p.id=r.proposal_id where auth.uid() in(p.creator_id,p.taker_id)),'[]'::jsonb));
end$$;
revoke all on function apostuca_private.results_overview() from public,anon;
grant execute on function apostuca_private.results_overview() to authenticated;
create function public.apostuca_results_overview() returns jsonb language sql stable security invoker set search_path='' as $$select apostuca_private.results_overview()$$;
revoke all on function public.apostuca_results_overview() from public,anon;
grant execute on function public.apostuca_results_overview() to authenticated;
create function apostuca_private.result_queue(p_before timestamptz,p_before_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 if not apostuca_private.result_admin() then raise exception 'Somente o Admin existente pode consultar contestações.'; end if;
 if (p_before is null)<>(p_before_id is null) then raise exception 'Cursor inválido.'; end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('proposal_id',r.proposal_id,'result_id',r.id,'created_at',r.created_at) order by r.created_at desc,r.id desc)
 from (select proposal_id,id,created_at from apostuca_private.results where status='disputed' and(p_before is null or(created_at,id)<(p_before,p_before_id)) order by created_at desc,id desc limit 30)r),'[]'::jsonb));
end$$;
revoke all on function apostuca_private.result_queue(timestamptz,uuid) from public,anon;
grant execute on function apostuca_private.result_queue(timestamptz,uuid) to authenticated;
create function public.apostuca_result_queue(p_before timestamptz default null,p_before_id uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select apostuca_private.result_queue(p_before,p_before_id)$$;
revoke all on function public.apostuca_result_queue(timestamptz,uuid) from public,anon;
grant execute on function public.apostuca_result_queue(timestamptz,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
