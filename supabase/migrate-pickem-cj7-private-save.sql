create schema if not exists cj7_private;
revoke all on schema cj7_private from public, anon, authenticated;
grant usage on schema cj7_private to authenticated;

do $$
begin
  if to_regprocedure('public.cj7_pickem_save(jsonb)') is not null
     and to_regprocedure('cj7_private.cj7_pickem_save_core(jsonb)') is null then
    execute 'alter function public.cj7_pickem_save(jsonb) set schema cj7_private';
    execute 'alter function cj7_private.cj7_pickem_save(jsonb) rename to cj7_pickem_save_core';
  end if;
end;
$$;

revoke all on function cj7_private.cj7_pickem_save_core(jsonb) from public, anon, authenticated;
grant execute on function cj7_private.cj7_pickem_save_core(jsonb) to authenticated;

create or replace function public.cj7_pickem_save(p_picks jsonb)
returns jsonb
language sql
security invoker
set search_path = pg_catalog, public
as $$
  select cj7_private.cj7_pickem_save_core(p_picks);
$$;
revoke all on function public.cj7_pickem_save(jsonb) from public, anon;
grant execute on function public.cj7_pickem_save(jsonb) to authenticated;
