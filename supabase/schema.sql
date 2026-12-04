-- Run once in the Supabase SQL Editor. No Supabase Auth accounts are used.
begin;

create or replace function public.cj7_valid_draft(initial_order integer[], picks jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
    turn_ids integer[] := initial_order;
    scores integer[] := array[1154,1150,1138,1137,1135,1111];
    player_scores integer[] := array[1594,1434,1410,1393,1374,1292,1236,1209,1143,1132,1126,1107,1071,1020,972,955,953,897,896,892,868,857,850,838];
    seen integer[] := '{}';
    idx integer;
    team_id integer;
    player_id integer;
    item jsonb;
begin
    if initial_order is null or cardinality(initial_order) <> 6 or array_ndims(initial_order) <> 1
       or array_lower(initial_order, 1) <> 1 or exists(select 1 from unnest(initial_order) as t(id) where id is null or id < 0 or id > 5)
       or (select count(distinct id) from unnest(initial_order) as t(id)) <> 6 then return false; end if;
    if picks is null or jsonb_typeof(picks) <> 'array' or jsonb_array_length(picks) <> 24 then return false; end if;
    for idx in 0..23 loop
        if idx > 0 and idx % 6 = 0 then
            select array_agg(id order by scores[id+1], id) into turn_ids from generate_series(0,5) as t(id);
        end if;
        item := picks -> idx;
        if jsonb_typeof(item) <> 'object' or not (item ? 'team' and item ? 'player')
           or jsonb_typeof(item -> 'team') <> 'number' or jsonb_typeof(item -> 'player') <> 'number'
           or (item ->> 'team') !~ '^[0-5]$' or (item ->> 'player') !~ '^([0-9]|1[0-9]|2[0-3])$'
           or (select count(*) from jsonb_object_keys(item)) <> 2 then return false; end if;
        team_id := (item ->> 'team')::integer;
        player_id := (item ->> 'player')::integer;
        if team_id <> turn_ids[idx % 6 + 1] or player_id = any(seen) then return false; end if;
        if (idx < 6 and player_id not between 0 and 5)
           or (idx between 6 and 11 and player_id not between 18 and 23)
           or (idx >= 12 and player_id not between 6 and 17) then return false; end if;
        scores[team_id+1] := scores[team_id+1] + player_scores[player_id+1];
        seen := array_append(seen, player_id);
    end loop;
    return true;
exception when others then return false;
end;
$$;

create table if not exists public.cj7_simulations (
    id uuid primary key,
    created_at timestamptz not null default now(),
    version text not null default 'cj7-v1' check (version = 'cj7-v1'),
    mode text not null check (mode in ('pr','manual')),
    initial_order integer[] not null,
    picks jsonb not null,
    constraint valid_completed_draft check (public.cj7_valid_draft(initial_order, picks))
);
create index if not exists cj7_simulations_version_mode on public.cj7_simulations(version, mode);
alter table public.cj7_simulations enable row level security;
revoke all on public.cj7_simulations from public, anon, authenticated;
grant select on public.cj7_simulations to anon;
grant insert(id, mode, initial_order, picks) on public.cj7_simulations to anon;
drop policy if exists "Public simulation results" on public.cj7_simulations;
create policy "Public simulation results" on public.cj7_simulations for select to anon using (true);
drop policy if exists "Submit complete simulations" on public.cj7_simulations;
create policy "Submit complete simulations" on public.cj7_simulations for insert to anon with check (version = 'cj7-v1');

-- Aggregate in Postgres so the dashboard never depends on a paginated client sample.
create or replace function public.cj7_stats(p_mode text default 'pr')
returns jsonb language sql stable security invoker set search_path = '' as $$
    with simulations as materialized (
        select id, picks from public.cj7_simulations
        where version = 'cj7-v1' and (p_mode = 'all' or mode = p_mode)
    ), choices as (
        select s.id, (p.value->>'team')::integer as team, (p.value->>'player')::integer as player
        from simulations s cross join lateral jsonb_array_elements(s.picks) p(value)
    ), frequencies as (
        select team, player, count(*) as count from choices group by team, player
    ), lineups as (
        select id, team, array_agg(player order by player) as players from choices group by id, team
    ), formation_counts as (
        select team, players, count(*) as count from lineups group by team, players
    ), ranked as (
        select *, row_number() over(partition by team order by count desc, players) as rank from formation_counts
    )
    select jsonb_build_object(
        'total', (select count(*) from simulations),
        'players', coalesce((select jsonb_agg(jsonb_build_object('team',team,'player',player,'count',count) order by team,count desc,player) from frequencies), '[]'::jsonb),
        'formations', coalesce((select jsonb_agg(jsonb_build_object('team',team,'players',players,'count',count) order by team,rank) from ranked where rank <= 3), '[]'::jsonb)
    );
$$;
revoke all on function public.cj7_valid_draft(integer[], jsonb) from public;
grant execute on function public.cj7_valid_draft(integer[], jsonb) to anon;
revoke all on function public.cj7_stats(text) from public;
grant execute on function public.cj7_stats(text) to anon;
commit;
notify pgrst, 'reload schema';
