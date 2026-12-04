-- CJ7: show old and new simulations together. No rows are changed or removed.
-- Paste this entire file into the Supabase SQL Editor after migrate-pr-996.sql.
-- Already-published clients also receive the combined sample immediately.
begin;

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

revoke all on function public.cj7_stats(text) from public;
grant execute on function public.cj7_stats(text) to anon;
revoke all on function public.cj7_stats(text, text) from public;
grant execute on function public.cj7_stats(text, text) to anon;
notify pgrst, 'reload schema';
commit;

select public.cj7_stats('all')->>'total' as total_simulations;
