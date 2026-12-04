-- CJ-004: Native Copa Junge Polls (MVP & PTW) — Database schema, RLS, HUD API key store, and RPCs.
-- Contract reference: docs/api/polls-api.md

begin;

create extension if not exists pgcrypto;

create schema if not exists cj7_polls_private;
revoke all on schema cj7_polls_private from public, anon, authenticated;

-- 1. Private HUD API keys, idempotency cache, and rate limit buckets
create table if not exists cj7_polls_private.hud_api_keys (
  key_hash text primary key check (key_hash ~ '^[a-f0-9]{64}$'),
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp()
);

insert into cj7_polls_private.hud_api_keys (key_hash, label, active)
values ('cd3e1140aea97ffb0200bb3c95fec0aef0b19540b1129acf39c6a68be8fd63d4', 'default-hud-key', true)
on conflict (key_hash) do update
  set label = excluded.label,
      active = true;

create table if not exists cj7_polls_private.idempotency_keys (
  idempotency_key text primary key check (length(btrim(idempotency_key)) between 1 and 128),
  poll_id text not null,
  response jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists cj7_polls_private.rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  request_count integer not null default 1 check (request_count >= 1),
  primary key (bucket_key, window_start)
);

alter table cj7_polls_private.hud_api_keys enable row level security;
alter table cj7_polls_private.hud_api_keys force row level security;
revoke all on table cj7_polls_private.hud_api_keys from public, anon, authenticated;

alter table cj7_polls_private.idempotency_keys enable row level security;
alter table cj7_polls_private.idempotency_keys force row level security;
revoke all on table cj7_polls_private.idempotency_keys from public, anon, authenticated;

alter table cj7_polls_private.rate_limits enable row level security;
alter table cj7_polls_private.rate_limits force row level security;
revoke all on table cj7_polls_private.rate_limits from public, anon, authenticated;

-- 2. Public Poll Tables (access governed strictly via RLS + SECURITY DEFINER RPCs)
create table if not exists public.cj7_polls (
  poll_id text primary key check (poll_id ~ '^[a-zA-Z0-9_-]{6,36}$'),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  type text not null default 'mvp' check (type in ('mvp', 'ptw', 'custom')),
  status text not null default 'open' check (status in ('open', 'closed')),
  hide_results_until_closed boolean not null default true,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default clock_timestamp(),
  deadline_at timestamptz not null,
  closed_at timestamptz
);

create index if not exists cj7_polls_created_idx on public.cj7_polls (created_at desc);
create index if not exists cj7_polls_type_idx on public.cj7_polls (type, created_at desc);

create table if not exists public.cj7_poll_options (
  poll_id text not null references public.cj7_polls(poll_id) on delete cascade,
  option_id text not null check (option_id ~ '^opt_[0-9]+$'),
  option_index integer not null check (option_index >= 0 and option_index < 60),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  primary key (poll_id, option_id),
  unique (poll_id, option_index)
);

create table if not exists public.cj7_poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id text not null references public.cj7_polls(poll_id) on delete cascade,
  option_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) >= 1),
  email_prefix text,
  steam_id text,
  voted_at timestamptz not null default clock_timestamp(),
  unique (poll_id, user_id),
  foreign key (poll_id, option_id) references public.cj7_poll_options(poll_id, option_id) on delete cascade
);

create index if not exists cj7_poll_votes_poll_option_idx on public.cj7_poll_votes (poll_id, option_id);
create index if not exists cj7_poll_votes_user_idx on public.cj7_poll_votes (user_id, voted_at desc);

alter table public.cj7_polls enable row level security;
alter table public.cj7_polls force row level security;
revoke all on table public.cj7_polls from public, anon, authenticated;

alter table public.cj7_poll_options enable row level security;
alter table public.cj7_poll_options force row level security;
revoke all on table public.cj7_poll_options from public, anon, authenticated;

alter table public.cj7_poll_votes enable row level security;
alter table public.cj7_poll_votes force row level security;
revoke all on table public.cj7_poll_votes from public, anon, authenticated;

-- 3. Private helpers for HUD key verification and snapshot construction
create or replace function cj7_polls_private.verify_hud_api_key(p_api_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, cj7_polls_private, extensions
as $$
declare
  v_trimmed text := nullif(btrim(coalesce(p_api_key, '')), '');
  v_hash text;
begin
  if v_trimmed is null then
    return false;
  end if;
  v_hash := encode(digest(convert_to(v_trimmed, 'UTF8'), 'sha256'), 'hex');
  return exists (
    select 1
    from cj7_polls_private.hud_api_keys k
    where k.active is true
      and (k.key_hash = v_hash or (v_trimmed ~ '^[a-f0-9]{64}$' and k.key_hash = lower(v_trimmed)))
  );
end;
$$;
revoke all on function cj7_polls_private.verify_hud_api_key(text) from public, anon, authenticated;

create or replace function cj7_polls_private.is_admin_user(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_email text;
  v_meta jsonb;
begin
  if p_user_id is null then
    return false;
  end if;
  select lower(btrim(coalesce(u.email, ''))), coalesce(u.raw_user_meta_data, '{}'::jsonb)
  into v_email, v_meta
  from auth.users u
  where u.id = p_user_id;
  if not found then
    return false;
  end if;
  return (
    coalesce((v_meta->>'is_admin')::boolean, false) is true
    or lower(coalesce(v_meta->>'role', '')) = 'admin'
    or v_email in ('admin@example.com', 'admin@example.com')
  );
end;
$$;
revoke all on function cj7_polls_private.is_admin_user(uuid) from public, anon, authenticated;

create or replace function cj7_polls_private.generate_poll_id()
returns text
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_candidate text;
begin
  loop
    v_candidate := 'cj7' || substr(encode(gen_random_bytes(5), 'hex'), 1, 6);
    exit when not exists (select 1 from public.cj7_polls where poll_id = v_candidate);
  end loop;
  return v_candidate;
end;
$$;
revoke all on function cj7_polls_private.generate_poll_id() from public, anon, authenticated;

create or replace function cj7_polls_private.build_poll_snapshot(
  p_poll_id text,
  p_is_privileged boolean default false,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_poll public.cj7_polls%rowtype;
  v_now timestamptz := clock_timestamp();
  v_effective_status text;
  v_effective_closed_at timestamptz;
  v_results_hidden boolean;
  v_total_votes integer;
  v_max_votes integer;
  v_leader_ids jsonb := '[]'::jsonb;
  v_options jsonb := '[]'::jsonb;
  v_my_vote jsonb := null;
  v_has_user boolean := (p_user_id is not null);
begin
  select * into v_poll
  from public.cj7_polls
  where poll_id = p_poll_id;

  if not found then
    return null;
  end if;

  if v_poll.status = 'closed' or v_now >= v_poll.deadline_at then
    v_effective_status := 'closed';
    v_effective_closed_at := coalesce(v_poll.closed_at, v_poll.deadline_at);
  else
    v_effective_status := 'open';
    v_effective_closed_at := null;
  end if;

  v_results_hidden := (
    v_effective_status = 'open'
    and v_poll.hide_results_until_closed is true
    and coalesce(p_is_privileged, false) is false
  );

  select count(*)::integer into v_total_votes
  from public.cj7_poll_votes
  where poll_id = p_poll_id;

  with opt_counts as (
    select
      o.option_id,
      o.option_index,
      o.label,
      count(v.id)::integer as vote_count
    from public.cj7_poll_options o
    left join public.cj7_poll_votes v
      on v.poll_id = o.poll_id and v.option_id = o.option_id
    where o.poll_id = p_poll_id
    group by o.option_id, o.option_index, o.label
    order by o.option_index asc
  )
  select
    coalesce(max(vote_count), 0),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', option_id,
          'index', option_index,
          'label', label,
          'voteCount', case when v_results_hidden then null else to_jsonb(vote_count) end,
          'percentage', case
            when v_results_hidden then null
            when v_total_votes = 0 then to_jsonb(0)
            else to_jsonb(round((vote_count::numeric * 100.0) / v_total_votes, 1))
          end
        )
        order by option_index asc
      ),
      '[]'::jsonb
    )
  into v_max_votes, v_options
  from opt_counts;

  if not v_results_hidden and v_total_votes > 0 and v_max_votes > 0 then
    with opt_counts as (
      select
        o.option_id,
        o.option_index,
        count(v.id)::integer as vote_count
      from public.cj7_poll_options o
      left join public.cj7_poll_votes v
        on v.poll_id = o.poll_id and v.option_id = o.option_id
      where o.poll_id = p_poll_id
      group by o.option_id, o.option_index
    )
    select coalesce(jsonb_agg(option_id order by option_index asc), '[]'::jsonb)
    into v_leader_ids
    from opt_counts
    where vote_count = v_max_votes;
  end if;

  if v_has_user then
    select jsonb_build_object(
      'optionId', v.option_id,
      'votedAt', to_char(v.voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
    into v_my_vote
    from public.cj7_poll_votes v
    where v.poll_id = p_poll_id and v.user_id = p_user_id;
  end if;

  return jsonb_build_object(
    'pollId', v_poll.poll_id,
    'pollUrl', 'https://copajunge.games/v/' || v_poll.poll_id,
    'canonicalUrl', 'https://www.copajunge.games/v/' || v_poll.poll_id,
    'title', v_poll.title,
    'type', v_poll.type,
    'status', v_effective_status,
    'hideResultsUntilClosed', v_poll.hide_results_until_closed,
    'resultsHidden', v_results_hidden,
    'createdAt', to_char(v_poll.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'deadlineAt', to_char(v_poll.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'closedAt', case
      when v_effective_closed_at is null then null
      else to_char(v_effective_closed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    end,
    'serverNow', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'totalVotes', v_total_votes,
    'leaderOptionIds', v_leader_ids,
    'options', v_options,
    'metadata', v_poll.metadata
  ) || case when v_has_user then jsonb_build_object('myVote', v_my_vote) else '{}'::jsonb end;
end;
$$;
revoke all on function cj7_polls_private.build_poll_snapshot(text, boolean, uuid) from public, anon, authenticated;

-- 4. Public RPCs

-- 4.1 Create Poll (HUD POST /api/polls)
create or replace function public.cj7_polls_create(
  p_payload jsonb,
  p_api_key text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_idem text := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  v_cached jsonb;
  v_title text;
  v_type text;
  v_duration integer;
  v_deadline timestamptz;
  v_hide boolean;
  v_metadata jsonb;
  v_options jsonb;
  v_opt_count integer;
  v_poll_id text;
  v_idx integer;
  v_item jsonb;
  v_label text;
  v_seen_labels text[] := array[]::text[];
  v_snapshot jsonb;
begin
  if not (cj7_polls_private.verify_hud_api_key(p_api_key) or cj7_polls_private.is_admin_user(auth.uid())) then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 401,
      'error', jsonb_build_object('code', 'INVALID_API_KEY', 'message', 'Chave de API ausente ou inválida.', 'details', null)
    );
  end if;

  if v_idem is not null then
    select response into v_cached
    from cj7_polls_private.idempotency_keys
    where idempotency_key = v_idem;
    if found then
      return v_cached;
    end if;
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 400,
      'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'Payload JSON inválido.', 'details', null)
    );
  end if;

  v_title := btrim(coalesce(p_payload->>'title', ''));
  if char_length(v_title) < 3 or char_length(v_title) > 160 then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 400,
      'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'O título deve ter entre 3 e 160 caracteres.', 'details', null)
    );
  end if;

  v_type := coalesce(nullif(btrim(p_payload->>'type'), ''), 'mvp');
  if v_type not in ('mvp', 'ptw', 'custom') then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 400,
      'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'Tipo de enquete inválido (use mvp, ptw ou custom).', 'details', null)
    );
  end if;

  v_options := p_payload->'options';
  if v_options is null or jsonb_typeof(v_options) <> 'array' then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 400,
      'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'A lista de opções é obrigatória.', 'details', null)
    );
  end if;

  v_opt_count := jsonb_array_length(v_options);
  if v_opt_count < 2 or v_opt_count > 60 then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 400,
      'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'A enquete deve ter entre 2 e 60 opções.', 'details', null)
    );
  end if;

  if p_payload ? 'deadlineAt' and p_payload->'deadlineAt' is not null and jsonb_typeof(p_payload->'deadlineAt') <> 'null' then
    begin
      if jsonb_typeof(p_payload->'deadlineAt') = 'number' then
        v_deadline := to_timestamp((p_payload->>'deadlineAt')::double precision / 1000.0);
      else
        v_deadline := (p_payload->>'deadlineAt')::timestamptz;
      end if;
    exception when others then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 400,
        'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'deadlineAt inválido.', 'details', null)
      );
    end;
    if v_deadline <= v_now then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 400,
        'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'deadlineAt deve estar no futuro.', 'details', null)
      );
    end if;
  else
    if p_payload ? 'durationSeconds' and p_payload->'durationSeconds' is not null and jsonb_typeof(p_payload->'durationSeconds') <> 'null' then
      if jsonb_typeof(p_payload->'durationSeconds') <> 'number' then
        return jsonb_build_object(
          'success', false,
          'httpStatus', 400,
          'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'durationSeconds inválido.', 'details', null)
        );
      end if;
      v_duration := trunc((p_payload->>'durationSeconds')::numeric)::integer;
      if v_duration < 60 or v_duration > 604800 then
        return jsonb_build_object(
          'success', false,
          'httpStatus', 400,
          'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'durationSeconds deve estar entre 60 e 604800 segundos.', 'details', null)
        );
      end if;
    else
      v_duration := case when v_type = 'ptw' then 72000 else 300 end;
    end if;
    v_deadline := v_now + make_interval(secs => v_duration);
  end if;

  if p_payload ? 'hideResultsUntilClosed' and jsonb_typeof(p_payload->'hideResultsUntilClosed') = 'boolean' then
    v_hide := (p_payload->>'hideResultsUntilClosed')::boolean;
  else
    v_hide := true;
  end if;

  if p_payload ? 'metadata' and jsonb_typeof(p_payload->'metadata') = 'object' then
    v_metadata := p_payload->'metadata';
  else
    v_metadata := '{}'::jsonb;
  end if;

  -- Validate options before inserting
  for v_idx in 0 .. (v_opt_count - 1) loop
    v_item := v_options->v_idx;
    if jsonb_typeof(v_item) = 'string' then
      v_label := btrim(v_item #>> '{}');
    elsif jsonb_typeof(v_item) = 'object' then
      v_label := btrim(coalesce(v_item->>'label', ''));
    else
      v_label := '';
    end if;

    if char_length(v_label) < 1 or char_length(v_label) > 120 then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 400,
        'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'Cada opção deve ter entre 1 e 120 caracteres.', 'details', null)
      );
    end if;

    if lower(v_label) = any(v_seen_labels) then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 400,
        'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'Opções duplicadas não são permitidas.', 'details', null)
      );
    end if;
    v_seen_labels := array_append(v_seen_labels, lower(v_label));
  end loop;

  v_poll_id := cj7_polls_private.generate_poll_id();

  insert into public.cj7_polls (
    poll_id, title, type, status, hide_results_until_closed, metadata, created_at, deadline_at, closed_at
  ) values (
    v_poll_id, v_title, v_type, 'open', v_hide, v_metadata, v_now, v_deadline, null
  );

  for v_idx in 0 .. (v_opt_count - 1) loop
    v_item := v_options->v_idx;
    if jsonb_typeof(v_item) = 'string' then
      v_label := btrim(v_item #>> '{}');
    else
      v_label := btrim(coalesce(v_item->>'label', ''));
    end if;

    insert into public.cj7_poll_options (poll_id, option_id, option_index, label)
    values (v_poll_id, 'opt_' || (v_idx + 1)::text, v_idx, v_label);
  end loop;

  v_snapshot := cj7_polls_private.build_poll_snapshot(v_poll_id, true, null);
  v_cached := jsonb_build_object('success', true, 'httpStatus', 201, 'poll', v_snapshot);

  if v_idem is not null then
    insert into cj7_polls_private.idempotency_keys (idempotency_key, poll_id, response)
    values (v_idem, v_poll_id, v_cached)
    on conflict (idempotency_key) do nothing;
  end if;

  return v_cached;
end;
$$;
revoke all on function public.cj7_polls_create(jsonb, text, text) from public;
grant execute on function public.cj7_polls_create(jsonb, text, text) to anon, authenticated;

-- 4.2 Read Poll Snapshot (GET /api/polls/:pollId)
create or replace function public.cj7_polls_get(
  p_poll_id text,
  p_api_key text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_privileged boolean := cj7_polls_private.verify_hud_api_key(p_api_key) or cj7_polls_private.is_admin_user(v_user_id);
  v_snapshot jsonb;
begin
  if p_poll_id is null or btrim(p_poll_id) = '' then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 404,
      'error', jsonb_build_object('code', 'POLL_NOT_FOUND', 'message', 'Enquete não encontrada.', 'details', null)
    );
  end if;

  v_snapshot := cj7_polls_private.build_poll_snapshot(btrim(p_poll_id), v_is_privileged, v_user_id);
  if v_snapshot is null then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 404,
      'error', jsonb_build_object('code', 'POLL_NOT_FOUND', 'message', 'Enquete não encontrada.', 'details', null)
    );
  end if;

  return jsonb_build_object('success', true, 'httpStatus', 200, 'poll', v_snapshot);
end;
$$;
revoke all on function public.cj7_polls_get(text, text) from public;
grant execute on function public.cj7_polls_get(text, text) to anon, authenticated;

-- 4.3 Close Poll / Update Deadline (PUT /api/polls/:pollId)
create or replace function public.cj7_polls_close(
  p_poll_id text,
  p_payload jsonb default '{}'::jsonb,
  p_api_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_poll public.cj7_polls%rowtype;
  v_now timestamptz := clock_timestamp();
  v_target_status text;
  v_new_deadline timestamptz := null;
  v_snapshot jsonb;
begin
  if not (cj7_polls_private.verify_hud_api_key(p_api_key) or cj7_polls_private.is_admin_user(auth.uid())) then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 401,
      'error', jsonb_build_object('code', 'INVALID_API_KEY', 'message', 'Chave de API ausente ou inválida.', 'details', null)
    );
  end if;

  select * into v_poll
  from public.cj7_polls
  where poll_id = btrim(coalesce(p_poll_id, ''))
  for update;

  if not found then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 404,
      'error', jsonb_build_object('code', 'POLL_NOT_FOUND', 'message', 'Enquete não encontrada.', 'details', null)
    );
  end if;

  if p_payload is not null and jsonb_typeof(p_payload) = 'object' and p_payload ? 'deadlineAt' and p_payload->'deadlineAt' is not null and jsonb_typeof(p_payload->'deadlineAt') <> 'null' then
    begin
      if jsonb_typeof(p_payload->'deadlineAt') = 'number' then
        v_new_deadline := to_timestamp((p_payload->>'deadlineAt')::double precision / 1000.0);
      else
        v_new_deadline := (p_payload->>'deadlineAt')::timestamptz;
      end if;
    exception when others then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 400,
        'error', jsonb_build_object('code', 'INVALID_PAYLOAD', 'message', 'deadlineAt inválido.', 'details', null)
      );
    end;
  end if;

  v_target_status := coalesce(nullif(btrim(p_payload->>'status'), ''), 'closed');
  if (p_payload->>'close') = 'true' or (p_payload->>'action') = 'close' then
    v_target_status := 'closed';
  end if;

  if v_target_status = 'open' and v_new_deadline is not null then
    update public.cj7_polls
    set status = 'open',
        deadline_at = v_new_deadline,
        closed_at = null
    where poll_id = v_poll.poll_id;
  else
    -- Idempotent close: if already closed, preserve original closed_at unless deadlineAt updated
    update public.cj7_polls
    set status = 'closed',
        deadline_at = coalesce(v_new_deadline, deadline_at),
        closed_at = coalesce(closed_at, v_now)
    where poll_id = v_poll.poll_id;
  end if;

  v_snapshot := cj7_polls_private.build_poll_snapshot(v_poll.poll_id, true, null);
  return jsonb_build_object('success', true, 'httpStatus', 200, 'poll', v_snapshot);
end;
$$;
revoke all on function public.cj7_polls_close(text, jsonb, text) from public;
grant execute on function public.cj7_polls_close(text, jsonb, text) to anon, authenticated;

-- 4.4 Cast Authenticated Vote (POST /api/polls/:pollId/vote)
create or replace function public.cj7_polls_vote(
  p_poll_id text,
  p_option_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_claims jsonb := auth.jwt();
  v_is_anon boolean := coalesce((v_claims->>'is_anonymous')::boolean, false);
  v_poll public.cj7_polls%rowtype;
  v_existing_vote public.cj7_poll_votes%rowtype;
  v_now timestamptz := clock_timestamp();
  v_nickname text;
  v_email_prefix text;
  v_steam_id text;
  v_snapshot jsonb;
begin
  if v_user_id is null or v_is_anon then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 401,
      'error', jsonb_build_object('code', 'AUTH_REQUIRED', 'message', 'Entre na sua conta Copa Junge para votar.', 'details', null)
    );
  end if;

  select * into v_poll
  from public.cj7_polls
  where poll_id = btrim(coalesce(p_poll_id, ''));

  if not found then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 404,
      'error', jsonb_build_object('code', 'POLL_NOT_FOUND', 'message', 'Enquete não encontrada.', 'details', null)
    );
  end if;

  -- Check if user already voted in this poll first (409 ALREADY_VOTED)
  select * into v_existing_vote
  from public.cj7_poll_votes
  where poll_id = v_poll.poll_id and user_id = v_user_id;

  if found then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 409,
      'error', jsonb_build_object(
        'code', 'ALREADY_VOTED',
        'message', 'Você já registrou seu voto nesta enquete.',
        'details', jsonb_build_object(
          'myVote', jsonb_build_object(
            'optionId', v_existing_vote.option_id,
            'votedAt', to_char(v_existing_vote.voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          )
        )
      ),
      'myVote', jsonb_build_object(
        'optionId', v_existing_vote.option_id,
        'votedAt', to_char(v_existing_vote.voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
    );
  end if;

  if v_poll.status = 'closed' or v_now >= v_poll.deadline_at then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 410,
      'error', jsonb_build_object('code', 'POLL_CLOSED', 'message', 'Esta enquete já foi encerrada.', 'details', null)
    );
  end if;

  if not exists (
    select 1 from public.cj7_poll_options
    where poll_id = v_poll.poll_id and option_id = btrim(coalesce(p_option_id, ''))
  ) then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 422,
      'error', jsonb_build_object('code', 'INVALID_OPTION', 'message', 'A opção selecionada não pertence a esta enquete.', 'details', null)
    );
  end if;

  select
    coalesce(
      nullif(btrim(u.raw_user_meta_data->>'username'), ''),
      nullif(btrim(u.raw_user_meta_data->>'nickname'), ''),
      nullif(split_part(coalesce(u.email, v_claims->>'email', ''), '@', 1), '')
    ),
    nullif(split_part(coalesce(u.email, v_claims->>'email', ''), '@', 1), ''),
    nullif(btrim(coalesce(u.raw_user_meta_data->>'steam_id', u.raw_user_meta_data->>'steamid', '')), '')
  into v_nickname, v_email_prefix, v_steam_id
  from auth.users u
  where u.id = v_user_id;

  v_nickname := coalesce(v_nickname, nullif(split_part(coalesce(v_claims->>'email', ''), '@', 1), ''), 'jogador');

  insert into public.cj7_poll_votes (
    poll_id, option_id, user_id, nickname, email_prefix, steam_id, voted_at
  ) values (
    v_poll.poll_id, btrim(p_option_id), v_user_id, v_nickname, v_email_prefix, v_steam_id, v_now
  );

  v_snapshot := cj7_polls_private.build_poll_snapshot(v_poll.poll_id, false, v_user_id);

  return jsonb_build_object(
    'success', true,
    'httpStatus', 200,
    'myVote', jsonb_build_object(
      'optionId', btrim(p_option_id),
      'votedAt', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ),
    'poll', v_snapshot
  );
end;
$$;
revoke all on function public.cj7_polls_vote(text, text) from public;
grant execute on function public.cj7_polls_vote(text, text) to anon, authenticated;

-- 4.5 List Polls (GET /api/polls — Public / Admin / HUD)
create or replace function public.cj7_polls_list(
  p_edition text default null,
  p_type text default null,
  p_api_key text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_privileged boolean := cj7_polls_private.verify_hud_api_key(p_api_key) or cj7_polls_private.is_admin_user(v_user_id);
  v_polls jsonb;
begin
  select coalesce(
    jsonb_agg(
      cj7_polls_private.build_poll_snapshot(p.poll_id, v_is_privileged, v_user_id)
      order by p.created_at desc
    ),
    '[]'::jsonb
  )
  into v_polls
  from public.cj7_polls p
  where (p_edition is null or btrim(p_edition) = '' or coalesce(p.metadata->>'edition', 'COPA_JUNGE_7') = btrim(p_edition))
    and (p_type is null or btrim(p_type) = '' or p.type = btrim(p_type));

  return jsonb_build_object(
    'success', true,
    'httpStatus', 200,
    'polls', v_polls
  );
end;
$$;
revoke all on function public.cj7_polls_list(text, text, text) from public;
grant execute on function public.cj7_polls_list(text, text, text) to anon, authenticated;

-- 4.6 Admin Individual Participation Report (GET /api/polls/:pollId/participants)
create or replace function public.cj7_polls_participants(
  p_poll_id text default null,
  p_edition text default null,
  p_api_key text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, cj7_polls_private
as $$
declare
  v_is_privileged boolean := cj7_polls_private.verify_hud_api_key(p_api_key) or cj7_polls_private.is_admin_user(auth.uid());
  v_clean_poll_id text := nullif(btrim(coalesce(p_poll_id, '')), '');
  v_clean_edition text := nullif(btrim(coalesce(p_edition, '')), '');
  v_participants jsonb := '[]'::jsonb;
  v_user_summary jsonb := '[]'::jsonb;
begin
  if not v_is_privileged then
    return jsonb_build_object(
      'success', false,
      'httpStatus', 403,
      'error', jsonb_build_object('code', 'FORBIDDEN', 'message', 'Permissão de Admin ou X-API-Key necessária.', 'details', null)
    );
  end if;

  if v_clean_poll_id is not null and v_clean_poll_id <> 'all' then
    if not exists (select 1 from public.cj7_polls where poll_id = v_clean_poll_id) then
      return jsonb_build_object(
        'success', false,
        'httpStatus', 404,
        'error', jsonb_build_object('code', 'POLL_NOT_FOUND', 'message', 'Enquete não encontrada.', 'details', null)
      );
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'userId', v.user_id,
        'nickname', v.nickname,
        'emailPrefix', v.email_prefix,
        'steamId', v.steam_id,
        'pollId', v.poll_id,
        'pollTitle', p.title,
        'pollType', p.type,
        'optionId', v.option_id,
        'optionLabel', o.label,
        'votedAt', to_char(v.voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
      order by v.voted_at desc
    ),
    '[]'::jsonb
  )
  into v_participants
  from public.cj7_poll_votes v
  join public.cj7_polls p on p.poll_id = v.poll_id
  join public.cj7_poll_options o on o.poll_id = v.poll_id and o.option_id = v.option_id
  where (v_clean_poll_id is null or v_clean_poll_id = 'all' or v.poll_id = v_clean_poll_id)
    and (v_clean_edition is null or coalesce(p.metadata->>'edition', 'COPA_JUNGE_7') = v_clean_edition);

  with filtered_votes as (
    select
      v.user_id,
      v.nickname,
      v.email_prefix,
      v.steam_id,
      v.poll_id,
      p.title as poll_title,
      p.type as poll_type,
      v.option_id,
      o.label as option_label,
      v.voted_at
    from public.cj7_poll_votes v
    join public.cj7_polls p on p.poll_id = v.poll_id
    join public.cj7_poll_options o on o.poll_id = v.poll_id and o.option_id = v.option_id
    where (v_clean_poll_id is null or v_clean_poll_id = 'all' or v.poll_id = v_clean_poll_id)
      and (v_clean_edition is null or coalesce(p.metadata->>'edition', 'COPA_JUNGE_7') = v_clean_edition)
  ),
  aggregated_users as (
    select
      fv.user_id,
      (array_agg(fv.nickname order by fv.voted_at desc))[1] as nickname,
      (array_agg(fv.email_prefix order by fv.voted_at desc))[1] as email_prefix,
      (array_agg(fv.steam_id order by fv.voted_at desc))[1] as steam_id,
      count(distinct fv.poll_id)::integer as total_polls_voted,
      count(*) filter (where fv.poll_type = 'mvp')::integer as mvp_votes,
      count(*) filter (where fv.poll_type = 'ptw')::integer as ptw_votes,
      max(fv.voted_at) as last_voted_at,
      jsonb_agg(
        jsonb_build_object(
          'pollId', fv.poll_id,
          'pollTitle', fv.poll_title,
          'pollType', fv.poll_type,
          'optionId', fv.option_id,
          'optionLabel', fv.option_label,
          'votedAt', to_char(fv.voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        )
        order by fv.voted_at desc
      ) as votes
    from filtered_votes fv
    group by fv.user_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'userId', au.user_id,
        'nickname', au.nickname,
        'emailPrefix', au.email_prefix,
        'steamId', au.steam_id,
        'totalPollsVoted', au.total_polls_voted,
        'mvpVotes', au.mvp_votes,
        'ptwVotes', au.ptw_votes,
        'lastVotedAt', to_char(au.last_voted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'votes', au.votes
      )
      order by au.total_polls_voted desc, au.last_voted_at desc, au.nickname asc
    ),
    '[]'::jsonb
  )
  into v_user_summary
  from aggregated_users au;

  return jsonb_build_object(
    'success', true,
    'httpStatus', 200,
    'pollId', v_clean_poll_id,
    'edition', coalesce(v_clean_edition, 'COPA_JUNGE_7'),
    'totalVotesCast', jsonb_array_length(v_participants),
    'uniqueUsersCount', jsonb_array_length(v_user_summary),
    'participants', v_participants,
    'userParticipation', v_user_summary
  );
end;
$$;
revoke all on function public.cj7_polls_participants(text, text, text) from public;
grant execute on function public.cj7_polls_participants(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
