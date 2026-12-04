-- Review-only V6 invitation upgrade after V5 + internal notifications. No backfill or email.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regclass('apostuca_private.notifications') is null or not exists(select 1 from pg_constraint where conrelid='apostuca_private.terms'::regclass and conname='terms_contract_version_check' and pg_get_constraintdef(oid) like '%pastries-fixed-quantities-v5%') then raise exception 'Install V5 and internal notifications first.'; end if;
 if to_regclass('apostuca_private.invitations') is not null then raise exception 'Exclusive invitations already installed; inspect instead of reapplying.'; end if;
end$$;
create table apostuca_private.invite_limits(
 id boolean primary key default true check(id),
 per_author_day integer not null default 20 check(per_author_day between 1 and 100),
 per_pair_day integer not null default 3 check(per_pair_day between 1 and 10),
 pair_cooldown_seconds integer not null default 60 check(pair_cooldown_seconds between 1 and 86400)
);
insert into apostuca_private.invite_limits default values;
create table apostuca_private.invitations(
 proposal_id uuid primary key references apostuca_private.proposals(id),
 creator_id uuid not null references auth.users(id), invitee_id uuid not null references auth.users(id),
 invitee jsonb not null,created_at timestamptz not null default clock_timestamp(),declined_at timestamptz,
 check(creator_id<>invitee_id),check(declined_at is null or declined_at>=created_at)
);
create index apostuca_invitations_actor_time on apostuca_private.invitations(creator_id,created_at desc);
create index apostuca_invitations_pair_time on apostuca_private.invitations(creator_id,invitee_id,created_at desc);
create index apostuca_invitations_invitee on apostuca_private.invitations(invitee_id,created_at desc);
alter table apostuca_private.invitations enable row level security;
alter table apostuca_private.invite_limits enable row level security;
revoke all on apostuca_private.invitations,apostuca_private.invite_limits from public,anon,authenticated;
create policy own_invitations on apostuca_private.invitations for select to authenticated
 using(creator_id=(select auth.uid()) or invitee_id=(select auth.uid()));
create function apostuca_private.protect_invitation() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='DELETE' then raise exception 'O convite e seu histórico são imutáveis.'; end if;
 if row(new.proposal_id,new.creator_id,new.invitee_id,new.invitee,new.created_at) is distinct from row(old.proposal_id,old.creator_id,old.invitee_id,old.invitee,old.created_at)
 or old.declined_at is not null or new.declined_at is null then raise exception 'O convidado não pode ser removido ou trocado.'; end if;
 return new;
end$$;
revoke all on function apostuca_private.protect_invitation() from public,anon,authenticated;
create trigger apostuca_invitation_immutable before update or delete on apostuca_private.invitations for each row execute function apostuca_private.protect_invitation();
-- Allowlisted public identity only. Ambiguous case-insensitive usernames are not invitable.
-- No auth table/view grants, email, metadata dump or replacement of historical usernames.
create function apostuca_private.invitable_identity(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with candidates as(select u.id,normalize(btrim(u.raw_user_meta_data->>'username'),NFC) username
  from auth.users u where not coalesce((to_jsonb(u)->>'is_anonymous')::boolean,false)
  and (to_jsonb(u)->>'deleted_at') is null)
 select apostuca_private.identity_snapshot(c.id) from candidates c
 where c.id=p_user and c.username ~ '^[[:alnum:]_.-]{2,24}$'
 and (select count(*) from candidates other where lower(other.username)=lower(c.username))=1;
$$;
revoke all on function apostuca_private.invitable_identity(uuid) from public,anon,authenticated;
create function apostuca_private.invite_users(p_query text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text:=normalize(regexp_replace(btrim(coalesce(p_query,'')),'^@',''),NFC);begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid()) or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if not (select enabled from apostuca_private.settings where id) then return jsonb_build_object('items','[]'::jsonb); end if;
 if q !~ '^[[:alnum:]_.-]{2,24}$' then return jsonb_build_object('items','[]'::jsonb); end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'username',s.person->>'username','avatar',s.person->>'avatar') order by lower(s.person->>'username'),s.id) from
  (select u.id,apostuca_private.invitable_identity(u.id) person from auth.users u
   where u.id<>auth.uid() and left(lower(normalize(btrim(u.raw_user_meta_data->>'username'),NFC)),length(q))=lower(q)
   and apostuca_private.invitable_identity(u.id) is not null order by lower(u.raw_user_meta_data->>'username'),u.id limit 8) s),'[]'::jsonb));
end$$;
revoke all on function apostuca_private.invite_users(text) from public,anon;
grant execute on function apostuca_private.invite_users(text) to authenticated;
create function public.apostuca_invite_users(p_query text) returns jsonb language sql stable security invoker set search_path='' as $$select apostuca_private.invite_users(p_query)$$;
revoke all on function public.apostuca_invite_users(text) from public,anon;
grant execute on function public.apostuca_invite_users(text) to authenticated;
create or replace function apostuca_private.command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); identity jsonb; p apostuca_private.proposals; m apostuca_private.matches;
 original apostuca_private.terms; previous_term apostuca_private.terms; previous_request apostuca_private.requests;
 pid uuid; tid uuid; cmd jsonb; result jsonb; key text; recipient_n uuid; recipient_snapshot jsonb;
 kind_n text; deadline_n timestamptz; statement_n text; criterion_n text; context_n text;
 creator_outcome_n text; taker_outcome_n text; snapshot_n jsonb; odds_n numeric; base_n numeric;
 fixed_n boolean:=false; reason_n text; side_n text; taker_due_n numeric; creator_due_n numeric; parent_n uuid; invitation apostuca_private.invitations; invitee_n uuid; invitee_snapshot jsonb; limits apostuca_private.invite_limits;
begin
 if u is null or not exists(select 1 from auth.users where id=u) or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_request_key is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Requisição inválida.'; end if;
 if p_action='create' then
  if p_payload ? 'invitee_id' and coalesce(p_payload->>'contract_version','') not in ('pastries-open-odds-v4','pastries-fixed-quantities-v5') then raise exception 'Convites exigem uma proposta atual.'; end if;
  if coalesce(p_payload->>'contract_version','') not in ('pastries-open-odds-v4','pastries-fixed-quantities-v5') then return apostuca_private.legacy_command(p_action,p_payload,p_request_key); end if;
 else
  select t.contract_version into kind_n from apostuca_private.proposals pp join apostuca_private.terms t on t.id=pp.original_term_id where pp.id=(p_payload->>'proposal_id')::uuid;
  if p_action<>'cancel' and kind_n='pastries-no-deposit-v3' then return apostuca_private.legacy_command(p_action,p_payload,p_request_key); end if;
 end if;
 fixed_n:=case when p_action='create' then p_payload->>'contract_version'='pastries-fixed-quantities-v5' else kind_n='pastries-fixed-quantities-v5' end;
 cmd:=jsonb_build_object('action',p_action,'payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request_key::text,0));
 select * into previous_request from apostuca_private.requests where actor_id=u and request_key=p_request_key;
 if found then
  if previous_request.command<>cmd then raise exception 'Chave já usada para outros termos.'; end if;
  return previous_request.response;
 end if;
 if not (select enabled from apostuca_private.settings where id) then raise exception 'Apostuca ainda não está disponível.'; end if;
 if p_action is null or p_action not in ('create','offer','counter','accept','cancel','reject','withdraw','decline_invite') then raise exception 'Ação inválida.'; end if;
 for key in select jsonb_object_keys(p_payload) loop
  if not key=any(case p_action
   when 'create' then case when fixed_n then array['invitee_id','contract_version','kind','match_id','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at','taker_quantity','creator_quantity'] else array['invitee_id','contract_version','kind','match_id','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at','odds','multiplier_side'] end
   when 'offer' then array['proposal_id','base','odds','multiplier_side']
   when 'counter' then case when fixed_n then array['proposal_id','term_id','taker_quantity','creator_quantity','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at'] else array['proposal_id','term_id','base','odds','multiplier_side','creator_outcome','taker_outcome','statement','criterion','context_note','closes_at'] end
   when 'decline_invite' then array['proposal_id']
   when 'cancel' then array['proposal_id','reason'] else array['proposal_id','term_id'] end) then raise exception 'Campo não permitido.'; end if;
 end loop;
 identity:=apostuca_private.identity_snapshot(u);
 if p_action='create' then
  kind_n:=coalesce(p_payload->>'kind','match'); pid:=gen_random_uuid(); tid:=gen_random_uuid();
  if kind_n not in ('match','free') then raise exception 'Tipo de proposta inválido.'; end if;
  if p_payload ? 'invitee_id' then
   if coalesce(p_payload->>'invitee_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Escolha um convidado válido.'; end if;
   invitee_n:=(p_payload->>'invitee_id')::uuid;
   if invitee_n=u then raise exception 'Não é possível convidar a própria conta.'; end if;
   invitee_snapshot:=apostuca_private.invitable_identity(invitee_n);
   if invitee_snapshot is null then raise exception 'Usuário indisponível para convite.'; end if;
   -- Serializes quotas across different idempotency keys from the same author.
   perform pg_advisory_xact_lock(hashtextextended('apostuca-invites:'||u::text,0));
   select * into limits from apostuca_private.invite_limits where id;
   if (select count(*) from apostuca_private.invitations where creator_id=u and created_at>clock_timestamp()-interval '24 hours')>=limits.per_author_day
    or (select count(*) from apostuca_private.invitations where creator_id=u and invitee_id=invitee_n and created_at>clock_timestamp()-interval '24 hours')>=limits.per_pair_day
    or exists(select 1 from apostuca_private.invitations where creator_id=u and invitee_id=invitee_n and created_at>clock_timestamp()-make_interval(secs=>limits.pair_cooldown_seconds)) then
    raise exception 'Limite de convites atingido. Aguarde antes de convidar novamente.';
   end if;
  end if;
 else
  select * into p from apostuca_private.proposals where id=(p_payload->>'proposal_id')::uuid for update;
  if not found then raise exception 'Proposta indisponível.'; end if;
  select * into invitation from apostuca_private.invitations where proposal_id=p.id;
  if invitation.proposal_id is not null then
   if u not in (p.creator_id,invitation.invitee_id) then raise exception 'Esta proposta é exclusiva para o convidado.'; end if;
   if invitation.declined_at is not null and p_action<>'cancel' then raise exception 'O convite foi recusado.'; end if;
  end if;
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
 if p_action='decline_invite' then
  if invitation.proposal_id is null or u<>invitation.invitee_id then raise exception 'Somente o convidado pode recusar este convite.'; end if;
  update apostuca_private.invitations set declined_at=clock_timestamp() where proposal_id=pid;
  insert into apostuca_private.events(proposal_id,actor_id,kind) values(pid,u,'invite_declined');
  result:=jsonb_build_object('proposal_id',pid,'action','decline_invite');
  insert into apostuca_private.requests values(u,p_request_key,cmd,result);
  return result;
 end if;
 if p_action not in ('create','offer','cancel') then
  select * into previous_term from apostuca_private.terms where id=(p_payload->>'term_id')::uuid and proposal_id=pid;
  if not found or (not fixed_n and previous_term.base is null) or exists(select 1 from apostuca_private.decisions where term_id=previous_term.id) then raise exception 'Oferta indisponível ou substituída.'; end if;
  if fixed_n and previous_term.id=original.id then
   if u=p.creator_id or p_action not in ('accept','counter') then raise exception 'Não aceite seus próprios termos. Revise ou envie uma contraproposta como interessado.'; end if;
  elsif u not in (previous_term.author_id,previous_term.recipient_id) then raise exception 'Oferta privada para seus participantes.'; end if;
  if clock_timestamp()>=previous_term.closes_at then raise exception 'Prazo da oferta encerrado.'; end if;
  tid:=previous_term.id;
 end if;
 if p_action in ('create','offer','counter') then
  if p_action='offer' then
   if fixed_n then raise exception 'Os valores já são fixos. Revise e aceite ou envie uma contraproposta.'; end if;
   if u=p.creator_id then raise exception 'O criador não pode ofertar na própria proposta.'; end if;
   previous_term:=original; recipient_n:=p.creator_id; recipient_snapshot:=p.creator; parent_n:=original.id;
  elsif p_action='counter' and fixed_n and previous_term.id=original.id then
   recipient_n:=p.creator_id; recipient_snapshot:=p.creator; parent_n:=original.id;
  elsif p_action='counter' then
   if u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode contrapor esta versão.'; end if;
   recipient_n:=previous_term.author_id; recipient_snapshot:=previous_term.author; parent_n:=previous_term.id;
  end if;
  if fixed_n then
   if coalesce(p_payload->>'taker_quantity','') !~ '^[0-9]{1,7}$' or coalesce(p_payload->>'creator_quantity','') !~ '^[0-9]{1,7}$' then raise exception 'Informe as duas quantidades inteiras.'; end if;
   taker_due_n:=(p_payload->>'taker_quantity')::numeric; creator_due_n:=(p_payload->>'creator_quantity')::numeric;
   if taker_due_n not between 1 and 1000000 or creator_due_n not between 1 and 1000000 then raise exception 'Use quantidades de 1 a 1.000.000.'; end if;
  else
  if p_action='offer' and not (p_payload ? 'odds') then odds_n:=original.odds;
  else
   if coalesce(p_payload->>'odds','') !~ '^[0-9]{1,7}(\.[0-9]{1,6})?$' then raise exception 'Informe uma odd decimal válida.'; end if;
   odds_n:=(p_payload->>'odds')::numeric;
  end if;
  side_n:=case when p_action='offer' and not (p_payload ? 'multiplier_side') then original.multiplier_side else p_payload->>'multiplier_side' end;
  if odds_n<=0 or odds_n>1000000 or side_n is null or side_n not in ('creator','taker') then raise exception 'Informe a odd e quem recebe o multiplicador.'; end if;
  if p_action<>'create' then
   if coalesce(p_payload->>'base','') !~ '^[0-9]{1,7}$' then raise exception 'Informe quantidade inteira.'; end if;
   base_n:=(p_payload->>'base')::numeric;
   if base_n<=0 or base_n>1000000 or base_n*odds_n>1000000 or trunc(base_n*odds_n)<>base_n*odds_n then raise exception 'Use quantidades finais inteiras, sem arredondamento.'; end if;
   taker_due_n:=case when side_n='creator' then base_n*odds_n else base_n end;
   creator_due_n:=case when side_n='taker' then base_n*odds_n else base_n end;
  end if;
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
  values(tid,pid,u,identity,statement_n,criterion_n,context_n,deadline_n,creator_outcome_n,taker_outcome_n,base_n,odds_n,case when fixed_n then 'pastries-fixed-quantities-v5' else 'pastries-open-odds-v4' end,side_n,recipient_n,recipient_snapshot,parent_n,taker_due_n,creator_due_n);
  if p_action='counter' and previous_term.id<>original.id then insert into apostuca_private.decisions values(previous_term.id,u,'superseded',clock_timestamp()); end if;
 else
  if p_action='accept' then
   if invitation.proposal_id is not null and (case when u=p.creator_id then previous_term.author_id else u end)<>invitation.invitee_id then raise exception 'Somente o convidado pode participar desta proposta.'; end if;
   if not (fixed_n and previous_term.id=original.id) and u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode aceitar; não aceite seus próprios termos.'; end if;
   update apostuca_private.proposals set state='accepted',agreed_term_id=tid,
    taker_id=case when u=p.creator_id then previous_term.author_id else u end,
    taker=case when fixed_n and previous_term.id=original.id then identity when u=p.creator_id then previous_term.author else previous_term.recipient end,accepted_at=clock_timestamp() where id=pid;
  elsif p_action='reject' then
   if u<>previous_term.recipient_id then raise exception 'Somente o destinatário pode recusar.'; end if;
   insert into apostuca_private.decisions values(tid,u,'rejected',clock_timestamp());
  elsif p_action='withdraw' then
   if u<>previous_term.author_id then raise exception 'Somente o autor pode retirar a oferta.'; end if;
   insert into apostuca_private.decisions values(tid,u,'withdrawn',clock_timestamp());
  end if;
 end if;
 if p_action='create' and invitee_n is not null then
  insert into apostuca_private.invitations(proposal_id,creator_id,invitee_id,invitee) values(pid,u,invitee_n,invitee_snapshot);
 end if;
 insert into apostuca_private.events(proposal_id,actor_id,kind,term_id) values(pid,u,p_action,tid);
 if p_action='create' and invitee_n is not null then
  insert into apostuca_private.events(proposal_id,actor_id,kind,term_id) values(pid,u,'invite',tid);
 end if;
 result:=jsonb_build_object('proposal_id',pid,'term_id',tid,'action',p_action);
 insert into apostuca_private.requests values(u,p_request_key,cmd,result);
 return result;
end$$;
revoke all on function apostuca_private.command(text,jsonb,uuid) from public,anon;
grant execute on function apostuca_private.command(text,jsonb,uuid) to authenticated;
create or replace function apostuca_private.state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled,'server_now',statement_timestamp(),
 'features',jsonb_build_object('exclusive_invites',true),
 'matches',case when s.enabled then coalesce((select jsonb_agg(to_jsonb(m) order by m.starts_at) from apostuca_private.matches m where m.closes_at>statement_timestamp()),'[]') else '[]'::jsonb end,
 'proposals',case when s.enabled then coalesce((select jsonb_agg(row_data order by created_at desc) from (
 select p.created_at,jsonb_build_object('id',p.id,'kind',p.kind,'match',p.match_snapshot||jsonb_build_object('starts_at',case when p.kind='match' then m.starts_at end,'closes_at',case when p.kind='match' then m.closes_at else p.closes_at end),'creator',p.creator,'taker',p.taker,
 'invitation',case when iv.proposal_id is not null then jsonb_build_object('invitee',iv.invitee,'declined_at',iv.declined_at,'created_at',iv.created_at) end,'is_invitee',coalesce(iv.invitee_id=auth.uid(),false),
 'is_creator',p.creator_id=auth.uid(),'is_taker',p.taker_id=auth.uid(),'mine',p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid())),
 'cancelled_at',p.cancelled_at,'cancelled_by',p.cancelled_actor,'cancelled_reason',p.cancelled_reason,'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
 'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
 'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'contract_version',t.contract_version,'pricing_mode',case when t.contract_version='pastries-fixed-quantities-v5' then 'fixed' else 'odds' end,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'kind',p.kind,'closes_at',t.closes_at,'void_policy',t.void_policy,'author',t.author,'is_author',t.author_id=auth.uid(),'creator_authored',t.author_id=p.creator_id,'taker_outcome',t.taker_outcome,'creator_outcome',t.creator_outcome,'base',t.base::text,'taker_due',trunc(coalesce(t.taker_quantity,t.base))::text,'multiplier_side',t.multiplier_side,'recipient',t.recipient,'is_recipient',t.recipient_id=auth.uid(),'parent_term_id',t.parent_term_id,'odds',t.odds::text,'creator_due',trunc(coalesce(t.creator_quantity,t.creator_due))::text,'created_at',t.created_at,'decision',(select d.decision from apostuca_private.decisions d where d.term_id=t.id)) order by t.created_at) from apostuca_private.terms t where t.proposal_id=p.id and (t.id=p.original_term_id or t.id=p.agreed_term_id or t.author_id=auth.uid() or t.recipient_id=auth.uid() or (t.contract_version='pastries-no-deposit-v3' and p.creator_id=auth.uid()))),'[]'),
 'events',case when p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'term_id',e.term_id,'created_at',e.created_at) order by e.id) from apostuca_private.events e where e.proposal_id=p.id and (e.term_id is null or exists(select 1 from apostuca_private.terms et where et.id=e.term_id and (et.id=p.original_term_id or et.id=p.agreed_term_id or et.author_id=auth.uid() or et.recipient_id=auth.uid())))),'[]') else '[]'::jsonb end) row_data
 from apostuca_private.proposals p left join apostuca_private.matches m on m.id=p.match_id left join apostuca_private.invitations iv on iv.proposal_id=p.id
 where p.id in (select recent.id from apostuca_private.proposals recent left join apostuca_private.matches rm on rm.id=recent.match_id where recent.state in ('open','accepted','cancelled') and (case when recent.kind='match' then rm.closes_at else recent.closes_at end)>statement_timestamp()-interval '30 days' order by recent.created_at desc limit 200) or p.creator_id=auth.uid() or p.taker_id=auth.uid() or iv.invitee_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and (tt.author_id=auth.uid() or tt.recipient_id=auth.uid()))
 order by p.created_at desc) feed),'[]') else '[]'::jsonb end)
 from apostuca_private.settings s where id;
$$;
alter table apostuca_private.notifications drop constraint notifications_kind_check,
 add constraint notifications_kind_check check(kind in ('offer','counter','accept','cancel','invite','invite_declined'));
create or replace function apostuca_private.notify_event() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.kind not in ('offer','counter','accept','cancel','invite','invite_declined') then return new; end if;
 insert into apostuca_private.notifications(event_id,recipient_id,proposal_id,kind,created_at)
 select new.id,r.id,new.proposal_id,new.kind,new.created_at from (
  select i.invitee_id id from apostuca_private.invitations i where i.proposal_id=new.proposal_id and new.kind in ('invite','cancel')
  union
  select i.creator_id from apostuca_private.invitations i where i.proposal_id=new.proposal_id and new.kind='invite_declined'
  union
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
notify pgrst,'reload schema';
commit;
