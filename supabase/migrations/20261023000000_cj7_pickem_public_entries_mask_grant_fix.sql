-- Migration: 20261023000000_cj7_pickem_public_entries_mask_grant_fix.sql
-- Bug (E2E 2026-10-22): public.cj7_pickem_public_entries chama
-- cj7_private.mask_open_round_picks(jsonb), mas anon e authenticated não têm EXECUTE
-- nessa função (revoke em 20261022130000) e anon nem tem USAGE em cj7_private.
-- Em PostgreSQL, funções chamadas dentro de uma view são checadas com o papel de quem
-- consulta a view, então TODA leitura da view falha com 42501 / HTTP 401
-- ("permission denied for function mask_open_round_picks"), logado ou não.
-- Impacto em produção: ranking público do Pick'em e odds da comunidade (aba Partidas).
--
-- Correção: wrapper SECURITY DEFINER no schema public (só mascara o jsonb recebido,
-- não lê tabelas), com EXECUTE para anon/authenticated, e a view passa a usá-lo.
-- Definição da view idêntica à de 20261022130000, trocando apenas a função.

create or replace function public.cj7_pickem_mask_open_round_picks(p_group jsonb)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, cj7_private
as $$
  select cj7_private.mask_open_round_picks(p_group)
$$;
revoke all on function public.cj7_pickem_mask_open_round_picks(jsonb) from public;
grant execute on function public.cj7_pickem_mask_open_round_picks(jsonb) to anon, authenticated;

create or replace view public.cj7_pickem_public_entries with (security_barrier=true) as
  select entries.username,
    case when statement_timestamp() >= settings.playoff_pick_deadline then entries.picks
      else jsonb_build_object(
        'group', public.cj7_pickem_mask_open_round_picks(entries.picks -> 'group'),
        'groupTieOrder', coalesce(entries.picks -> 'groupTieOrder', '[]'::jsonb),
        'playoffs', jsonb_build_object('semifinal1', null, 'semifinal2', null, 'champion', null)
      )
    end as picks,
    entries.updated_at
  from public.cj7_pickem_entries entries
  cross join public.cj7_pickem_settings settings
  where settings.id is true
    and (
      statement_timestamp() >= timestamptz '2026-10-18T19:00:00-03:00'
      or exists (
        select 1 from public.fantasy_rounds r
        where r.season = 'CJ7' and (clock_timestamp() >= r.deadline)
      )
    );

notify pgrst, 'reload schema';
