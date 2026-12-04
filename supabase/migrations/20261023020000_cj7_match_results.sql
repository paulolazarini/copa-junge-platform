-- CJ-010 · Resultados oficiais das partidas da CJ7 (NÃO APLICADA — o Paulo aplica).
-- Fonte: pipeline FACEIT (api/faceit.js, webhook + cron) grava via service_role.
-- Leitura pública (anon/authenticated) e Realtime para a Home/hub e o Pick'em.
-- Enquanto esta tabela não existir, o site usa modules/cj7-match-results.js (fallback).

create table if not exists public.cj7_match_results (
  fixture_id       text primary key,                 -- 'r1-1' (mesmo id de cj7-match-results.js)
  match_key        text generated always as (upper(replace(fixture_id, '-', '-M'))) stored, -- 'R1-M1'
  edition          text not null default 'COPA_JUNGE_7',
  round            smallint not null check (round between 1 and 20),
  team_a           text not null,
  team_b           text not null,
  status           text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'canceled')),
  score_a          smallint check (score_a >= 0),     -- mapas vencidos (série)
  score_b          smallint check (score_b >= 0),
  winner           text,                              -- id do time, 'draw' ou null
  maps             jsonb not null default '[]'::jsonb,-- [{index, map, score:[a,b]}]
  faceit_match_id  text unique,
  faceit_url       text,
  finished_at      timestamptz,
  semantic_sha256  text,
  version          integer not null default 1,
  source           text not null default 'faceit-pipeline',
  updated_at       timestamptz not null default now()
);

comment on table public.cj7_match_results is 'CJ7: resultado oficial por partida. Escrita só via service_role (pipeline FACEIT).';

create index if not exists cj7_match_results_round_idx on public.cj7_match_results (round);

create or replace function public.cj7_match_results_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists cj7_match_results_touch on public.cj7_match_results;
create trigger cj7_match_results_touch before update on public.cj7_match_results
  for each row execute function public.cj7_match_results_touch();

alter table public.cj7_match_results enable row level security;

-- Leitura pública.
drop policy if exists cj7_match_results_public_read on public.cj7_match_results;
create policy cj7_match_results_public_read on public.cj7_match_results
  for select to anon, authenticated using (true);

-- Sem políticas de insert/update/delete: só service_role (que ignora RLS) escreve.
revoke insert, update, delete on public.cj7_match_results from anon, authenticated;
grant select on public.cj7_match_results to anon, authenticated;

-- Realtime.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cj7_match_results'
     ) then
    alter publication supabase_realtime add table public.cj7_match_results;
  end if;
end $$;
