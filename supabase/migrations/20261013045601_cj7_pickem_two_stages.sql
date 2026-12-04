create table public.cj7_pickem_settings (
  id boolean primary key default true check (id is true),
  playoff_seeds text[],
  playoff_pick_deadline timestamptz not null default timestamptz '2026-11-29T18:30:00-03:00'
);
insert into public.cj7_pickem_settings default values on conflict (id) do nothing;
alter table public.cj7_pickem_settings enable row level security;
revoke all on public.cj7_pickem_settings from public, anon, authenticated;
grant select (id,playoff_seeds,playoff_pick_deadline) on public.cj7_pickem_settings to anon, authenticated;
drop policy if exists cj7_pickem_settings_read on public.cj7_pickem_settings;
create policy cj7_pickem_settings_read on public.cj7_pickem_settings
  for select to anon, authenticated using (id is true);

drop policy if exists cj7_pickem_read_owner_or_public_after_lock on public.cj7_pickem_entries;
drop policy if exists cj7_pickem_read_owner on public.cj7_pickem_entries;
create policy cj7_pickem_read_owner on public.cj7_pickem_entries
  for select to anon, authenticated using (user_id = (select auth.uid()));
create or replace view public.cj7_pickem_public_entries with (security_barrier=true) as
  select entries.username,
    case when statement_timestamp() >= settings.playoff_pick_deadline then entries.picks
      else jsonb_build_object('group',entries.picks -> 'group','playoffs',jsonb_build_object('semifinal1',null,'semifinal2',null,'champion',null))
    end as picks,
    entries.updated_at
  from public.cj7_pickem_entries entries
  cross join public.cj7_pickem_settings settings
  where settings.id is true
    and statement_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00';
revoke all on public.cj7_pickem_public_entries from public, anon, authenticated;
grant select on public.cj7_pickem_public_entries to anon, authenticated;

create or replace function cj7_private.cj7_pickem_save_stage_core(p_stage text, p_picks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_username text;
  v_expected text[] := array['r1-1','r1-2','r1-3','r2-1','r2-2','r2-3','r3-1','r3-2','r3-3','r4-1','r4-2','r4-3','r5-1','r5-2','r5-3'];
  v_group jsonb;
  v_playoffs jsonb;
  v_seeds text[];
  v_playoff_deadline timestamptz;
  v_semifinal1 text;
  v_semifinal2 text;
  v_champion text;
  v_invalid_group_winner boolean;
  v_entry public.cj7_pickem_entries%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_stage is null or p_stage not in ('group','playoffs') then raise exception 'Invalid Pick’em stage'; end if;
  if p_picks is null or jsonb_typeof(p_picks) is distinct from 'object' then
    raise exception 'Invalid Pick’em payload';
  end if;

  v_username := nullif(split_part(coalesce(v_email,''),'@',1),'');
  if v_username is null then raise exception 'Account username is unavailable'; end if;

  if p_stage = 'group' then
    if clock_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00' then raise exception 'Group picks are locked'; end if;
    if (select count(*) from jsonb_object_keys(p_picks)) <> 1 or not (p_picks ? 'group') then
      raise exception 'Save only the group stage';
    end if;
    v_group := p_picks -> 'group';
    if jsonb_typeof(v_group) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(v_group)) <> cardinality(v_expected)
       or not (v_group ?& v_expected) then
      raise exception 'All group matches are required';
    end if;
    with fixtures(id,home,away) as (values
      ('r1-1','imb4','iagolas'),('r1-2','lbasqueira','jubalecsttv'),('r1-3','umone1','daftzera'),
      ('r2-1','jubalecsttv','daftzera'),('r2-2','iagolas','umone1'),('r2-3','imb4','lbasqueira'),
      ('r3-1','lbasqueira','umone1'),('r3-2','iagolas','daftzera'),('r3-3','imb4','jubalecsttv'),
      ('r4-1','lbasqueira','daftzera'),('r4-2','imb4','umone1'),('r4-3','iagolas','jubalecsttv'),
      ('r5-1','jubalecsttv','umone1'),('r5-2','imb4','daftzera'),('r5-3','iagolas','lbasqueira')
    )
    select exists(select 1 from fixtures where
      v_group ->> fixtures.id is distinct from fixtures.home
      and v_group ->> fixtures.id is distinct from fixtures.away)
    into v_invalid_group_winner;
    if v_invalid_group_winner then raise exception 'A group pick must select a team in that match'; end if;

    insert into public.cj7_pickem_entries(user_id,username,picks,updated_at)
      values(v_user_id,v_username,jsonb_build_object('group',v_group,'playoffs',jsonb_build_object('semifinal1',null,'semifinal2',null,'champion',null)),clock_timestamp())
      on conflict(user_id) do update set
        username=excluded.username,
        picks=jsonb_set(public.cj7_pickem_entries.picks,'{group}',v_group,true),
        updated_at=excluded.updated_at
      returning * into v_entry;
  else
    if (select count(*) from jsonb_object_keys(p_picks)) <> 1 or not (p_picks ? 'playoffs') then
      raise exception 'Save only the playoff stage';
    end if;
    v_playoffs := p_picks -> 'playoffs';
    if jsonb_typeof(v_playoffs) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(v_playoffs)) <> 3
       or not (v_playoffs ?& array['semifinal1','semifinal2','champion']) then
      raise exception 'All playoff picks are required';
    end if;
    select playoff_seeds,playoff_pick_deadline into v_seeds,v_playoff_deadline
      from public.cj7_pickem_settings where id is true for share;
    if not found or v_seeds is null or cardinality(v_seeds) <> 4 then
      raise exception 'Official playoff teams have not been published';
    end if;
    if clock_timestamp() < timestamptz '2026-10-18T18:30:00-03:00' then
      raise exception 'The playoff stage is not open yet';
    end if;
    if clock_timestamp() >= v_playoff_deadline then raise exception 'Playoff picks are locked'; end if;

    v_semifinal1 := v_playoffs ->> 'semifinal1';
    v_semifinal2 := v_playoffs ->> 'semifinal2';
    v_champion := v_playoffs ->> 'champion';
    if v_semifinal1 is null or v_semifinal1 not in (v_seeds[2],v_seeds[3]) then
      raise exception 'Semifinal 1 must select the 2nd or 3rd seed';
    end if;
    if v_semifinal2 is null or v_semifinal2 not in (v_seeds[1],v_seeds[4]) then
      raise exception 'Semifinal 2 must select the 1st or 4th seed';
    end if;
    if v_champion is null or v_champion not in (v_semifinal1,v_semifinal2) then
      raise exception 'Champion must win a selected semifinal';
    end if;

    insert into public.cj7_pickem_entries(user_id,username,picks,updated_at)
      values(v_user_id,v_username,jsonb_build_object('group','{}'::jsonb,'playoffs',v_playoffs),clock_timestamp())
      on conflict(user_id) do update set
        username=excluded.username,
        picks=jsonb_set(public.cj7_pickem_entries.picks,'{playoffs}',v_playoffs,true),
        updated_at=excluded.updated_at
      returning * into v_entry;
  end if;

  return jsonb_build_object('username',v_entry.username,'picks',v_entry.picks,'updated_at',v_entry.updated_at);
end;
$$;
revoke all on function cj7_private.cj7_pickem_save_stage_core(text,jsonb) from public, anon;
grant execute on function cj7_private.cj7_pickem_save_stage_core(text,jsonb) to authenticated;

create or replace function cj7_private.cj7_pickem_publish_seeds_core(p_seeds jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(btrim(coalesce(auth.jwt() ->> 'email','')));
  v_seeds text[];
  v_current text[];
begin
  if v_user_id is null or v_email <> 'admin@example.com' then
    raise exception 'Only the authorized site admin can publish playoff teams';
  end if;
  if p_seeds is null or jsonb_typeof(p_seeds) is distinct from 'array' or jsonb_array_length(p_seeds) <> 4 then
    raise exception 'Publish exactly four playoff teams';
  end if;
  if clock_timestamp() < timestamptz '2026-11-23T21:00:00-03:00' then
    raise exception 'The playoff stage cannot open before the last scheduled group match';
  end if;
  select array_agg(value order by position) into v_seeds
    from jsonb_array_elements_text(p_seeds) with ordinality as valueset(value,position);
  if cardinality(array(select distinct seeds.seed from unnest(v_seeds) as seeds(seed))) <> 4
     or exists(select 1 from unnest(v_seeds) as seeds(seed) where seeds.seed <> all(array['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1'])) then
    raise exception 'Playoff teams must be four distinct CJ7 teams';
  end if;

  select playoff_seeds into v_current from public.cj7_pickem_settings where id is true for update;
  if v_current is distinct from v_seeds and exists (
    select 1 from public.cj7_pickem_entries
    where picks -> 'playoffs' ->> 'semifinal1' is not null
       or picks -> 'playoffs' ->> 'semifinal2' is not null
       or picks -> 'playoffs' ->> 'champion' is not null
  ) then
    raise exception 'Playoff teams cannot change after playoff picks are saved';
  end if;
  update public.cj7_pickem_settings set playoff_seeds=v_seeds where id is true;
  return jsonb_build_object('id',true,'playoff_seeds',v_seeds,'playoff_pick_deadline',(
    select playoff_pick_deadline from public.cj7_pickem_settings where id is true
  ));
end;
$$;
revoke all on function cj7_private.cj7_pickem_publish_seeds_core(jsonb) from public, anon;
grant execute on function cj7_private.cj7_pickem_publish_seeds_core(jsonb) to authenticated;

drop function if exists public.cj7_pickem_save(jsonb);
drop function if exists cj7_private.cj7_pickem_save_core(jsonb);
create function public.cj7_pickem_save_stage(p_stage text,p_picks jsonb)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, public
as $$ select cj7_private.cj7_pickem_save_stage_core(p_stage,p_picks); $$;
revoke all on function public.cj7_pickem_save_stage(text,jsonb) from public, anon;
grant execute on function public.cj7_pickem_save_stage(text,jsonb) to authenticated;

create function public.cj7_pickem_publish_seeds(p_seeds jsonb)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, public
as $$ select cj7_private.cj7_pickem_publish_seeds_core(p_seeds); $$;
revoke all on function public.cj7_pickem_publish_seeds(jsonb) from public, anon;
grant execute on function public.cj7_pickem_publish_seeds(jsonb) to authenticated;

delete from public.cj7_pickem_entries;
notify pgrst, 'reload schema';
