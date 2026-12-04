-- Migration: 20261022000000_cj7_user_faceit_profile.sql
-- Descrição: Tabela e políticas de vinculação oficial de conta FACEIT ao perfil Copa Junge (CJ-007)
-- Regras Fixas: Unicidade estrita, bloqueio de desvinculação em campeonato ativo, RLS habilitado.

begin;

-- 1. Tabela de perfis FACEIT vinculados
create table if not exists public.user_faceit_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  faceit_player_id text not null,
  faceit_nickname text not null,
  faceit_avatar_url text,
  faceit_cover_url text,
  raw_userinfo jsonb not null default '{}'::jsonb,
  linked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Unicidade estrita: 1 conta FACEIT só pode ser vinculada a 1 usuário do portal
create unique index if not exists idx_user_faceit_player_id_unique 
  on public.user_faceit_profiles (faceit_player_id);

-- Índice para buscas rápidas por nickname
create index if not exists idx_user_faceit_nickname_lower 
  on public.user_faceit_profiles (lower(faceit_nickname));

-- 2. Tabela de elencos ativos em campeonatos em andamento (para controle de integridade da desvinculação)
create table if not exists public.active_tournament_rosters (
  id uuid primary key default gen_random_uuid(),
  tournament_key text not null default 'COPA_JUNGE_7',
  user_id uuid references auth.users(id) on delete cascade,
  faceit_player_id text,
  team_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_active_tournament_rosters_user
  on public.active_tournament_rosters (user_id) where is_active = true;

create index if not exists idx_active_tournament_rosters_faceit
  on public.active_tournament_rosters (faceit_player_id) where is_active = true;

-- 3. Row Level Security (RLS)
alter table public.user_faceit_profiles enable row level security;
alter table public.active_tournament_rosters enable row level security;

-- Políticas em public.user_faceit_profiles:
drop policy if exists "Users can view own faceit profile" on public.user_faceit_profiles;
create policy "Users can view own faceit profile"
  on public.user_faceit_profiles
  for select
  using (auth.uid() = user_id);

drop policy if exists "Public can view linked faceit badges" on public.user_faceit_profiles;
create policy "Public can view linked faceit badges"
  on public.user_faceit_profiles
  for select
  using (true);

drop policy if exists "Service role manages faceit profiles" on public.user_faceit_profiles;
create policy "Service role manages faceit profiles"
  on public.user_faceit_profiles
  for all
  using (auth.jwt() ->> 'role' = 'service_role')
  with check (auth.jwt() ->> 'role' = 'service_role');

drop policy if exists "Users can unlink own faceit profile" on public.user_faceit_profiles;
create policy "Users can unlink own faceit profile"
  on public.user_faceit_profiles
  for delete
  using (auth.uid() = user_id);

-- Políticas em public.active_tournament_rosters:
drop policy if exists "Public can read active rosters" on public.active_tournament_rosters;
create policy "Public can read active rosters"
  on public.active_tournament_rosters
  for select
  using (true);

drop policy if exists "Service role manages active rosters" on public.active_tournament_rosters;
create policy "Service role manages active rosters"
  on public.active_tournament_rosters
  for all
  using (auth.jwt() ->> 'role' = 'service_role')
  with check (auth.jwt() ->> 'role' = 'service_role');

-- 4. Função trigger de atualização do updated_at
create or replace function public.set_faceit_profile_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end;
$$;

drop trigger if exists trg_user_faceit_profiles_updated_at on public.user_faceit_profiles;
create trigger trg_user_faceit_profiles_updated_at
  before update on public.user_faceit_profiles
  for each row
  execute function public.set_faceit_profile_updated_at();

-- 5. RPC Security Definer para desvinculação segura com verificação de campeonato ativo
create or replace function public.unlink_faceit_account()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_faceit_player_id text;
  v_roster_record record;
begin
  if v_user_id is null then
    raise exception 'UNAUTHENTICATED: Usuário não autenticado' using errcode = '40100';
  end if;

  select faceit_player_id into v_faceit_player_id
  from public.user_faceit_profiles
  where user_id = v_user_id;

  if v_faceit_player_id is null then
    raise exception 'NOT_FOUND: Nenhuma conta FACEIT vinculada a este usuário' using errcode = '40400';
  end if;

  -- Bloquear desvinculação se o usuário estiver escalado em equipe ativa de campeonato não finalizado
  select * into v_roster_record
  from public.active_tournament_rosters
  where (user_id = v_user_id or faceit_player_id = v_faceit_player_id)
    and is_active = true
  limit 1;

  if found then
    raise exception 'ACTIVE_CHAMPIONSHIP_LOCK: Não é possível desvincular a conta FACEIT enquanto estiver escalado em uma equipe de campeonato em andamento (% - %). Saia da equipe ou contate a administração.',
      v_roster_record.tournament_key, v_roster_record.team_name
      using errcode = '40900';
  end if;

  delete from public.user_faceit_profiles
  where user_id = v_user_id;

  return jsonb_build_object(
    'success', true,
    'unlinked_player_id', v_faceit_player_id,
    'unlinked_at', clock_timestamp()
  );
end;
$$;

grant execute on function public.unlink_faceit_account() to authenticated, service_role;

commit;
