begin;
set local lock_timeout='5s';

create function fantasy_private.validate_import(p_round integer,p_payload jsonb) returns void language plpgsql security definer set search_path='' as $$
declare m jsonb; row jsonb; game public.fantasy_matches; limits jsonb; n integer; unit_name text;
begin
  select parameters into limits from public.fantasy_seasons where id='CJ7';
  if jsonb_typeof(limits->'rating_min')<>'number' or jsonb_typeof(limits->'rating_max')<>'number' then raise exception 'Configure the versioned rating detection range first'; end if;
  if jsonb_typeof(p_payload->'matches') is distinct from 'array' then raise exception 'matches array required'; end if;
  if jsonb_array_length(p_payload->'matches')<>(select count(*) from public.fantasy_matches where round_id=p_round) then raise exception 'Every match must be resolved'; end if;
  if (select count(distinct value->>'match_key') from jsonb_array_elements(p_payload->'matches'))<>jsonb_array_length(p_payload->'matches') then raise exception 'Duplicate match'; end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'matches') entry group by entry->>'faceit_id' having count(*)>1) then raise exception 'Duplicate FACEIT match ID'; end if;
  for m in select value from jsonb_array_elements(p_payload->'matches') loop
    select * into game from public.fantasy_matches where match_key=m->>'match_key' and round_id=p_round;
    if game.match_key is null or game.team_a is null or game.team_b is null then raise exception 'Incompatible or unresolved matchup'; end if;
    if coalesce(length(m->>'faceit_id'),0) not between 1 and 200 then raise exception 'FACEIT match ID required'; end if;
    if jsonb_typeof(m->'records') is distinct from 'array' then raise exception 'records array required'; end if;
    if m->>'status'='cancelled' then
      if jsonb_array_length(m->'records')<>0 or coalesce(length(trim(m->>'reason')),0)<5 then raise exception 'Cancellation needs a reason and no ratings'; end if;
      continue;
    end if;
    if m->>'status' is distinct from 'played' then raise exception 'Match must be played or cancelled'; end if;
    if jsonb_array_length(m->'records')=0 and coalesce(length(trim(m->>'reason')),0)<5 then raise exception 'Missing participants need a reason'; end if;
    for row in select value from jsonb_array_elements(m->'records') loop
      if not exists(select 1 from public.fantasy_players where player_key=row->>'player_key' and real_team in(game.team_a,game.team_b)) then raise exception 'Player incompatible with matchup'; end if;
      if jsonb_typeof(row->'rating') is distinct from 'number' or (row->>'rating')::numeric not between (limits->>'rating_min')::numeric and (limits->>'rating_max')::numeric then raise exception 'Rating outside configured detection range'; end if;
      if row->>'granularity'='mapa' then
        if coalesce(row->>'map','')!~'^[A-Za-z0-9_-]{1,64}$' or row->>'map'='serie' then raise exception 'Explicit map required'; end if;
      elsif row->>'granularity'='serie' then
        if row->>'map' is not null then raise exception 'Series cannot include a map'; end if;
      else raise exception 'Explicit mapa or serie granularity required'; end if;
    end loop;
    if exists(select 1 from jsonb_array_elements(m->'records') r group by r->>'player_key' having count(distinct r->>'granularity')>1) then raise exception 'Mixed map and series granularities'; end if;
    if exists(select 1 from jsonb_array_elements(m->'records') r group by r->>'player_key',coalesce(r->>'map','serie') having count(*)>1) then raise exception 'Duplicate player rating unit'; end if;
    for unit_name in select distinct coalesce(value->>'map','serie') from jsonb_array_elements(m->'records') loop
      select count(*) into n from jsonb_array_elements(m->'records') r where coalesce(r->>'map','serie')=unit_name;
      if n<>10 and coalesce(length(trim(m->>'reason')),0)<5 then raise exception 'Ten participants required per unit, or an administrative reason'; end if;
    end loop;
  end loop;
end$$;

create function fantasy_private.means(p_payload jsonb) returns table(player_key text,rating numeric) language sql immutable set search_path='' as $$
  select r->>'player_key',avg((r->>'rating')::numeric) from jsonb_array_elements(p_payload->'matches') m
  cross join lateral jsonb_array_elements(m->'records') r where m->>'status'='played' group by r->>'player_key'
$$;

create function fantasy_private.preview(p_round integer,p_payload jsonb) returns jsonb language sql stable security definer set search_path='' as $$
  with prices as materialized (
    select p.player_key,p.nickname,m.rating,fantasy_private.price(p.player_key,p_round) old_price,
      fantasy_private.next_price(fantasy_private.price(p.player_key,p_round),m.rating) price
    from public.fantasy_players p left join fantasy_private.means(p_payload) m using(player_key)
  ), scores as materialized (
    select t.id,t.username,t.initial_balance,
      coalesce((select round(sum(coalesce(p.rating,0)*case when sp.is_captain then 2 else 1 end),4)
        from public.fantasy_snapshots s join public.fantasy_snapshot_players sp on sp.snapshot_id=s.id join prices p using(player_key)
        join public.fantasy_rounds r on r.id=s.round_id where s.team_id=t.id and s.round_id=p_round and s.lock_version=r.lock_version),0) points,
      t.initial_balance+coalesce((select sum(l.delta) from fantasy_private.ledger l join public.fantasy_rounds r on r.id=p_round
        where l.team_id=t.id and l.created_at<=r.locked_at),0)+coalesce((
          select sum(p.price) from prices p join (
            select distinct on(l.player_key) l.player_key,l.kind from fantasy_private.ledger l join public.fantasy_rounds r on r.id=p_round
            where l.team_id=t.id and l.created_at<=r.locked_at order by l.player_key,l.id desc
          ) held using(player_key) where held.kind='buy'),0) patrimony
    from public.fantasy_teams t where t.start_round<=p_round
  ), totals as (
    select s.username,s.patrimony,s.points+coalesce((select sum(sc.points) from public.fantasy_user_round_scores sc join public.fantasy_rounds r on r.id=sc.round_id
      where sc.team_id=s.id and r.number<>p_round and sc.version=r.version and r.status='FINALIZADA'),0) points from scores s
  )
  select jsonb_build_object(
    'players',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('variation',price-old_price) order by nickname) from prices p),
    'scores',coalesce((select jsonb_agg(to_jsonb(s)-'id'-'initial_balance'||jsonb_build_object(
      'balance',s.initial_balance+coalesce((select sum(l.delta) from fantasy_private.ledger l join public.fantasy_rounds r on r.id=p_round where l.team_id=s.id and l.created_at<=r.locked_at),0),
      'roster_value',s.patrimony-s.initial_balance-coalesce((select sum(l.delta) from fantasy_private.ledger l join public.fantasy_rounds r on r.id=p_round where l.team_id=s.id and l.created_at<=r.locked_at),0),
      'captain_nickname',(select p.nickname from public.fantasy_snapshots sn join public.fantasy_rounds r on r.id=sn.round_id
        join public.fantasy_snapshot_players sp on sp.snapshot_id=sn.id join public.fantasy_players p using(player_key)
        where sn.team_id=s.id and sn.round_id=p_round and sn.lock_version=r.lock_version and sp.is_captain)) order by username) from scores s),'[]'),
    'ranking',coalesce((select jsonb_agg(to_jsonb(t) order by position,username) from (select *,rank() over(order by points desc,patrimony desc) position from totals) t),'[]'))
$$;

create function fantasy_private.settle(p_round integer,p_version integer,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare preview jsonb;
begin
  preview:=fantasy_private.preview(p_round,p_payload);
  insert into public.fantasy_player_results(round_id,version,match_key,faceit_id,player_key,granularity,unit,rating)
    select p_round,p_version,m->>'match_key',m->>'faceit_id',r->>'player_key',r->>'granularity',coalesce(r->>'map','serie'),(r->>'rating')::numeric
    from jsonb_array_elements(p_payload->'matches') m cross join lateral jsonb_array_elements(m->'records') r where m->>'status'='played';
  insert into public.fantasy_player_prices(round_id,version,player_key,price,variation,rating)
    select p_round,p_version,p->>'player_key',(p->>'price')::numeric,(p->>'variation')::numeric,(p->>'rating')::numeric from jsonb_array_elements(preview->'players') p;
  insert into public.fantasy_user_round_scores(round_id,version,team_id,points,patrimony)
    select p_round,p_version,t.id,(s->>'points')::numeric,(s->>'patrimony')::numeric from jsonb_array_elements(preview->'scores') s join public.fantasy_teams t on t.username=s->>'username';
  update public.fantasy_rounds set status='FINALIZADA',version=p_version where id=p_round;
  return preview;
end$$;

create function fantasy_private.reconcile_sales(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare sale record; price_now numeric;
begin
  for sale in select l.* from fantasy_private.ledger l where kind='eliminate' and round_id=p_round order by team_id,id loop
    price_now:=fantasy_private.price(sale.player_key,p_round+1);
    update public.fantasy_teams set balance=balance+price_now-sale.delta where id=sale.team_id;
    update fantasy_private.ledger set delta=price_now where id=sale.id;
  end loop;
end$$;

create function fantasy_private.admin(p_action text,p_round integer,p_payload jsonb,p_key text,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.fantasy_rounds; old public.fantasy_settlements; output jsonb; request jsonb; v integer; later record; sale record; match jsonb; team text; effective timestamptz;
begin
  if not fantasy_private.is_admin() then raise insufficient_privilege using message='Fantasy administrator required'; end if;
  perform 1 from public.fantasy_seasons where id='CJ7' for update;
  request:=jsonb_build_object('action',p_action,'round',p_round,'payload',p_payload,'reason',p_reason);
  if p_action<>'preview' then
    if p_key is null or length(p_key) not between 8 and 120 or coalesce(length(trim(p_reason)),0)<5 then raise exception 'Operation key and administrative reason required'; end if;
    select * into old from public.fantasy_settlements where operation_key=p_key;
    if old.operation_key is not null then
      if old.request<>request then raise exception 'Operation key already used for a different request'; end if;
      return old.response;
    end if;
  end if;
  select * into r from public.fantasy_rounds where id=p_round;
  if p_action='configure' then
    if exists(select 1 from public.fantasy_rounds where status='ABERTA' or lock_version>0) then raise exception 'Parameters frozen after first market opening'; end if;
    if jsonb_typeof(p_payload->'rating_min') is distinct from 'number' or jsonb_typeof(p_payload->'rating_max') is distinct from 'number'
      or (p_payload->>'rating_min')::numeric>=(p_payload->>'rating_max')::numeric then raise exception 'Finite ordered rating range required'; end if;
    update public.fantasy_seasons set parameters=jsonb_build_object('rating_min',p_payload->'rating_min','rating_max',p_payload->'rating_max',
      'version',(parameters->>'version')::integer+1) where id='CJ7';
  elsif p_action='configure_matches' then
    if r.id is null or r.number<6 or r.status='ABERTA' or r.lock_version>0 then raise exception 'Configure unopened playoff matchups only'; end if;
    if jsonb_typeof(p_payload->'matches') is distinct from 'array' or jsonb_array_length(p_payload->'matches')<>(select count(*) from public.fantasy_matches where round_id=p_round) then raise exception 'Every playoff matchup required'; end if;
    if (select count(distinct value->>'match_key') from jsonb_array_elements(p_payload->'matches'))<>jsonb_array_length(p_payload->'matches') then raise exception 'Duplicate playoff matchup'; end if;
    if (select count(distinct t.team) from jsonb_array_elements(p_payload->'matches') m cross join lateral (values(m->>'team_a'),(m->>'team_b')) t(team))<>2*jsonb_array_length(p_payload->'matches') then raise exception 'Distinct playoff teams required'; end if;
    for match in select value from jsonb_array_elements(p_payload->'matches') loop
      if not exists(select 1 from public.fantasy_players where real_team=match->>'team_a' and eligible)
        or not exists(select 1 from public.fantasy_players where real_team=match->>'team_b' and eligible) then raise exception 'Eligible playoff teams required'; end if;
      update public.fantasy_matches set team_a=match->>'team_a',team_b=match->>'team_b',label=(match->>'team_a')||' × '||(match->>'team_b') where match_key=match->>'match_key' and round_id=p_round;
      if not found then raise exception 'Unknown playoff matchup'; end if;
    end loop;
  elsif p_action='open' then
    if exists(select 1 from public.fantasy_seasons where id='CJ7' and (
      jsonb_typeof(parameters->'rating_min') is distinct from 'number' or jsonb_typeof(parameters->'rating_max') is distinct from 'number')) then raise exception 'Configure the versioned rating detection range first'; end if;
    if r.id is null or r.status<>'FECHADA' or r.lock_version>0 or exists(select 1 from public.fantasy_rounds where number<r.number and status<>'FINALIZADA')
      or clock_timestamp()>=r.deadline then raise exception 'Round cannot be opened'; end if;
    if exists(select 1 from public.fantasy_matches where round_id=p_round and (team_a is null or team_b is null)) then raise exception 'Configure real playoff matchups first'; end if;
    if r.number in(6,7) and (select count(*) from fantasy_private.eliminations where round_id=r.number-1)<>2 then raise exception 'Record the two eliminated teams before playoffs'; end if;
    update public.fantasy_rounds set status='ABERTA' where id=p_round;
  elsif p_action='reschedule' then
    if r.id is null or r.status='FINALIZADA' or clock_timestamp()>=r.first_game_at or exists(select 1 from fantasy_private.imports i cross join lateral jsonb_array_elements(i.payload->'matches') m where i.round_id=p_round and m->>'status'='played') then raise exception 'Round already started; keep market frozen'; end if;
    effective:=(p_payload->>'first_game_at')::timestamptz;
    if effective is null or effective<=clock_timestamp()+interval '30 minutes' then raise exception 'Future first game time required'; end if;
    update public.fantasy_matches set scheduled_at=scheduled_at+(effective-r.first_game_at) where round_id=p_round;
    update public.fantasy_rounds set first_game_at=effective,deadline=effective-interval '30 minutes',
      status=case when r.status='ABERTA' or r.lock_version>0 then 'ABERTA' else 'FECHADA' end where id=p_round;
    delete from fantasy_private.imports where round_id=p_round and version>r.version;
  elsif p_action in('import','preview','settle','correct') then
    if r.id is null then raise exception 'Unknown round'; end if;
    if r.status='ABERTA' then perform fantasy_private.lock_round(p_round); select * into r from public.fantasy_rounds where id=p_round; end if;
    if r.lock_version=0 then raise exception 'Round needs a closed lineup snapshot cycle'; end if;
    v:=r.version+1;
    if p_action in('preview','settle') then
      select payload into p_payload from fantasy_private.imports where round_id=p_round and version=v;
      if p_payload is null then raise exception 'Import results first'; end if;
    end if;
    perform fantasy_private.validate_import(p_round,p_payload);
    if p_action='import' then
      if r.status='FINALIZADA' then raise exception 'Use a versioned correction'; end if;
      insert into fantasy_private.imports values(p_round,v,p_payload,p_reason) on conflict(round_id,version) do update set payload=excluded.payload,reason=excluded.reason;
      update public.fantasy_rounds set status='EM_APURACAO' where id=p_round;
      output:=fantasy_private.preview(p_round,p_payload);
    elsif p_action='preview' then return fantasy_private.preview(p_round,p_payload);
    elsif p_action='settle' then
      if r.status='FINALIZADA' then raise exception 'Round already settled'; end if;
      output:=fantasy_private.settle(p_round,v,p_payload);
    else
      if r.status<>'FINALIZADA' then raise exception 'Correction requires a finalized round'; end if;
      update public.fantasy_seasons set recalculating=true where id='CJ7';
      insert into public.fantasy_audit_log(actor,action,round_id,reason,detail)
        values(auth.uid(),'before_correction',p_round,p_reason,jsonb_build_object('ledger',(select coalesce(jsonb_agg(to_jsonb(l)),'[]') from fantasy_private.ledger l where kind='eliminate' and round_id>=p_round)));
      insert into fantasy_private.imports values(p_round,v,p_payload,p_reason);
      output:=fantasy_private.settle(p_round,v,p_payload);
      perform fantasy_private.reconcile_sales(p_round);
      for later in select * from public.fantasy_rounds where number>p_round and status='FINALIZADA' order by number loop
        select payload into p_payload from fantasy_private.imports where round_id=later.id and version=later.version;
        insert into fantasy_private.imports values(later.id,later.version+1,p_payload,p_reason);
        perform fantasy_private.settle(later.id,later.version+1,p_payload);
        perform fantasy_private.reconcile_sales(later.id);
      end loop;
      update public.fantasy_seasons set recalculating=false where id='CJ7';
    end if;
  elsif p_action='eliminate' then
    if r.status<>'FINALIZADA' or r.number not in(5,6) then raise exception 'Elimination only after rounds five or six'; end if;
    if jsonb_typeof(p_payload->'teams') is distinct from 'array' or jsonb_array_length(p_payload->'teams')<>2
      or (select count(distinct value) from jsonb_array_elements_text(p_payload->'teams'))<>2 then raise exception 'Two eliminated real teams required'; end if;
    if exists(select 1 from public.fantasy_rounds where number>p_round and (status='ABERTA' or lock_version>0)) then raise exception 'Eliminate before the following round opens'; end if;
    for team in select value from jsonb_array_elements_text(p_payload->'teams') loop
      if not exists(select 1 from public.fantasy_players where real_team=team and eligible) then raise exception 'Unknown or already eliminated team'; end if;
      insert into fantasy_private.eliminations values(p_round,team);
      for sale in select ro.team_id,ro.player_key from public.fantasy_rosters ro join public.fantasy_players p using(player_key) where p.real_team=team order by ro.team_id,ro.player_key loop
        insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta) values(sale.team_id,p_round,sale.player_key,'eliminate',fantasy_private.price(sale.player_key,p_round+1));
        update public.fantasy_teams set balance=balance+fantasy_private.price(sale.player_key,p_round+1) where id=sale.team_id;
        delete from public.fantasy_rosters where team_id=sale.team_id and player_key=sale.player_key;
      end loop;
      update public.fantasy_players set eligible=false where real_team=team;
    end loop;
  else raise exception 'Unknown administrative action'; end if;
  output:=coalesce(output,fantasy_private.state());
  insert into public.fantasy_settlements(operation_key,action,round_id,version,request,response) values(p_key,p_action,p_round,v,request,output);
  insert into public.fantasy_audit_log(actor,action,round_id,reason,detail) values(auth.uid(),p_action,p_round,p_reason,jsonb_build_object('operation_key',p_key,'version',v));
  return output;
end$$;

create function public.fantasy_admin(p_action text,p_round integer default null,p_payload jsonb default '{}',p_key text default null,p_reason text default null)
returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.admin(p_action,p_round,p_payload,p_key,p_reason) $$;
revoke all on function public.fantasy_admin(text,integer,jsonb,text,text) from public,anon,authenticated;
revoke all on function fantasy_private.validate_import(integer,jsonb),fantasy_private.means(jsonb),fantasy_private.preview(integer,jsonb),fantasy_private.settle(integer,integer,jsonb),fantasy_private.reconcile_sales(integer),fantasy_private.admin(text,integer,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.fantasy_admin(text,integer,jsonb,text,text),fantasy_private.admin(text,integer,jsonb,text,text) to authenticated;
commit;
notify pgrst,'reload schema';
