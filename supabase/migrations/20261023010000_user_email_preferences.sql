-- Preferência geral "Receber e-mails do Copa Junge" (novidades e lembretes de rodada).
-- Aditiva: nova tabela + RLS (dono lê/altera só a própria linha) + trigger que grava a escolha do cadastro
-- (raw_user_meta_data.marketing_email_opt_in) já no INSERT em auth.users, mesmo com confirmação de e-mail pendente.
-- Independente da preferência do Apostuca (apostuca_email_preferences*). NÃO aplicada automaticamente.

create table if not exists public.user_email_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  marketing_email boolean not null default false,
  marketing_email_consent_at timestamptz,
  marketing_email_consent_version text,
  marketing_email_source text not null default 'account' check (marketing_email_source in ('signup','account','backfill')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_email_preferences enable row level security;

drop policy if exists "user_email_preferences_select_own" on public.user_email_preferences;
create policy "user_email_preferences_select_own" on public.user_email_preferences
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "user_email_preferences_insert_own" on public.user_email_preferences;
create policy "user_email_preferences_insert_own" on public.user_email_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "user_email_preferences_update_own" on public.user_email_preferences;
create policy "user_email_preferences_update_own" on public.user_email_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.user_email_preferences from anon;
grant select, insert, update on public.user_email_preferences to authenticated;

-- Carimba consentimento/updated_at no servidor (o cliente não escolhe o horário).
create or replace function public.user_email_preferences_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.marketing_email is distinct from old.marketing_email then
    new.marketing_email_consent_at := case when new.marketing_email then now() else null end;
    if not new.marketing_email then new.marketing_email_consent_version := null; end if;
  else
    new.marketing_email_consent_at := old.marketing_email_consent_at;
  end if;
  return new;
end $$;

drop trigger if exists user_email_preferences_stamp on public.user_email_preferences;
create trigger user_email_preferences_stamp before insert or update on public.user_email_preferences
  for each row execute function public.user_email_preferences_stamp();

-- Escolha do cadastro: grava no momento do signUp (antes da confirmação do e-mail).
create or replace function public.user_email_preferences_from_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_email_preferences (user_id, marketing_email, marketing_email_consent_version, marketing_email_source)
  values (
    new.id,
    coalesce((new.raw_user_meta_data ->> 'marketing_email_opt_in')::boolean, false),
    case when coalesce((new.raw_user_meta_data ->> 'marketing_email_opt_in')::boolean, false)
      then coalesce(new.raw_user_meta_data ->> 'marketing_email_consent_version', 'cj-email-v1') end,
    'signup'
  )
  on conflict (user_id) do nothing;
  return new;
exception when others then
  -- Nunca bloquear o cadastro por causa da preferência.
  return new;
end $$;

revoke all on function public.user_email_preferences_from_signup() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_email_preferences on auth.users;
create trigger on_auth_user_created_email_preferences after insert on auth.users
  for each row execute function public.user_email_preferences_from_signup();

-- Backfill: contas já existentes que marcaram a opção no cadastro (metadata) antes desta migration.
insert into public.user_email_preferences (user_id, marketing_email, marketing_email_consent_version, marketing_email_source)
select u.id, true, coalesce(u.raw_user_meta_data ->> 'marketing_email_consent_version', 'cj-email-v1'), 'backfill'
from auth.users u
where (u.raw_user_meta_data ->> 'marketing_email_opt_in') = 'true'
on conflict (user_id) do nothing;
