do $migration$
declare
  v_season public.fantasy_seasons%rowtype;
  v_round public.fantasy_rounds%rowtype;
  v_actor uuid;
  v_count integer;
  v_changed integer;
  v_ledger_count bigint;
  v_key constant text := 'fantasy-cj7-pr-only-initial-prices-v2';
  v_request constant jsonb := '{"economy_version":"cj7-economy-v2","scope":"initial_prices_only","source":"simulatorPR","formula":"round(clamp(12 + 55 * (0.111962 + 0.893872 * PR - 0.8)^2, 6, 50), 1)"}'::jsonb;
begin
  perform set_config('lock_timeout','5s',true);

  select * into v_season
  from public.fantasy_seasons
  where id='CJ7'
  for update;
  if not found then raise exception 'CJ7 fantasy season does not exist'; end if;

  if v_season.economy_version='cj7-economy-v2' then
    if (select count(*) from public.fantasy_players)<>30
      or exists(select 1 from public.fantasy_players p where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
        12+55*power((0.111962+0.893872*p.pr)-0.8,2))),1))
      or not exists(select 1 from public.fantasy_settlements where operation_key=v_key and action='initial_prices_pr_only' and request=v_request)
      or (select count(*) from public.fantasy_audit_log where action='initial_prices_pr_only')<>1 then
      raise exception 'CJ7 economy v2 exists without its verified price seed and audit';
    end if;
    return;
  end if;

  if v_season.economy_version<>'cj7-economy-v1' or v_season.recalculating then
    raise exception 'CJ7 economy is not in a safe v1 state';
  end if;

  select * into v_round
  from public.fantasy_rounds
  where season='CJ7' and number=1;
  if not found or v_round.status<>'ABERTA' or v_round.deadline<=clock_timestamp()
    or v_round.version<>0 or v_round.lock_version<>0 or v_round.locked_at is not null then
    raise exception 'R1 must be open, before the server deadline, and never locked';
  end if;

  select count(*) into v_count from public.fantasy_players;
  if v_count<>30 or exists(select 1 from public.fantasy_players where pr is null) then
    raise exception 'Expected 30 official players with Power Ranking';
  end if;
  if exists(select 1 from public.fantasy_rosters)
    or exists(select 1 from public.fantasy_snapshots)
    or exists(select 1 from public.fantasy_player_prices)
    or exists(select 1 from public.fantasy_player_results)
    or exists(select 1 from public.fantasy_user_round_scores) then
    raise exception 'Cannot reprice after roster, snapshot, round price, result, or score creation';
  end if;
  if exists(select 1 from public.fantasy_settlements where operation_key=v_key) then
    raise exception 'Initial price migration key already exists with an incompatible request';
  end if;

  select count(*) into v_count
  from public.fantasy_players p
  where p.initial_price=round(greatest(6::numeric,least(50::numeric,
    12+55*power(((p.matches*p.rating+30*(0.111962+0.893872*p.pr))/(p.matches+30))-0.8,2))),1);
  if v_count<>30 then raise exception 'Current prices do not match the verified economy v1 fixture'; end if;

  select count(*) into v_changed
  from public.fantasy_players p
  where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
    12+55*power((0.111962+0.893872*p.pr)-0.8,2))),1);
  select count(*) into v_ledger_count from fantasy_private.ledger where kind in ('buy','sell');
  select user_id into v_actor from fantasy_private.admins order by user_id limit 1;
  if v_actor is null then raise exception 'A verified Fantasy administrator is required for the audit record'; end if;

  update public.fantasy_seasons set recalculating=true where id='CJ7';
  update public.fantasy_players p
  set initial_price=round(greatest(6::numeric,least(50::numeric,
    12+55*power((0.111962+0.893872*p.pr)-0.8,2))),1);
  get diagnostics v_count=row_count;
  if v_count<>30 then raise exception 'Expected to update exactly 30 initial prices, updated %',v_count; end if;

  alter table public.fantasy_seasons drop constraint if exists fantasy_seasons_economy_version_check;
  update public.fantasy_seasons
  set economy_version='cj7-economy-v2',recalculating=false
  where id='CJ7';
  alter table public.fantasy_seasons add constraint fantasy_seasons_economy_version_check
    check(economy_version='cj7-economy-v2');

  insert into public.fantasy_settlements(operation_key,action,round_id,version,request,response)
  values(v_key,'initial_prices_pr_only',1,0,v_request,
    jsonb_build_object('economy_version','cj7-economy-v2','players_updated',v_count,'prices_changed',v_changed,
      'buy_sell_ledger_entries_preserved',v_ledger_count));
  insert into public.fantasy_audit_log(actor,action,round_id,reason,detail)
  values(v_actor,'initial_prices_pr_only',1,
    'Set initial player prices from Power Ranking only; keep FACEIT Rating for scoring and round valuation.',
    jsonb_build_object('operation_key',v_key,'previous_version','cj7-economy-v1','new_version','cj7-economy-v2',
      'players_updated',v_count,'prices_changed',v_changed,'buy_sell_ledger_entries_preserved',v_ledger_count,
      'initial_price_uses_historical_rating',false,'initial_price_uses_match_count',false));
end
$migration$;
