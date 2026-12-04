begin;
set local lock_timeout='5s';

do $migration$
declare
  v_season public.fantasy_seasons%rowtype;
  v_round public.fantasy_rounds%rowtype;
  v_actor uuid;
  v_players integer;
  v_changed integer;
  v_teams integer;
  v_rosters integer;
  v_sales integer;
  v_key constant text := 'fantasy-cj7-prices-52-7-balance-90-v3';
  v_request constant jsonb := '{"economy_version":"cj7-economy-v3","scope":"initial_prices_pr_only","coefficient":52.7,"initial_balance":90,"clear_existing_rosters":true,"source":"simulatorPR"}'::jsonb;
begin
  select * into v_season from public.fantasy_seasons where id='CJ7' for update;
  if not found then raise exception 'CJ7 fantasy season does not exist'; end if;

  if v_season.economy_version='cj7-economy-v3' then
    if v_season.initial_balance<>90
      or (select count(*) from public.fantasy_players)<>30
      or exists(select 1 from public.fantasy_players p where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
        12+52.7*power((0.111962+0.893872*p.pr)-0.8,2))),1))
      or exists(select 1 from public.fantasy_teams where initial_balance<>90)
      or not exists(select 1 from public.fantasy_settlements where operation_key=v_key and action='initial_prices_pr_only_reset' and request=v_request)
      or (select count(*) from public.fantasy_audit_log where action='initial_prices_pr_only_reset')<>1 then
      raise exception 'CJ7 economy v3 exists without its verified prices, balances, and audit';
    end if;
    return;
  end if;

  if v_season.economy_version<>'cj7-economy-v2' or v_season.initial_balance<>80 or v_season.recalculating then
    raise exception 'CJ7 economy is not in a safe v2 state';
  end if;

  select * into v_round from public.fantasy_rounds where season='CJ7' and number=1 for update;
  if not found or v_round.status<>'ABERTA' or v_round.deadline<=clock_timestamp()
    or v_round.version<>0 or v_round.lock_version<>0 or v_round.locked_at is not null then
    raise exception 'R1 must be open, before the server deadline, and never locked';
  end if;

  select count(*) into v_players from public.fantasy_players;
  if v_players<>30 or exists(select 1 from public.fantasy_players where pr is null)
    or exists(select 1 from public.fantasy_players p where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
      12+55*power((0.111962+0.893872*p.pr)-0.8,2))),1)) then
    raise exception 'Expected 30 verified v2 Power Ranking prices';
  end if;
  if exists(select 1 from public.fantasy_snapshots)
    or exists(select 1 from public.fantasy_player_prices)
    or exists(select 1 from public.fantasy_player_results)
    or exists(select 1 from public.fantasy_user_round_scores)
    or exists(select 1 from public.fantasy_rounds where version<>0 or lock_version<>0 or locked_at is not null or status in('EM_APURACAO','FINALIZADA'))
    or exists(select 1 from fantasy_private.imports)
    or exists(select 1 from fantasy_private.eliminations) then
    raise exception 'Cannot reset after snapshot, round price, result, or score creation';
  end if;
  if exists(select 1 from public.fantasy_settlements where operation_key=v_key) then
    raise exception 'Economy v3 operation key already exists with an incompatible request';
  end if;

  perform t.id from public.fantasy_teams t order by t.id for update;
  if exists(
    select 1 from public.fantasy_teams t
    left join lateral (
      select coalesce(sum(p.initial_price),0) roster_value
      from public.fantasy_rosters ro join public.fantasy_players p using(player_key)
      where ro.team_id=t.id
    ) r on true
    where t.initial_balance<>80 or t.balance+r.roster_value<>80
      or t.balance<>80+coalesce((select sum(l.delta) from fantasy_private.ledger l where l.team_id=t.id),0)
      or exists(
        (select ro.player_key from public.fantasy_rosters ro where ro.team_id=t.id
          except
         select l.player_key from fantasy_private.ledger l
          where l.team_id=t.id and l.kind in('buy','sell') and l.id=(select max(last.id) from fantasy_private.ledger last
            where last.team_id=t.id and last.player_key=l.player_key and last.kind in('buy','sell')) and l.kind='buy')
      )
      or exists(
        (select l.player_key from fantasy_private.ledger l
          where l.team_id=t.id and l.kind in('buy','sell') and l.id=(select max(last.id) from fantasy_private.ledger last
            where last.team_id=t.id and last.player_key=l.player_key and last.kind in('buy','sell')) and l.kind='buy'
          except
         select ro.player_key from public.fantasy_rosters ro where ro.team_id=t.id)
      )
  ) or exists(select 1 from fantasy_private.ledger where kind not in('buy','sell')) then
    raise exception 'Existing team wallets, rosters, and trade ledger do not reconcile to 80 pastucas';
  end if;

  select user_id into v_actor from fantasy_private.admins order by user_id limit 1;
  if v_actor is null then raise exception 'A verified Fantasy administrator is required for the audit record'; end if;

  select count(*) into v_changed from public.fantasy_players p
  where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
    12+52.7*power((0.111962+0.893872*p.pr)-0.8,2))),1);
  select count(*) into v_teams from public.fantasy_teams;
  select count(*) into v_rosters from public.fantasy_rosters;

  update public.fantasy_seasons set recalculating=true where id='CJ7';
  insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta)
    select ro.team_id,1,ro.player_key,'sell',p.initial_price
    from public.fantasy_rosters ro join public.fantasy_players p using(player_key)
    order by ro.team_id,ro.player_key;
  get diagnostics v_sales=row_count;

  update public.fantasy_players p
  set initial_price=round(greatest(6::numeric,least(50::numeric,
    12+52.7*power((0.111962+0.893872*p.pr)-0.8,2))),1);
  get diagnostics v_players=row_count;
  if v_players<>30 then raise exception 'Expected to update 30 prices, updated %',v_players; end if;

  delete from public.fantasy_rosters;
  update public.fantasy_teams set initial_balance=90,balance=90;

  alter table public.fantasy_seasons drop constraint if exists fantasy_seasons_initial_balance_check;
  alter table public.fantasy_seasons drop constraint if exists fantasy_seasons_economy_version_check;
  update public.fantasy_seasons set initial_balance=90,economy_version='cj7-economy-v3',recalculating=false where id='CJ7';
  alter table public.fantasy_seasons add constraint fantasy_seasons_initial_balance_check check(initial_balance=90);
  alter table public.fantasy_seasons add constraint fantasy_seasons_economy_version_check check(economy_version='cj7-economy-v3');
  alter table public.fantasy_teams alter column initial_balance set default 90;
  alter table public.fantasy_teams alter column balance set default 90;
  insert into public.fantasy_settlements(operation_key,action,round_id,version,request,response)
  values(v_key,'initial_prices_pr_only_reset',1,0,v_request,jsonb_build_object(
    'economy_version','cj7-economy-v3','players_updated',v_players,'prices_changed',v_changed,
    'teams_reset',v_teams,'rosters_cleared',v_rosters,'sell_entries',v_sales,'initial_balance',90));
  insert into public.fantasy_audit_log(actor,action,round_id,reason,detail)
  values(v_actor,'initial_prices_pr_only_reset',1,
    'Set initial prices from Power Ranking with coefficient 52.7; clear existing rosters and set every team to 90 pastucas as explicitly authorized.',
    jsonb_build_object('operation_key',v_key,'previous_version','cj7-economy-v2','new_version','cj7-economy-v3',
      'players_updated',v_players,'prices_changed',v_changed,'teams_reset',v_teams,'rosters_cleared',v_rosters,
      'sell_entries',v_sales,'initial_balance',90,'initial_price_uses_historical_rating',false,
      'initial_price_uses_match_count',false));
end
$migration$;

commit;
notify pgrst,'reload schema';
