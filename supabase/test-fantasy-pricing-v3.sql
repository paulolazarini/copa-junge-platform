do $$
begin
  if (select initial_balance from public.fantasy_seasons where id='CJ7')<>90
    or (select economy_version from public.fantasy_seasons where id='CJ7')<>'cj7-economy-v3' then
    raise exception 'CJ7 season did not advance to economy v3 and 90 pastucas';
  end if;
  if (select count(*) from public.fantasy_players where initial_price=round(greatest(6::numeric,least(50::numeric,
    12+52.7*power((0.111962+0.893872*pr)-0.8,2))),1))<>30 then
    raise exception 'v3 Power Ranking prices do not match coefficient 52.7';
  end if;
  if (select sum(price) from (
    (select initial_price as price from public.fantasy_players where pot=5 order by initial_price,player_key limit 4)
    union all select initial_price from public.fantasy_players where player_key='rhandreco'
  ) lineup)<>90 then raise exception 'Rhandreco plus the four cheapest Pot 5 players must cost exactly 90'; end if;
  if exists(select 1 from public.fantasy_teams where initial_balance<>90 or balance<>90)
    or exists(select 1 from public.fantasy_rosters) then
    raise exception 'Existing teams were not reset to 90 with empty rosters';
  end if;
  if (select count(*) from fantasy_private.ledger where kind='sell')<4 then
    raise exception 'Roster liquidation was not preserved in the ledger';
  end if;
  if (select count(*) from public.fantasy_settlements where operation_key='fantasy-cj7-prices-52-7-balance-90-v3'
      and action='initial_prices_pr_only_reset' and request->>'economy_version'='cj7-economy-v3')<>1
    or (select count(*) from public.fantasy_audit_log where action='initial_prices_pr_only_reset')<>1 then
    raise exception 'Economy v3 settlement/audit is missing or duplicated';
  end if;
end$$;
