-- Migration: 20261022130000_cj7_pickem_future_rounds_open_by_deadline.sql
-- CJ-009 Ajuste: rodadas futuras devem ficar ABERTAS para edição (só fecham quando now >= deadline).
-- Ignora status = 'FECHADA' do Pastola para rodadas futuras, mantendo travadas SOMENTE rodadas cujo deadline já passou.

create or replace function cj7_private.mask_open_round_picks(p_group jsonb)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, public, cj7_private
as $$
declare
  v_res jsonb := coalesce(p_group, '{}'::jsonb);
  v_fixture record;
  v_round record;
  v_locked boolean;
begin
  if jsonb_typeof(v_res) is distinct from 'object' then
    return '{}'::jsonb;
  end if;

  for v_fixture in
    select * from (values
      ('r1-1', 1, timestamptz '2026-10-18T19:00:00-03:00'),
      ('r1-2', 1, timestamptz '2026-10-18T21:00:00-03:00'),
      ('r1-3', 1, timestamptz '2026-10-19T21:00:00-03:00'),
      ('r2-1', 2, timestamptz '2026-10-25T19:00:00-03:00'),
      ('r2-2', 2, timestamptz '2026-10-25T21:00:00-03:00'),
      ('r2-3', 2, timestamptz '2026-10-26T21:00:00-03:00'),
      ('r3-1', 3, timestamptz '2026-11-08T19:00:00-03:00'),
      ('r3-2', 3, timestamptz '2026-11-08T21:00:00-03:00'),
      ('r3-3', 3, timestamptz '2026-11-09T21:00:00-03:00'),
      ('r4-1', 4, timestamptz '2026-11-15T19:00:00-03:00'),
      ('r4-2', 4, timestamptz '2026-11-15T21:00:00-03:00'),
      ('r4-3', 4, timestamptz '2026-11-16T21:00:00-03:00'),
      ('r5-1', 5, timestamptz '2026-11-22T19:00:00-03:00'),
      ('r5-2', 5, timestamptz '2026-11-22T21:00:00-03:00'),
      ('r5-3', 5, timestamptz '2026-11-23T21:00:00-03:00')
    ) as f(id, round_num, default_deadline)
  loop
    select * into v_round from public.fantasy_rounds where season = 'CJ7' and number = v_fixture.round_num;
    if found and v_round.deadline is not null then
      v_locked := (clock_timestamp() >= v_round.deadline);
    else
      v_locked := (clock_timestamp() >= v_fixture.default_deadline);
    end if;

    if not v_locked then
      v_res := jsonb_set(v_res, array[v_fixture.id], 'null'::jsonb, true);
    end if;
  end loop;

  return v_res;
end;
$$;
revoke all on function cj7_private.mask_open_round_picks(jsonb) from public, anon, authenticated;

create or replace function cj7_private.cj7_pickem_save_stage_core(p_stage text, p_picks jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, cj7_private
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_username text;
  v_expected text[] := array['r1-1','r1-2','r1-3','r2-1','r2-2','r2-3','r3-1','r3-2','r3-3','r4-1','r4-2','r4-3','r5-1','r5-2','r5-3'];
  v_group jsonb;
  v_group_tie_order jsonb;
  v_previous_group_tie_order jsonb;
  v_playoffs jsonb;
  v_seeds text[];
  v_playoff_deadline timestamptz;
  v_semifinal1 text;
  v_semifinal2 text;
  v_champion text;
  v_entry public.cj7_pickem_entries%rowtype;
  v_existing_group jsonb;
  v_existing_tie_order jsonb;
  v_fixture record;
  v_round_record record;
  v_old_pick text;
  v_new_pick text;
  v_round_locked boolean;
  v_r5_locked boolean;
  v_all_rounds_locked boolean := true;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_stage is null or p_stage not in ('group','playoffs') then raise exception 'Invalid Pick’em stage'; end if;
  if p_picks is null or jsonb_typeof(p_picks) is distinct from 'object' then
    raise exception 'Invalid Pick’em payload';
  end if;

  select coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(u.email, v_email, ''), '@', 1), '')
  )
  into v_username
  from auth.users u
  where u.id = v_user_id;

  v_username := coalesce(v_username, nullif(split_part(coalesce(v_email, ''), '@', 1), ''));
  if v_username is null then raise exception 'Account username is unavailable'; end if;

  if p_stage = 'group' then
    select * into v_entry from public.cj7_pickem_entries where user_id = v_user_id for update;
    if found then
      v_existing_group := coalesce(v_entry.picks -> 'group', '{}'::jsonb);
      v_existing_tie_order := coalesce(v_entry.picks -> 'groupTieOrder', '[]'::jsonb);
    else
      v_existing_group := '{}'::jsonb;
      v_existing_tie_order := '[]'::jsonb;
    end if;

    if not (p_picks ? 'group')
       or (select count(*) from jsonb_object_keys(p_picks)) <> (case when p_picks ? 'groupTieOrder' then 2 else 1 end)
       or exists (
         select 1 from jsonb_object_keys(p_picks) as payload_key(key)
         where payload_key.key not in ('group','groupTieOrder')
       ) then
      raise exception 'Save only the group stage and optional tie order';
    end if;

    v_group := p_picks -> 'group';
    if jsonb_typeof(v_group) is distinct from 'object' then
      raise exception 'Invalid Pick’em payload';
    end if;

    for v_fixture in
      select * from (values
        ('r1-1', 1, 'imb4', 'iagolas', timestamptz '2026-10-18T19:00:00-03:00'),
        ('r1-2', 1, 'lbasqueira', 'jubalecsttv', timestamptz '2026-10-18T21:00:00-03:00'),
        ('r1-3', 1, 'umone1', 'daftzera', timestamptz '2026-10-19T21:00:00-03:00'),
        ('r2-1', 2, 'jubalecsttv', 'daftzera', timestamptz '2026-10-25T19:00:00-03:00'),
        ('r2-2', 2, 'iagolas', 'umone1', timestamptz '2026-10-25T21:00:00-03:00'),
        ('r2-3', 2, 'imb4', 'lbasqueira', timestamptz '2026-10-26T21:00:00-03:00'),
        ('r3-1', 3, 'lbasqueira', 'umone1', timestamptz '2026-11-08T19:00:00-03:00'),
        ('r3-2', 3, 'iagolas', 'daftzera', timestamptz '2026-11-08T21:00:00-03:00'),
        ('r3-3', 3, 'imb4', 'jubalecsttv', timestamptz '2026-11-09T21:00:00-03:00'),
        ('r4-1', 4, 'lbasqueira', 'daftzera', timestamptz '2026-11-15T19:00:00-03:00'),
        ('r4-2', 4, 'imb4', 'umone1', timestamptz '2026-11-15T21:00:00-03:00'),
        ('r4-3', 4, 'iagolas', 'jubalecsttv', timestamptz '2026-11-16T21:00:00-03:00'),
        ('r5-1', 5, 'jubalecsttv', 'umone1', timestamptz '2026-11-22T19:00:00-03:00'),
        ('r5-2', 5, 'imb4', 'daftzera', timestamptz '2026-11-22T21:00:00-03:00'),
        ('r5-3', 5, 'iagolas', 'lbasqueira', timestamptz '2026-11-23T21:00:00-03:00')
      ) as f(id, round_num, home, away, default_deadline)
    loop
      select * into v_round_record
      from public.fantasy_rounds
      where season = 'CJ7' and number = v_fixture.round_num;

      if found and v_round_record.deadline is not null then
        v_round_locked := (clock_timestamp() >= v_round_record.deadline);
      else
        v_round_locked := (clock_timestamp() >= v_fixture.default_deadline);
      end if;

      if not v_round_locked then
        v_all_rounds_locked := false;
      end if;

      v_old_pick := v_existing_group ->> v_fixture.id;
      v_new_pick := v_group ->> v_fixture.id;

      if v_new_pick is not null and v_new_pick not in (v_fixture.home, v_fixture.away, 'draw') then
        raise exception 'A group pick must select a team in that match or a draw';
      end if;

      if v_round_locked then
        if v_old_pick is not null and v_new_pick is distinct from v_old_pick then
          raise exception 'A rodada % já está fechada para alterações', v_fixture.round_num;
        end if;
        if v_old_pick is null then
          v_group := jsonb_set(v_group, array[v_fixture.id], 'null'::jsonb, true);
        else
          v_group := jsonb_set(v_group, array[v_fixture.id], to_jsonb(v_old_pick), true);
        end if;
      else
        if v_new_pick is null then
          raise exception 'All group matches are required';
        end if;
      end if;
    end loop;

    if v_all_rounds_locked then
      raise exception 'Group picks are locked';
    end if;

    select * into v_round_record from public.fantasy_rounds where season = 'CJ7' and number = 5;
    if found and v_round_record.deadline is not null then
      v_r5_locked := (clock_timestamp() >= v_round_record.deadline);
    else
      v_r5_locked := (clock_timestamp() >= timestamptz '2026-11-22T19:00:00-03:00');
    end if;

    if p_picks ? 'groupTieOrder' then
      v_group_tie_order := p_picks -> 'groupTieOrder';
      if jsonb_typeof(v_group_tie_order) is distinct from 'array' then
        raise exception 'Group tie order must be an array';
      end if;
      if v_r5_locked and v_group_tie_order is distinct from v_existing_tie_order then
        raise exception 'Group tie order is locked after round 5';
      end if;
      if jsonb_array_length(v_group_tie_order) > 0
         and cj7_private.cj7_pickem_group_tie_order_valid(v_group, v_group_tie_order) is distinct from true then
        raise exception 'Choose an order for every exact equal-points block';
      end if;
    else
      v_group_tie_order := cj7_private.cj7_pickem_group_tie_order_reconcile(v_group, v_existing_tie_order);
    end if;

    insert into public.cj7_pickem_entries(user_id,username,picks,updated_at)
      values(v_user_id,v_username,jsonb_build_object(
        'group',v_group,
        'groupTieOrder',v_group_tie_order,
        'playoffs',jsonb_build_object('semifinal1',null,'semifinal2',null,'champion',null)
      ),clock_timestamp())
      on conflict(user_id) do update set
        username=excluded.username,
        picks=jsonb_set(jsonb_set(public.cj7_pickem_entries.picks,'{group}',v_group,true),'{groupTieOrder}',
          case when p_picks ? 'groupTieOrder' then v_group_tie_order
            else cj7_private.cj7_pickem_group_tie_order_reconcile(
              v_group,coalesce(public.cj7_pickem_entries.picks -> 'groupTieOrder','[]'::jsonb)
            ) end,true),
        updated_at=excluded.updated_at
      returning * into v_entry;
  else
    if (select count(*) from jsonb_object_keys(p_picks)) <> 1 or not (p_picks ? 'playoffs') then
      raise exception 'Save only the playoff stage';
    end if;
    v_playoffs := p_picks -> 'playoffs';
    if jsonb_typeof(v_playoffs) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(v_playoffs)) <> 3
       or not (v_playoffs ?& array['semifinal1','semifinal2','champion']) then
      raise exception 'All playoff picks are required';
    end if;
    select playoff_seeds,playoff_pick_deadline into v_seeds,v_playoff_deadline
      from public.cj7_pickem_settings where id is true for share;
    if not found or v_seeds is null or cardinality(v_seeds) <> 4 then
      raise exception 'Official playoff teams have not been published';
    end if;
    if clock_timestamp() < timestamptz '2026-10-18T18:30:00-03:00' then
      raise exception 'The playoff stage is not open yet';
    end if;
    if clock_timestamp() >= v_playoff_deadline then raise exception 'Playoff picks are locked'; end if;

    v_semifinal1 := v_playoffs ->> 'semifinal1';
    v_semifinal2 := v_playoffs ->> 'semifinal2';
    v_champion := v_playoffs ->> 'champion';
    if v_semifinal1 is null or v_semifinal1 not in (v_seeds[2],v_seeds[3]) then
      raise exception 'Semifinal 1 must select the 2nd or 3rd seed';
    end if;
    if v_semifinal2 is null or v_semifinal2 not in (v_seeds[1],v_seeds[4]) then
      raise exception 'Semifinal 2 must select the 1st or 4th seed';
    end if;
    if v_champion is null or v_champion not in (v_semifinal1,v_semifinal2) then
      raise exception 'Champion must win a selected semifinal';
    end if;

    insert into public.cj7_pickem_entries(user_id,username,picks,updated_at)
      values(v_user_id,v_username,jsonb_build_object('group','{}'::jsonb,'groupTieOrder','[]'::jsonb,'playoffs',v_playoffs),clock_timestamp())
      on conflict(user_id) do update set
        username=excluded.username,
        picks=jsonb_set(public.cj7_pickem_entries.picks,'{playoffs}',v_playoffs,true),
        updated_at=excluded.updated_at
      returning * into v_entry;
  end if;

  return jsonb_build_object('username',v_entry.username,'picks',v_entry.picks,'updated_at',v_entry.updated_at);
end;
$$;
revoke all on function cj7_private.cj7_pickem_save_stage_core(text,jsonb) from public, anon;
grant execute on function cj7_private.cj7_pickem_save_stage_core(text,jsonb) to authenticated;

create or replace view public.cj7_pickem_public_entries with (security_barrier=true) as
  select entries.username,
    case when statement_timestamp() >= settings.playoff_pick_deadline then entries.picks
      else jsonb_build_object(
        'group', cj7_private.mask_open_round_picks(entries.picks -> 'group'),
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
