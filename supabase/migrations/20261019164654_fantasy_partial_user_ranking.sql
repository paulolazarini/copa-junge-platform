begin;
set local lock_timeout='5s';

-- Independent reviewed observations. Never an official import, price or score table.
create table if not exists fantasy_private.partial_snapshots (
  season text not null check(season='CJ7'), round_id integer not null references public.fantasy_rounds,
  revision integer not null check(revision>0), collected_at timestamptz not null,
  content_hash text not null, payload jsonb not null, created_at timestamptz not null default statement_timestamp(),
  primary key(season,round_id,revision)
);
alter table fantasy_private.partial_snapshots enable row level security;
revoke all on fantasy_private.partial_snapshots from public,anon,authenticated;

-- Trusted staging only. The offline importer additionally verifies FACEIT identity
-- bindings against player-identities.json through buildRoundPreview().
create or replace function fantasy_private.stage_partial_snapshot(p_round integer,p_revision integer,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g jsonb; m jsonb; p jsonb; expected integer; collected timestamptz; checksum text; stored text;
begin
  if p_round<>1 or p_revision<1 or p_payload->>'edition' is distinct from 'COPA_JUNGE_7'
    or p_payload->>'round' is distinct from '1' or p_payload->>'mode' is distinct from 'manual-reviewed'
    or p_payload->>'schemaVersion' is distinct from '1' then raise exception 'Unsupported partial edition or round'; end if;
  if not exists(select 1 from public.fantasy_rounds where id=p_round and season='CJ7') then raise exception 'Unknown CJ7 round'; end if;
  collected:=(p_payload->>'collectedAt')::timestamptz;
  if collected is null or collected>statement_timestamp() or p_payload->>'updatedAt' is null or (p_payload->>'updatedAt')::timestamptz<collected
    then raise exception 'Invalid collection timestamp'; end if;
  if jsonb_typeof(p_payload->'matches') is distinct from 'array' or jsonb_array_length(p_payload->'matches')<>2
    or (select count(distinct x->>'matchId') from jsonb_array_elements(p_payload->'matches') x)<>2 then raise exception 'Two distinct reviewed MD2 required'; end if;
  if p_payload->'exceptions' is distinct from jsonb_build_array(jsonb_build_object(
    'playerKey','jungee-','playerId','cafe1285-addc-4833-b0aa-d5a93bb9d8ce','status','confirmed-absent',
    'reason','Ausência confirmada nesta rodada. O complete QGZERA não pontua no Pastola.','scope','COPA_JUNGE_7:R1'))
    then raise exception 'Only the confirmed Junge absence is supported'; end if;
  for g in select value from jsonb_array_elements(p_payload->'matches') loop
    if not coalesce(((g->>'matchKey'='R1-1' and g->>'matchId'='1-53532e21-cdad-42ab-9d65-acabe3c08549')
      or (g->>'matchKey'='R1-2' and g->>'matchId'='1-60e17d36-0e3a-40d2-af02-0cfee29302d5')),false)
      or g->>'source' is distinct from 'https://www.statscj.com/api/faceit/match/'||(g->>'matchId')||'/stats'
      or coalesce(g->>'responseSha256','')!~'^[0-9a-f]{64}$' then raise exception 'Unverified source'; end if;
    if jsonb_typeof(g->'maps') is distinct from 'array' or jsonb_array_length(g->'maps')<>2
      or (select count(distinct x->>'index') from jsonb_array_elements(g->'maps') x)<>2 then raise exception 'Complete maps required'; end if;
    for m in select value from jsonb_array_elements(g->'maps') loop
      if (m->>'index') not in('1','2') or m->>'map' is distinct from (case
        when g->>'matchKey'='R1-1' then case m->>'index' when '1' then 'de_anubis' else 'de_nuke' end
        else case m->>'index' when '1' then 'de_ancient' else 'de_anubis' end end) then raise exception 'Unexpected map'; end if;
      expected:=case when g->>'matchKey'='R1-1' then 9 else 10 end;
      if m->'excludedPlayerIds' is distinct from (case when expected=9 then '["eb5bf629-d7f0-44ff-8570-5b9d3fea3f53"]'::jsonb else '[]'::jsonb end)
        or jsonb_typeof(m->'players') is distinct from 'array' or jsonb_array_length(m->'players')<>expected
        or (select count(distinct x->>'playerKey') from jsonb_array_elements(m->'players') x)<>expected
        or (select count(distinct x->>'playerId') from jsonb_array_elements(m->'players') x)<>expected then raise exception 'Duplicate or incomplete map participants'; end if;
      for p in select value from jsonb_array_elements(m->'players') loop
        if not exists(select 1 from public.fantasy_players fp where fp.player_key=p->>'playerKey' and
          case when expected=9 then fp.real_team in('imb4','iAgoLas','SEMXOCAH','GNUS GLADIATORS') else fp.real_team in('LBasqueira','JubalecsTTV','PINA','NATUS VINTCHERE') end)
          or p->>'playerKey'='jungee-' or coalesce(p->>'playerId','') in('','eb5bf629-d7f0-44ff-8570-5b9d3fea3f53','cafe1285-addc-4833-b0aa-d5a93bb9d8ce')
          or not coalesce((p->'rating'='null'::jsonb or (jsonb_typeof(p->'rating')='number' and (p->>'rating')::numeric between 0 and 3)),false)
          then raise exception 'Invalid athlete observation'; end if;
      end loop;
    end loop;
    if exists(select 1 from jsonb_array_elements(g->'maps') mm cross join lateral jsonb_array_elements(mm->'players') pp group by pp->>'playerKey' having count(*)<>2 or count(distinct pp->>'playerId')<>1)
      then raise exception 'Inconsistent MD2 identity'; end if;
  end loop;
  checksum:=md5(p_payload::text);
  select content_hash into stored from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  if found then
    if stored<>checksum then raise exception 'Revision conflict: use a new revision'; end if;
    return jsonb_build_object('round',p_round,'revision',p_revision,'content_hash',stored);
  end if;
  if exists(select 1 from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and collected_at>collected)
    then raise exception 'Stale partial snapshot'; end if;
  insert into fantasy_private.partial_snapshots(season,round_id,revision,collected_at,content_hash,payload)
    values('CJ7',p_round,p_revision,collected,checksum,p_payload) on conflict do nothing;
  select content_hash into stored from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  if stored<>checksum then raise exception 'Revision conflict: use a new revision'; end if;
  return jsonb_build_object('round',p_round,'revision',p_revision,'content_hash',stored);
end$$;
revoke all on function fantasy_private.stage_partial_snapshot(integer,integer,jsonb) from public,anon,authenticated;

create or replace function fantasy_private.active_partial_snapshot() returns setof fantasy_private.partial_snapshots
language sql stable security invoker set search_path='' as $$
  with current_round as (select * from public.fantasy_rounds where season='CJ7'
    order by (status='FINALIZADA'),case when status<>'FINALIZADA' then number else -number end limit 1)
  select ps.* from fantasy_private.partial_snapshots ps join current_round r on r.id=ps.round_id and r.season=ps.season
  where r.status in('FECHADA','EM_APURACAO') and r.lock_version>0 and r.locked_at<=statement_timestamp()
    and r.deadline<=r.locked_at order by ps.revision desc limit 1
$$;
create or replace function fantasy_private.partial_ratings() returns table(player_key text,rating numeric)
language sql stable security invoker set search_path='' as $$
  with source as materialized (select * from fantasy_private.active_partial_snapshot())
  select pp->>'playerKey',case when count(*) filter(where pp->'rating'='null'::jsonb)>0 then null else avg((pp->>'rating')::numeric) end
  from source s cross join lateral jsonb_array_elements(s.payload->'matches') g
  cross join lateral jsonb_array_elements(g->'maps') m cross join lateral jsonb_array_elements(m->'players') pp group by pp->>'playerKey'
  union all select 'jungee-',0::numeric from source
$$;
create or replace function fantasy_private.partial_metadata() returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('revision',s.revision,'collected_at',s.collected_at,'source_hash',s.content_hash,
    'matches',jsonb_array_length(s.payload->'matches'),'total_matches',(select count(*) from public.fantasy_matches m where m.round_id=s.round_id),
    'maps',(select count(*) from jsonb_array_elements(s.payload->'matches') g cross join lateral jsonb_array_elements(g->'maps') m),
    'incomplete',true,'mode','manual-reviewed') from fantasy_private.active_partial_snapshot() s
$$;
revoke all on function fantasy_private.active_partial_snapshot(),fantasy_private.partial_ratings(),fantasy_private.partial_metadata() from public,anon,authenticated;

create or replace function fantasy_private.partial_ranking() returns jsonb
language sql stable security definer set search_path='' as $$
with current_round as materialized (
  select r.* from public.fantasy_rounds r where r.season='CJ7'
  order by (r.status='FINALIZADA'),case when r.status<>'FINALIZADA' then r.number else -r.number end limit 1
), source as materialized (
  select * from fantasy_private.active_partial_snapshot()
), observations as materialized (
  select * from fantasy_private.partial_ratings()
), frozen as materialized (
  select sn.id,sn.team_id,sn.balance from public.fantasy_snapshots sn join current_round r on r.id=sn.round_id and r.lock_version=sn.lock_version
  join public.fantasy_snapshot_players sp on sp.snapshot_id=sn.id
  where r.status<>'ABERTA' and r.lock_version>0 and r.locked_at<=statement_timestamp() and r.deadline<=r.locked_at
  group by sn.id having count(*)=5 and count(*) filter(where sp.is_captain)=1
), projected as materialized (
  select sn.team_id,sn.balance+sum(sp.price) frozen_patrimony,
    case when exists(select 1 from source) then round(sum(coalesce(o.rating,0)*case when sp.is_captain then 2 else 1 end),4) end round_points,
    case when exists(select 1 from source) then sn.balance+sum(fantasy_private.next_price(sp.price,o.rating)) end estimated_patrimony
  from frozen sn join public.fantasy_snapshot_players sp on sp.snapshot_id=sn.id left join observations o using(player_key)
  group by sn.team_id,sn.balance
), official as materialized (
  select t.id,t.username,coalesce((select sum(sc.points) from public.fantasy_user_round_scores sc join public.fantasy_rounds rr on rr.id=sc.round_id
    where sc.team_id=t.id and rr.season='CJ7' and rr.status='FINALIZADA' and sc.version=rr.version),0) points,
    coalesce(case when r.status<>'FINALIZADA' then p.frozen_patrimony end,(select sc.patrimony from public.fantasy_user_round_scores sc join public.fantasy_rounds rr on rr.id=sc.round_id
      where sc.team_id=t.id and rr.season='CJ7' and rr.status='FINALIZADA' and sc.version=rr.version order by rr.number desc limit 1)) patrimony,
    p.round_points,p.estimated_patrimony
  from public.fantasy_teams t cross join current_round r left join projected p on p.team_id=t.id where t.start_round<=r.number
), ranked as (
  select *,rank() over(order by points desc,patrimony desc nulls last) official_position,
    case when round_points is not null then rank() over(order by (points+round_points) desc nulls last,estimated_patrimony desc nulls last) end partial_position from official
)
select jsonb_build_object('schema_version',1,'season','CJ7','server_now',statement_timestamp(),
  'round_number',(select number from current_round),'round_status',(select status from current_round),
  'partial',fantasy_private.partial_metadata(),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('username',username,'official_position',official_position,'official_points',points,
    'official_patrimony',patrimony,'partial_position',partial_position,'round_points',round_points,
    'partial_points',case when round_points is not null then points+round_points end,'estimated_patrimony',estimated_patrimony,
    'estimated_variation',estimated_patrimony-patrimony) order by partial_position nulls last,official_position,username) from ranked),'[]'::jsonb))
$$;
create or replace function public.fantasy_public_ranking() returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_private.partial_ranking()$$;
revoke all on function fantasy_private.partial_ranking(), public.fantasy_public_ranking() from public,anon,authenticated;
grant execute on function fantasy_private.partial_ranking(), public.fantasy_public_ranking() to anon,authenticated;

create or replace function fantasy_private.athlete_projection() returns jsonb
language sql stable security definer set search_path='' as $$
with current_round as materialized (select * from public.fantasy_rounds where season='CJ7'
  order by (status='FINALIZADA'),case when status<>'FINALIZADA' then number else -number end limit 1),
observations as materialized (select * from fantasy_private.partial_ratings()),
prices as materialized (
  select p.player_key,p.nickname,p.rating historical_rating,fantasy_private.price(p.player_key,r.number) base_price,o.rating,
    case when fantasy_private.partial_metadata() is null then 'unavailable' when o.player_key is null then 'awaiting-game'
      when o.rating is null then 'awaiting-rating' when p.player_key='jungee-' then 'confirmed-absent' else 'partial' end status
  from public.fantasy_players p cross join current_round r left join observations o using(player_key)
)
select jsonb_build_object('schema_version',1,'season','CJ7','round_number',(select number from current_round),
  'partial',fantasy_private.partial_metadata(),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('player_key',p.player_key,'nickname',p.nickname,'base_price',p.base_price,
    'historical_rating',p.historical_rating,'round_rating',p.rating,'maintenance_rating',fantasy_private.maintenance(p.base_price),'status',p.status,
    'projected_price',case when p.rating is not null then fantasy_private.next_price(p.base_price,p.rating) end,
    'estimated_variation',case when p.rating is not null then fantasy_private.next_price(p.base_price,p.rating)-p.base_price end) order by p.nickname) from prices p),'[]'::jsonb))
$$;
create or replace function public.fantasy_public_athlete_projection() returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_private.athlete_projection()$$;
revoke all on function fantasy_private.athlete_projection(),public.fantasy_public_athlete_projection() from public,anon,authenticated;
grant execute on function fantasy_private.athlete_projection(),public.fantasy_public_athlete_projection() to anon,authenticated;
commit;
notify pgrst,'reload schema';
