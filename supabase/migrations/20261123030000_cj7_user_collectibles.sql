-- Migration: 20261123030000_cj7_user_collectibles.sql
-- Descrição: Sistema oficial de colecionáveis da Copa Junge (CJ7)
-- Regras de Negócio:
-- 1. Anel de Campeão CJ7 (ring_champion_steam) bloqueado e não distribuído até a conclusão da Copa Junge 7.
-- 2. Pins de Equipe distribuídos exclusivamente para atletas com conta FACEIT vinculada e escalados em elencos oficiais da CJ7.
-- 3. Todos os colecionáveis possuem fundo transparente e assets oficiais mapeados.

begin;

-- 1. Tabela de Colecionáveis do Usuário
create table if not exists public.user_collectibles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  emblem_id text not null,
  season text not null default 'COPA_JUNGE_7',
  unlocked_at timestamptz not null default now(),
  metadata jsonb default '{}'::jsonb,
  constraint user_collectibles_user_emblem_season_key unique (user_id, emblem_id, season)
);

create index if not exists idx_user_collectibles_user_id on public.user_collectibles(user_id);
create index if not exists idx_user_collectibles_emblem_id on public.user_collectibles(emblem_id);
create index if not exists idx_user_collectibles_season on public.user_collectibles(season);

-- 2. Habilitação de RLS
alter table public.user_collectibles enable row level security;

-- Leitura pública para exibição de insígnias em perfis, rankings e comentários
drop policy if exists "Public read user_collectibles" on public.user_collectibles;
create policy "Public read user_collectibles" on public.user_collectibles
  for select
  using (true);

-- Usuário autenticado pode gerenciar seus próprios registros quando autorizado
drop policy if exists "Users can manage own collectibles" on public.user_collectibles;
create policy "Users can manage own collectibles" on public.user_collectibles
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Service role tem acesso irrestrito
drop policy if exists "Service role manages user_collectibles" on public.user_collectibles;
create policy "Service role manages user_collectibles" on public.user_collectibles
  for all
  using (auth.jwt() ->> 'role' = 'service_role')
  with check (auth.jwt() ->> 'role' = 'service_role');

-- 3. Cadastro dos 30 Atletas Oficiais da CJ7 em active_tournament_rosters
insert into public.active_tournament_rosters (tournament_key, faceit_player_id, team_name, is_active)
values
  ('COPA_JUNGE_7', 'a2937361-bf0b-48b3-a5c4-e1f3b906ac64', 'NATUS VINTCHERE', true),
  ('COPA_JUNGE_7', 'b3028039-2d17-4a5e-a43b-506b19d7d952', 'SEMXOCAH', true),
  ('COPA_JUNGE_7', '3d5b41ae-2e86-4fe3-b0ed-9769cec0d91e', 'GNUS GLADIATORS', true),
  ('COPA_JUNGE_7', '1d327b74-7186-47b0-94d4-0f3a6b9bed98', 'PINA', true),
  ('COPA_JUNGE_7', '5554f418-e424-4727-a208-cb9b3bfbd0de', 'REFLUXO', true),
  ('COPA_JUNGE_7', 'ef91378b-dddc-4e1f-a5ba-79a1bffe6850', 'PINA', true),
  ('COPA_JUNGE_7', '5412ce50-08e8-476a-ac22-89ac98d90550', 'LUMINOIA', true),
  ('COPA_JUNGE_7', '01a68b16-a24d-4513-971f-9134cd620cad', 'LUMINOIA', true),
  ('COPA_JUNGE_7', '0e0c4429-2870-4c62-a4ea-b69190b5153b', 'GNUS GLADIATORS', true),
  ('COPA_JUNGE_7', 'bb1df2af-9deb-41fa-83c4-9ae0c06fd386', 'SEMXOCAH', true),
  ('COPA_JUNGE_7', '282387ce-89ff-47c5-a192-8ac4d6ee6c5e', 'PINA', true),
  ('COPA_JUNGE_7', 'fbff5a74-0fe2-4a04-bf7c-8efdabfa6375', 'REFLUXO', true),
  ('COPA_JUNGE_7', 'b5074e20-1de3-4b2e-92c9-1580823d5262', 'LUMINOIA', true),
  ('COPA_JUNGE_7', '8f3e63b9-ba80-437f-a7cf-cb5554969d8f', 'SEMXOCAH', true),
  ('COPA_JUNGE_7', 'd98b972e-4b07-49a9-98cd-1af5177d2c9e', 'NATUS VINTCHERE', true),
  ('COPA_JUNGE_7', '227222a3-8112-4135-89aa-68b2173728a6', 'REFLUXO', true),
  ('COPA_JUNGE_7', 'fa388bf4-b168-4f3b-89d4-12fc845e2b41', 'GNUS GLADIATORS', true),
  ('COPA_JUNGE_7', 'e2bd8811-4fee-4321-8a6a-035dee51d910', 'NATUS VINTCHERE', true),
  ('COPA_JUNGE_7', 'f4314c0b-4b8d-4af2-b0d0-0f913bd23aac', 'LUMINOIA', true),
  ('COPA_JUNGE_7', '90c3c139-93e8-45ad-a883-f84a163229ec', 'GNUS GLADIATORS', true),
  ('COPA_JUNGE_7', 'cafe1285-addc-4833-b0aa-d5a93bb9d8ce', 'SEMXOCAH', true),
  ('COPA_JUNGE_7', '5ced14e7-0a78-4b35-b1a1-20cd6a92bd8c', 'NATUS VINTCHERE', true),
  ('COPA_JUNGE_7', 'd0eb4bad-79a7-41a2-b7cb-c9f42d39ffb8', 'REFLUXO', true),
  ('COPA_JUNGE_7', '72e8945a-7488-4544-91e0-85286f29b25c', 'REFLUXO', true),
  ('COPA_JUNGE_7', 'd20ade98-dc32-4522-8494-6fb18c9b683f', 'GNUS GLADIATORS', true),
  ('COPA_JUNGE_7', '96e39c6f-0b9c-455d-9890-7926d4cc84c2', 'NATUS VINTCHERE', true),
  ('COPA_JUNGE_7', '6cdc12dc-beb1-4c9d-95f3-84c193f844cb', 'SEMXOCAH', true),
  ('COPA_JUNGE_7', 'b254f7a7-ad84-49e1-ac8e-4d8bf86e9b4b', 'LUMINOIA', true),
  ('COPA_JUNGE_7', 'c4ece52b-9f2f-4160-9022-db76b0025896', 'PINA', true),
  ('COPA_JUNGE_7', 'a5d43fc4-5f60-4202-8023-8067e3da5c3b', 'PINA', true)
on conflict do nothing;

-- 4. Associação de user_id nos elencos caso a conta FACEIT já esteja vinculada
update public.active_tournament_rosters r
set user_id = u.user_id
from public.user_faceit_profiles u
where r.faceit_player_id = u.faceit_player_id
  and r.tournament_key = 'COPA_JUNGE_7';

-- 5. Função RPC para sincronização e desbloqueio automático de colecionáveis
create or replace function public.sync_user_collectibles()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_faceit record;
  v_roster record;
  v_team_emblem text;
  v_unlocked text[] := array[]::text[];
  v_steam_id text;
  v_user_meta jsonb;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'UNAUTHENTICATED');
  end if;

  -- 1. Verificar Steam vinculada (Pin de Jogador Verificado)
  select raw_user_meta_data into v_user_meta
  from auth.users
  where id = v_user_id;

  v_steam_id := coalesce(v_user_meta->>'steam_id', v_user_meta->>'steamid');
  if v_steam_id is not null and v_steam_id <> '' then
    insert into public.user_collectibles (user_id, emblem_id, season, metadata)
    values (v_user_id, 'pin_veteran_steam', 'GERAL', jsonb_build_object('source', 'steam_verified'))
    on conflict (user_id, emblem_id, season) do nothing;
  end if;

  -- 2. Verificar conta FACEIT vinculada e elenco oficial CJ7
  select * into v_faceit
  from public.user_faceit_profiles
  where user_id = v_user_id;

  if found and v_faceit.faceit_player_id is not null then
    select * into v_roster
    from public.active_tournament_rosters
    where (faceit_player_id = v_faceit.faceit_player_id or user_id = v_user_id)
      and tournament_key = 'COPA_JUNGE_7'
      and is_active = true
    limit 1;

    if found then
      -- Mapeamento canônico dos 6 times para seus respectivos badges
      if upper(v_roster.team_name) like '%REFLUXO%' then
        v_team_emblem := 'badge_team_refluxo';
      elsif upper(v_roster.team_name) like '%LUMINOIA%' then
        v_team_emblem := 'badge_team_luminoia';
      elsif upper(v_roster.team_name) like '%PINA%' then
        v_team_emblem := 'badge_team_pina';
      elsif upper(v_roster.team_name) like '%GNUS%' then
        v_team_emblem := 'badge_team_gnus';
      elsif upper(v_roster.team_name) like '%XOCAH%' or upper(v_roster.team_name) like '%SEMXOCAH%' then
        v_team_emblem := 'badge_team_semxocah';
      elsif upper(v_roster.team_name) like '%NATUS%' or upper(v_roster.team_name) like '%VINTCHERE%' then
        v_team_emblem := 'badge_team_natus';
      end if;

      if v_team_emblem is not null then
        insert into public.user_collectibles (user_id, emblem_id, season, metadata)
        values (v_user_id, v_team_emblem, 'COPA_JUNGE_7', jsonb_build_object(
          'team', v_roster.team_name,
          'faceit_nickname', v_faceit.faceit_nickname,
          'faceit_player_id', v_faceit.faceit_player_id
        ))
        on conflict (user_id, emblem_id, season) do nothing;
      end if;
    end if;
  end if;

  -- 3. Trava de Segurança: Anel de Campeão CJ7 (ring_champion_steam)
  -- A Copa Junge 7 ainda não foi concluída. Nenhum usuário pode possuir o anel para a temporada atual.
  delete from public.user_collectibles
  where user_id = v_user_id
    and emblem_id = 'ring_champion_steam'
    and season = 'COPA_JUNGE_7';

  -- 4. Retornar todos os IDs de colecionáveis desbloqueados
  select array_agg(emblem_id) into v_unlocked
  from public.user_collectibles
  where user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'unlocked', coalesce(v_unlocked, array[]::text[])
  );
end;
$$;

grant execute on function public.sync_user_collectibles() to authenticated, service_role, anon;

-- 6. Trigger para auto-desbloqueio ao vincular perfil FACEIT
create or replace function public.trg_auto_unlock_faceit_team_collectible()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_roster record;
  v_team_emblem text;
begin
  select * into v_roster
  from public.active_tournament_rosters
  where faceit_player_id = new.faceit_player_id
    and tournament_key = 'COPA_JUNGE_7'
    and is_active = true
  limit 1;

  if found then
    -- Atualizar user_id no elenco
    update public.active_tournament_rosters
    set user_id = new.user_id
    where id = v_roster.id;

    if upper(v_roster.team_name) like '%REFLUXO%' then
      v_team_emblem := 'badge_team_refluxo';
    elsif upper(v_roster.team_name) like '%LUMINOIA%' then
      v_team_emblem := 'badge_team_luminoia';
    elsif upper(v_roster.team_name) like '%PINA%' then
      v_team_emblem := 'badge_team_pina';
    elsif upper(v_roster.team_name) like '%GNUS%' then
      v_team_emblem := 'badge_team_gnus';
    elsif upper(v_roster.team_name) like '%XOCAH%' or upper(v_roster.team_name) like '%SEMXOCAH%' then
      v_team_emblem := 'badge_team_semxocah';
    elsif upper(v_roster.team_name) like '%NATUS%' or upper(v_roster.team_name) like '%VINTCHERE%' then
      v_team_emblem := 'badge_team_natus';
    end if;

    if v_team_emblem is not null then
      insert into public.user_collectibles (user_id, emblem_id, season, metadata)
      values (new.user_id, v_team_emblem, 'COPA_JUNGE_7', jsonb_build_object(
        'team', v_roster.team_name,
        'faceit_nickname', new.faceit_nickname,
        'faceit_player_id', new.faceit_player_id
      ))
      on conflict (user_id, emblem_id, season) do nothing;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_faceit_profile_collectibles_sync on public.user_faceit_profiles;
create trigger trg_faceit_profile_collectibles_sync
  after insert or update on public.user_faceit_profiles
  for each row
  execute function public.trg_auto_unlock_faceit_team_collectible();

-- 7. Concessão inicial para os usuários já vinculados atualmente
do $$
declare
  r record;
begin
  for r in (
    select u.user_id, u.faceit_player_id, u.faceit_nickname, ro.team_name
    from public.user_faceit_profiles u
    join public.active_tournament_rosters ro
      on u.faceit_player_id = ro.faceit_player_id
    where ro.tournament_key = 'COPA_JUNGE_7'
      and ro.is_active = true
  ) loop
    declare
      v_badge text;
    begin
      if upper(r.team_name) like '%REFLUXO%' then
        v_badge := 'badge_team_refluxo';
      elsif upper(r.team_name) like '%LUMINOIA%' then
        v_badge := 'badge_team_luminoia';
      elsif upper(r.team_name) like '%PINA%' then
        v_badge := 'badge_team_pina';
      elsif upper(r.team_name) like '%GNUS%' then
        v_badge := 'badge_team_gnus';
      elsif upper(r.team_name) like '%XOCAH%' or upper(r.team_name) like '%SEMXOCAH%' then
        v_badge := 'badge_team_semxocah';
      elsif upper(r.team_name) like '%NATUS%' or upper(r.team_name) like '%VINTCHERE%' then
        v_badge := 'badge_team_natus';
      end if;

      if v_badge is not null then
        insert into public.user_collectibles (user_id, emblem_id, season, metadata)
        values (r.user_id, v_badge, 'COPA_JUNGE_7', jsonb_build_object(
          'team', r.team_name,
          'faceit_nickname', r.faceit_nickname,
          'faceit_player_id', r.faceit_player_id
        ))
        on conflict (user_id, emblem_id, season) do nothing;
      end if;
    end;
  end loop;
end;
$$;

commit;
