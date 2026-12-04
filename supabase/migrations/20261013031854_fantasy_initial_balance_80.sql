begin;
set local lock_timeout='5s';

alter table public.fantasy_teams add column if not exists initial_balance numeric(12,1);
update public.fantasy_teams set initial_balance=100 where initial_balance is null;
alter table public.fantasy_teams alter column initial_balance set default 80;
alter table public.fantasy_teams alter column initial_balance set not null;
alter table public.fantasy_teams drop constraint if exists fantasy_teams_initial_balance_check;
alter table public.fantasy_teams add constraint fantasy_teams_initial_balance_check check(initial_balance>=0);
alter table public.fantasy_teams alter column balance set default 80;

alter table public.fantasy_seasons drop constraint if exists fantasy_seasons_initial_balance_check;
update public.fantasy_seasons set initial_balance=80 where id='CJ7';
alter table public.fantasy_seasons add constraint fantasy_seasons_initial_balance_check check(initial_balance=80);
do $$begin
  if not exists(select 1 from public.fantasy_seasons where id='CJ7' and initial_balance=80) then
    raise exception 'CJ7 initial balance was not updated';
  end if;
end$$;

create or replace function fantasy_private.create_team(p_username text) returns jsonb language plpgsql security definer set search_path='' as $$
declare current_round public.fantasy_rounds; start_at integer; starting_balance numeric(12,1);
begin
  if auth.uid() is null then raise insufficient_privilege using message='Sign in required'; end if;
  select initial_balance into starting_balance from public.fantasy_seasons where id='CJ7' for update;
  if exists(select 1 from public.fantasy_teams where user_id=auth.uid()) then return fantasy_private.state(); end if;
  if p_username is null or p_username!~'^[A-Za-z0-9_-]{3,24}$' then raise exception 'Username: 3–24 letters, numbers, _ or -'; end if;
  select * into current_round from public.fantasy_rounds where status<>'FINALIZADA' order by number limit 1;
  start_at:=case when current_round.id is null then 8
    when current_round.lock_version=0 and current_round.status in ('FECHADA','ABERTA') and clock_timestamp()<current_round.deadline then current_round.number
    else current_round.number+1 end;
  insert into public.fantasy_teams(user_id,username,initial_balance,balance,start_round)
    values(auth.uid(),p_username,starting_balance,starting_balance,start_at);
  return fantasy_private.state();
exception when unique_violation then raise exception 'Username already in use';
end$$;

create or replace function fantasy_private.preview(p_round integer,p_payload jsonb) returns jsonb language sql stable security definer set search_path='' as $$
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

create or replace function fantasy_private.reconcile_balance(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare t record; reversal record; target numeric;
begin
  for t in select ft.id,ft.initial_balance+coalesce(sum(l.delta),0) balance from public.fantasy_teams ft
    left join fantasy_private.ledger l on l.team_id=ft.id group by ft.id order by ft.id loop
    target:=t.balance;
    while target<0 loop
      select l.id purchase_id,l.player_key,l.delta purchase_delta,s.id sale_id,s.delta sale_delta,
        -l.delta-coalesce(s.delta,0) refund into reversal
      from fantasy_private.ledger l
      left join lateral (
        select x.id,x.delta from fantasy_private.ledger x
        where x.team_id=l.team_id and x.player_key=l.player_key and x.kind in('sell','eliminate') and x.id>l.id
          and not exists(select 1 from fantasy_private.ledger next_buy where next_buy.team_id=l.team_id and next_buy.player_key=l.player_key
            and next_buy.kind='buy' and next_buy.id>l.id and next_buy.id<x.id)
          and not exists(select 1 from fantasy_private.ledger rv where rv.kind='sale_reversal' and rv.reverses_id=x.id)
        order by x.id limit 1
      ) s on true
      where l.team_id=t.id and l.kind='buy' and l.round_id>p_round
        and not exists(select 1 from fantasy_private.ledger rv where rv.kind='buy_reversal' and rv.reverses_id=l.id)
        and not exists(select 1 from fantasy_private.ledger next_buy where next_buy.team_id=l.team_id and next_buy.player_key=l.player_key
          and next_buy.kind='buy' and next_buy.id>l.id
          and not exists(select 1 from fantasy_private.ledger rv where rv.kind='buy_reversal' and rv.reverses_id=next_buy.id))
        and -l.delta-coalesce(s.delta,0)>0
      order by l.id desc limit 1;
      exit when not found;
      delete from public.fantasy_rosters where team_id=t.id and player_key=reversal.player_key;
      if reversal.sale_id is not null then
        insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta,reverses_id)
          values(t.id,p_round,reversal.player_key,'sale_reversal',-reversal.sale_delta,reversal.sale_id);
      end if;
      insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta,reverses_id)
        values(t.id,p_round,reversal.player_key,'buy_reversal',-reversal.purchase_delta,reversal.purchase_id);
      target:=target+reversal.refund;
      insert into public.fantasy_audit_log(actor,action,round_id,reason,detail)
        values(auth.uid(),'purchase_reversal',p_round,'Later purchase cycle reversed after result correction',
          jsonb_build_object('username',(select username from public.fantasy_teams where id=t.id),
            'player_key',reversal.player_key,'purchase_id',reversal.purchase_id,'sale_id',reversal.sale_id,'refund',reversal.refund));
    end loop;
    if target<0 then raise exception 'Correction cannot be completed: later purchase cycles do not cover the recalculated balance'; end if;
    update public.fantasy_teams set balance=target where id=t.id;
  end loop;
end$$;

create or replace function fantasy_private.reconcile_score_patrimony(p_round integer) returns void language plpgsql security definer set search_path='' as $$
declare r record; s record; value numeric;
begin
  for r in select id,number,locked_at,version from public.fantasy_rounds where number>=p_round and status='FINALIZADA' order by number loop
    for s in select team_id from public.fantasy_user_round_scores where round_id=r.id and version=r.version loop
      select ft.initial_balance+coalesce(sum(l.delta),0) into value from public.fantasy_teams ft
      left join fantasy_private.ledger l on l.team_id=ft.id
        and (l.created_at<=r.locked_at or (l.kind in('buy_reversal','sale_reversal') and exists(
          select 1 from fantasy_private.ledger original where original.id=l.reverses_id and original.round_id<=r.number)))
      where ft.id=s.team_id group by ft.initial_balance;
      select value+coalesce(sum(fantasy_private.price(held.player_key,r.id+1)),0) into value from (
        select distinct on(l.player_key) l.player_key,l.kind from fantasy_private.ledger l
        where l.team_id=s.team_id and (l.created_at<=r.locked_at or (l.kind in('buy_reversal','sale_reversal') and exists(
          select 1 from fantasy_private.ledger original where original.id=l.reverses_id and original.round_id<=r.number)))
        order by l.player_key,l.id desc
      ) held where held.kind='buy';
      update public.fantasy_user_round_scores set patrimony=value where round_id=r.id and version=r.version and team_id=s.team_id;
    end loop;
  end loop;
end$$;

notify pgrst,'reload schema';
commit;
