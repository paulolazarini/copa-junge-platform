begin;
set local lock_timeout='5s';

create or replace function fantasy_private.lock_round(p_round integer) returns void language plpgsql security definer set search_path='' as $$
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
  set constraints public.valid_snapshot immediate;
  set constraints public.valid_snapshot deferred;
end$$;
commit;
notify pgrst,'reload schema';
