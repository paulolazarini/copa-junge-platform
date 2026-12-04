-- Full group classification is explicit admin publication, never inferred.
alter table public.cj7_pickem_settings add column if not exists group_standings text[];
alter table public.cj7_pickem_settings add constraint cj7_pickem_group_standings_valid check (
  group_standings is null or (
    array_ndims(group_standings)=1 and array_lower(group_standings,1)=1 and cardinality(group_standings)=6
    and group_standings @> array['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1']::text[]
    and playoff_seeds is not null and group_standings[1:4]=playoff_seeds
  )
);
grant select (group_standings) on public.cj7_pickem_settings to anon, authenticated;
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
  update public.cj7_pickem_settings set playoff_seeds=v_seeds,
    group_standings=case when playoff_seeds is not distinct from v_seeds then group_standings else null end
    where id is true;
  return jsonb_build_object('id',true,'playoff_seeds',v_seeds,'playoff_pick_deadline',(
    select playoff_pick_deadline from public.cj7_pickem_settings where id is true
  ));
end;
$$;
create or replace function cj7_private.cj7_pickem_publish_standings_core(p_standings jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, cj7_private
as $$
declare
  v_standings text[];
  v_result jsonb;
begin
  if auth.uid() is null or lower(btrim(coalesce(auth.jwt()->>'email',''))) <> 'admin@example.com' then
    raise exception 'Only the authorized site admin can publish group standings';
  end if;
  if p_standings is null or jsonb_typeof(p_standings) is distinct from 'array' then
    raise exception 'Publish exactly six distinct CJ7 teams';
  end if;
  if jsonb_array_length(p_standings) <> 6 or exists(select 1 from jsonb_array_elements(p_standings) item where jsonb_typeof(item) <> 'string') then
    raise exception 'Publish exactly six distinct CJ7 teams';
  end if;
  select array_agg(value order by position) into v_standings
    from jsonb_array_elements_text(p_standings) with ordinality as items(value,position);
  if cardinality(array(select distinct team from unnest(v_standings) team)) <> 6
    or not(v_standings @> array['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1']::text[]) then
    raise exception 'Publish exactly six distinct CJ7 teams';
  end if;
  -- Existing publisher takes the settings row lock and enforces the same cutoff
  -- and no-seed-changes-after-playoff-picks rule in this transaction.
  v_result := cj7_private.cj7_pickem_publish_seeds_core(to_jsonb(v_standings[1:4]));
  update public.cj7_pickem_settings set group_standings=v_standings where id is true;
  return v_result || jsonb_build_object('group_standings',v_standings);
end;
$$;
revoke all on function cj7_private.cj7_pickem_publish_standings_core(jsonb) from public, anon;
grant execute on function cj7_private.cj7_pickem_publish_standings_core(jsonb) to authenticated;
create or replace function public.cj7_pickem_publish_standings(p_standings jsonb)
returns jsonb language sql security invoker
set search_path = pg_catalog, public
as $$select cj7_private.cj7_pickem_publish_standings_core(p_standings);$$;
revoke all on function public.cj7_pickem_publish_standings(jsonb) from public, anon;
grant execute on function public.cj7_pickem_publish_standings(jsonb) to authenticated;
notify pgrst, 'reload schema';
