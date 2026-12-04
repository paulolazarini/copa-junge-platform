-- CJ-002 (E2/E5): Private FACEIT integration staging schema (inbox, observations, candidates, publications).
-- Strictly additive and private: no public or authenticated direct access, no automated financial settlement.

begin;

create schema if not exists cj7_faceit_private;
revoke all on schema cj7_faceit_private from public, anon, authenticated;

-- 1. Durable inbox & job queue for webhook / polling / manual triggers
create table if not exists cj7_faceit_private.inbox_events (
  id uuid primary key default gen_random_uuid(),
  edition text not null default 'COPA_JUNGE_7' check (edition = 'COPA_JUNGE_7'),
  source text not null check (source in ('webhook', 'poll', 'manual')),
  event_type text not null,
  provider_event_id text,
  match_id text,
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  sanitized_payload jsonb not null,
  sanitized_fields text[] not null default array[]::text[],
  state text not null default 'queued' check (
    state in ('queued', 'leased', 'processed', 'quarantined', 'blocked_auth', 'ignored_duplicate')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts >= 1),
  next_attempt_at timestamptz not null default clock_timestamp(),
  lease_owner text,
  lease_token uuid,
  lease_expires_at timestamptz,
  correlation_id text not null,
  last_error text,
  received_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (edition, source, event_type, payload_sha256)
);

create index if not exists cj7_faceit_inbox_queue_idx
  on cj7_faceit_private.inbox_events (state, next_attempt_at)
  where state in ('queued', 'leased');

-- 2. Immutable provider observations (raw sanitized + semantic hash)
create table if not exists cj7_faceit_private.observations (
  id uuid primary key default gen_random_uuid(),
  edition text not null default 'COPA_JUNGE_7' check (edition = 'COPA_JUNGE_7'),
  match_id text not null check (length(btrim(match_id)) between 1 and 200),
  endpoint text not null check (length(btrim(endpoint)) > 0),
  source_kind text not null default 'faceit-data-api-v4' check (
    source_kind in ('faceit-data-api-v4', 'faceit-public-scoreboard', 'cj7-demo-parser')
  ),
  provider_version integer,
  provider_finished_at timestamptz,
  collected_at timestamptz not null default clock_timestamp(),
  raw_sha256 text not null check (raw_sha256 ~ '^[a-f0-9]{64}$'),
  semantic_sha256 text not null check (semantic_sha256 ~ '^[a-f0-9]{64}$'),
  adapter_version text not null,
  identity_map_version text not null,
  rules_version text not null,
  sanitized_raw jsonb not null,
  sanitized_fields text[] not null default array[]::text[],
  unique (edition, match_id, endpoint, semantic_sha256)
);

-- 3. Monotonic candidates per room & domain with deterministic alert gate (CJD-004)
create table if not exists cj7_faceit_private.candidates (
  id uuid primary key default gen_random_uuid(),
  edition text not null default 'COPA_JUNGE_7' check (edition = 'COPA_JUNGE_7'),
  match_id text not null check (length(btrim(match_id)) between 1 and 200),
  fixture_id text,
  fantasy_match_key text,
  domain text not null check (
    domain in ('match-results', 'stats', 'official-rating', 'pastola', 'demo-leo', 'standings')
  ),
  version integer not null check (version >= 1),
  predecessor_version integer check (predecessor_version is null or predecessor_version < version),
  observation_id uuid references cj7_faceit_private.observations(id) on delete restrict,
  raw_sha256 text not null check (raw_sha256 ~ '^[a-f0-9]{64}$'),
  semantic_sha256 text not null check (semantic_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null check (
    status in (
      'discovered',
      'fetching',
      'incomplete',
      'validated-no-alerts',
      'needs-manual-review',
      'published',
      'rejected',
      'superseded',
      'blocked'
    )
  ),
  normalized_payload jsonb not null,
  coverage jsonb not null default '{}'::jsonb,
  alerts jsonb not null default '[]'::jsonb check (jsonb_typeof(alerts) = 'array'),
  policy_version text not null default 'cj-002-p2-v1',
  decision_mode text check (decision_mode in ('auto', 'manual')),
  decided_by text,
  decision_reason text,
  resolved_alerts jsonb not null default '[]'::jsonb check (jsonb_typeof(resolved_alerts) = 'array'),
  decided_semantic_sha256 text check (
    decided_semantic_sha256 is null or decided_semantic_sha256 ~ '^[a-f0-9]{64}$'
  ),
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (edition, match_id, domain, version),
  -- CJD-004 gate enforcement at database level:
  -- 1) 'validated-no-alerts' requires zero alerts;
  -- 2) 'published' requires either (decision_mode='auto' and zero alerts)
  --    or (decision_mode='manual' and decided_semantic_sha256 = semantic_sha256 and reviewer reason).
  constraint cj7_faceit_candidates_cjd004_gate check (
    (status <> 'validated-no-alerts' or jsonb_array_length(alerts) = 0)
    and (
      status <> 'published'
      or (
        decision_mode = 'auto'
        and jsonb_array_length(alerts) = 0
        and decided_semantic_sha256 = semantic_sha256
      )
      or (
        decision_mode = 'manual'
        and decided_semantic_sha256 = semantic_sha256
        and coalesce(length(btrim(decided_by)), 0) >= 2
        and coalesce(length(btrim(decision_reason)), 0) >= 5
      )
    )
  )
);

create index if not exists cj7_faceit_candidates_lookup_idx
  on cj7_faceit_private.candidates (edition, match_id, domain, status);

-- 4. Publication manifests and per-destination receipts
create table if not exists cj7_faceit_private.publications (
  id uuid primary key default gen_random_uuid(),
  edition text not null default 'COPA_JUNGE_7' check (edition = 'COPA_JUNGE_7'),
  match_id text not null check (length(btrim(match_id)) between 1 and 200),
  domain text not null check (
    domain in ('match-results', 'stats', 'official-rating', 'pastola', 'demo-leo', 'standings')
  ),
  candidate_id uuid not null references cj7_faceit_private.candidates(id) on delete restrict,
  candidate_version integer not null check (candidate_version >= 1),
  semantic_sha256 text not null check (semantic_sha256 ~ '^[a-f0-9]{64}$'),
  decision_mode text not null check (decision_mode in ('auto', 'manual')),
  policy_version text not null,
  validator_version text not null,
  official_rating_sha256 text check (
    official_rating_sha256 is null or official_rating_sha256 ~ '^[a-f0-9]{64}$'
  ),
  manifest jsonb not null,
  receipts jsonb not null default '{}'::jsonb,
  published_at timestamptz not null default clock_timestamp(),
  unique (edition, match_id, domain, candidate_version)
);

-- Enable & force RLS on all staging tables; deny all access to public/anon/authenticated
alter table cj7_faceit_private.inbox_events enable row level security;
alter table cj7_faceit_private.inbox_events force row level security;
revoke all on table cj7_faceit_private.inbox_events from public, anon, authenticated;

alter table cj7_faceit_private.observations enable row level security;
alter table cj7_faceit_private.observations force row level security;
revoke all on table cj7_faceit_private.observations from public, anon, authenticated;

alter table cj7_faceit_private.candidates enable row level security;
alter table cj7_faceit_private.candidates force row level security;
revoke all on table cj7_faceit_private.candidates from public, anon, authenticated;

alter table cj7_faceit_private.publications enable row level security;
alter table cj7_faceit_private.publications force row level security;
revoke all on table cj7_faceit_private.publications from public, anon, authenticated;

commit;
