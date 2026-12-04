-- CJ-006: Rifas da Comunidade (Copa Junge) — Schema, Immutability Trigger, Security Definer RPCs, Storage & RLS
-- Contract reference: .maestri/CJ-006/plan.md

begin;

create extension if not exists pgcrypto;

-- 1. Helper function to resolve auth username
create or replace function public.cj7_resolve_auth_username(p_user_id uuid)
returns text
language plpgsql
stable
as $$
declare
  v_user record;
  v_username text;
begin
  if p_user_id is null then
    return 'Participante';
  end if;

  select raw_user_meta_data, email into v_user from auth.users where id = p_user_id;
  if found then
    v_username := btrim(coalesce(v_user.raw_user_meta_data->>'username', split_part(v_user.email, '@', 1)));
  end if;
  return coalesce(nullif(v_username, ''), 'Participante');
end;
$$;

-- 2. Tabela public.cj7_raffles
create table if not exists public.cj7_raffles (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  creator_username text not null,
  title text not null check (char_length(btrim(title)) between 3 and 100),
  prize text not null check (char_length(btrim(prize)) between 2 and 150),
  cause text check (char_length(btrim(cause)) <= 500),
  description text not null check (char_length(btrim(description)) <= 3000),
  pix_key text not null check (char_length(btrim(pix_key)) <= 120),
  pix_beneficiary_name text not null check (char_length(btrim(pix_beneficiary_name)) <= 120),
  contact_info text not null check (char_length(btrim(contact_info)) <= 150),
  draw_location text not null default 'Ao vivo no Discord' check (char_length(btrim(draw_location)) <= 150),
  image_url text,
  price_per_number numeric(10,2) not null check (price_per_number >= 0),
  total_numbers integer not null check (total_numbers between 10 and 1000),
  draw_date timestamptz,
  status text not null default 'active' check (status in ('active', 'closed', 'finished', 'cancelled')),
  change_log jsonb not null default '[]'::jsonb,
  winning_number integer,
  winner_user_id uuid references auth.users(id) on delete set null,
  winner_username text,
  draw_result jsonb,
  draw_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  closed_at timestamptz,
  finished_at timestamptz
);

create index if not exists idx_cj7_raffles_creator on public.cj7_raffles (creator_id, created_at desc);
create index if not exists idx_cj7_raffles_status on public.cj7_raffles (status, created_at desc);

-- 3. Trigger de imutabilidade estrita de total_numbers
create or replace function public.cj7_raffle_check_total_numbers_immutable()
returns trigger
language plpgsql
as $$
begin
  if new.total_numbers is distinct from old.total_numbers then
    raise exception 'A quantidade de números de uma rifa não pode ser alterada após a sua criação.';
  end if;
  return new;
end;
$$;

drop trigger if exists cj7_raffle_protect_total_numbers on public.cj7_raffles;
create trigger cj7_raffle_protect_total_numbers
  before update on public.cj7_raffles
  for each row execute function public.cj7_raffle_check_total_numbers_immutable();

-- 4. Tabela public.cj7_raffle_numbers
create table if not exists public.cj7_raffle_numbers (
  raffle_id uuid not null references public.cj7_raffles(id) on delete cascade,
  number integer not null check (number >= 1),
  user_id uuid references auth.users(id) on delete set null,
  username text,
  is_manual boolean not null default false,
  status text not null default 'free' check (status in ('free', 'reserved', 'confirmed')),
  reserved_at timestamptz,
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete set null,
  primary key (raffle_id, number)
);

create index if not exists idx_cj7_raffle_numbers_user on public.cj7_raffle_numbers (raffle_id, user_id);
create index if not exists idx_cj7_raffle_numbers_status on public.cj7_raffle_numbers (raffle_id, status);

-- 5. Trigger de geração automática de 1..total_numbers ao inserir rifa
create or replace function public.cj7_raffle_generate_numbers()
returns trigger
language plpgsql
as $$
begin
  insert into public.cj7_raffle_numbers (raffle_id, number, status)
  select new.id, s.num, 'free'
  from generate_series(1, new.total_numbers) as s(num);
  return new;
end;
$$;

drop trigger if exists cj7_raffle_generate_numbers_trg on public.cj7_raffles;
create trigger cj7_raffle_generate_numbers_trg
  after insert on public.cj7_raffles
  for each row execute function public.cj7_raffle_generate_numbers();

-- 6. RPC: cj7_raffle_create
create or replace function public.cj7_raffle_create(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_username text;
  v_title text;
  v_prize text;
  v_cause text;
  v_description text;
  v_pix_key text;
  v_pix_beneficiary_name text;
  v_contact_info text;
  v_draw_location text;
  v_image_url text;
  v_price_per_number numeric(10,2);
  v_total_numbers integer;
  v_draw_date timestamptz;
  v_raffle public.cj7_raffles%rowtype;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  v_username := public.cj7_resolve_auth_username(v_user_id);

  v_title := btrim(p_payload->>'title');
  v_prize := btrim(p_payload->>'prize');
  v_cause := nullif(btrim(p_payload->>'cause'), '');
  v_description := btrim(p_payload->>'description');
  v_pix_key := btrim(p_payload->>'pix_key');
  v_pix_beneficiary_name := btrim(p_payload->>'pix_beneficiary_name');
  v_contact_info := btrim(p_payload->>'contact_info');
  v_draw_location := coalesce(nullif(btrim(p_payload->>'draw_location'), ''), 'Ao vivo no Discord');
  v_image_url := nullif(btrim(p_payload->>'image_url'), '');
  v_price_per_number := (p_payload->>'price_per_number')::numeric;
  v_total_numbers := (p_payload->>'total_numbers')::integer;
  if p_payload ? 'draw_date' and nullif(p_payload->>'draw_date', '') is not null then
    v_draw_date := (p_payload->>'draw_date')::timestamptz;
  else
    v_draw_date := null;
  end if;

  if v_title is null or char_length(v_title) < 3 or char_length(v_title) > 100 then
    raise exception 'Título inválido (deve ter entre 3 e 100 caracteres).';
  end if;
  if v_prize is null or char_length(v_prize) < 2 or char_length(v_prize) > 150 then
    raise exception 'Prêmio inválido (deve ter entre 2 e 150 caracteres).';
  end if;
  if v_description is null or char_length(v_description) < 1 or char_length(v_description) > 3000 then
    raise exception 'Descrição inválida (máximo 3000 caracteres).';
  end if;
  if v_pix_key is null or char_length(v_pix_key) < 1 or char_length(v_pix_key) > 120 then
    raise exception 'Chave PIX inválida.';
  end if;
  if v_pix_beneficiary_name is null or char_length(v_pix_beneficiary_name) < 1 or char_length(v_pix_beneficiary_name) > 120 then
    raise exception 'Nome do beneficiário PIX inválido.';
  end if;
  if v_contact_info is null or char_length(v_contact_info) < 1 or char_length(v_contact_info) > 150 then
    raise exception 'Informações de contato inválidas.';
  end if;
  if v_price_per_number is null or v_price_per_number < 0 then
    raise exception 'Preço por número inválido.';
  end if;
  if v_total_numbers is null or v_total_numbers < 10 or v_total_numbers > 1000 then
    raise exception 'Total de números deve ser entre 10 e 1000.';
  end if;

  insert into public.cj7_raffles (
    creator_id,
    creator_username,
    title,
    prize,
    cause,
    description,
    pix_key,
    pix_beneficiary_name,
    contact_info,
    draw_location,
    image_url,
    price_per_number,
    total_numbers,
    draw_date,
    status
  ) values (
    v_user_id,
    v_username,
    v_title,
    v_prize,
    v_cause,
    v_description,
    v_pix_key,
    v_pix_beneficiary_name,
    v_contact_info,
    v_draw_location,
    v_image_url,
    v_price_per_number,
    v_total_numbers,
    v_draw_date,
    'active'
  )
  returning * into v_raffle;

  return to_jsonb(v_raffle);
end;
$$;

-- 7. RPC: cj7_raffle_reserve_numbers (Atômica, com FOR UPDATE anti-concorrência)
create or replace function public.cj7_raffle_reserve_numbers(p_raffle_id uuid, p_numbers int[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_username text;
  v_raffle public.cj7_raffles%rowtype;
  v_distinct_numbers int[];
  v_conflict_numbers int[];
  v_locked_count int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if p_numbers is null or cardinality(p_numbers) = 0 then
    raise exception 'Nenhum número selecionado para reserva.';
  end if;

  select array_agg(distinct num order by num) into v_distinct_numbers from unnest(p_numbers) as num;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  if v_raffle.status <> 'active' then
    raise exception 'Esta rifa não está aberta para reservas.';
  end if;

  -- Pessimistic lock on requested numbers
  perform 1
  from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers)
  for update;

  select count(*), array_agg(number order by number) filter (where status <> 'free')
  into v_locked_count, v_conflict_numbers
  from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers);

  if v_locked_count <> cardinality(v_distinct_numbers) then
    raise exception 'Um ou mais números selecionados não existem nesta rifa.';
  end if;

  if v_conflict_numbers is not null and cardinality(v_conflict_numbers) > 0 then
    raise exception 'NUMBERS_ALREADY_TAKEN: Os seguintes números já foram reservados ou confirmados: %', array_to_string(v_conflict_numbers, ', ');
  end if;

  v_username := public.cj7_resolve_auth_username(v_user_id);

  update public.cj7_raffle_numbers
  set status = 'reserved',
      user_id = v_user_id,
      username = v_username,
      is_manual = false,
      reserved_at = clock_timestamp()
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers);

  return jsonb_build_object(
    'success', true,
    'raffle_id', p_raffle_id,
    'reserved_numbers', v_distinct_numbers,
    'username', v_username
  );
end;
$$;

-- 8. RPC: cj7_raffle_manual_assign (Lançamento manual pelo criador para migração WhatsApp)
create or replace function public.cj7_raffle_manual_assign(
  p_raffle_id uuid,
  p_numbers int[],
  p_manual_nick text,
  p_is_confirmed boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_raffle public.cj7_raffles%rowtype;
  v_distinct_numbers int[];
  v_nick text;
  v_status text;
  v_now timestamptz;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  v_nick := btrim(p_manual_nick);
  if v_nick is null or char_length(v_nick) < 1 or char_length(v_nick) > 100 then
    raise exception 'Apelido manual inválido.';
  end if;

  if p_numbers is null or cardinality(p_numbers) = 0 then
    raise exception 'Nenhum número selecionado.';
  end if;

  select array_agg(distinct num order by num) into v_distinct_numbers from unnest(p_numbers) as num;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  if v_raffle.creator_id <> v_user_id then
    raise exception 'Apenas o criador da rifa pode realizar lançamentos manuais.';
  end if;

  if v_raffle.status in ('finished', 'cancelled') then
    raise exception 'Rifa já encerrada ou cancelada.';
  end if;

  v_status := case when coalesce(p_is_confirmed, true) then 'confirmed' else 'reserved' end;
  v_now := clock_timestamp();

  perform 1 from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers)
  for update;

  update public.cj7_raffle_numbers
  set status = v_status,
      user_id = null,
      username = v_nick,
      is_manual = true,
      reserved_at = v_now,
      confirmed_at = case when v_status = 'confirmed' then v_now else null end,
      confirmed_by = case when v_status = 'confirmed' then v_user_id else null end
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers);

  return jsonb_build_object(
    'success', true,
    'raffle_id', p_raffle_id,
    'assigned_numbers', v_distinct_numbers,
    'status', v_status,
    'username', v_nick
  );
end;
$$;

-- 9. RPC: cj7_raffle_confirm_numbers (Criador confirma pagamento PIX)
create or replace function public.cj7_raffle_confirm_numbers(p_raffle_id uuid, p_numbers int[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_raffle public.cj7_raffles%rowtype;
  v_distinct_numbers int[];
  v_updated int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if p_numbers is null or cardinality(p_numbers) = 0 then
    raise exception 'Nenhum número selecionado.';
  end if;

  select array_agg(distinct num order by num) into v_distinct_numbers from unnest(p_numbers) as num;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  if v_raffle.creator_id <> v_user_id then
    raise exception 'Apenas o criador da rifa pode confirmar pagamentos.';
  end if;

  perform 1 from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers)
  for update;

  update public.cj7_raffle_numbers
  set status = 'confirmed',
      confirmed_at = clock_timestamp(),
      confirmed_by = v_user_id
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers) and status = 'reserved';

  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'success', true,
    'raffle_id', p_raffle_id,
    'confirmed_numbers', v_distinct_numbers,
    'count_updated', v_updated
  );
end;
$$;

-- 10. RPC: cj7_raffle_release_numbers (Criador ou comprador enquanto reserved libera)
create or replace function public.cj7_raffle_release_numbers(p_raffle_id uuid, p_numbers int[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_raffle public.cj7_raffles%rowtype;
  v_distinct_numbers int[];
  v_is_creator boolean;
  v_updated int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if p_numbers is null or cardinality(p_numbers) = 0 then
    raise exception 'Nenhum número selecionado.';
  end if;

  select array_agg(distinct num order by num) into v_distinct_numbers from unnest(p_numbers) as num;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  v_is_creator := (v_raffle.creator_id = v_user_id);

  perform 1 from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = any(v_distinct_numbers)
  for update;

  if v_is_creator then
    -- Criador pode liberar qualquer número reserved ou confirmed
    update public.cj7_raffle_numbers
    set status = 'free',
        user_id = null,
        username = null,
        is_manual = false,
        reserved_at = null,
        confirmed_at = null,
        confirmed_by = null
    where raffle_id = p_raffle_id and number = any(v_distinct_numbers);
  else
    -- Comprador só pode liberar os próprios números reservados (ainda não confirmados)
    update public.cj7_raffle_numbers
    set status = 'free',
        user_id = null,
        username = null,
        is_manual = false,
        reserved_at = null,
        confirmed_at = null,
        confirmed_by = null
    where raffle_id = p_raffle_id
      and number = any(v_distinct_numbers)
      and user_id = v_user_id
      and status = 'reserved';
  end if;

  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'success', true,
    'raffle_id', p_raffle_id,
    'released_numbers', v_distinct_numbers,
    'count_released', v_updated
  );
end;
$$;

-- 11. RPC: cj7_raffle_update_details (Edição de textos/datas com change_log, rejeita total_numbers)
create or replace function public.cj7_raffle_update_details(p_raffle_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_raffle public.cj7_raffles%rowtype;
  v_new_change_log jsonb;
  v_new_draw_date timestamptz;
  v_new_draw_location text;
  v_occupied_count int;
  v_now timestamptz;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id for update;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  if v_raffle.creator_id <> v_user_id then
    raise exception 'Apenas o criador pode editar os dados da rifa.';
  end if;

  -- Imutabilidade estrita de total_numbers
  if p_payload ? 'total_numbers' and (p_payload->>'total_numbers')::int is distinct from v_raffle.total_numbers then
    raise exception 'A quantidade de números de uma rifa não pode ser alterada após a sua criação.';
  end if;

  -- Preço por número não pode ser alterado se já houver números reservados ou confirmados
  if p_payload ? 'price_per_number' and (p_payload->>'price_per_number')::numeric is distinct from v_raffle.price_per_number then
    select count(*) into v_occupied_count from public.cj7_raffle_numbers
    where raffle_id = p_raffle_id and status in ('reserved', 'confirmed');
    if v_occupied_count > 0 then
      raise exception 'O preço por número não pode ser alterado após o início das reservas.';
    end if;
  end if;

  v_now := clock_timestamp();
  v_new_change_log := coalesce(v_raffle.change_log, '[]'::jsonb);

  -- Registrar alteração de draw_date no change_log
  if p_payload ? 'draw_date' then
    v_new_draw_date := (p_payload->>'draw_date')::timestamptz;
    if v_new_draw_date is distinct from v_raffle.draw_date then
      v_new_change_log := v_new_change_log || jsonb_build_array(jsonb_build_object(
        'timestamp', v_now,
        'field', 'draw_date',
        'old_value', v_raffle.draw_date,
        'new_value', v_new_draw_date,
        'reason', coalesce(p_payload->>'reason', 'Data do sorteio atualizada pelo organizador')
      ));
    end if;
  else
    v_new_draw_date := v_raffle.draw_date;
  end if;

  -- Registrar alteração de draw_location no change_log
  if p_payload ? 'draw_location' then
    v_new_draw_location := btrim(p_payload->>'draw_location');
    if v_new_draw_location is distinct from v_raffle.draw_location then
      v_new_change_log := v_new_change_log || jsonb_build_array(jsonb_build_object(
        'timestamp', v_now,
        'field', 'draw_location',
        'old_value', v_raffle.draw_location,
        'new_value', v_new_draw_location,
        'reason', coalesce(p_payload->>'reason', 'Local do sorteio atualizado pelo organizador')
      ));
    end if;
  else
    v_new_draw_location := v_raffle.draw_location;
  end if;

  update public.cj7_raffles
  set title = coalesce(nullif(btrim(p_payload->>'title'), ''), title),
      prize = coalesce(nullif(btrim(p_payload->>'prize'), ''), prize),
      cause = case when p_payload ? 'cause' then nullif(btrim(p_payload->>'cause'), '') else cause end,
      description = coalesce(nullif(btrim(p_payload->>'description'), ''), description),
      pix_key = coalesce(nullif(btrim(p_payload->>'pix_key'), ''), pix_key),
      pix_beneficiary_name = coalesce(nullif(btrim(p_payload->>'pix_beneficiary_name'), ''), pix_beneficiary_name),
      contact_info = coalesce(nullif(btrim(p_payload->>'contact_info'), ''), contact_info),
      draw_location = v_new_draw_location,
      image_url = case when p_payload ? 'image_url' then nullif(btrim(p_payload->>'image_url'), '') else image_url end,
      price_per_number = case when p_payload ? 'price_per_number' then (p_payload->>'price_per_number')::numeric else price_per_number end,
      draw_date = v_new_draw_date,
      status = case when p_payload ? 'status' and (p_payload->>'status') in ('active', 'closed', 'cancelled') then (p_payload->>'status') else status end,
      change_log = v_new_change_log,
      updated_at = v_now
  where id = p_raffle_id
  returning * into v_raffle;

  return to_jsonb(v_raffle);
end;
$$;

-- 12. RPC: cj7_raffle_draw_winner (Sorteio Criptográfico com Rejection Sampling e Zero Modulo Bias)
create or replace function public.cj7_raffle_draw_winner(
  p_raffle_id uuid,
  p_justification text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_raffle public.cj7_raffles%rowtype;
  v_total int;
  v_max_unbiased bigint;
  v_raw bigint;
  v_winning_number int;
  v_seed_proof text;
  v_number_row public.cj7_raffle_numbers%rowtype;
  v_round int;
  v_outcome text;
  v_reason text;
  v_round_record jsonb;
  v_now timestamptz;
  v_winner_username text;
  v_winner_user_id uuid;
  v_history_len int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select * into v_raffle from public.cj7_raffles where id = p_raffle_id for update;
  if not found then
    raise exception 'Rifa não encontrada.';
  end if;

  if v_raffle.creator_id <> v_user_id then
    raise exception 'Apenas o criador da rifa pode realizar o sorteio.';
  end if;

  if v_raffle.status = 'cancelled' then
    raise exception 'Rifa cancelada não pode ser sorteada.';
  end if;

  v_history_len := coalesce(jsonb_array_length(v_raffle.draw_history), 0);

  -- Se rifa já foi finalizada com vencedor confirmado e deseja re-sortear, justificativa é estrita (mín 10 caracteres)
  if v_raffle.status = 'finished' and (p_justification is null or char_length(btrim(p_justification)) < 10) then
    raise exception 'Para realizar um novo sorteio de uma rifa já finalizada, é obrigatório informar uma justificativa detalhada (mínimo 10 caracteres).';
  end if;

  v_total := v_raffle.total_numbers;
  if v_total is null or v_total < 1 then
    raise exception 'Total de números da rifa inválido.';
  end if;

  -- Rejection sampling com inteiros de 32-bit (2^32 = 4294967296) para eliminar viés de módulo
  v_max_unbiased := (4294967296::bigint - (4294967296::bigint % v_total::bigint));
  loop
    v_raw := ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    exit when v_raw < v_max_unbiased;
  end loop;

  v_winning_number := 1 + (v_raw % v_total);
  v_now := clock_timestamp();
  v_seed_proof := encode(digest(gen_random_bytes(32) || v_winning_number::text || v_now::text, 'sha256'), 'hex');

  -- Consultar se número sorteado é livre ou pertence a participante
  select * into v_number_row
  from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id and number = v_winning_number;

  v_round := v_history_len + 1;

  if v_number_row.status = 'free' then
    -- Número livre sorteado: outcome = 'unclaimed', rifa permanece ativa/aberta, aguardando novo clique do criador
    v_outcome := 'unclaimed';
    v_reason := coalesce(nullif(btrim(p_justification), ''), 'Número ' || v_winning_number || ' estava livre no momento do sorteio');
    v_winner_username := null;
    v_winner_user_id := null;

    v_round_record := jsonb_build_object(
      'round', v_round,
      'drawn_at', v_now,
      'drawn_by', v_user_id,
      'winning_number', v_winning_number,
      'outcome', v_outcome,
      'participant_username', null,
      'reason', v_reason,
      'seed_proof', v_seed_proof,
      'total_numbers_pool', v_total
    );

    update public.cj7_raffles
    set winning_number = v_winning_number,
        winner_user_id = null,
        winner_username = null,
        draw_history = draw_history || jsonb_build_array(v_round_record),
        updated_at = v_now
    where id = p_raffle_id;

    return jsonb_build_object(
      'round', v_round,
      'winning_number', v_winning_number,
      'outcome', v_outcome,
      'reason', v_reason,
      'seed_proof', v_seed_proof,
      'total_numbers_pool', v_total
    );
  else
    -- Participante contemplado: outcome = 'claimed', vencedor definitivo
    v_outcome := 'claimed';
    v_winner_username := coalesce(v_number_row.username, 'Participante');
    v_winner_user_id := v_number_row.user_id;
    v_reason := coalesce(nullif(btrim(p_justification), ''), 'Vencedor confirmado na rodada ' || v_round);

    v_round_record := jsonb_build_object(
      'round', v_round,
      'drawn_at', v_now,
      'drawn_by', v_user_id,
      'winning_number', v_winning_number,
      'outcome', v_outcome,
      'participant_username', v_winner_username,
      'reason', v_reason,
      'seed_proof', v_seed_proof,
      'total_numbers_pool', v_total
    );

    update public.cj7_raffles
    set winning_number = v_winning_number,
        winner_user_id = v_winner_user_id,
        winner_username = v_winner_username,
        status = 'finished',
        finished_at = v_now,
        draw_result = jsonb_build_object(
          'round', v_round,
          'winning_number', v_winning_number,
          'winner_username', v_winner_username,
          'winner_user_id', v_winner_user_id,
          'drawn_at', v_now,
          'seed_proof', v_seed_proof
        ),
        draw_history = draw_history || jsonb_build_array(v_round_record),
        updated_at = v_now
    where id = p_raffle_id;

    return jsonb_build_object(
      'round', v_round,
      'winning_number', v_winning_number,
      'outcome', v_outcome,
      'winner_username', v_winner_username,
      'winner_user_id', v_winner_user_id,
      'reason', v_reason,
      'seed_proof', v_seed_proof,
      'total_numbers_pool', v_total
    );
  end if;
end;
$$;

-- 13. RPCs de Consulta Pública
create or replace function public.cj7_raffle_get(p_raffle_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_raffle public.cj7_raffles%rowtype;
  v_numbers jsonb;
  v_counts record;
begin
  select * into v_raffle from public.cj7_raffles where id = p_raffle_id;
  if not found then
    return null;
  end if;

  select
    count(*) filter (where status = 'free') as free_count,
    count(*) filter (where status = 'reserved') as reserved_count,
    count(*) filter (where status = 'confirmed') as confirmed_count
  into v_counts
  from public.cj7_raffle_numbers
  where raffle_id = p_raffle_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'number', n.number,
      'status', n.status,
      'username', n.username,
      'user_id', n.user_id,
      'is_manual', n.is_manual,
      'reserved_at', n.reserved_at,
      'confirmed_at', n.confirmed_at
    ) order by n.number
  ), '[]'::jsonb)
  into v_numbers
  from public.cj7_raffle_numbers n
  where n.raffle_id = p_raffle_id;

  return to_jsonb(v_raffle) || jsonb_build_object(
    'numbers', v_numbers,
    'free_count', coalesce(v_counts.free_count, 0),
    'reserved_count', coalesce(v_counts.reserved_count, 0),
    'confirmed_count', coalesce(v_counts.confirmed_count, 0)
  );
end;
$$;

create or replace function public.cj7_raffle_list(p_filter text default 'all')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_result jsonb;
begin
  v_user_id := auth.uid();

  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  into v_result
  from (
    select
      rf.id,
      rf.creator_id,
      rf.creator_username,
      rf.title,
      rf.prize,
      rf.cause,
      rf.description,
      rf.pix_key,
      rf.pix_beneficiary_name,
      rf.contact_info,
      rf.draw_location,
      rf.image_url,
      rf.price_per_number,
      rf.total_numbers,
      rf.draw_date,
      rf.status,
      rf.winning_number,
      rf.winner_username,
      rf.winner_user_id,
      rf.draw_result,
      rf.draw_history,
      rf.created_at,
      rf.updated_at,
      rf.finished_at,
      count(rn.number) filter (where rn.status = 'confirmed') as confirmed_count,
      count(rn.number) filter (where rn.status = 'reserved') as reserved_count,
      count(rn.number) filter (where rn.status = 'free') as free_count,
      bool_or(rn.user_id = v_user_id) as user_participating
    from public.cj7_raffles rf
    left join public.cj7_raffle_numbers rn on rn.raffle_id = rf.id
    where (
      p_filter = 'all'
      or (p_filter = 'active' and rf.status = 'active')
      or (p_filter = 'finished' and rf.status = 'finished')
      or (p_filter = 'mine' and (rf.creator_id = v_user_id or (rn.user_id = v_user_id and v_user_id is not null)))
    )
    group by rf.id
    order by
      case when rf.status = 'active' then 0 when rf.status = 'closed' then 1 else 2 end,
      rf.created_at desc
  ) r;

  return v_result;
end;
$$;

-- 14. Permissões & RLS
alter table public.cj7_raffles enable row level security;
alter table public.cj7_raffles force row level security;
revoke all on table public.cj7_raffles from public, anon, authenticated;
grant select on table public.cj7_raffles to anon, authenticated;

drop policy if exists "Permitir leitura pública de rifas" on public.cj7_raffles;
create policy "Permitir leitura pública de rifas"
  on public.cj7_raffles for select
  using (true);

alter table public.cj7_raffle_numbers enable row level security;
alter table public.cj7_raffle_numbers force row level security;
revoke all on table public.cj7_raffle_numbers from public, anon, authenticated;
grant select on table public.cj7_raffle_numbers to anon, authenticated;

drop policy if exists "Permitir leitura pública de números de rifas" on public.cj7_raffle_numbers;
create policy "Permitir leitura pública de números de rifas"
  on public.cj7_raffle_numbers for select
  using (true);

grant usage on schema public to anon, authenticated;
grant execute on function public.cj7_raffle_create(jsonb) to authenticated;
grant execute on function public.cj7_raffle_reserve_numbers(uuid, int[]) to authenticated;
grant execute on function public.cj7_raffle_manual_assign(uuid, int[], text, boolean) to authenticated;
grant execute on function public.cj7_raffle_confirm_numbers(uuid, int[]) to authenticated;
grant execute on function public.cj7_raffle_release_numbers(uuid, int[]) to authenticated;
grant execute on function public.cj7_raffle_update_details(uuid, jsonb) to authenticated;
grant execute on function public.cj7_raffle_draw_winner(uuid, text) to authenticated;
grant execute on function public.cj7_raffle_get(uuid) to anon, authenticated;
grant execute on function public.cj7_raffle_list(text) to anon, authenticated;

-- 15. Storage: Bucket raffle-images e Policies RLS
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('raffle-images', 'raffle-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
exception
  when undefined_table then null;
  when others then null;
end $$;

do $$
begin
  create policy "Raffle images are publicly accessible."
    on storage.objects for select
    using (bucket_id = 'raffle-images');
exception
  when duplicate_object then null;
  when undefined_table then null;
  when others then null;
end $$;

do $$
begin
  create policy "Users can upload raffle images to their own folder."
    on storage.objects for insert
    with check (
      bucket_id = 'raffle-images'
      and auth.role() = 'authenticated'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
exception
  when duplicate_object then null;
  when undefined_table then null;
  when others then null;
end $$;

do $$
begin
  create policy "Users can update their own raffle images."
    on storage.objects for update
    using (
      bucket_id = 'raffle-images'
      and auth.role() = 'authenticated'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
exception
  when duplicate_object then null;
  when undefined_table then null;
  when others then null;
end $$;

do $$
begin
  create policy "Users can delete their own raffle images."
    on storage.objects for delete
    using (
      bucket_id = 'raffle-images'
      and auth.role() = 'authenticated'
      and (storage.foldername(name))[1] = auth.uid()::text
    );
exception
  when duplicate_object then null;
  when undefined_table then null;
  when others then null;
end $$;

commit;
