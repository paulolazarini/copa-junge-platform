-- Approved 2026-10-20: official FACEIT All maps aggregate only. No data writes.
begin;
set local lock_timeout='5s';
CREATE OR REPLACE FUNCTION fantasy_private.validate_series_payload(p_round integer, p_payload jsonb, p_complete boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare m jsonb; row jsonb; game public.fantasy_matches; limits jsonb;
begin
  if p_payload->>'rating_rule' is distinct from 'faceit-series-v1' then raise exception 'Official FACEIT series rating required; unresolved aggregate stays pending'; end if;
  select parameters into limits from public.fantasy_seasons where id='CJ7';
  if jsonb_typeof(limits->'rating_min')<>'number' or jsonb_typeof(limits->'rating_max')<>'number' then raise exception 'Configure the versioned rating detection range first'; end if;
  if jsonb_typeof(p_payload->'matches') is distinct from 'array' then raise exception 'matches array required'; end if;
  if p_complete is null or jsonb_array_length(p_payload->'matches')<1 or jsonb_array_length(p_payload->'matches')>(select count(*) from public.fantasy_matches where round_id=p_round) then raise exception 'Invalid reviewed match count'; end if;
  if p_complete and jsonb_array_length(p_payload->'matches')<>(select count(*) from public.fantasy_matches where round_id=p_round) then raise exception 'Every match must be resolved'; end if;
  if (select count(distinct value->>'match_key') from jsonb_array_elements(p_payload->'matches'))<>jsonb_array_length(p_payload->'matches') then raise exception 'Duplicate match'; end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'matches') entry group by entry->>'faceit_id' having count(*)>1) then raise exception 'Duplicate FACEIT match ID'; end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'matches') match_entry cross join lateral jsonb_array_elements(match_entry->'records') r group by r->>'player_key' having count(*)>1) then raise exception 'Duplicate player series'; end if;
  for m in select value from jsonb_array_elements(p_payload->'matches') loop
    select * into game from public.fantasy_matches where match_key=m->>'match_key' and round_id=p_round;
    if game.match_key is null or game.team_a is null or game.team_b is null then raise exception 'Incompatible or unresolved matchup'; end if;
    if coalesce(length(m->>'faceit_id'),0) not between 1 and 200 then raise exception 'FACEIT match ID required'; end if;
    if jsonb_typeof(m->'records') is distinct from 'array' then raise exception 'records array required'; end if;
    if m->>'status'='cancelled' then
      if coalesce(m->'absent_players','[]'::jsonb)<>'[]'::jsonb then raise exception 'Cancelled matches cannot contain absence observations'; end if;
      if jsonb_array_length(m->'records')<>0 or coalesce(length(trim(m->>'reason')),0)<5 then raise exception 'Cancellation needs a reason and no ratings'; end if;
      continue;
    end if;
    if m->>'status' is distinct from 'played' then raise exception 'Match must be played or cancelled'; end if;
    if jsonb_array_length(m->'records')=0 and coalesce(length(trim(m->>'reason')),0)<5 then raise exception 'Missing participants need a reason'; end if;
    if m->>'source_url' is distinct from 'https://www.faceit.com/pt/cs2/room/'||(m->>'faceit_id')||'/scoreboard'
      then raise exception 'Official series scoreboard source required'; end if;
    if jsonb_typeof(coalesce(m->'absent_players','[]'::jsonb)) is distinct from 'array' then raise exception 'Explicit absences array required'; end if;
    if exists(select 1 from jsonb_array_elements(coalesce(m->'absent_players','[]')) a
      where coalesce(length(trim(a->>'reason')),0)<5 or not exists(select 1 from public.fantasy_players p where p.player_key=a->>'player_key' and p.real_team in(game.team_a,game.team_b)))
      then raise exception 'Absence requires a compatible player and administrative reason'; end if;
    if exists(select 1 from jsonb_array_elements(coalesce(m->'absent_players','[]')) a group by a->>'player_key' having count(*)>1)
      or exists(select 1 from jsonb_array_elements(coalesce(m->'absent_players','[]')) a join jsonb_array_elements(m->'records') r on r->>'player_key'=a->>'player_key')
      then raise exception 'Duplicate participant or rated absent player'; end if;
    if exists(select 1 from public.fantasy_players p where p.real_team in(game.team_a,game.team_b)
      and not exists(select 1 from jsonb_array_elements(m->'records') r where r->>'player_key'=p.player_key)
      and not exists(select 1 from jsonb_array_elements(coalesce(m->'absent_players','[]')) a where a->>'player_key'=p.player_key))
      then raise exception 'Official aggregate missing: leave result pending or document confirmed absence'; end if;
    for row in select value from jsonb_array_elements(m->'records') loop
      if not exists(select 1 from public.fantasy_players where player_key=row->>'player_key' and real_team in(game.team_a,game.team_b)) then raise exception 'Player incompatible with matchup'; end if;
      if jsonb_typeof(row->'rating') is distinct from 'number' or (row->>'rating')::numeric not between (limits->>'rating_min')::numeric and (limits->>'rating_max')::numeric then raise exception 'Rating outside configured detection range'; end if;
      if row->>'granularity' is distinct from 'serie' or row->>'map' is not null then raise exception 'Only official FACEIT all-maps series ratings score; maps are audit only'; end if;
    end loop;
    if exists(select 1 from jsonb_array_elements(m->'records') r group by r->>'player_key' having count(distinct r->>'granularity')>1) then raise exception 'Mixed map and series granularities'; end if;
    if exists(select 1 from jsonb_array_elements(m->'records') r group by r->>'player_key',coalesce(r->>'map','serie') having count(*)>1) then raise exception 'Duplicate player rating unit'; end if;

  end loop;
end$function$;

revoke all on function fantasy_private.validate_series_payload(integer,jsonb,boolean) from public,anon,authenticated;
create or replace function fantasy_private.validate_import(p_round integer,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin perform fantasy_private.validate_series_payload(p_round,p_payload,true); end$$;

create or replace function fantasy_private.means(p_payload jsonb) returns table(player_key text,rating numeric)
language plpgsql immutable set search_path='' as $$
begin
  if p_payload->>'rating_rule' is distinct from 'faceit-series-v1' or exists(
    select 1 from jsonb_array_elements(p_payload->'matches') m cross join lateral jsonb_array_elements(m->'records') r
    where r->>'granularity' is distinct from 'serie' or r->>'map' is not null or jsonb_typeof(r->'rating') is distinct from 'number')
    then raise exception 'Official FACEIT series aggregate required; no map fallback'; end if;
  if exists(select 1 from jsonb_array_elements(p_payload->'matches') m cross join lateral jsonb_array_elements(m->'records') r
    group by r->>'player_key' having count(*)>1) then raise exception 'Duplicate player series'; end if;
  return query select r->>'player_key',(r->>'rating')::numeric from jsonb_array_elements(p_payload->'matches') m
    cross join lateral jsonb_array_elements(m->'records') r where m->>'status'='played';
end$$;

CREATE OR REPLACE FUNCTION fantasy_private.active_partial_snapshot()
 RETURNS SETOF fantasy_private.partial_snapshots
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with current_round as (select * from public.fantasy_rounds where season='CJ7'
    order by (status='FINALIZADA'),case when status<>'FINALIZADA' then number else -number end limit 1)
  select ps.* from fantasy_private.partial_snapshots ps join current_round r on r.id=ps.round_id and r.season=ps.season
  where ps.payload->>'rating_rule'='faceit-series-v1' and r.status in('FECHADA','EM_APURACAO') and r.lock_version>0 and r.locked_at<=statement_timestamp()
    and r.deadline<=r.locked_at order by ps.revision desc limit 1
$function$;

create or replace function fantasy_private.partial_ratings() returns table(player_key text,rating numeric)
language sql stable set search_path='' as $$
  with source as materialized(select * from fantasy_private.active_partial_snapshot())
  select x.player_key,x.rating from source s cross join lateral fantasy_private.means(s.payload) x
  union all select a->>'player_key',null::numeric from source s cross join lateral jsonb_array_elements(s.payload->'matches') m
  cross join lateral jsonb_array_elements(coalesce(m->'absent_players','[]')) a
$$;

CREATE OR REPLACE FUNCTION fantasy_private.athlete_projection()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with current_round as materialized (select * from public.fantasy_rounds where season='CJ7'
  order by (status='FINALIZADA'),case when status<>'FINALIZADA' then number else -number end limit 1),
observations as materialized (select * from fantasy_private.partial_ratings()),
prices as materialized (
  select p.player_key,p.nickname,p.rating historical_rating,fantasy_private.price(p.player_key,r.number) base_price,o.rating,
    case when fantasy_private.partial_metadata() is null then 'unavailable' when o.player_key is null then 'awaiting-game'
      when o.rating is null and exists(select 1 from fantasy_private.active_partial_snapshot() s cross join lateral jsonb_array_elements(s.payload->'matches') m cross join lateral jsonb_array_elements(coalesce(m->'absent_players','[]')) a where a->>'player_key'=p.player_key) then 'confirmed-absent' when o.rating is null then 'awaiting-rating' else 'partial' end status
  from public.fantasy_players p cross join current_round r left join observations o using(player_key)
)
select jsonb_build_object('schema_version',1,'season','CJ7','round_number',(select number from current_round),
  'partial',fantasy_private.partial_metadata(),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('player_key',p.player_key,'nickname',p.nickname,'base_price',p.base_price,
    'historical_rating',p.historical_rating,'round_rating',p.rating,'maintenance_rating',fantasy_private.maintenance(p.base_price),'status',p.status,
    'projected_price',case when p.status='confirmed-absent' then p.base_price when p.rating is not null then fantasy_private.next_price(p.base_price,p.rating) end,
    'estimated_variation',case when p.status='confirmed-absent' then 0 when p.rating is not null then fantasy_private.next_price(p.base_price,p.rating)-p.base_price end) order by p.nickname) from prices p),'[]'::jsonb))
$function$;

CREATE OR REPLACE FUNCTION fantasy_private.partial_metadata()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('revision',s.revision,'collected_at',s.collected_at,'source_hash',s.content_hash,
    'matches',jsonb_array_length(s.payload->'matches'),'total_matches',(select count(*) from public.fantasy_matches m where m.round_id=s.round_id),
    'maps',(select count(*) from jsonb_array_elements(s.payload->'matches') g cross join lateral jsonb_array_elements(coalesce(g->'map_details','[]'::jsonb)) m),
    'incomplete',true,'mode','manual-reviewed') from fantasy_private.active_partial_snapshot() s
$function$;

create or replace function fantasy_private.stage_partial_snapshot(p_round integer,p_revision integer,p_payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare collected timestamptz; checksum text; stored text;
begin
  if p_revision<1 then raise exception 'Positive revision required'; end if;
  perform fantasy_private.validate_series_payload(p_round,p_payload,false);
  collected:=(p_payload->>'collectedAt')::timestamptz;
  if collected is null or collected>statement_timestamp() then raise exception 'Invalid collection timestamp'; end if;
  checksum:=md5(p_payload::text);
  select content_hash into stored from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  if found then
    if stored<>checksum then raise exception 'Revision conflict: use a new revision'; end if;
    return jsonb_build_object('round',p_round,'revision',p_revision,'content_hash',stored);
  end if;
  if exists(select 1 from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and collected_at>collected) then raise exception 'Stale partial snapshot'; end if;
  insert into fantasy_private.partial_snapshots(season,round_id,revision,collected_at,content_hash,payload) values('CJ7',p_round,p_revision,collected,checksum,p_payload) on conflict do nothing;
  select content_hash into stored from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  if stored<>checksum then raise exception 'Revision conflict: use a new revision'; end if;
  return jsonb_build_object('round',p_round,'revision',p_revision,'content_hash',checksum);
end$$;

CREATE OR REPLACE FUNCTION fantasy_private.confirm_lineup_start(p_round integer, p_revision integer, p_match_key text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r public.fantasy_rounds; s fantasy_private.partial_snapshots; g jsonb; finished timestamptz;
begin
  select * into r from public.fantasy_rounds where id=p_round and season='CJ7' for update;
  if r.id is null or r.status not in('FECHADA','EM_APURACAO','FINALIZADA') or r.lock_version<=0
    or r.locked_at is null or r.locked_at>statement_timestamp() or r.deadline>r.locked_at
    then raise exception 'An effective closed market is required'; end if;
  select * into s from fantasy_private.partial_snapshots where season='CJ7' and round_id=p_round and revision=p_revision;
  if s.payload->>'rating_rule'='faceit-series-v1' then
    perform fantasy_private.validate_series_payload(p_round,s.payload,false);
    select value into g from jsonb_array_elements(s.payload->'matches') where value->>'match_key'=p_match_key or replace(value->>'match_key','-M','-')=p_match_key;
    if s.content_hash<>md5(s.payload::text) or s.collected_at>statement_timestamp() or g is null or g->>'status' is distinct from 'played'
      or coalesce(g->>'evidence_sha256','')!~'^[0-9a-f]{64}$'
      or jsonb_typeof(g->'map_details') is distinct from 'array' or jsonb_array_length(g->'map_details')<>2
      or g->>'finished_at' is null then raise exception 'A complete reviewed match with provider provenance is required'; end if;
    finished:=(g->>'finished_at')::timestamptz;
    if finished<r.locked_at or finished>s.collected_at then raise exception 'Observed play must follow this lock and precede collection'; end if;
    insert into fantasy_private.lineup_start_confirmations(round_id,lock_version,locked_at,revision,source_hash,match_key,source_url,observed_finished_at)
      values(r.id,r.lock_version,r.locked_at,s.revision,s.content_hash,p_match_key,g->>'source_url',finished) on conflict(round_id) do nothing;
    if not exists(select 1 from fantasy_private.lineup_start_confirmations c where c.round_id=r.id and c.lock_version=r.lock_version and c.locked_at=r.locked_at and c.revision=s.revision and c.source_hash=s.content_hash and c.match_key=p_match_key)
      then raise exception 'Conflicting start confirmation'; end if;
    return;
  end if;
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
end$function$
;
commit;
