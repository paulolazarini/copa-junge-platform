-- Review-only proposal. Never run against production without a separate release approval.
-- Uses existing private-core / public SECURITY INVOKER conventions.
begin;
create schema if not exists apostuca_private;
revoke all on schema apostuca_private from public, anon, authenticated;
grant usage on schema apostuca_private to anon, authenticated;
create table apostuca_private.settings(id boolean primary key default true check(id), enabled boolean not null default false);
insert into apostuca_private.settings default values;
-- Curated schedule only. No client write grants, no automatic FACEIT imports.
create table apostuca_private.matches(
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 3 and 160),
 starts_at timestamptz not null, closes_at timestamptz not null check(closes_at < starts_at),
 outcomes text[] not null check(cardinality(outcomes)=2 and array_position(outcomes,null) is null and outcomes[1]<>outcomes[2]),
 draw_outcome text not null default 'Empate MD2 1–1' check(not (draw_outcome=any(outcomes))),
 cancelled_outcome text not null default 'Partida cancelada' check(not (cancelled_outcome=any(outcomes))),
 edition text not null default 'COPA_JUNGE_7' check(edition='COPA_JUNGE_7')
);
create table apostuca_private.proposals(
 id uuid primary key default gen_random_uuid(), match_id uuid references apostuca_private.matches,
 kind text not null check(kind in ('match','free')), closes_at timestamptz not null,
 check(kind='free' or match_id is not null),
 creator_id uuid not null references auth.users, creator jsonb not null, match_snapshot jsonb not null,
 state text not null default 'open' check(state in ('open','accepted','cancelled')),
 original_term_id uuid not null, agreed_term_id uuid, taker_id uuid references auth.users, taker jsonb,
 created_at timestamptz not null default clock_timestamp(), accepted_at timestamptz, cancelled_at timestamptz,
 check((state='accepted')=(agreed_term_id is not null and taker_id is not null and taker is not null and accepted_at is not null)),
 check(taker_id is null or creator_id<>taker_id)
);
create table apostuca_private.terms(
 id uuid primary key default gen_random_uuid(), proposal_id uuid not null references apostuca_private.proposals,
 author_id uuid not null references auth.users, author jsonb not null,
 contract_version text not null default 'pastries-no-deposit-v3' check(contract_version='pastries-no-deposit-v3'),
 statement text not null check(length(statement) between 3 and 280),
 criterion text not null check(length(criterion) between 10 and 1000),
 context_note text not null default '' check(length(context_note)<=80),
 closes_at timestamptz not null check(isfinite(closes_at)),
 void_policy text not null default 'draw-cancel-or-inconclusive-no-obligation-v1' check(void_policy='draw-cancel-or-inconclusive-no-obligation-v1'),
 taker_outcome text not null, creator_outcome text not null check(creator_outcome<>taker_outcome),
 base numeric not null check(base>0 and base=trunc(base) and base<=1000000),
 odds numeric not null check(odds>0 and odds<=1000000),
 creator_due numeric generated always as (base*odds) stored,
 created_at timestamptz not null default clock_timestamp(),
 check(base*odds=trunc(base*odds) and base*odds<=1000000), unique(proposal_id,id)
);
alter table apostuca_private.proposals add foreign key(id,original_term_id) references apostuca_private.terms(proposal_id,id) deferrable initially deferred;
alter table apostuca_private.proposals add foreign key(id,agreed_term_id) references apostuca_private.terms(proposal_id,id) deferrable initially deferred;
create table apostuca_private.decisions(term_id uuid primary key references apostuca_private.terms, actor_id uuid not null references auth.users, decision text not null check(decision in ('rejected','withdrawn')), created_at timestamptz not null default clock_timestamp());
create table apostuca_private.events(id bigint generated always as identity primary key, proposal_id uuid not null references apostuca_private.proposals, actor_id uuid not null references auth.users, kind text not null, term_id uuid references apostuca_private.terms, created_at timestamptz not null default clock_timestamp());
create table apostuca_private.requests(actor_id uuid not null references auth.users, request_key uuid not null, command jsonb not null, response jsonb not null, primary key(actor_id,request_key));
create index apostuca_proposals_creator on apostuca_private.proposals(creator_id,created_at desc);
create index apostuca_proposals_taker on apostuca_private.proposals(taker_id,created_at desc);
create index apostuca_proposals_match on apostuca_private.proposals(match_id);
create index apostuca_terms_author on apostuca_private.terms(author_id,proposal_id);
create index apostuca_events_proposal on apostuca_private.events(proposal_id,id);
-- No table privileges for API roles; SELECT policies are additional ownership defense.
do $$declare t text; begin foreach t in array array['settings','matches','proposals','terms','decisions','events','requests'] loop
 execute format('alter table apostuca_private.%I enable row level security',t);
 execute format('revoke all on apostuca_private.%I from public, anon, authenticated',t);
end loop; end$$;
create policy own_proposals on apostuca_private.proposals for select to authenticated using(creator_id=(select auth.uid()) or taker_id=(select auth.uid()));
create policy own_terms on apostuca_private.terms for select to authenticated using(author_id=(select auth.uid()));
create policy own_decisions on apostuca_private.decisions for select to authenticated using(actor_id=(select auth.uid()));
create policy own_events on apostuca_private.events for select to authenticated using(actor_id=(select auth.uid()));
create policy own_requests on apostuca_private.requests for select to authenticated using(actor_id=(select auth.uid()));

create function apostuca_private.identity_snapshot(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('username',coalesce(nullif(left(btrim(raw_user_meta_data->>'username'),24),''),'Jogador CJ'), 'avatar',case when raw_user_meta_data->>'steam_avatar_url' ~ '^https://[a-zA-Z0-9.-]+\.steamstatic\.com/[^?#]*$' then raw_user_meta_data->>'steam_avatar_url' else null end) from auth.users where id=p_user;
$$;
revoke all on function apostuca_private.identity_snapshot(uuid) from public,anon,authenticated;

create function apostuca_private.command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); identity jsonb; p apostuca_private.proposals; m apostuca_private.matches; t apostuca_private.terms;
 pid uuid; tid uuid; base_n numeric; odds_n numeric; cmd jsonb; previous apostuca_private.requests; result jsonb; key text; kind_n text; deadline_n timestamptz; statement_n text; criterion_n text; context_n text; creator_outcome_n text; taker_outcome_n text; snapshot_n jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u) or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Entre com sua conta Copa Junge.'; end if;
 if p_request_key is null then raise exception 'Chave de idempotência obrigatória.'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Proposta inválida.'; end if;
 cmd:=jsonb_build_object('action',p_action,'payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request_key::text,0));
 select * into previous from apostuca_private.requests where actor_id=u and request_key=p_request_key;
 if found then
  if previous.command<>cmd then raise exception 'Chave já usada para outros termos.'; end if;
  return previous.response;
 end if;
 if not (select enabled from apostuca_private.settings where id) then raise exception 'Apostuca ainda não está disponível.'; end if;
 identity:=apostuca_private.identity_snapshot(u);
 if p_action not in ('create','counter','accept','cancel','reject','withdraw') or p_action is null then raise exception 'Ação inválida.'; end if;
 for key in select jsonb_object_keys(p_payload) loop
  if not key=any(case p_action when 'create' then array['kind','match_id','taker_outcome','creator_outcome','base','odds','statement','criterion','context_note','closes_at'] when 'counter' then array['proposal_id','taker_outcome','creator_outcome','base','odds','statement','criterion','context_note','closes_at'] when 'cancel' then array['proposal_id'] else array['proposal_id','term_id'] end) then raise exception 'Campo não permitido.'; end if;
 end loop;
 if p_action='create' then
  kind_n:=coalesce(p_payload->>'kind','match');
  if kind_n not in ('match','free') then raise exception 'Tipo de proposta inválido.'; end if;
  pid:=gen_random_uuid(); tid:=gen_random_uuid();
 else
  select * into p from apostuca_private.proposals where id=(p_payload->>'proposal_id')::uuid for update;
  if not found then raise exception 'Proposta indisponível.'; end if;
  pid:=p.id; kind_n:=p.kind;
  if p.state<>'open' then raise exception 'Proposta já encerrada ou aceita.'; end if;
 end if;
 if kind_n='match' then
  select * into m from apostuca_private.matches where id=case when p_action='create' then (p_payload->>'match_id')::uuid else p.match_id end for share;
  if not found then raise exception 'Confronto indisponível.'; end if;
  deadline_n:=m.closes_at; snapshot_n:=to_jsonb(m);
  if clock_timestamp()>=m.closes_at or clock_timestamp()>=m.starts_at then raise exception 'Prazo encerrado.'; end if;
 else
  if p_action='create' then
   if nullif(p_payload->>'match_id','') is not null then
    select * into m from apostuca_private.matches where id=(p_payload->>'match_id')::uuid;
    if not found then raise exception 'Confronto de referência indisponível.'; end if;
   end if;
  elsif clock_timestamp()>=p.closes_at then raise exception 'Prazo encerrado.'; end if;
  if p_action in ('create','counter') then
   if nullif(p_payload->>'closes_at','') is null or length(p_payload->>'closes_at')>64 then raise exception 'Informe o prazo de aceite.'; end if;
   deadline_n:=(p_payload->>'closes_at')::timestamptz;
   if not isfinite(deadline_n) or deadline_n<=clock_timestamp() then raise exception 'Prazo de aceite precisa estar no futuro.'; end if;
   if p_action='counter' and deadline_n>p.closes_at then raise exception 'A contraproposta não pode prorrogar o prazo original.'; end if;
  else deadline_n:=p.closes_at; end if;
  snapshot_n:=jsonb_build_object('title','Proposta livre','outcomes',jsonb_build_array('O enunciado se confirma','O enunciado não se confirma'),'closes_at',deadline_n);
 end if;
 -- Clock checks occur after proposal and schedule locks.
 if p_action in ('create','counter') then
  if p_action='counter' and u=p.creator_id then raise exception 'O criador não pode contrapor a própria proposta.'; end if;
  if coalesce(p_payload->>'base','') !~ '^[0-9]{1,7}$' or coalesce(p_payload->>'odds','') !~ '^[0-9]{1,7}(\.[0-9]{1,6})?$' then raise exception 'Informe quantidade inteira e odd decimal válida.'; end if;
  base_n:=(p_payload->>'base')::numeric; odds_n:=(p_payload->>'odds')::numeric;
  if base_n<=0 or odds_n<=0 or base_n>1000000 or odds_n>1000000 or base_n*odds_n>1000000 or trunc(base_n*odds_n)<>base_n*odds_n then raise exception 'Use quantidades finais inteiras, sem arredondamento.'; end if;
  if kind_n='match' then
   if p_payload ?| array['statement','criterion','context_note','closes_at'] then raise exception 'Os termos do confronto vêm da agenda oficial.'; end if;
   if p_payload->>'taker_outcome' is null or p_payload->>'creator_outcome' is null or not (p_payload->>'taker_outcome'=any(m.outcomes)) or not (p_payload->>'creator_outcome'=any(m.outcomes)) or p_payload->>'creator_outcome'=p_payload->>'taker_outcome' then raise exception 'Escolha dois resultados distintos do confronto.'; end if;
   statement_n:=m.title; criterion_n:='Conferir o placar final do confronto com os dois resultados selecionados.'; context_n:='';
   creator_outcome_n:=p_payload->>'creator_outcome'; taker_outcome_n:=p_payload->>'taker_outcome';
  else
   statement_n:=btrim(p_payload->>'statement'); criterion_n:=btrim(p_payload->>'criterion'); context_n:=btrim(coalesce(p_payload->>'context_note',''));
   if coalesce(length(statement_n),0) not between 10 and 280 or coalesce(length(criterion_n),0) not between 10 and 1000 or length(context_n)>80 then raise exception 'Informe enunciado (10–280 caracteres), critério (10–1000) e contexto de até 80.'; end if;
   if p_payload ?| array['creator_outcome','taker_outcome'] then raise exception 'A proposta livre usa confirmação ou não confirmação do enunciado.'; end if;
   creator_outcome_n:='O enunciado se confirma'; taker_outcome_n:='O enunciado não se confirma';
  end if;
  if p_action='create' then
   insert into apostuca_private.proposals(id,match_id,kind,closes_at,creator_id,creator,match_snapshot,original_term_id) values(pid,m.id,kind_n,deadline_n,u,identity,snapshot_n,tid);
  else tid:=gen_random_uuid(); end if;
  insert into apostuca_private.terms(id,proposal_id,author_id,author,statement,criterion,context_note,closes_at,taker_outcome,creator_outcome,base,odds) values(tid,pid,u,identity,statement_n,criterion_n,context_n,deadline_n,taker_outcome_n,creator_outcome_n,base_n,odds_n);
 elsif p_action='cancel' then
  if u<>p.creator_id then raise exception 'Somente o criador pode cancelar.'; end if;
  update apostuca_private.proposals set state='cancelled',cancelled_at=clock_timestamp() where id=pid;
 else
  select * into t from apostuca_private.terms where id=(p_payload->>'term_id')::uuid and proposal_id=pid;
  if not found or exists(select 1 from apostuca_private.decisions where term_id=t.id) then raise exception 'Termos indisponíveis.'; end if;
  tid:=t.id;
  if p_action='accept' then
   if clock_timestamp()>=t.closes_at then raise exception 'Prazo dos termos encerrado.'; end if;
   if t.id=p.original_term_id then
    if u=p.creator_id then raise exception 'Não é possível aceitar a própria proposta.'; end if;
   else
    if u<>p.creator_id then raise exception 'Somente o criador pode aceitar a contraproposta.'; end if;
   end if;
   update apostuca_private.proposals set state='accepted',agreed_term_id=t.id,taker_id=case when t.id=p.original_term_id then u else t.author_id end,
     taker=case when t.id=p.original_term_id then identity else t.author end,accepted_at=clock_timestamp() where id=pid;
  elsif p_action='reject' then
   if u<>p.creator_id or tid=p.original_term_id then raise exception 'Somente o criador pode recusar a contraproposta.'; end if;
   insert into apostuca_private.decisions values(tid,u,'rejected',clock_timestamp());
  elsif p_action='withdraw' then
   if u<>t.author_id or tid=p.original_term_id then raise exception 'Somente o autor pode retirar a contraproposta.'; end if;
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
create function public.apostuca_command(p_action text,p_payload jsonb,p_request_key uuid) returns jsonb language sql security invoker set search_path='' as $$select apostuca_private.command(p_action,p_payload,p_request_key)$$;
revoke all on function public.apostuca_command(text,jsonb,uuid) from public,anon;
grant execute on function public.apostuca_command(text,jsonb,uuid) to authenticated;

create function apostuca_private.state() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled,'server_now',statement_timestamp(),
 'matches',case when s.enabled then coalesce((select jsonb_agg(to_jsonb(m) order by m.starts_at) from apostuca_private.matches m where m.closes_at>statement_timestamp()),'[]') else '[]'::jsonb end,
 'proposals',case when s.enabled then coalesce((select jsonb_agg(row_data order by created_at desc) from (
 select p.created_at,jsonb_build_object('id',p.id,'kind',p.kind,'match',p.match_snapshot||jsonb_build_object('starts_at',case when p.kind='match' then m.starts_at end,'closes_at',case when p.kind='match' then m.closes_at else p.closes_at end),'creator',p.creator,'taker',p.taker,
 'is_creator',p.creator_id=auth.uid(),'is_taker',p.taker_id=auth.uid(),'mine',p.creator_id=auth.uid() or p.taker_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and tt.author_id=auth.uid()),
 'state',case when p.state='open' and (case when p.kind='match' then m.closes_at else p.closes_at end)<=statement_timestamp() then 'expired' else p.state end,
 'original_term_id',p.original_term_id,'agreed_term_id',p.agreed_term_id,'created_at',p.created_at,'accepted_at',p.accepted_at,
 'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'contract_version',t.contract_version,'statement',t.statement,'criterion',t.criterion,'context_note',t.context_note,'kind',p.kind,'closes_at',t.closes_at,'void_policy',t.void_policy,'author',t.author,'is_author',t.author_id=auth.uid(),'taker_outcome',t.taker_outcome,'creator_outcome',t.creator_outcome,'base',t.base::text,'odds',t.odds::text,'creator_due',trunc(t.creator_due)::text,'created_at',t.created_at,'decision',(select d.decision from apostuca_private.decisions d where d.term_id=t.id)) order by t.created_at) from apostuca_private.terms t where t.proposal_id=p.id and (t.id=p.original_term_id or t.id=p.agreed_term_id or p.creator_id=auth.uid() or t.author_id=auth.uid())),'[]'),
 'events',case when p.creator_id=auth.uid() or p.taker_id=auth.uid() then coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'term_id',e.term_id,'created_at',e.created_at) order by e.id) from apostuca_private.events e where e.proposal_id=p.id),'[]') else '[]'::jsonb end) row_data
 from apostuca_private.proposals p left join apostuca_private.matches m on m.id=p.match_id
 where p.id in (select recent.id from apostuca_private.proposals recent left join apostuca_private.matches rm on rm.id=recent.match_id where recent.state in ('open','accepted') and (case when recent.kind='match' then rm.closes_at else recent.closes_at end)>statement_timestamp()-interval '30 days' order by recent.created_at desc limit 200) or p.creator_id=auth.uid() or p.taker_id=auth.uid() or exists(select 1 from apostuca_private.terms tt where tt.proposal_id=p.id and tt.author_id=auth.uid())
 order by p.created_at desc) feed),'[]') else '[]'::jsonb end)
 from apostuca_private.settings s where id;
$$;
revoke all on function apostuca_private.state() from public;
grant execute on function apostuca_private.state() to anon,authenticated;
create function public.apostuca_state() returns jsonb language sql security invoker set search_path='' as $$select apostuca_private.state()$$;
revoke all on function public.apostuca_state() from public;
grant execute on function public.apostuca_state() to anon,authenticated;
commit;
