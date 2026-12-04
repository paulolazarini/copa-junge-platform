-- CANDIDATO LOCAL (CJ-003). Não aplicado em nenhum banco remoto.
-- Admin global existente (apostuca_private.result_admin) define o vencedor de um acordo aceito sem resultado
-- ou com resultado pendente, sem aceite bilateral. Reutiliza result_command, trava da proposta, idempotência
-- result_requests e o ledger realized_entries (trigger record_result). Sem auditoria, notificação ou evento novos.
begin;
set local lock_timeout='5s';
do $$
declare n integer;
begin
 if to_regclass('apostuca_private.results') is null or to_regclass('apostuca_private.realized_entries') is null
 or to_regprocedure('apostuca_private.result_command(text,jsonb,uuid)') is null
 or to_regprocedure('apostuca_private.result_base_command(text,jsonb,uuid)') is null
 or to_regprocedure('apostuca_private.result_admin()') is null then
  raise exception 'Instale resultados e Pastucômetro antes da decisão administrativa.';
 end if;
 if to_regprocedure('apostuca_private.result_bilateral_command(text,jsonb,uuid)') is not null then
  raise exception 'Decisão administrativa já instalada.';
 end if;
 select count(*) into n from pg_constraint where conrelid='apostuca_private.results'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%(confirmed_by IS NULL) AND (decided_by IS NOT NULL) AND (disputed_by IS NOT NULL)%';
 if n<>1 then raise exception 'Constraint de resultado final inesperada.'; end if;
end$$;

-- Novo ramo de finalização: Admin decide (creator/taker) sem confirmação e sem contestação.
do $$
declare c text;
begin
 select conname into strict c from pg_constraint where conrelid='apostuca_private.results'::regclass and contype='c'
  and pg_get_constraintdef(oid) like '%(confirmed_by IS NULL) AND (decided_by IS NOT NULL) AND (disputed_by IS NOT NULL)%';
 execute format('alter table apostuca_private.results drop constraint %I',c);
end$$;
alter table apostuca_private.results add constraint results_final_basis_check check(status<>'final'
 or (confirmed_by is not null and decided_by is null and disputed_by is null and outcome=proposed_outcome)
 or (confirmed_by is null and decided_by is not null and disputed_by is not null)
 or (confirmed_by is null and decided_by is not null and disputed_by is null and outcome in ('creator','taker')));

create function apostuca_private.result_admin_winner(p_payload jsonb,p_request_key uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); p apostuca_private.proposals; r apostuca_private.results;
 previous apostuca_private.result_requests; cmd jsonb; response_n jsonb; key_n text; outcome_n text;
 basis constant text:='Decisão administrativa sem aceite bilateral.';
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_request_key is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Solicitação inválida.'; end if;
 for key_n in select jsonb_object_keys(p_payload) loop
  if not key_n=any(array['proposal_id','outcome']) then raise exception 'Campo não permitido.'; end if;
 end loop;
 -- Autoridade só pelo servidor (auth.uid -> auth.users); claims/metadata do cliente não contam.
 if not apostuca_private.result_admin() then raise exception 'Somente o Admin existente pode decidir.'; end if;
 cmd:=jsonb_build_object('action','admin_winner','payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended('apostuca-result:'||u::text||p_request_key::text,0));
 select * into previous from apostuca_private.result_requests where actor_id=u and request_key=p_request_key;
 if found then
  if previous.command<>cmd then raise exception 'Chave já usada para outro resultado.'; end if;
  return previous.response;
 end if;
 if not (select enabled from apostuca_private.settings where id) then raise exception 'Apostuca ainda não está disponível.'; end if;
 outcome_n:=p_payload->>'outcome';
 if outcome_n is null or outcome_n not in ('creator','taker') then raise exception 'Escolha quem venceu: criador ou quem aceitou.'; end if;
 select * into p from apostuca_private.proposals where id=(p_payload->>'proposal_id')::uuid for update;
 if not found then raise exception 'Acordo indisponível para esta conta.'; end if;
 if p.state<>'accepted' then raise exception 'Somente acordos aceitos podem ter resultado.'; end if;
 select * into r from apostuca_private.results where proposal_id=p.id;
 if r.id is null then
  insert into apostuca_private.results(proposal_id,term_id,proposed_by,proposed_outcome,proposal_reason,status,outcome,decided_by,admin_reason,finalized_at)
  values(p.id,p.agreed_term_id,u,outcome_n,basis,'final',outcome_n,u,basis,clock_timestamp()) returning * into r;
 elsif r.status='pending' then
  update apostuca_private.results set status='final',outcome=outcome_n,decided_by=u,admin_reason=basis,finalized_at=clock_timestamp()
  where proposal_id=p.id returning * into r;
 else
  raise exception 'Somente acordos sem resultado ou com resposta pendente aceitam decisão direta do Admin.';
 end if;
 response_n:=jsonb_build_object('proposal_id',p.id,'result_id',r.id,'status',r.status,'outcome',r.outcome,'accounting_enabled',true);
 insert into apostuca_private.result_requests values(u,p_request_key,cmd,response_n);
 return response_n;
end$$;
revoke all on function apostuca_private.result_admin_winner(jsonb,uuid) from public,anon,authenticated;

-- RPC pública existente preservada: o wrapper atual vira result_bilateral_command e o novo despacha a ação.
alter function apostuca_private.result_command(text,jsonb,uuid) rename to result_bilateral_command;
revoke all on function apostuca_private.result_bilateral_command(text,jsonb,uuid) from public,anon,authenticated;
create function apostuca_private.result_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$begin
 if p_action is not distinct from 'admin_winner' then return apostuca_private.result_admin_winner(p_payload,p_request_key); end if;
 return apostuca_private.result_bilateral_command(p_action,p_payload,p_request_key);
end$$;
revoke all on function apostuca_private.result_command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.result_command(text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
