-- Rating Léo (padrão SiteStats). Não é o snapshot rating-leo-cj7-v1 nem /stats.
-- Escrita só pela função sitestats_ingest. Leitura pública do JSON já publicado.

create table if not exists public.sitestats_maps (
  source_file text primary key check (
    char_length(source_file) between 3 and 300
    and source_file !~ '[[:cntrl:]\\/]'
  ),
  seed jsonb not null,
  details jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.sitestats_maps is
  'Mapas do Rating Léo no padrão SiteStats. Upsert por source_file. Separado de cj7-rating-leo.';

alter table public.sitestats_maps enable row level security;

drop policy if exists sitestats_maps_public_read on public.sitestats_maps;
create policy sitestats_maps_public_read
  on public.sitestats_maps
  for select
  to anon, authenticated
  using (true);

revoke all on table public.sitestats_maps from public, anon, authenticated;
grant select on table public.sitestats_maps to anon, authenticated, service_role;

create or replace function public.sitestats_ingest(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  src text;
  seed jsonb;
  details jsonb;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'payload' using errcode = '22023';
  end if;
  if octet_length(payload::text) > 6000000 then
    raise exception 'payload grande' using errcode = '22023';
  end if;
  if payload->>'schema' is distinct from 'sitestats-map-v58' then
    raise exception 'schema' using errcode = '22023';
  end if;
  seed := payload->'seed';
  details := payload->'details';
  if jsonb_typeof(details) = 'null' then
    details := null;
  end if;
  if seed is null or jsonb_typeof(seed) <> 'object' then
    raise exception 'seed' using errcode = '22023';
  end if;
  if jsonb_typeof(seed->'players') is distinct from 'array' then
    raise exception 'players' using errcode = '22023';
  end if;
  src := seed->>'sourceFile';
  if src is null or char_length(src) not between 3 and 300 or src ~ '[[:cntrl:]\\/]' then
    raise exception 'sourceFile' using errcode = '22023';
  end if;
  if details is not null and jsonb_typeof(details) <> 'object' then
    raise exception 'details' using errcode = '22023';
  end if;
  if details is not null and details->>'sourceFile' is not null and details->>'sourceFile' is distinct from src then
    raise exception 'details sourceFile' using errcode = '22023';
  end if;

  insert into public.sitestats_maps (source_file, seed, details, updated_at)
  values (src, seed, details, now())
  on conflict (source_file) do update
    set seed = excluded.seed,
        details = excluded.details,
        updated_at = now();

  return jsonb_build_object('ok', true, 'sourceFile', src);
end;
$$;

revoke all on function public.sitestats_ingest(jsonb) from public, anon, authenticated;
grant execute on function public.sitestats_ingest(jsonb) to service_role;
