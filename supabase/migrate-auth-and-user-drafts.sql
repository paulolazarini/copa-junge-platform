-- CJ7: Integração com Supabase Auth e Drafts vinculados a Usuário (2026-10-11)
-- Permite que usuários autenticados atrelem drafts à sua conta e consultem
-- tendências dos próprios picks, mantendo compatibilidade com anônimos.
-- Execute este arquivo no SQL Editor do projeto Supabase.

begin;
set local lock_timeout = '5s';

-- 1. Coluna user_id em cj7_simulations
alter table public.cj7_simulations
    add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists cj7_simulations_user_id
    on public.cj7_simulations(user_id);

-- 2. Permissões de tabela
grant select on public.cj7_simulations to authenticated;
grant insert(id, mode, initial_order, picks, version, user_id) on public.cj7_simulations to authenticated;
grant insert(user_id) on public.cj7_simulations to anon;

-- 3. Políticas de RLS para cj7_simulations
drop policy if exists "Submit complete simulations" on public.cj7_simulations;
drop policy if exists "Authenticated submit complete simulations" on public.cj7_simulations;

create policy "Submit complete simulations" on public.cj7_simulations
    for insert to anon
    with check (
        version in ('cj7-v1', 'cj7-v2', 'cj7-v3', 'cj7-v4')
        and user_id is null
    );

create policy "Authenticated submit complete simulations" on public.cj7_simulations
    for insert to authenticated
    with check (
        version in ('cj7-v1', 'cj7-v2', 'cj7-v3', 'cj7-v4')
        and (user_id is null or (select auth.uid()) = user_id)
    );

drop policy if exists "Public simulation results" on public.cj7_simulations;
drop policy if exists "Authenticated read simulation results" on public.cj7_simulations;

create policy "Public simulation results" on public.cj7_simulations
    for select to anon
    using (true);

create policy "Authenticated read simulation results" on public.cj7_simulations
    for select to authenticated
    using (true);

-- 4. Função de estatísticas atualizada com filtro opcional por usuário (p_user_id)
drop function if exists public.cj7_stats(text);
drop function if exists public.cj7_stats(text, uuid);

create or replace function public.cj7_stats(p_mode text default 'pr', p_user_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
    with simulations as materialized (
        select id, picks from public.cj7_simulations
        where (p_mode = 'all' or mode = p_mode)
          and (p_user_id is null or user_id = p_user_id)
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

revoke all on function public.cj7_stats(text, uuid) from public;
grant execute on function public.cj7_stats(text, uuid) to anon, authenticated;

-- 5. Tabela de pranchetas de capitão (Board interativo salvo por usuário)
create table if not exists public.cj7_captain_boards (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    captain_id integer not null check (captain_id between 0 and 5),
    scores jsonb not null default '{}'::jsonb,
    assigned_picks jsonb not null default '[]'::jsonb,
    updated_at timestamptz not null default now(),
    constraint cj7_captain_boards_user_captain unique(user_id, captain_id)
);

create index if not exists cj7_captain_boards_user_id on public.cj7_captain_boards(user_id);

alter table public.cj7_captain_boards enable row level security;
revoke all on public.cj7_captain_boards from public, anon;
grant select, insert, update, delete on public.cj7_captain_boards to authenticated;

drop policy if exists "Users view own boards" on public.cj7_captain_boards;
create policy "Users view own boards" on public.cj7_captain_boards
    for select to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own boards" on public.cj7_captain_boards;
create policy "Users insert own boards" on public.cj7_captain_boards
    for insert to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own boards" on public.cj7_captain_boards;
create policy "Users update own boards" on public.cj7_captain_boards
    for update to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own boards" on public.cj7_captain_boards;
create policy "Users delete own boards" on public.cj7_captain_boards
    for delete to authenticated
    using ((select auth.uid()) = user_id);

commit;
notify pgrst, 'reload schema';
