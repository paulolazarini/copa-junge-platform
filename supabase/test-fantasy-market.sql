begin;
do $$begin
  if (select prosecdef from pg_proc where oid='fantasy_private.valid_snapshot()'::regprocedure)
    or has_function_privilege('anon','fantasy_private.valid_snapshot()','EXECUTE')
    or has_function_privilege('authenticated','fantasy_private.valid_snapshot()','EXECUTE') then
    raise exception 'snapshot validator must remain a private security invoker';
  end if;
end$$;
create temp table fixture_users(label text,id uuid);
insert into auth.users default values;
insert into fixture_users select 'a',id from auth.users limit 1;
insert into auth.users default values;
insert into fixture_users select 'b',id from auth.users where id not in(select id from fixture_users);
insert into auth.users default values;
insert into fixture_users select 'c',id from auth.users where id not in(select id from fixture_users);
grant select on fixture_users to authenticated;
-- Controlled fixture setup only; production round opening uses the admin API.
update public.fantasy_rounds set status='ABERTA' where id=1;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='a'),true);
set local role authenticated;
select public.fantasy_create_team('TestA');
do $$declare s jsonb; begin
  s:=public.fantasy_create_team('IgnoredRetry');
  if s->'team'->>'username'<>'TestA' or (s->'team'->>'balance')::numeric<>90
    or (select initial_balance from public.fantasy_teams where username='TestA')<>90 then raise exception 'creation retry did not preserve the 90-pastuca initial balance'; end if;
  begin update public.fantasy_teams set balance=1000; raise exception 'direct balance write accepted'; exception when insufficient_privilege then null; end;
end$$;
reset role;
update public.fantasy_teams set initial_balance=90,balance=90 where username='TestA';
set local role authenticated;
do $$begin
  perform public.fantasy_trade('rhandreco','buy');
  perform public.fantasy_trade('leon1d4s','buy');
  begin perform public.fantasy_trade('nollan9','buy'); raise exception 'overspend accepted'; exception when raise_exception then
    if sqlerrm<>'Insufficient pastucas' then raise; end if; end;
  begin perform public.fantasy_trade('rhandreco','buy'); raise exception 'duplicate accepted'; exception when raise_exception then
    if sqlerrm<>'Player already owned' then raise; end if; end;
  perform public.fantasy_trade('leon1d4s','sell');
  perform public.fantasy_trade('snalpinha','buy'); perform public.fantasy_trade('leo1800','buy');
  perform public.fantasy_trade('medzr','buy'); perform public.fantasy_trade('kgadoo','buy');
  perform public.fantasy_captain('rhandreco');
  if jsonb_array_length(public.fantasy_state()->'snapshots')<>0 then raise exception 'draft leaked'; end if;
end$$;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='b'),true);
do $$begin
  if exists(select 1 from public.fantasy_teams) then raise exception 'private team leaked'; end if;
  if exists(select 1 from public.fantasy_rosters) then raise exception 'private roster leaked'; end if;
  begin perform public.fantasy_create_team('testa'); raise exception 'duplicate username accepted'; exception when raise_exception then
    if sqlerrm<>'Username already in use' then raise; end if; end;
  perform public.fantasy_create_team('TestB');
end$$;
reset role;
update public.fantasy_rounds set first_game_at=statement_timestamp()+interval '29 minutes',deadline=statement_timestamp()-interval '1 minute' where id=1;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='c'),true);
set local role authenticated;
do $$declare s jsonb; begin
  s:=public.fantasy_create_team('LateEntry');
  if s->'team'->>'start_round' is distinct from '2' then raise exception 'late entrant joined a round after its deadline'; end if;
  if (s->'team'->>'balance')::numeric is distinct from 90::numeric then raise exception 'late entrant did not receive exactly 90 pastucas'; end if;
  if s->'snapshot' is distinct from 'null'::jsonb then raise exception 'late entrant received a snapshot for the closed round'; end if;
  if coalesce((select value->>'points' from jsonb_array_elements(s->'ranking') where value->>'username'='LateEntry'),'missing')<>'0' then raise exception 'late entrant scored a closed round'; end if;
  if s::text like '%'||auth.uid()::text||'%' or s::text ~ '"(user_id|email)"[[:space:]]*:' then raise exception 'public response exposed account identity'; end if;
end$$;
reset role;
set local role anon;
do $$declare s jsonb; begin
  s:=public.fantasy_state();
  if s->'current_round'->>'status'<>'FECHADA' or jsonb_array_length(s->'snapshots')<>1 then raise exception 'server deadline did not lock valid lineups'; end if;
end$$;
set constraints valid_snapshot immediate;
reset role;
set local role authenticated;
do $$begin
  begin perform public.fantasy_trade('snalpinha','buy'); raise exception 'late trade accepted'; exception when raise_exception then
    if sqlerrm<>'Market closed' then raise; end if; end;
  perform public.fantasy_lock(1); perform public.fantasy_lock(1);
  set constraints valid_snapshot immediate;
  if jsonb_array_length(public.fantasy_state()->'snapshots')<>1 then raise exception 'snapshot retry or invalid lineup failed'; end if;
  begin update public.fantasy_snapshot_players set price=6; raise exception 'snapshot client write accepted'; exception when insufficient_privilege then null; end;
end$$;
reset role;
do $$begin
  begin update public.fantasy_snapshots set balance=0; raise exception 'snapshot changed'; exception when raise_exception then
    if sqlerrm<>'Snapshot is immutable' then raise; end if; end;
  if (select count(*) from public.fantasy_snapshots)<>1 then raise exception 'snapshot duplicate'; end if;
end$$;
rollback;
