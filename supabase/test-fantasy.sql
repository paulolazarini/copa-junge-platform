begin;
do $$begin
  if (select count(*) from public.fantasy_players) <> 30 then raise exception 'seed needs 30 players'; end if;
  if (select count(distinct real_team) from public.fantasy_players) <> 6 then raise exception 'seed needs six real teams'; end if;
  if (select count(*) from public.fantasy_rounds) <> 7 then raise exception 'seed needs seven rounds'; end if;
end$$;
rollback;
