create table if not exists public.cj7_pickem_entries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (length(username) between 1 and 128),
  picks jsonb not null check (jsonb_typeof(picks) = 'object'),
  updated_at timestamptz not null default statement_timestamp()
);

alter table public.cj7_pickem_entries enable row level security;
revoke all on public.cj7_pickem_entries from public, anon, authenticated;
grant select (username,picks,updated_at) on public.cj7_pickem_entries to anon, authenticated;

drop policy if exists cj7_pickem_read_owner_or_public_after_lock on public.cj7_pickem_entries;
create policy cj7_pickem_read_owner_or_public_after_lock
  on public.cj7_pickem_entries
  for select to anon, authenticated
  using (
    user_id = (select auth.uid())
    or statement_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00'
  );

create or replace function public.cj7_pickem_save(p_picks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_username text;
  v_expected text[] := array['r1-1','r1-2','r1-3','r2-1','r2-2','r2-3','r3-1','r3-2','r3-3','r4-1','r4-2','r4-3','r5-1','r5-2','r5-3'];
  v_standings text[];
  v_semifinal1 text;
  v_semifinal2 text;
  v_champion text;
  v_invalid_group_winner boolean;
  v_entry public.cj7_pickem_entries;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if clock_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00' then raise exception 'Pick’em is locked'; end if;
  if p_picks is null or jsonb_typeof(p_picks) <> 'object' then
    raise exception 'Invalid Pick’em payload';
  end if;
  if (select count(*) from jsonb_object_keys(p_picks)) <> 2
     or not (p_picks ?& array['group','playoffs']) then
    raise exception 'Invalid Pick’em payload';
  end if;
  if jsonb_typeof(p_picks -> 'group') <> 'object' then
    raise exception 'All group matches are required';
  end if;
  if (select count(*) from jsonb_object_keys(p_picks -> 'group')) <> cardinality(v_expected)
     or not ((p_picks -> 'group') ?& v_expected) then
    raise exception 'All group matches are required';
  end if;
  if jsonb_typeof(p_picks -> 'playoffs') <> 'object' then
    raise exception 'All playoff picks are required';
  end if;
  if (select count(*) from jsonb_object_keys(p_picks -> 'playoffs')) <> 3
     or not ((p_picks -> 'playoffs') ?& array['semifinal1','semifinal2','champion']) then
    raise exception 'All playoff picks are required';
  end if;
  v_semifinal1 := p_picks -> 'playoffs' ->> 'semifinal1';
  v_semifinal2 := p_picks -> 'playoffs' ->> 'semifinal2';
  v_champion := p_picks -> 'playoffs' ->> 'champion';

  with fixtures(id,home,away) as (values
    ('r1-1','imb4','iagolas'),('r1-2','lbasqueira','jubalecsttv'),('r1-3','umone1','daftzera'),
    ('r2-1','jubalecsttv','daftzera'),('r2-2','iagolas','umone1'),('r2-3','imb4','lbasqueira'),
    ('r3-1','lbasqueira','umone1'),('r3-2','iagolas','daftzera'),('r3-3','imb4','jubalecsttv'),
    ('r4-1','lbasqueira','daftzera'),('r4-2','imb4','umone1'),('r4-3','iagolas','jubalecsttv'),
    ('r5-1','jubalecsttv','umone1'),('r5-2','imb4','daftzera'),('r5-3','iagolas','lbasqueira')
  ), teams(id,pr) as (values
    ('jubalecsttv',5568),('iagolas',5544),('imb4',5532),('daftzera',5531),('lbasqueira',5514),('umone1',5449)
  ), outcomes as (
    select fixtures.home as team_id, p_picks -> 'group' ->> fixtures.id as winner from fixtures
    union all
    select fixtures.away as team_id, p_picks -> 'group' ->> fixtures.id as winner from fixtures
  ), ranked as (
    select teams.id as team_id, teams.pr, count(*) filter (where teams.id = outcomes.winner) as wins
    from teams left join outcomes on outcomes.team_id = teams.id
    group by teams.id, teams.pr
  )
  select array_agg(team_id order by wins desc,pr desc,team_id),
    exists(select 1 from fixtures where
      p_picks -> 'group' ->> fixtures.id is distinct from fixtures.home
      and p_picks -> 'group' ->> fixtures.id is distinct from fixtures.away)
  into v_standings,v_invalid_group_winner from ranked;
  if v_invalid_group_winner then raise exception 'A group pick must select a team in that match'; end if;

  if v_semifinal1 is null or v_semifinal1 not in (v_standings[2],v_standings[3]) then
    raise exception 'Semifinal 1 must select the 2nd or 3rd seed';
  end if;
  if v_semifinal2 is null or v_semifinal2 not in (v_standings[1],v_standings[4]) then
    raise exception 'Semifinal 2 must select the 1st or 4th seed';
  end if;
  if v_champion is null or v_champion not in (v_semifinal1,v_semifinal2) then
    raise exception 'Champion must win a selected semifinal';
  end if;

  v_username := nullif(split_part(coalesce(v_email,''),'@',1),'');
  if v_username is null then raise exception 'Account username is unavailable'; end if;
  insert into public.cj7_pickem_entries(user_id,username,picks,updated_at)
    values(v_user_id,v_username,p_picks,statement_timestamp())
    on conflict(user_id) do update set username=excluded.username,picks=excluded.picks,updated_at=excluded.updated_at
    returning * into v_entry;
  if clock_timestamp() >= timestamptz '2026-10-18T18:30:00-03:00' then raise exception 'Pick’em is locked'; end if;
  return jsonb_build_object('username',v_entry.username,'picks',v_entry.picks,'updated_at',v_entry.updated_at);
end;
$$;

revoke all on function public.cj7_pickem_save(jsonb) from public, anon;
grant execute on function public.cj7_pickem_save(jsonb) to authenticated;
