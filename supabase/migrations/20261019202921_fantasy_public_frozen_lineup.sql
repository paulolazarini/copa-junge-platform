begin;
set local lock_timeout='5s';

-- Confirmation is a reviewed observation of play, never the scheduled first_game_at.
create table if not exists fantasy_private.lineup_start_confirmations (
  round_id integer primary key references public.fantasy_rounds,
  lock_version integer not null check(lock_version>0), locked_at timestamptz not null,
  revision integer not null, source_hash text not null, match_key text not null,
  source_url text not null, observed_finished_at timestamptz not null,
  confirmed_at timestamptz not null default statement_timestamp()
);
alter table fantasy_private.lineup_start_confirmations enable row level security;
revoke all on fantasy_private.lineup_start_confirmations from public,anon,authenticated;

-- Trusted operator only, after rechecking the provider response against the reviewed hash.
create or replace function fantasy_private.confirm_lineup_start(p_round integer,p_revision integer,p_match_key text)
returns void language plpgsql security invoker set search_path='' as $$
declare r public.fantasy_rounds; s fantasy_private.partial_snapshots; g jsonb; finished timestamptz;
begin
  select * into r from public.fantasy_rounds where id=p_round and season='CJ7' for update;
  if r.id is null or r.status not in('FECHADA','EM_APURACAO','FINALIZADA') or r.lock_version<=0
    or r.locked_at is null or r.locked_at>statement_timestamp() or r.deadline>r.locked_at
    then raise exception 'An effective closed market is required'; end if;
  select * into s from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  select value into g from jsonb_array_elements(s.payload->'matches') where value->>'matchKey'=p_match_key;
  if s.round_id is null or s.content_hash<>md5(s.payload::text) or s.payload->>'mode' is distinct from 'manual-reviewed'
    or s.collected_at>statement_timestamp() or g is null
    or not exists(select 1 from public.fantasy_matches m where m.round_id=p_round and replace(m.match_key,'-M','-')=p_match_key)
    or g->>'source' is distinct from 'https://www.statscj.com/api/faceit/match/'||(g->>'matchId')||'/stats'
    or coalesce(g->>'responseSha256','')!~'^[0-9a-f]{64}$'
    or jsonb_typeof(g->'maps') is distinct from 'array' or jsonb_array_length(g->'maps')<>2 or coalesce(g->>'finishedAt','')!~'^[0-9]{10}$'
    then raise exception 'A complete reviewed match with provider provenance is required'; end if;
  finished:=to_timestamp((g->>'finishedAt')::double precision);
  if finished<r.locked_at or finished>s.collected_at then raise exception 'Observed play must follow this lock and precede collection'; end if;
  insert into fantasy_private.lineup_start_confirmations(round_id,lock_version,locked_at,revision,source_hash,match_key,source_url,observed_finished_at)
    values(r.id,r.lock_version,r.locked_at,s.revision,s.content_hash,p_match_key,g->>'source',finished)
    on conflict(round_id) do nothing;
  if not exists(select 1 from fantasy_private.lineup_start_confirmations c where c.round_id=r.id
    and c.lock_version=r.lock_version and c.locked_at=r.locked_at and c.revision=s.revision and c.source_hash=s.content_hash and c.match_key=p_match_key)
    then raise exception 'Conflicting start confirmation'; end if;
end$$;
revoke all on function fantasy_private.confirm_lineup_start(integer,integer,text) from public,anon,authenticated;

-- Reopening invalidates confirmation even if someone later restores the previous lock fields.
create or replace function fantasy_private.invalidate_lineup_start() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='ABERTA' or new.lock_version is distinct from old.lock_version or new.locked_at is distinct from old.locked_at
    or new.deadline is distinct from old.deadline or new.first_game_at is distinct from old.first_game_at then
    delete from fantasy_private.lineup_start_confirmations where round_id=new.id;
  end if;
  return new;
end$$;
revoke all on function fantasy_private.invalidate_lineup_start() from public,anon,authenticated;
drop trigger if exists fantasy_invalidate_lineup_start on public.fantasy_rounds;
create trigger fantasy_invalidate_lineup_start after update on public.fantasy_rounds for each row execute function fantasy_private.invalidate_lineup_start();

create or replace function fantasy_private.lineup_round_released(p_round integer) returns boolean
language sql stable security invoker set search_path='' as $$
select exists(
  select 1 from public.fantasy_rounds r join fantasy_private.lineup_start_confirmations c on c.round_id=r.id
    and c.lock_version=r.lock_version and c.locked_at=r.locked_at
  join fantasy_private.partial_snapshots ps on ps.round_id=c.round_id and ps.season=r.season and ps.revision=c.revision and ps.content_hash=c.source_hash
  where r.id=p_round and r.status in('FECHADA','EM_APURACAO','FINALIZADA') and r.lock_version>0
    and r.locked_at<=statement_timestamp() and r.deadline<=r.locked_at
    and c.observed_finished_at between r.locked_at and c.confirmed_at and c.confirmed_at<=statement_timestamp()
    and ps.content_hash=md5(ps.payload::text)

)
$$;
revoke all on function fantasy_private.lineup_round_released(integer) from public,anon,authenticated;

create or replace function fantasy_private.public_frozen_lineup(p_round integer,p_username text) returns jsonb
language sql stable security definer set search_path='' as $$
with current_round as materialized (
  select r.* from public.fantasy_rounds r where r.season='CJ7'
  order by (r.status='FINALIZADA'),case when r.status<>'FINALIZADA' then r.number else -r.number end limit 1
), gate as materialized (
  select r.* from current_round r where r.number=p_round and fantasy_private.lineup_round_released(r.id)
), frozen as materialized (
  select sn.id from gate r join public.fantasy_snapshots sn on sn.round_id=r.id and sn.lock_version=r.lock_version
  join public.fantasy_teams t on t.id=sn.team_id and t.username=p_username
  join public.fantasy_snapshot_players sp on sp.snapshot_id=sn.id
  where sn.created_at<=statement_timestamp()
  group by sn.id having count(*)=5 and count(distinct sp.player_key)=5 and count(*) filter(where sp.is_captain)=1
), picks as (
  select jsonb_build_object('nickname',p.nickname,'real_team',p.real_team,'is_captain',sp.is_captain) value,p.nickname
  from frozen f join public.fantasy_snapshot_players sp on sp.snapshot_id=f.id join public.fantasy_players p using(player_key)
)
select jsonb_build_object('schema_version',1,'season','CJ7','round_number',(select number from current_round),
  'server_now',statement_timestamp(),'expires_at',statement_timestamp()+interval '30 seconds','username',p_username,
  'status',case when (select count(*) from picks)=5 then 'available' else 'unavailable' end,
  'players',case when (select count(*) from picks)=5 then (select jsonb_agg(value order by nickname collate "C") from picks) else null end)
$$;
create or replace function public.fantasy_public_lineup(p_round integer,p_username text) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
  perform set_config('response.headers','[{"Cache-Control":"no-store, max-age=0"},{"Pragma":"no-cache"}]',true);
  return fantasy_private.public_frozen_lineup(p_round,p_username);
end$$;
revoke all on function fantasy_private.public_frozen_lineup(integer,text),public.fantasy_public_lineup(integer,text) from public,anon,authenticated;
grant execute on function fantasy_private.public_frozen_lineup(integer,text),public.fantasy_public_lineup(integer,text) to anon,authenticated;
-- Close the legacy state payload path too; owners retain their private snapshot.
do $$begin
  if not exists(select 1 from pg_proc where oid='fantasy_private.state()'::regprocedure
    and md5(prosrc) in('675da89ecf341645d90ef16a5722d600','acd78415577a6418760fc2a663202b7a')) then
    raise exception 'Legacy state changed: review the privacy patch before applying';
  end if;
end$$;
create or replace function fantasy_private.state() returns jsonb language plpgsql security definer set search_path='' as $$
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
      and (t.user_id=auth.uid() or fantasy_private.lineup_round_released(r.id))
      and (select count(*)=5 and count(*) filter(where sp.is_captain)=1 from public.fantasy_snapshot_players sp where sp.snapshot_id=s.id)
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


commit;
notify pgrst,'reload schema';
