-- CJ-002: Tabela de persistência durável e idempotente para eventos de Webhook da FACEIT.
-- Migration aditiva para armazenar cada evento aceito (202) recebido via webhook.
-- Apenas acessível pelo service_role (RLS ativo, anon e authenticated revogados).

begin;

create table if not exists public.faceit_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  event_type text not null,
  match_id text,
  edition text not null default 'COPA_JUNGE_7',
  payload jsonb not null,
  payload_sha256 text not null,
  status text not null default 'queued' check (
    status in ('queued', 'quarantined', 'processed', 'ignored_duplicate', 'failed')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  received_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint uq_faceit_webhook_events_event_id unique (event_id)
);

-- Índices para buscas rápidas, deduplicação e processamento do worker
create index if not exists idx_faceit_webhook_events_event_id
  on public.faceit_webhook_events (event_id);

create index if not exists idx_faceit_webhook_events_match_id
  on public.faceit_webhook_events (match_id)
  where match_id is not null;

create index if not exists idx_faceit_webhook_events_status
  on public.faceit_webhook_events (status, received_at);

create index if not exists idx_faceit_webhook_events_event_type
  on public.faceit_webhook_events (event_type);

-- Segurança: RLS estrito e revogação de acessos públicos/anônimos/autenticados
alter table public.faceit_webhook_events enable row level security;
alter table public.faceit_webhook_events force row level security;

revoke all on table public.faceit_webhook_events from public, anon, authenticated;
grant all on table public.faceit_webhook_events to service_role;

comment on table public.faceit_webhook_events is 'Eventos de webhook da FACEIT persistidos com idempotência via service_role (CJ-002).';

commit;
