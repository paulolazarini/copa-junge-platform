begin;
set local lock_timeout = '5s';

-- Pure public projection: no state(), market lock, writes, user names or individual picks.
-- Privileged access is limited to aggregate counts from completed lock cycles and
-- homologated athlete results. The public entrypoint stays SECURITY INVOKER.
create or replace function fantasy_private.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
with current_round as materialized (
  select r.* from public.fantasy_rounds r where r.season='CJ7'
  order by (r.status='FINALIZADA'),case when r.status<>'FINALIZADA' then r.number else -r.number end limit 1
), locked_rounds as materialized (
  select r.* from public.fantasy_rounds r cross join current_round c
  where r.season='CJ7' and r.number<=c.number and r.status in('FECHADA','EM_APURACAO','FINALIZADA')
    and r.lock_version>0 and r.locked_at is not null and r.locked_at<=statement_timestamp()
    and r.deadline<=r.locked_at and r.deadline<=statement_timestamp()
), last_lock as materialized (
  select * from locked_rounds order by locked_at desc,number desc limit 1
), valid_snapshots as materialized (
  select s.id from public.fantasy_snapshots s join last_lock r on r.id=s.round_id and r.lock_version=s.lock_version
  join public.fantasy_snapshot_players sp on sp.snapshot_id=s.id
  group by s.id having count(*)=5 and count(*) filter(where sp.is_captain)=1
), counts as materialized (
  select sp.player_key,count(*) picked,count(*) filter(where sp.is_captain) captains
  from public.fantasy_snapshot_players sp join valid_snapshots s on s.id=sp.snapshot_id group by sp.player_key
), totals as (select count(*) total from valid_snapshots)
select jsonb_build_object(
  'schema_version',1,'season','CJ7','server_now',statement_timestamp(),
  'current_round',(select to_jsonb(r)-'season' from current_round r),
  'rounds',(select coalesce(jsonb_agg(to_jsonb(r)-'season' order by r.number),'[]'::jsonb) from public.fantasy_rounds r where r.season='CJ7'),
  'players',(select coalesce(jsonb_agg(jsonb_build_object('player_key',p.player_key,'nickname',p.nickname,
    'real_team',p.real_team,'pot',p.pot,'initial_price',p.initial_price,
    'current_price',fantasy_private.price(p.player_key,case when c.status='FINALIZADA' then c.number+1 else c.number end)) order by p.nickname),'[]'::jsonb)
    from public.fantasy_players p cross join current_round c),
  'history',(select coalesce(jsonb_agg(jsonb_build_object('round_number',r.number,'player_key',p.player_key,
    'version',r.version,'status',r.status,'price_before',fantasy_private.price(p.player_key,r.number),
    'price_after',pp.price,'variation',pp.variation,'rating',pp.rating) order by r.number,p.player_key),'[]'::jsonb)
    from public.fantasy_players p cross join public.fantasy_rounds r cross join current_round c
    left join public.fantasy_player_prices pp on pp.player_key=p.player_key and pp.round_id=r.id
      and r.status='FINALIZADA' and pp.version=r.version
    where r.season='CJ7' and r.number<=c.number),
  'popularity',jsonb_build_object('round_number',(select number from last_lock),
    'lock_version',(select lock_version from last_lock),'locked_at',(select locked_at from last_lock),
    'valid_lineups',(select total from totals),
    -- Eligibility belongs to the displayed round: an elimination takes effect
    -- from the following round, regardless of today's players.eligible flag.
    'eligible_player_keys',(select coalesce(jsonb_agg(p.player_key order by p.player_key),'[]'::jsonb)
      from public.fantasy_players p cross join last_lock l
      where not exists(select 1 from fantasy_private.eliminations e
        join public.fantasy_rounds er on er.id=e.round_id
        where er.season='CJ7' and er.number<l.number and e.real_team=p.real_team)),
    'rows',(select coalesce(jsonb_agg(jsonb_build_object('player_key',p.player_key,'nickname',p.nickname,
      'picked',n.picked,'captains',n.captains,'selected_percent',round(100.0*n.picked/nullif(t.total,0),2),
      'captain_percent',round(100.0*n.captains/nullif(t.total,0),2)) order by n.picked desc,p.nickname),'[]'::jsonb)
      from counts n join public.fantasy_players p using(player_key) cross join totals t))
)
$$;
revoke all on function fantasy_private.public_stats() from public,anon,authenticated;
grant execute on function fantasy_private.public_stats() to anon,authenticated;
commit;
notify pgrst,'reload schema';
