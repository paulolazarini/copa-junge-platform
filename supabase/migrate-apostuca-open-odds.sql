-- Review-only upgrade after migrate-apostuca.sql. No historical terms are updated.
begin;
alter table apostuca_private.terms
 alter column base drop not null,
 add column multiplier_side text check(multiplier_side in ('creator','taker')),
 add column recipient_id uuid references auth.users,
 add column recipient jsonb,
 add column parent_term_id uuid,
 add column taker_quantity numeric check(taker_quantity between 1 and 1000000 and taker_quantity=trunc(taker_quantity)),
 add column creator_quantity numeric check(creator_quantity between 1 and 1000000 and creator_quantity=trunc(creator_quantity)),
 add foreign key(proposal_id,parent_term_id) references apostuca_private.terms(proposal_id,id),
 drop constraint terms_contract_version_check,
 add constraint terms_contract_version_check check(contract_version in ('pastries-no-deposit-v3','pastries-open-odds-v4')),
 add constraint terms_open_odds_shape check(
  (contract_version='pastries-no-deposit-v3' and base is not null and multiplier_side is null and recipient_id is null and recipient is null and parent_term_id is null and taker_quantity is null and creator_quantity is null)
  or (contract_version='pastries-open-odds-v4' and multiplier_side is not null and (
   (base is null and recipient_id is null and recipient is null and parent_term_id is null and taker_quantity is null and creator_quantity is null)
   or (base is not null and recipient_id is not null and recipient is not null and parent_term_id is not null and recipient_id<>author_id and taker_quantity is not null and creator_quantity is not null
    and taker_quantity=case when multiplier_side='creator' then base*odds else base end
    and creator_quantity=case when multiplier_side='taker' then base*odds else base end)
  ))
 );
alter table apostuca_private.decisions drop constraint decisions_decision_check,
 add constraint decisions_decision_check check(decision in ('rejected','withdrawn','superseded'));
create index apostuca_terms_recipient on apostuca_private.terms(recipient_id,proposal_id);
create index apostuca_terms_parent on apostuca_private.terms(parent_term_id);
drop policy own_terms on apostuca_private.terms;
create policy own_terms on apostuca_private.terms for select to authenticated using(author_id=(select auth.uid()) or recipient_id=(select auth.uid()));
-- Preserve accepted terms when an agreement is subsequently cancelled.
alter table apostuca_private.proposals
 add column cancelled_by uuid references auth.users,
 add column cancelled_actor jsonb,
 add column cancelled_reason text check(cancelled_reason is null or length(btrim(cancelled_reason)) between 1 and 1000);
do $$declare constraint_n text;begin
 select conname into strict constraint_n from pg_constraint where conrelid='apostuca_private.proposals'::regclass and contype='c' and pg_get_constraintdef(oid) like '%agreed_term_id%';
 execute format('alter table apostuca_private.proposals drop constraint %I',constraint_n);
end$$;
alter table apostuca_private.proposals add constraint proposals_preserved_agreement check(
 (agreed_term_id is null and taker_id is null and taker is null and accepted_at is null and state in ('open','cancelled'))
 or (agreed_term_id is not null and taker_id is not null and taker is not null and accepted_at is not null and state in ('accepted','cancelled'))
);
-- Keep the reviewed v3 transition implementation for historical proposals and cached clients.
alter function apostuca_private.command(text,jsonb,uuid) rename to legacy_command;
revoke all on function apostuca_private.legacy_command(text,jsonb,uuid) from public,anon,authenticated;
create function apostuca_private.command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); identity jsonb; p apostuca_private.proposals; m apostuca_private.matches;
 original apostuca_private.terms; previous_term apostuca_private.terms; previous_request apostuca_private.requests;
 pid uuid; tid uuid; cmd jsonb; result jsonb; key text; recipient_n uuid; recipient_snapshot jsonb;
 kind_n text; deadline_n timestamptz; statement_n text; criterion_n text; context_n text;
 creator_outcome_n text; taker_outcome_n text; snapshot_n jsonb; odds_n numeric; base_n numeric;
 reason_n text; side_n text; taker_due_n numeric; creator_due_n numeric; parent_n uuid;
begin
 if u is null or not exists(select 1 from auth.users where id=u) or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_request_key is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Requisição inválida.'; end if;
 if p_action='create' then
  if p_payload->>'contract_version' is distinct from 'pastries-open-odds-v4' then return apostuca_private.legacy_command(p_action,p_payload,p_request_key); end if;
 else
  select t.contract_version into kind_n from apostuca_private.proposals pp join apostuca_private.terms t on t.id=pp.original_term_id where pp.id=(p_payload->>'proposal_id')::uuid;
  if p_action<>'cancel' and kind_n='pastries-no-deposit-v3' then return apostuca_private.legacy_command(p_action,p_payload,p_request_key); end if;
 end if;
 cmd:=jsonb_build_object('action',p_action,'payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request_key::text,0));
 select * into previous_request from apostuca_private.requests where actor_id=u and request_key=p_request_key;
 if found then
  if previous_request.command<>cmd then raise exception 'Chave já usada para outros termos.'; end if;
  return previous_request.response;
 end if;
 if not (select enabled from apostuca_private.settings where id) then raise exception 'Apostuca ainda não está disponível.'; end if;
 if p_action is null or p_action not in ('create','offer','counter','accept','cancel','reject','withdraw') then raise exception 'Ação inválida.'; end if;
 for key in select jsonb_object_keys(p_payload) loop
  if not key=any(case p_action
   when 'create' then array['contract_version','kind','match_id','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at','odds','multiplier_side']
   when 'offer' then array['proposal_id','base']
   when 'counter' then array['proposal_id','term_id','base','odds','multiplier_side','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at']
   when 'cancel' then array['proposal_id','reason'] else array['proposal_id','term_id'] end) then raise exception 'Campo não permitido.'; end if;
 end loop;
 identity:=apostuca_private.identity_snapshot(u);
 if p_action='create' then
  kind_n:=coalesce(p_payload->>'kind','match'); pid:=gen_random_uuid(); tid:=gen_random_uuid();
  if kind_n not in ('match','free') then raise exception 'Tipo de proposta inválido.'; end if;
 else
  select * into p from apostuca_private.proposals where id=(p_payload->>'proposal_id')::uuid for update;
  if not found then raise exception 'Proposta indisponível.'; end if;
  if p_action='cancel' then
   if p.state='cancelled' then raise exception 'Proposta já cancelada.'; end if;
   if u<>p.creator_id and (p.agreed_term_id is null or u is distinct from p.taker_id) then raise exception 'Somente o criador ou quem aceitou pode cancelar.'; end if;
   reason_n:=btrim(p_payload->>'reason',E' \t\n\r\f'||chr(11)||chr(160));
   if coalesce(length(reason_n),0) not between 1 and 1000 or regexp_replace(reason_n,E'[\n\r\t]','','g') ~ '[[:cntrl:]]' then raise exception 'Escreva uma justificativa de 1 a 1.000 caracteres.'; end if;
   update apostuca_private.proposals set state='cancelled',cancelled_at=clock_timestamp(),cancelled_by=u,cancelled_actor=identity,cancelled_reason=reason_n where id=p.id;
   insert into apostuca_private.events(proposal_id,actor_id,kind,term_id) values(p.id,u,'cancel',p.agreed_term_id);
   result:=jsonb_build_object('proposal_id',p.id,'term_id',p.agreed_term_id,'action','cancel');
   insert into apostuca_private.requests values(u,p_request_key,cmd,result);
   return result;
  end if;
  if p.state<>'open' then raise exception 'Proposta já encerrada ou aceita.'; end if;
  pid:=p.id; kind_n:=p.kind;
  select * into original from apostuca_private.terms where id=p.original_term_id;
 end if;
 if kind_n='match' then
  select * into m from apostuca_private.matches where id=case when p_action='create' then (p_payload->>'match_id')::uuid else p.match_id end for share;
  if not found then raise exception 'Confronto indisponível.'; end if;
  deadline_n:=m.closes_at; snapshot_n:=to_jsonb(m);
  if clock_timestamp()>=m.closes_at or clock_timestamp()>=m.starts_at then raise exception 'Prazo encerrado.'; end if;
 elsif p_action<>'create' then
  deadline_n:=p.closes_at;
  if clock_timestamp()>=p.closes_at then raise exception 'Prazo encerrado.'; end if;
 end if;
 if p_action not in ('create','offer','cancel') then
  select * into previous_term from apostuca_private.terms where id=(p_payload->>'term_id')::uuid and proposal_id=pid;
  if not found or previous_term.base is null or exists(select 1 from apostuca_private.decisions where term_id=previous_term.id) then raise exception 'Oferta indisponível ou substituída.'; end if;
  if u not in (previous_term.author_id,previous_term.recipient_id) then raise exception 'Oferta privada para seus participantes.'; end if;
  if clock_timestamp()>=previous_term.closes_at then raise exception 'Prazo da oferta encerrado.'; end if;
  tid:=previous_term.id;
 end if;
 if p_action in ('create','offer','counter') then
  if p_action='offer' then
   if u=p.creator_id then raise exception 'O criador não pode ofertar na própria proposta.'; end if;
   previous_term:=original; recipient_n:=p.creator_id; recipient_snapshot:=p.creator; parent_n:=original.id;
  elsif p_action='counter' then
   if u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode contrapor esta versão.'; end if;
   recipient_n:=previous_term.author_id; recipient_snapshot:=previous_term.author; parent_n:=previous_term.id;
  end if;
  if p_action='offer' then odds_n:=original.odds; side_n:=original.multiplier_side;
  else
   if coalesce(p_payload->>'odds','') !~ '^[0-9]{1,7}(\.[0-9]{1,6})?$' then raise exception 'Informe uma odd decimal válida.'; end if;
   odds_n:=(p_payload->>'odds')::numeric; side_n:=p_payload->>'multiplier_side';
  end if;
  if odds_n<=0 or odds_n>1000000 or side_n is null or side_n not in ('creator','taker') then raise exception 'Informe a odd e quem recebe o multiplicador.'; end if;
  if p_action<>'create' then
   if coalesce(p_payload->>'base','') !~ '^[0-9]{1,7}$' then raise exception 'Informe quantidade inteira.'; end if;
   base_n:=(p_payload->>'base')::numeric;
   if base_n<=0 or base_n>1000000 or base_n*odds_n>1000000 or trunc(base_n*odds_n)<>base_n*odds_n then raise exception 'Use quantidades finais inteiras, sem arredondamento.'; end if;
   taker_due_n:=case when side_n='creator' then base_n*odds_n else base_n end;
   creator_due_n:=case when side_n='taker' then base_n*odds_n else base_n end;
  end if;
  if p_action='offer' then
   statement_n:=original.statement; criterion_n:=original.criterion; context_n:=original.context_note;
   creator_outcome_n:=original.creator_outcome; taker_outcome_n:=original.taker_outcome;
   deadline_n:=least(deadline_n,original.closes_at);
  elsif kind_n='match' then
   if p_payload ?| array['statement','criterion','context_note','closes_at'] then raise exception 'Os termos do confronto vêm da agenda oficial.'; end if;
   creator_outcome_n:=p_payload->>'creator_outcome'; taker_outcome_n:=p_payload->>'taker_outcome';
   if creator_outcome_n is null or taker_outcome_n is null or not (creator_outcome_n=any(m.outcomes)) or not (taker_outcome_n=any(m.outcomes)) or creator_outcome_n=taker_outcome_n then raise exception 'Escolha dois resultados distintos do confronto.'; end if;
   statement_n:=m.title; criterion_n:='Conferir o placar final do confronto com os dois resultados selecionados.'; context_n:='';
  else
   if p_payload ?| array['match_id','creator_outcome','taker_outcome'] then raise exception 'A proposta livre usa o palpite e seu critério.'; end if;
   if nullif(p_payload->>'closes_at','') is null or length(p_payload->>'closes_at')>64 then raise exception 'Informe o prazo de aceite.'; end if;
   deadline_n:=(p_payload->>'closes_at')::timestamptz;
   if not isfinite(deadline_n) or deadline_n<=clock_timestamp() then raise exception 'Prazo de aceite precisa estar no futuro.'; end if;
   if p_action='counter' and deadline_n>p.closes_at then raise exception 'A contraproposta não pode prorrogar o prazo original.'; end if;
   statement_n:=btrim(p_payload->>'statement'); criterion_n:=btrim(p_payload->>'criterion'); context_n:=btrim(coalesce(p_payload->>'context_note',''));
   if coalesce(length(statement_n),0) not between 10 and 280 or coalesce(length(criterion_n),0) not between 10 and 1000 or length(context_n)>80 then raise exception 'Informe palpite (10–280 caracteres), critério (10–1000) e contexto de até 80.'; end if;
   creator_outcome_n:='O enunciado se confirma'; taker_outcome_n:='O enunciado não se confirma';
  end if;
  if p_action='create' then
   if kind_n='free' then snapshot_n:=jsonb_build_object('title','Proposta livre','outcomes',jsonb_build_array(creator_outcome_n,taker_outcome_n),'closes_at',deadline_n); end if;
   insert into apostuca_private.proposals(id,match_id,kind,closes_at,creator_id,creator,match_snapshot,original_term_id) values(pid,m.id,kind_n,deadline_n,u,identity,snapshot_n,tid);
  else tid:=gen_random_uuid(); end if;
  insert into apostuca_private.terms(id,proposal_id,author_id,author,statement,criterion,context_note,closes_at,creator_outcome,taker_outcome,base,odds,contract_version,multiplier_side,recipient_id,recipient,parent_term_id,taker_quantity,creator_quantity)
  values(tid,pid,u,identity,statement_n,criterion_n,context_n,deadline_n,creator_outcome_n,taker_outcome_n,base_n,odds_n,'pastries-open-odds-v4',side_n,recipient_n,recipient_snapshot,parent_n,taker_due_n,creator_due_n);
  if p_action='counter' then insert into apostuca_private.decisions values(previous_term.id,u,'superseded',clock_timestamp()); end if;
 else
  if p_action='accept' then
   if u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode aceitar; não aceite seus próprios termos.'; end if;
   update apostuca_private.proposals set state='accepted',agreed_term_id=tid,
    taker_id=case when u=p.creator_id then previous_term.author_id else u end,
    taker=case when u=p.creator_id then previous_term.author else previous_term.recipient end,accepted_at=clock_timestamp() where id=pid;
  elsif p_action='reject' then
   if u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode recusar.'; end if;
   insert into apostuca_private.decisions values(tid,u,'rejected',clock_timestamp());
  elsif p_action='withdraw' then
   if u<>previous_term.author_id then raise exception 'Somente o autor pode retirar a oferta.'; end if;
   insert into apostuca_private.decisions values(tid,u,'withdrawn',clock_timestamp());
  end if;
 end if;
 insert into apostuca_private.events(proposal_id,actor_id,kind,term_id) values(pid,u,p_action,tid);
 result:=jsonb_build_object('proposal_id',pid,'term_id',tid,'action',p_action);
 insert into apostuca_private.requests values(u,p_request_key,cmd,result);
 return result;
end$$;
revoke all on function apostuca_private.command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.command(text,jsonb,uuid) to authenticated;
create or replace function apostuca_private.state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled,'server_now',statement_timestamp(),
 'matches',case when s.enabled then coalesce((select jsonb_agg(to_jsonb(m) order by m.starts_at) from apostuca_private.matches m where m.closes_at>statement_timestamp()),'[]') else '[]'::jsonb end,
 'proposals',case when s.enabled then coalesce((select jsonb_agg(row_data order by created_at desc) from (
 select p.created_at,jsonb_build_object('id',p.id,'kind',p.kind,'match',p.match_snapshot||jsonb_build_object('starts_at',case when p.kind='match' then m.starts_at end,'closes_at',case when p.kind='match' then m.closes_at else p.closes_at end),'creator',p.creator,'taker',p.taker,
 'is_creator',p.creator_id=auth.uid(),'is_taker',p.taker_id=auth.uid(),'mine',p.creator_id=auth.uid() or p.taker_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid())),
 'cancelled_at',p.cancelled_at,'cancelled_by',p.cancelled_actor,'cancelled_reason',p.cancelled_reason,'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
 'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
 'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'contract_version',t.contract_version,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'kind',p.kind,'closes_at',t.closes_at,'void_policy',t.void_policy,'author',t.author,'is_author',t.author_id=auth.uid(),'creator_authored',t.author_id=p.creator_id,'taker_outcome',t.taker_outcome,'creator_outcome',t.creator_outcome,'base',t.base::text,'taker_due',trunc(coalesce(t.taker_quantity,t.base))::text,'multiplier_side',t.multiplier_side,'recipient',t.recipient,'is_recipient',t.recipient_id=auth.uid(),'parent_term_id',t.parent_term_id,'odds',t.odds::text,'creator_due',trunc(coalesce(t.creator_quantity,t.creator_due))::text,'created_at',t.created_at,'decision',(select d.decision from apostuca_private.decisions d where d.term_id=t.id)) order by t.created_at) from apostuca_private.terms t where t.proposal_id=p.id and (t.id=p.original_term_id or t.id=p.agreed_term_id or t.author_id=auth.uid() or t.recipient_id=auth.uid() or (t.contract_version='pastries-no-deposit-v3' and p.creator_id=auth.uid()))),'[]'),
 'events',case when p.creator_id=auth.uid() or p.taker_id=auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'term_id',e.term_id,'created_at',e.created_at) order by e.id) from apostuca_private.events e where e.proposal_id=p.id and (e.term_id is null or exists(select 1 from apostuca_private.terms et where et.id=e.term_id and (et.id=p.original_term_id or et.id=p.agreed_term_id or et.author_id=auth.uid() or et.recipient_id=auth.uid())))),'[]') else '[]'::jsonb end) row_data
 from apostuca_private.proposals p left join apostuca_private.matches m on m.id=p.match_id
 where p.id in (select recent.id from apostuca_private.proposals recent left join apostuca_private.matches rm on rm.id=recent.match_id where recent.state in ('open','accepted','cancelled') and (case when recent.kind='match' then rm.closes_at else recent.closes_at end)>statement_timestamp()-interval '30 days' order by recent.created_at desc limit 200) or p.creator_id=auth.uid() or p.taker_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid()))
 order by p.created_at desc) feed),'[]') else '[]'::jsonb end)
 from apostuca_private.settings s where id;
$$;
notify pgrst,'reload schema';
commit;
