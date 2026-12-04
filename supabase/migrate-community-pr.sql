-- CJ7: PR Comunidade from CJ Stats - Comunidade Final.pdf (2026-10-09).
-- L1TTLE-xddd (Rogerin) replaces Pimpaum at ID 7, PR 986 per the PDF.
-- Run this entire file in Supabase SQL Editor BEFORE publishing index.html.
-- Works after schema.sql, with or without migrate-pr-996.sql. Safe to rerun.
-- No rows, team compositions or stored versions are changed.
-- v1/v2/v3 retain their original validation; new drafts use v4 with swapped pots.
-- Statistics combine all versions. Anonymous update/delete remain denied.
-- https://supabase.com/docs/guides/database/functions
begin;
set local lock_timeout = '5s';

create or replace function public.cj7_valid_draft(initial_order integer[], picks jsonb, p_version text)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
    turn_ids integer[] := initial_order;
    scores integer[] := array[1154,1150,1138,1137,1135,1111];
    player_scores integer[] := array[1594,1434,1410,1393,1374,1292,1236,1209,1143,1132,1126,1107,1071,1020,972,955,953,897,896,892,868,857,850,838];
    seen integer[] := '{}';
    idx integer;
    team_id integer;
    player_id integer;
    player_pot integer;
    item jsonb;
begin
    if p_version is null or p_version not in ('cj7-v1', 'cj7-v2', 'cj7-v3', 'cj7-v4') then return false; end if;
    if p_version = 'cj7-v2' then player_scores[8] := 996; end if;
    if p_version in ('cj7-v3', 'cj7-v4') then
        scores := array[1154,1140,1127,1138,1146,1103];
        player_scores := array[1594,1421,1409,1423,1387,1255,1259,986,1144,1143,1128,1107,1071,1010,972,955,953,888,887,883,885,866,858,846];
    end if;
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
        player_pot := case when player_id < 6 then 1 when player_id >= 18 then 5 else 2 end;
        if p_version = 'cj7-v4' then
            if player_id = 5 then player_pot := 2;
            elsif player_id = 6 then player_pot := 1; end if;
        end if;
        if (idx < 6 and player_pot <> 1)
           or (idx between 6 and 11 and player_pot <> 5)
           or (idx >= 12 and player_pot <> 2) then return false; end if;
        scores[team_id+1] := scores[team_id+1] + player_scores[player_id+1];
        seen := array_append(seen, player_id);
    end loop;
    return true;
exception when others then return false;
end;
$$;

-- Preserve the existing two-argument RPC for old clients/diagnostics.
create or replace function public.cj7_valid_draft(initial_order integer[], picks jsonb)
returns boolean language sql immutable security invoker set search_path = '' as $$
    select public.cj7_valid_draft(initial_order, picks, 'cj7-v1');
$$;

alter table public.cj7_simulations
    drop constraint if exists cj7_simulations_version_check,
    drop constraint if exists valid_completed_draft;
alter table public.cj7_simulations
    add constraint cj7_simulations_version_check check (version in ('cj7-v1', 'cj7-v2', 'cj7-v3', 'cj7-v4')),
    add constraint valid_completed_draft check (public.cj7_valid_draft(initial_order, picks, version));

-- Old sites omit version. Explicit version is required for new rules.
alter table public.cj7_simulations alter column version set default 'cj7-v1';
grant insert(version) on public.cj7_simulations to anon;
drop policy if exists "Submit complete simulations" on public.cj7_simulations;
create policy "Submit complete simulations" on public.cj7_simulations
    for insert to anon with check (version in ('cj7-v1', 'cj7-v2', 'cj7-v3', 'cj7-v4'));

create or replace function public.cj7_stats(p_mode text default 'pr')
returns jsonb language sql stable security invoker set search_path = '' as $$
    with simulations as materialized (
        select id, picks from public.cj7_simulations
        where p_mode = 'all' or mode = p_mode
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

-- Compatibility with already-published clients: ignore the old version argument.
create or replace function public.cj7_stats(p_mode text, p_version text)
returns jsonb language sql stable security invoker set search_path = '' as $$
    select public.cj7_stats(p_mode);
$$;

revoke all on function public.cj7_valid_draft(integer[], jsonb, text) from public;
grant execute on function public.cj7_valid_draft(integer[], jsonb, text) to anon;
revoke all on function public.cj7_valid_draft(integer[], jsonb) from public;
grant execute on function public.cj7_valid_draft(integer[], jsonb) to anon;
revoke all on function public.cj7_stats(text, text) from public;
grant execute on function public.cj7_stats(text, text) to anon;
revoke all on function public.cj7_stats(text) from public;
grant execute on function public.cj7_stats(text) to anon;

notify pgrst, 'reload schema';
commit;

-- Confirmation: complete combined sample, including old and new drafts.
select public.cj7_stats('all')->>'total' as total_simulations;
