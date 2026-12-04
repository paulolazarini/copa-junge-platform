do $$
declare
  v_changed_from_v1 integer;
  v_count integer;
begin
  if (select economy_version from public.fantasy_seasons where id='CJ7')<>'cj7-economy-v2' then
    raise exception 'economy version was not advanced';
  end if;
  select count(*) into v_count from public.fantasy_players;
  if v_count<>30 then raise exception 'expected 30 official players, got %',v_count; end if;
  if exists(
    select 1 from public.fantasy_players p
    where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
      12+55*power((0.111962+0.893872*p.pr)-0.8,2))),1)
  ) then raise exception 'an initial price does not match the PR-only formula'; end if;
  select count(*) into v_changed_from_v1 from public.fantasy_players p
  where p.initial_price<>round(greatest(6::numeric,least(50::numeric,
    12+55*power(((p.matches*p.rating+30*(0.111962+0.893872*p.pr))/(p.matches+30))-0.8,2))),1);
  if v_changed_from_v1<>24 then raise exception 'expected 24 prices to differ from v1, got %',v_changed_from_v1; end if;
  if (select initial_price from public.fantasy_players where player_key='rhandreco')<>41.9
    or (select initial_price from public.fantasy_players where player_key='leon1d4s')<>30.0 then
    raise exception 'known PR-only price examples changed';
  end if;
  if exists(select 1 from public.fantasy_seasons where id='CJ7' and recalculating) then
    raise exception 'season remained in recalculation state';
  end if;
  if (select count(*) from public.fantasy_settlements where operation_key='fantasy-cj7-pr-only-initial-prices-v2'
      and action='initial_prices_pr_only' and request->>'economy_version'='cj7-economy-v2')<>1 then
    raise exception 'idempotency settlement record missing or duplicated';
  end if;
  if (select count(*) from public.fantasy_audit_log where action='initial_prices_pr_only')<>1 then
    raise exception 'audit record missing or duplicated';
  end if;
  if (select count(*) from fantasy_private.ledger where kind in ('buy','sell'))<>18
    or (select coalesce(sum(delta),0) from fantasy_private.ledger where kind in ('buy','sell'))<>0 then
    raise exception 'existing buy/sell ledger entries changed';
  end if;
  if exists(select 1 from public.fantasy_rosters) or exists(select 1 from public.fantasy_snapshots)
    or exists(select 1 from public.fantasy_player_prices) or exists(select 1 from public.fantasy_player_results)
    or exists(select 1 from public.fantasy_user_round_scores) then
    raise exception 'initial price migration ran with round state present';
  end if;
end $$;
