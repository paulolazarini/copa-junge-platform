-- CANDIDATO LOCAL. Não publicar sem revisão. Não altera saldo, métricas, emails ou consentimento.
-- Instalar após V6 + notificações + preparação de email OFF. Mantém o wrapper intacto.
begin;
set local lock_timeout='5s';
do $$begin
 if to_regclass('apostuca_private.invitations') is null
 or to_regprocedure('apostuca_private.email_base_command(text,jsonb,uuid)') is null then
  raise exception 'Instale V6 e preparação de email OFF antes de resultados.';
 end if;
 if position('email_base_command' in pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure))=0
 or position('invitee_id' in pg_get_functiondef('apostuca_private.email_base_command(text,jsonb,uuid)'::regprocedure))=0 then
  raise exception 'Preserve o wrapper email sobre a implementação V6.';
 end if;
 if exists(select 1 from apostuca_mail_private.settings where delivery_enabled or content_approved) then
  raise exception 'Email deve permanecer OFF nesta revisão.';
 end if;
 if to_regclass('apostuca_private.results') is not null then raise exception 'Resultados já instalados.'; end if;
end$$;
-- O Admin global existente é o mesmo de modules/admin-access.js e das RPCs Pickem.
-- Resolve a conta corrente no servidor por auth.uid(); não confia em metadata ou email fornecido.
create function apostuca_private.result_admin() returns boolean
 language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 and exists(select 1 from auth.users where id=auth.uid() and lower(btrim(email))='admin@example.com');
$$;
revoke all on function apostuca_private.result_admin() from public,anon,authenticated;
create table apostuca_private.results(
 proposal_id uuid primary key references apostuca_private.proposals(id),
 id uuid not null unique default gen_random_uuid(),
 term_id uuid not null,
 proposed_by uuid not null references auth.users(id),
 proposed_outcome text not null check(proposed_outcome in ('creator','taker','draw','cancelled','inconclusive')),
 proposal_reason text not null check(length(btrim(proposal_reason)) between 10 and 1000),
 status text not null check(status in ('pending','disputed','final')),
 outcome text check(outcome in ('creator','taker','draw','cancelled','inconclusive')),
 confirmed_by uuid references auth.users(id),
 disputed_by uuid references auth.users(id), dispute_reason text,
 decided_by uuid references auth.users(id), admin_reason text,
 created_at timestamptz not null default clock_timestamp(), finalized_at timestamptz,
 foreign key(proposal_id,term_id) references apostuca_private.terms(proposal_id,id),
 check((status='final')=(outcome is not null and finalized_at is not null)),
 check(confirmed_by is null or confirmed_by<>proposed_by),
 check(disputed_by is null or disputed_by<>proposed_by),
 check((disputed_by is null)=(dispute_reason is null)),
 check(dispute_reason is null or length(btrim(dispute_reason)) between 10 and 1000),
 check((decided_by is null)=(admin_reason is null)),
 check(admin_reason is null or length(btrim(admin_reason)) between 10 and 1000),
 check(status<>'pending' or (confirmed_by is null and disputed_by is null and decided_by is null)),
 check(status<>'disputed' or (disputed_by is not null and confirmed_by is null and decided_by is null)),
 check(status<>'final' or ((confirmed_by is not null and decided_by is null and disputed_by is null and outcome=proposed_outcome)
  or (confirmed_by is null and decided_by is not null and disputed_by is not null)))
);
create table apostuca_private.result_audit(
 id bigint generated always as identity primary key,
 result_id uuid not null references apostuca_private.results(id),
 event_id bigint not null unique references apostuca_private.events(id),
 actor_id uuid not null references auth.users(id),
 action text not null check(action in ('propose','confirm','dispute','adjudicate')),
 outcome text, reason text, created_at timestamptz not null default clock_timestamp()
);
create table apostuca_private.result_requests(
 actor_id uuid not null references auth.users(id),request_key uuid not null,
 command jsonb not null,response jsonb not null,primary key(actor_id,request_key)
);
create index apostuca_result_audit_history on apostuca_private.result_audit(result_id,id);
alter table apostuca_private.results enable row level security;
alter table apostuca_private.result_audit enable row level security;
alter table apostuca_private.result_requests enable row level security;
revoke all on apostuca_private.results,apostuca_private.result_audit,apostuca_private.result_requests from public,anon,authenticated;
-- No direct table access. Private cores validate participant/Admin on every call.
create function apostuca_private.protect_result_history() returns trigger language plpgsql set search_path='' as $$begin
 raise exception 'Histórico de resultado imutável.';
end$$;
revoke all on function apostuca_private.protect_result_history() from public,anon,authenticated;
create trigger result_audit_immutable before update or delete on apostuca_private.result_audit
 for each row execute function apostuca_private.protect_result_history();
create trigger result_requests_immutable before update or delete on apostuca_private.result_requests
 for each row execute function apostuca_private.protect_result_history();
-- Preserve the proposed evidence/participants forever, and final decisions cannot be overwritten.
create function apostuca_private.protect_result() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='DELETE' then raise exception 'Histórico de resultado imutável.'; end if;
 if old.status='final' or new.proposal_id is distinct from old.proposal_id or new.id is distinct from old.id
 or new.term_id is distinct from old.term_id or new.proposed_by is distinct from old.proposed_by
 or new.proposed_outcome is distinct from old.proposed_outcome or new.proposal_reason is distinct from old.proposal_reason
 or new.created_at is distinct from old.created_at
 or not ((old.status='pending' and new.status in ('disputed','final')) or (old.status='disputed' and new.status='final'))
 or (old.status='disputed' and (new.disputed_by is distinct from old.disputed_by or new.dispute_reason is distinct from old.dispute_reason)) then
  raise exception 'Transição de resultado inválida ou já homologada.';
 end if;
 return new;
end$$;
revoke all on function apostuca_private.protect_result() from public,anon,authenticated;
create trigger protect_result before update or delete on apostuca_private.results
 for each row execute function apostuca_private.protect_result();
-- Also protects against ALL legacy/public/email command paths; they already lock this row.
create function apostuca_private.protect_result_proposal() returns trigger
 language plpgsql security definer set search_path='' as $$begin
 if exists(select 1 from apostuca_private.results where proposal_id=old.id)
 and (tg_op='DELETE' or new.state is distinct from old.state or new.agreed_term_id is distinct from old.agreed_term_id
 or new.creator_id is distinct from old.creator_id or new.taker_id is distinct from old.taker_id) then
  raise exception 'Resultado em validação ou homologado: cancelamento exige fluxo revisado.';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end$$;
revoke all on function apostuca_private.protect_result_proposal() from public,anon,authenticated;
create trigger protect_result_proposal before update or delete on apostuca_private.proposals
 for each row execute function apostuca_private.protect_result_proposal();
alter table apostuca_private.notifications drop constraint notifications_kind_check,
 add constraint notifications_kind_check check(kind in ('offer','counter','accept','cancel','invite','invite_declined',
 'result_proposed','result_disputed','result_confirmed','result_adjudicated'));
create function apostuca_private.result_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); p apostuca_private.proposals; r apostuca_private.results;
 previous apostuca_private.result_requests; cmd jsonb; response_n jsonb; key_n text;
 outcome_n text; reason_n text; event_n bigint; kind_n text; admin_n boolean;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_request_key is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Solicitação inválida.'; end if;
 if p_action is null or p_action not in ('propose','confirm','dispute','adjudicate') then raise exception 'Ação inválida.'; end if;
 for key_n in select jsonb_object_keys(p_payload) loop
  if not key_n=any(case p_action when 'propose' then array['proposal_id','outcome','reason']
   when 'confirm' then array['proposal_id','result_id'] when 'dispute' then array['proposal_id','result_id','reason']
   else array['proposal_id','result_id','outcome','reason'] end) then raise exception 'Campo não permitido.'; end if;
 end loop;
 cmd:=jsonb_build_object('action',p_action,'payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended('apostuca-result:'||u::text||p_request_key::text,0));
 select * into previous from apostuca_private.result_requests where actor_id=u and request_key=p_request_key;
 if found then
  if previous.command<>cmd then raise exception 'Chave já usada para outro resultado.'; end if;
  return previous.response;
 end if;
 if not (select enabled from apostuca_private.settings where id) then raise exception 'Apostuca ainda não está disponível.'; end if;
 select * into p from apostuca_private.proposals where id=(p_payload->>'proposal_id')::uuid for update;
 admin_n:=apostuca_private.result_admin();
 if not found or not coalesce(u=p.creator_id or u=p.taker_id or (p_action='adjudicate' and admin_n),false) then
  raise exception 'Acordo indisponível para esta conta.';
 end if;
 if p.state<>'accepted' then raise exception 'Somente acordos aceitos podem ter resultado.'; end if;
 select * into r from apostuca_private.results where proposal_id=p.id;
 if p_action in ('propose','adjudicate') then
  outcome_n:=p_payload->>'outcome';
  if outcome_n is null or outcome_n not in ('creator','taker','draw','cancelled','inconclusive') then raise exception 'Escolha um resultado válido.'; end if;
 end if;
 if p_action<>'confirm' then
  reason_n:=btrim(p_payload->>'reason',E' \t\n\r\f'||chr(11)||chr(160));
  if coalesce(length(reason_n),0) not between 10 and 1000 or regexp_replace(reason_n,E'[\n\r\t]','','g') ~ '[[:cntrl:]]' then
   raise exception 'Escreva uma justificativa de 10 a 1.000 caracteres.';
  end if;
 end if;
 if p_action='propose' then
  if r.id is not null then raise exception 'Este acordo já tem resultado em validação ou homologado.'; end if;
  insert into apostuca_private.results(proposal_id,term_id,proposed_by,proposed_outcome,proposal_reason,status)
  values(p.id,p.agreed_term_id,u,outcome_n,reason_n,'pending') returning * into r;
  kind_n:='result_proposed';
 else
  if r.id is null or r.id is distinct from (p_payload->>'result_id')::uuid then raise exception 'Resultado indisponível ou desatualizado.'; end if;
  if p_action in ('confirm','dispute') then
   if u=r.proposed_by then raise exception 'Somente o outro participante pode confirmar ou contestar.'; end if;
   if r.status<>'pending' then raise exception 'Resultado já confirmado ou contestado.'; end if;
   if p_action='confirm' then
    update apostuca_private.results set status='final',outcome=proposed_outcome,confirmed_by=u,finalized_at=clock_timestamp() where proposal_id=p.id returning * into r;
    outcome_n:=r.outcome;kind_n:='result_confirmed';
   else
    update apostuca_private.results set status='disputed',disputed_by=u,dispute_reason=reason_n where proposal_id=p.id returning * into r;
    kind_n:='result_disputed';
   end if;
  else
   if not admin_n then raise exception 'Somente o Admin existente pode decidir.'; end if;
   if r.status<>'disputed' then raise exception 'Somente resultados contestados aguardam decisão Admin.'; end if;
   update apostuca_private.results set status='final',outcome=outcome_n,decided_by=u,admin_reason=reason_n,finalized_at=clock_timestamp() where proposal_id=p.id returning * into r;
   kind_n:='result_adjudicated';
  end if;
 end if;
 insert into apostuca_private.events(proposal_id,actor_id,kind,term_id) values(p.id,u,kind_n,p.agreed_term_id) returning id into event_n;
 insert into apostuca_private.result_audit(result_id,event_id,actor_id,action,outcome,reason)
 values(r.id,event_n,u,p_action,outcome_n,reason_n);
 -- Existing event observer ignores these new kinds. Notices are minimal and transactional.
 insert into apostuca_private.notifications(event_id,recipient_id,proposal_id,kind)
 select event_n,recipient,p.id,kind_n from unnest(array[p.creator_id,p.taker_id]) recipient
 where recipient<>u on conflict(event_id,recipient_id) do nothing;
 response_n:=jsonb_build_object('proposal_id',p.id,'result_id',r.id,'status',r.status,
 'outcome',r.outcome,'accounting_enabled',false);
 insert into apostuca_private.result_requests values(u,p_request_key,cmd,response_n);
 return response_n;
end$$;
revoke all on function apostuca_private.result_command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.result_command(text,jsonb,uuid) to authenticated;
create function public.apostuca_result_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
 language sql security invoker set search_path='' as $$select apostuca_private.result_command(p_action,p_payload,p_request_key)$$;
revoke all on function public.apostuca_result_command(text,jsonb,uuid) from public,anon;
grant execute on function public.apostuca_result_command(text,jsonb,uuid) to authenticated;
-- Private detail only; no public balance endpoint and no broad negotiation access for Admin.
create function apostuca_private.result_detail(p_proposal_id uuid) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare p apostuca_private.proposals; r apostuca_private.results; admin_n boolean;begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 select * into p from apostuca_private.proposals where id=p_proposal_id;
 admin_n:=apostuca_private.result_admin();
 if not found then raise exception 'Acordo indisponível para esta conta.'; end if;
 select * into r from apostuca_private.results where proposal_id=p.id;
 if not coalesce(auth.uid()=p.creator_id or auth.uid()=p.taker_id or (admin_n and (r.status='disputed' or r.decided_by=auth.uid())),false) then
  raise exception 'Acordo indisponível para esta conta.';
 end if;
 return jsonb_build_object('proposal_id',p.id,'accounting_enabled',false,'result',case when r.id is not null then
 jsonb_build_object('id',r.id,'status',r.status,'proposed_outcome',r.proposed_outcome,'proposal_reason',r.proposal_reason,
 'is_proposer',r.proposed_by=auth.uid(),'outcome',r.outcome,'dispute_reason',r.dispute_reason,'admin_reason',r.admin_reason,
 'created_at',r.created_at,'finalized_at',r.finalized_at) end,
 'agreement',(select jsonb_build_object('term_id',t.id,'statement',t.statement,'criterion',t.criterion,'creator',p.creator,'taker',p.taker,'creator_outcome',t.creator_outcome,'taker_outcome',t.taker_outcome,'taker_due',coalesce(t.taker_quantity,t.base)::text,'creator_due',coalesce(t.creator_quantity,t.creator_due)::text,'void_policy',t.void_policy) from apostuca_private.terms t where t.id=p.agreed_term_id),
 'can_propose',p.state='accepted' and r.id is null and auth.uid() in (p.creator_id,p.taker_id),
 'can_respond',coalesce(r.status='pending' and r.proposed_by<>auth.uid() and auth.uid() in (p.creator_id,p.taker_id),false),
 'can_adjudicate',coalesce(admin_n and r.status='disputed',false));
end$$;
revoke all on function apostuca_private.result_detail(uuid) from public,anon;
grant execute on function apostuca_private.result_detail(uuid) to authenticated;
create function public.apostuca_result_detail(p_proposal_id uuid) returns jsonb
 language sql stable security invoker set search_path='' as $$select apostuca_private.result_detail(p_proposal_id)$$;
revoke all on function public.apostuca_result_detail(uuid) from public,anon;
grant execute on function public.apostuca_result_detail(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
