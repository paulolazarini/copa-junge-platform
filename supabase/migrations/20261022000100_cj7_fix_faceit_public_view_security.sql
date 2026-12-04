-- Migration: 20261022000100_cj7_fix_faceit_public_view_security.sql
-- Descrição: Remove leitura pública da tabela public.user_faceit_profiles para proteger raw_userinfo.
--            Expõe apenas os campos públicos (user_id, faceit_player_id, faceit_nickname, faceit_avatar_url)
--            através de view com security barrier e RPC security definer.
--            Revoga permissão de execução de unlink_faceit_account para PUBLIC e anon.

begin;

-- 1. Remover a política permissiva na tabela base
drop policy if exists "Public can view linked faceit badges" on public.user_faceit_profiles;

-- 2. Garantir que apenas o próprio usuário ou service_role leiam a tabela base
-- (A policy "Users can view own faceit profile" já existe para auth.uid() = user_id)

-- 3. Criar view pública expondo estritamente as colunas seguras
create or replace view public.public_user_faceit_profiles
with (security_barrier = true) as
select
  user_id,
  faceit_player_id,
  faceit_nickname,
  faceit_avatar_url,
  linked_at
from public.user_faceit_profiles;

-- Permitir leitura da view por anônimos e autenticados
grant select on public.public_user_faceit_profiles to anon, authenticated, service_role;

-- 4. Função RPC Security Definer alternativa para consulta de badges/perfis públicos
create or replace function public.get_public_faceit_profile(
  p_user_id uuid default null,
  p_faceit_player_id text default null
)
returns table (
  user_id uuid,
  faceit_player_id text,
  faceit_nickname text,
  faceit_avatar_url text,
  linked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    u.user_id,
    u.faceit_player_id,
    u.faceit_nickname,
    u.faceit_avatar_url,
    u.linked_at
  from public.user_faceit_profiles u
  where (p_user_id is null or u.user_id = p_user_id)
    and (p_faceit_player_id is null or u.faceit_player_id = p_faceit_player_id)
  limit 1;
$$;

grant execute on function public.get_public_faceit_profile(uuid, text) to anon, authenticated, service_role;

-- 5. Revogar EXECUTE em unlink_faceit_account para PUBLIC e anon, mantendo apenas authenticated e service_role
revoke execute on function public.unlink_faceit_account() from public;
revoke execute on function public.unlink_faceit_account() from anon;
grant execute on function public.unlink_faceit_account() to authenticated, service_role;

commit;
