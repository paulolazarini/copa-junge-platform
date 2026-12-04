create or replace function public.support_valid_attachments(p_ticket_id uuid, p_attachments jsonb)
returns boolean
language plpgsql immutable
set search_path = pg_catalog, public
as $$
declare
  item jsonb;
  seen text[] := '{}';
  size_text text;
begin
  if p_attachments is null or jsonb_typeof(p_attachments) <> 'array' then return false; end if;
  if jsonb_array_length(p_attachments) > 5 then return false; end if;
  for item in select value from jsonb_array_elements(p_attachments) loop
    if jsonb_typeof(item) <> 'object' or item - array['path','name','mime','size'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'path') is distinct from 'string' or jsonb_typeof(item->'name') is distinct from 'string'
      or jsonb_typeof(item->'mime') is distinct from 'string' or jsonb_typeof(item->'size') is distinct from 'number' then return false; end if;
    size_text := item->>'size';
    if size_text !~ '^[1-9][0-9]*$' or size_text::numeric > 10000000 then return false; end if;
    if length(item->>'name') not between 1 and 180
      or (item->>'name') ~ '[[:cntrl:]\\/]'
      or not ((item->>'mime') like 'image/%' or item->>'mime' in ('video/mp4','video/webm','video/quicktime','application/pdf','text/plain')) then return false; end if;
    if item->>'path' !~ ('^' || p_ticket_id::text || '/[0-9a-f-]{36}$') or item->>'path' = any(seen) then return false; end if;
    seen := array_append(seen, item->>'path');
  end loop;
  return true;
exception when others then
  return false;
end;
$$;

create or replace function public.support_valid_manifest(p_files jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog, public
as $$
declare item jsonb; size_text text;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) > 5 then return false; end if;
  for item in select value from jsonb_array_elements(p_files) loop
    if jsonb_typeof(item) <> 'object' or item - array['name','mime','size'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'name') is distinct from 'string' or jsonb_typeof(item->'mime') is distinct from 'string' or jsonb_typeof(item->'size') is distinct from 'number' then return false; end if;
    size_text := item->>'size';
    if size_text !~ '^[1-9][0-9]*$' or size_text::numeric > 10000000 or length(item->>'name') not between 1 and 180
      or (item->>'name') ~ '[[:cntrl:]\\/]'
      or not ((item->>'mime') like 'image/%' or item->>'mime' in ('video/mp4','video/webm','video/quicktime','application/pdf','text/plain')) then return false; end if;
  end loop;
  return true;
exception when others then return false;
end;
$$;

create or replace function public.support_valid_slots(p_slots jsonb)
returns boolean language plpgsql immutable set search_path = pg_catalog, public
as $$
declare item jsonb; seen text[] := '{}'; size_text text;
begin
  if p_slots is null or jsonb_typeof(p_slots) <> 'array' or jsonb_array_length(p_slots) > 5 then return false; end if;
  for item in select value from jsonb_array_elements(p_slots) loop
    if jsonb_typeof(item) <> 'object' or item - array['id','name','mime','size','verified','version'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'id') is distinct from 'string' or item->>'id' !~ '^[0-9a-f-]{36}$'
      or jsonb_typeof(item->'name') is distinct from 'string' or jsonb_typeof(item->'mime') is distinct from 'string'
      or jsonb_typeof(item->'size') is distinct from 'number' or jsonb_typeof(item->'verified') is distinct from 'boolean' then return false; end if;
    size_text := item->>'size';
    if size_text !~ '^[1-9][0-9]*$' or size_text::numeric > 10000000 or length(item->>'name') not between 1 and 180
      or not ((item->>'mime') like 'image/%' or item->>'mime' in ('video/mp4','video/webm','video/quicktime','application/pdf','text/plain'))
      or item->>'id' = any(seen) then return false; end if;
    if coalesce((item->>'verified')::boolean,false) and (jsonb_typeof(item->'version') is distinct from 'string' or length(item->>'version') not between 1 and 250) then return false; end if;
    if not coalesce((item->>'verified')::boolean,false) and item ? 'version' then return false; end if;
    seen := array_append(seen,item->>'id');
  end loop;
  return true;
exception when others then return false;
end;
$$;

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  contact_email text,
  page_url text not null,
  user_agent text,
  description text not null,
  status text not null default 'novo',
  attachments jsonb not null default '[]'::jsonb,
  triage_notes text,
  constraint support_tickets_contact_email_check check (contact_email is null or (length(contact_email) <= 254 and contact_email !~ '[[:cntrl:]]' and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
  constraint support_tickets_page_url_check check (length(page_url) <= 2048 and page_url ~ '^https?://[^/?#]+(/[^?#]*)?$' and split_part(split_part(page_url, '://', 2), '/', 1) !~ '@'),
  constraint support_tickets_user_agent_check check (user_agent is null or length(user_agent) <= 1024),
  constraint support_tickets_description_check check (char_length(btrim(description)) between 10 and 5000),
  constraint support_tickets_status_check check (status in ('novo','investigando','correcao_proposta','resolvido')),
  constraint support_tickets_attachments_check check (public.support_valid_attachments(id, attachments))
);

create table public.support_submissions (
  id uuid primary key default gen_random_uuid(),
  capability_hash text not null unique check (capability_hash ~ '^[0-9a-f]{64}$'),
  request_digest text not null check (request_digest ~ '^[0-9a-f]{64}$'),
  user_id uuid,
  payload jsonb,
  slots jsonb not null default '[]'::jsonb check (public.support_valid_slots(slots)),
  state text not null default 'open' check (state in ('open','completed','cleaning','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  purge_after timestamptz not null,
  delete_after timestamptz not null,
  completed_at timestamptz,
  constraint support_submissions_payload_check check (payload is null or jsonb_typeof(payload) = 'object')
);
create index support_submissions_cleanup_idx on public.support_submissions (state, purge_after);

create table public.support_rate_limits (
  scope text not null check (scope in ('anonymous','user','global')),
  subject text not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count >= 0),
  expires_at timestamptz not null,
  primary key (scope, subject, window_start)
);

alter table public.support_tickets enable row level security;
alter table public.support_submissions enable row level security;
alter table public.support_rate_limits enable row level security;

revoke all on table public.support_tickets, public.support_submissions, public.support_rate_limits from public, anon, authenticated;
grant select, insert, update on table public.support_tickets to service_role;
grant select, insert, update, delete on table public.support_submissions, public.support_rate_limits to service_role;
revoke all on function public.support_valid_attachments(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.support_valid_attachments(uuid, jsonb) to service_role;
revoke all on function public.support_valid_manifest(jsonb), public.support_valid_slots(jsonb) from public, anon, authenticated;
grant execute on function public.support_valid_manifest(jsonb), public.support_valid_slots(jsonb) to service_role;

create or replace function public.support_reserve_submission(p_capability_hash text, p_request_digest text, p_user_id uuid, p_payload jsonb, p_files jsonb)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_10 timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / 600) * 600);
  v_hour timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / 3600) * 3600);
  v_existing public.support_submissions%rowtype;
  v_id uuid;
  v_slots jsonb := '[]'::jsonb;
  v_anonymous_count integer := 0;
  v_user_count integer := 0;
  v_global_count integer := 0;
  v_retry integer := 0;
  v_item jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('support-rate-limit', 0));
  select * into v_existing from public.support_submissions where capability_hash = p_capability_hash for update;
  if found then
    if v_existing.request_digest <> p_request_digest then return jsonb_build_object('ok',false,'code','payload_changed'); end if;
    if v_existing.user_id is distinct from p_user_id then return jsonb_build_object('ok',false,'code','principal_changed'); end if;
    if v_existing.state = 'completed' then return jsonb_build_object('ok',true,'state','completed','id',v_existing.id,'reference','CJ-' || upper(substr(replace(v_existing.id::text,'-',''),1,12))); end if;
    if v_existing.state <> 'open' or v_existing.expires_at <= v_now then return jsonb_build_object('ok',false,'code','expired'); end if;
    return jsonb_build_object('ok',true,'state','open','id',v_existing.id,'expires_at',v_existing.expires_at,'slots',v_existing.slots);
  end if;
  if not public.support_valid_manifest(p_files) then return jsonb_build_object('ok',false,'code','invalid_manifest'); end if;
  select coalesce((select request_count from public.support_rate_limits where scope = 'anonymous' and subject = 'all' and window_start = v_10),0) into v_anonymous_count;
  select coalesce((select request_count from public.support_rate_limits where scope = 'global' and subject = 'all' and window_start = v_hour),0) into v_global_count;
  if p_user_id is not null then
    select coalesce((select request_count from public.support_rate_limits where scope = 'user' and subject = p_user_id::text and window_start = v_10),0) into v_user_count;
  end if;
  if (p_user_id is null and v_anonymous_count >= 20) or (p_user_id is not null and v_user_count >= 5) or v_global_count >= 100 then
    if p_user_id is null and v_anonymous_count >= 20 then v_retry := ceil(extract(epoch from v_10 + interval '10 minutes' - v_now))::integer; end if;
    if p_user_id is not null and v_user_count >= 5 then v_retry := greatest(v_retry, ceil(extract(epoch from v_10 + interval '10 minutes' - v_now))::integer); end if;
    if v_global_count >= 100 then v_retry := greatest(v_retry, ceil(extract(epoch from v_hour + interval '1 hour' - v_now))::integer); end if;
    return jsonb_build_object('ok',false,'code','rate_limited','retry_after',greatest(v_retry,1),'message','Muitas tentativas. Aguarde um pouco e tente novamente.');
  end if;
  insert into public.support_rate_limits values ('global','all',v_hour,v_global_count + 1,v_hour + interval '1 day')
    on conflict (scope,subject,window_start) do update set request_count = excluded.request_count;
  if p_user_id is null then
    insert into public.support_rate_limits values ('anonymous','all',v_10,v_anonymous_count + 1,v_10 + interval '1 day')
      on conflict (scope,subject,window_start) do update set request_count = excluded.request_count;
  else
    insert into public.support_rate_limits values ('user',p_user_id::text,v_10,v_user_count + 1,v_10 + interval '1 day')
      on conflict (scope,subject,window_start) do update set request_count = excluded.request_count;
  end if;
  v_id := gen_random_uuid();
  for v_item in select value from jsonb_array_elements(p_files) loop
    v_slots := v_slots || jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name',v_item->>'name','mime',v_item->>'mime','size',(v_item->>'size')::integer,'verified',false));
  end loop;
  insert into public.support_submissions (id,capability_hash,request_digest,user_id,payload,slots,expires_at,purge_after,delete_after)
  values (v_id,p_capability_hash,p_request_digest,p_user_id,p_payload,v_slots,v_now + interval '30 minutes',v_now + interval '3 hours',v_now + interval '24 hours');
  return jsonb_build_object('ok',true,'state','open','id',v_id,'expires_at',v_now + interval '30 minutes','slots',v_slots);
end;
$$;

create or replace function public.support_get_submission(p_id uuid, p_capability_hash text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_row public.support_submissions%rowtype;
begin
  select * into v_row from public.support_submissions where id = p_id and capability_hash = p_capability_hash;
  if not found then return jsonb_build_object('ok',false,'status',403,'code','invalid_submission'); end if;
  if v_row.state = 'completed' then return jsonb_build_object('ok',true,'state','completed','id',v_row.id,'user_id',v_row.user_id); end if;
  if v_row.expires_at <= clock_timestamp() and v_row.state = 'open' then return jsonb_build_object('ok',false,'status',410,'code','expired'); end if;
  if v_row.state <> 'open' then return jsonb_build_object('ok',false,'status',409,'code','not_open'); end if;
  return jsonb_build_object('ok',true,'id',v_row.id,'user_id',v_row.user_id,'expires_at',v_row.expires_at,'slots',v_row.slots);
end;
$$;

create or replace function public.support_mark_attachment_verified(p_id uuid, p_capability_hash text, p_slot_id uuid, p_version text, p_size integer, p_mime text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_row public.support_submissions%rowtype; v_slot jsonb; v_new jsonb;
begin
  select * into v_row from public.support_submissions where id = p_id and capability_hash = p_capability_hash for update;
  if not found then return jsonb_build_object('ok',false,'status',403,'code','invalid_submission'); end if;
  if v_row.expires_at <= clock_timestamp() or v_row.state <> 'open' then return jsonb_build_object('ok',false,'status',410,'code','expired'); end if;
  select value into v_slot from jsonb_array_elements(v_row.slots) where value->>'id' = p_slot_id::text;
  if v_slot is null then return jsonb_build_object('ok',false,'status',409,'code','invalid_slot'); end if;
  if (v_slot->>'size')::integer <> p_size or v_slot->>'mime' <> p_mime or p_version = '' or length(p_version) > 250 then return jsonb_build_object('ok',false,'status',422,'code','invalid_file'); end if;
  if coalesce((v_slot->>'verified')::boolean,false) and v_slot->>'version' <> p_version then return jsonb_build_object('ok',false,'status',409,'code','file_changed'); end if;
  select coalesce(jsonb_agg(case when value->>'id' = p_slot_id::text then value || jsonb_build_object('verified',true,'version',p_version) else value end order by ordinal),'[]'::jsonb)
    into v_new from jsonb_array_elements(v_row.slots) with ordinality as slots(value,ordinal);
  update public.support_submissions set slots = v_new where id = p_id;
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.support_complete_submission(p_id uuid, p_capability_hash text, p_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_row public.support_submissions%rowtype; v_reference text; v_attachments jsonb;
begin
  select * into v_row from public.support_submissions where id = p_id and capability_hash = p_capability_hash for update;
  if not found then return jsonb_build_object('ok',false,'status',403,'code','invalid_submission'); end if;
  if v_row.user_id is distinct from p_user_id then return jsonb_build_object('ok',false,'status',403,'code','principal_changed'); end if;
  if v_row.state = 'completed' then return jsonb_build_object('ok',true,'id',v_row.id,'reference','CJ-' || upper(substr(replace(v_row.id::text,'-',''),1,12))); end if;
  if v_row.state <> 'open' or v_row.expires_at <= clock_timestamp() then return jsonb_build_object('ok',false,'status',410,'code','expired'); end if;
  if exists (select 1 from jsonb_array_elements(v_row.slots) where coalesce((value->>'verified')::boolean,false) is not true) then return jsonb_build_object('ok',false,'status',409,'code','missing_files'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('path',v_row.id::text || '/' || (value->>'id'),'name',value->>'name','mime',value->>'mime','size',(value->>'size')::integer)),'[]'::jsonb)
    into v_attachments from jsonb_array_elements(v_row.slots);
  v_reference := 'CJ-' || upper(substr(replace(v_row.id::text,'-',''),1,12));
  insert into public.support_tickets (id,user_id,contact_email,page_url,user_agent,description,attachments)
  values (v_row.id,v_row.user_id,v_row.payload->>'contact_email',v_row.payload->>'page_url',v_row.payload->>'user_agent',v_row.payload->>'description',v_attachments);
  update public.support_submissions set state = 'completed',payload = null,slots = '[]'::jsonb,completed_at = clock_timestamp() where id = v_row.id;
  return jsonb_build_object('ok',true,'id',v_row.id,'reference',v_reference);
end;
$$;

revoke all on function public.support_reserve_submission(text,text,uuid,jsonb,jsonb), public.support_get_submission(uuid,text), public.support_mark_attachment_verified(uuid,text,uuid,text,integer,text), public.support_complete_submission(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.support_reserve_submission(text,text,uuid,jsonb,jsonb), public.support_get_submission(uuid,text), public.support_mark_attachment_verified(uuid,text,uuid,text,integer,text), public.support_complete_submission(uuid,text,uuid) to service_role;
