begin;
set local lock_timeout='5s';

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

commit;
notify pgrst,'reload schema';
