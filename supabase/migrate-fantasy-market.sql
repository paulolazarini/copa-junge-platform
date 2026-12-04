begin;
set local lock_timeout='5s';

create function fantasy_private.lock_round(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare r public.fantasy_rounds; t record; sid bigint;
begin
  perform 1 from public.fantasy_seasons where id='CJ7' for update;
  select * into r from public.fantasy_rounds where id=p_round;
  if r.status<>'ABERTA' then return; end if;
  if clock_timestamp()<r.deadline then raise exception 'Deadline has not passed'; end if;
  update public.fantasy_rounds set status='FECHADA',lock_version=lock_version+1,locked_at=clock_timestamp() where id=p_round returning * into r;
  for t in select ft.id,ft.balance from public.fantasy_teams ft join public.fantasy_rosters ro on ro.team_id=ft.id
    where ft.start_round<=r.number group by ft.id having count(*)=5 and count(*) filter(where ro.is_captain)=1 order by ft.id loop
    insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) values(r.id,t.id,t.balance,r.lock_version) returning id into sid;
    insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain)
    select sid,player_key,fantasy_private.price(player_key,r.number),is_captain from public.fantasy_rosters where team_id=t.id;
  end loop;
end$$;

create function fantasy_private.state() returns jsonb language plpgsql security definer set search_path='' as $$
declare cur public.fantasy_rounds; mine public.fantasy_teams; result jsonb; snaps jsonb;
begin
  select * into cur from public.fantasy_rounds where status<>'FINALIZADA' order by number limit 1;
  if cur.id is null then select * into cur from public.fantasy_rounds order by number desc limit 1; end if;
  if cur.status='ABERTA' and clock_timestamp()>=cur.deadline then
    perform fantasy_private.lock_round(cur.id); select * into cur from public.fantasy_rounds where id=cur.id;
  end if;
  select * into mine from public.fantasy_teams where user_id=auth.uid();
  select coalesce(jsonb_agg(data order by round_number,username),'[]') into snaps from (
    select r.number round_number,t.username,jsonb_build_object('round_number',r.number,'username',t.username,'balance',s.balance,
      'roster_value',(select sum(price) from public.fantasy_snapshot_players where snapshot_id=s.id),
      'deadline',r.deadline,'players',(select jsonb_agg(jsonb_build_object('player_key',sp.player_key,'nickname',p.nickname,
        'real_team',p.real_team,'price',sp.price,'is_captain',sp.is_captain) order by p.nickname)
        from public.fantasy_snapshot_players sp join public.fantasy_players p using(player_key) where sp.snapshot_id=s.id)) data
    from public.fantasy_snapshots s join public.fantasy_rounds r on r.id=s.round_id join public.fantasy_teams t on t.id=s.team_id
    where r.status<>'ABERTA' and s.lock_version=r.lock_version
  ) q;
  result:=jsonb_build_object('server_now',clock_timestamp(),'season','CJ7','is_admin',fantasy_private.is_admin(),
    'parameters',(select parameters from public.fantasy_seasons where id='CJ7'),
    'current_round',case when cur.id is null then null else to_jsonb(cur)-'season'-'lock_version' end,
    'rounds',(select jsonb_agg(to_jsonb(r)-'season'-'lock_version' order by number) from public.fantasy_rounds r),
    'players',(select jsonb_agg(jsonb_build_object('player_key',p.player_key,'nickname',p.nickname,'real_team',p.real_team,'pot',p.pot,
      'rating',p.rating,'pr',p.pr,'avatar',p.avatar,'price',fantasy_private.price(p.player_key),'eligible',p.eligible,
      'variation',coalesce((select pp.variation from public.fantasy_player_prices pp join public.fantasy_rounds r on r.id=pp.round_id
        where pp.player_key=p.player_key and pp.version=r.version and r.status='FINALIZADA' order by r.number desc limit 1),0),
      'maintenance',fantasy_private.maintenance(fantasy_private.price(p.player_key)),
      'opponent',(select case when m.team_a=p.real_team then m.team_b else m.team_a end from public.fantasy_matches m
        where m.round_id=cur.id and p.real_team in(m.team_a,m.team_b) limit 1)) order by p.initial_price desc,p.nickname) from public.fantasy_players p),
    'team',case when mine.id is null then null else jsonb_build_object('username',mine.username,'balance',mine.balance,'start_round',mine.start_round,
      'roster_value',coalesce((select sum(fantasy_private.price(player_key)) from public.fantasy_rosters where team_id=mine.id),0),
      'patrimony',mine.balance+coalesce((select sum(fantasy_private.price(player_key)) from public.fantasy_rosters where team_id=mine.id),0)) end,
    'roster',coalesce((select jsonb_agg(jsonb_build_object('player_key',player_key,'is_captain',is_captain) order by slot)
      from public.fantasy_rosters where team_id=mine.id),'[]'),
    'snapshot',(select value from jsonb_array_elements(snaps) where value->>'username'=mine.username and (value->>'round_number')::integer=cur.number),
    'snapshots',snaps,
    'ranking',(select coalesce(jsonb_agg(jsonb_build_object('position',position,'username',username,'points',points,'patrimony',patrimony)
      order by position,username),'[]') from (
      select *,rank() over(order by points desc,patrimony desc) position from (
        select t.username,coalesce((select sum(sc.points) from public.fantasy_user_round_scores sc join public.fantasy_rounds r on r.id=sc.round_id
          where sc.team_id=t.id and r.status='FINALIZADA' and sc.version=r.version),0) points,
          t.balance+coalesce((select sum(fantasy_private.price(player_key)) from public.fantasy_rosters where team_id=t.id),0) patrimony
        from public.fantasy_teams t) totals) ranked),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('round_number',r.number,'version',sc.version,'username',t.username,
      'points',sc.points,'patrimony',sc.patrimony) order by r.number,t.username),'[]') from public.fantasy_user_round_scores sc
      join public.fantasy_rounds r on r.id=sc.round_id join public.fantasy_teams t on t.id=sc.team_id
      where r.status='FINALIZADA' and sc.version=r.version));
  return result||jsonb_build_object('scores',result->'history',
    'prices',(select coalesce(jsonb_agg(jsonb_build_object('round_number',r.number,'version',pp.version,'nickname',p.nickname,
      'price',pp.price,'variation',pp.variation,'rating',pp.rating) order by r.number,p.nickname),'[]')
      from public.fantasy_player_prices pp join public.fantasy_rounds r on r.id=pp.round_id join public.fantasy_players p using(player_key)
      where r.status='FINALIZADA' and pp.version=r.version),
    'popularity',(select coalesce(jsonb_agg(jsonb_build_object('round_number',number,'nickname',nickname,'picked',picked,'captains',captains,
      'selected_percent',round(100.0*picked/total,2),'captain_percent',round(100.0*captains/total,2)) order by number,nickname),'[]') from (
      select r.number,p.nickname,count(*) picked,count(*) filter(where sp.is_captain) captains,
        (select count(*) from public.fantasy_snapshots sx where sx.round_id=r.id and sx.lock_version=r.lock_version) total
      from public.fantasy_snapshot_players sp join public.fantasy_snapshots s on s.id=sp.snapshot_id
      join public.fantasy_rounds r on r.id=s.round_id join public.fantasy_players p using(player_key)
      where r.status<>'ABERTA' and s.lock_version=r.lock_version group by r.id,p.nickname) q));
end$$;

create function fantasy_private.create_team(p_username text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.fantasy_rounds; start_at integer; starting_balance numeric(12,1);
begin
  if auth.uid() is null then raise insufficient_privilege using message='Sign in required'; end if;
  select initial_balance into starting_balance from public.fantasy_seasons where id='CJ7' for update;
  if exists(select 1 from public.fantasy_teams where user_id=auth.uid()) then return fantasy_private.state(); end if;
  if p_username is null or p_username!~'^[A-Za-z0-9_-]{3,24}$' then raise exception 'Username: 3–24 letters, numbers, _ or -'; end if;
  select * into r from public.fantasy_rounds where status<>'FINALIZADA' order by number limit 1;
  start_at:=case when r.id is null then 8 when r.lock_version=0 or (r.status='ABERTA' and clock_timestamp()<r.deadline) then r.number else r.number+1 end;
  insert into public.fantasy_teams(user_id,username,initial_balance,balance,start_round)
    values(auth.uid(),p_username,starting_balance,starting_balance,start_at);
  return fantasy_private.state();
exception when unique_violation then raise exception 'Username already in use';
end$$;

create function fantasy_private.trade(p_player text,p_action text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.fantasy_rounds; mine public.fantasy_teams; cost numeric; free_slot integer;
begin
  if auth.uid() is null then raise insufficient_privilege using message='Sign in required'; end if;
  perform 1 from public.fantasy_seasons where id='CJ7' and not recalculating for update;
  if not found then raise exception 'Recalculation in progress'; end if;
  select * into r from public.fantasy_rounds where status<>'FINALIZADA' order by number limit 1;
  if r.status<>'ABERTA' or r.id is null or clock_timestamp()>=r.deadline then raise exception 'Market closed'; end if;
  select * into mine from public.fantasy_teams where user_id=auth.uid() for update;
  if mine.id is null then raise exception 'Create a Fantasy team first'; end if;
  cost:=fantasy_private.price(p_player,r.number);
  if cost is null then raise exception 'Unknown player'; end if;
  if p_action='buy' then
    if not exists(select 1 from public.fantasy_players where player_key=p_player and eligible) then raise exception 'Ineligible player'; end if;
    if exists(select 1 from public.fantasy_rosters where team_id=mine.id and player_key=p_player) then raise exception 'Player already owned'; end if;
    if mine.balance<cost then raise exception 'Insufficient pastucas'; end if;
    select s into free_slot from generate_series(1,5) s where not exists(select 1 from public.fantasy_rosters where team_id=mine.id and slot=s) order by s limit 1;
    if free_slot is null then raise exception 'Five player limit'; end if;
    insert into public.fantasy_rosters(team_id,player_key,slot) values(mine.id,p_player,free_slot);
    update public.fantasy_teams set balance=balance-cost where id=mine.id;
    insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta) values(mine.id,r.id,p_player,'buy',-cost);
  elsif p_action='sell' then
    delete from public.fantasy_rosters where team_id=mine.id and player_key=p_player;
    if not found then raise exception 'Player is not owned'; end if;
    update public.fantasy_teams set balance=balance+cost where id=mine.id;
    insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta) values(mine.id,r.id,p_player,'sell',cost);
  else raise exception 'Unknown market action'; end if;
  return fantasy_private.state();
end$$;

create function fantasy_private.captain(p_player text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.fantasy_rounds; tid bigint;
begin
  if auth.uid() is null then raise insufficient_privilege using message='Sign in required'; end if;
  perform 1 from public.fantasy_seasons where id='CJ7' and not recalculating for update;
  if not found then raise exception 'Recalculation in progress'; end if;
  select * into r from public.fantasy_rounds where status<>'FINALIZADA' order by number limit 1;
  if r.id is null or r.status<>'ABERTA' or clock_timestamp()>=r.deadline then raise exception 'Market closed'; end if;
  select id into tid from public.fantasy_teams where user_id=auth.uid();
  if tid is null then raise exception 'Create a Fantasy team first'; end if;
  if p_player is not null and not exists(select 1 from public.fantasy_rosters where team_id=tid and player_key=p_player) then raise exception 'Captain must be owned'; end if;
  update public.fantasy_rosters set is_captain=false where team_id=tid and is_captain;
  update public.fantasy_rosters set is_captain=true where team_id=tid and player_key=p_player;
  return fantasy_private.state();
end$$;

create function public.fantasy_state() returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.state() $$;
create function public.fantasy_create_team(p_username text) returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.create_team(p_username) $$;
create function public.fantasy_trade(p_player text,p_action text) returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.trade(p_player,p_action) $$;
create function public.fantasy_captain(p_player text) returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.captain(p_player) $$;
create function public.fantasy_lock(p_round integer) returns jsonb language sql security invoker set search_path='' as $$ select fantasy_private.lock_round(p_round); select fantasy_private.state() $$;
revoke all on function public.fantasy_state(),public.fantasy_create_team(text),public.fantasy_trade(text,text),public.fantasy_captain(text),public.fantasy_lock(integer) from public,anon,authenticated;
revoke all on all functions in schema fantasy_private from public,anon,authenticated;
grant execute on function public.fantasy_state(),public.fantasy_lock(integer),fantasy_private.state(),fantasy_private.lock_round(integer) to anon,authenticated;
grant execute on function public.fantasy_create_team(text),public.fantasy_trade(text,text),public.fantasy_captain(text),fantasy_private.create_team(text),fantasy_private.trade(text,text),fantasy_private.captain(text) to authenticated;
commit;
notify pgrst,'reload schema';
