-- CJ-005 (Item 10 / K1): Canonicalize Pick'em & account username resolution in supabase/migrations.
-- Rule:
--   1. If the user has a username defined in Profile (auth.users.raw_user_meta_data->>'username'), it prevails everywhere.
--   2. If the user has no username defined in Profile, fall back to the email prefix before '@'.

create or replace function cj7_private.set_pickem_account_username()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_username text;
begin
  select coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), '')
  )
  into v_username
  from auth.users u
  where u.id = new.user_id;

  if v_username is null then raise exception 'Account username is unavailable'; end if;
  new.username := v_username;
  return new;
end;
$$;
revoke all on function cj7_private.set_pickem_account_username() from public, anon, authenticated;

drop trigger if exists cj7_pickem_set_account_username on public.cj7_pickem_entries;
create trigger cj7_pickem_set_account_username
  before insert or update on public.cj7_pickem_entries
  for each row execute function cj7_private.set_pickem_account_username();

create or replace function cj7_private.sync_pickem_account_username_from_auth()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_username text;
begin
  v_username := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), '')
  );
  if v_username is not null then
    update public.cj7_pickem_entries
      set username = v_username
      where user_id = new.id
        and username is distinct from v_username;
  end if;
  return new;
end;
$$;
revoke all on function cj7_private.sync_pickem_account_username_from_auth() from public, anon, authenticated;

drop trigger if exists cj7_sync_pickem_account_username on auth.users;
create trigger cj7_sync_pickem_account_username
  after insert or update of raw_user_meta_data, email on auth.users
  for each row execute function cj7_private.sync_pickem_account_username_from_auth();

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
  v_invalid_group_winner boolean;
  v_entry public.cj7_pickem_entries%rowtype;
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
    if clock_timestamp() >= timestamptz '2026-10-18T19:00:00-03:00' then raise exception 'Group picks are locked'; end if;
    if not (p_picks ? 'group')
       or (select count(*) from jsonb_object_keys(p_picks)) <> (case when p_picks ? 'groupTieOrder' then 2 else 1 end)
       or exists (
         select 1 from jsonb_object_keys(p_picks) as payload_key(key)
         where payload_key.key not in ('group','groupTieOrder')
       ) then
      raise exception 'Save only the group stage and optional tie order';
    end if;
    v_group := p_picks -> 'group';
    if jsonb_typeof(v_group) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(v_group)) <> cardinality(v_expected)
       or not (v_group ?& v_expected) then
      raise exception 'All group matches are required';
    end if;
    with fixtures(id,home,away) as (values
      ('r1-1','imb4','iagolas'),('r1-2','lbasqueira','jubalecsttv'),('r1-3','umone1','daftzera'),
      ('r2-1','jubalecsttv','daftzera'),('r2-2','iagolas','umone1'),('r2-3','imb4','lbasqueira'),
      ('r3-1','lbasqueira','umone1'),('r3-2','iagolas','daftzera'),('r3-3','imb4','jubalecsttv'),
      ('r4-1','lbasqueira','daftzera'),('r4-2','imb4','umone1'),('r4-3','iagolas','jubalecsttv'),
      ('r5-1','jubalecsttv','umone1'),('r5-2','imb4','daftzera'),('r5-3','iagolas','lbasqueira')
    )
    select exists(select 1 from fixtures where
      v_group ->> fixtures.id is distinct from fixtures.home
      and v_group ->> fixtures.id is distinct from fixtures.away
      and v_group ->> fixtures.id is distinct from 'draw')
    into v_invalid_group_winner;
    if v_invalid_group_winner then raise exception 'A group pick must select a team in that match or a draw'; end if;
    if p_picks ? 'groupTieOrder' then
      v_group_tie_order := p_picks -> 'groupTieOrder';
      if jsonb_typeof(v_group_tie_order) is distinct from 'array' then
        raise exception 'Group tie order must be an array';
      end if;
      if jsonb_array_length(v_group_tie_order) > 0
         and cj7_private.cj7_pickem_group_tie_order_valid(v_group,v_group_tie_order) is distinct from true then
        raise exception 'Choose an order for every exact equal-points block';
      end if;
    else
      select coalesce(picks -> 'groupTieOrder','[]'::jsonb)
        into v_previous_group_tie_order
        from public.cj7_pickem_entries where user_id = v_user_id for update;
      if not found then v_previous_group_tie_order := '[]'::jsonb; end if;
      v_group_tie_order := cj7_private.cj7_pickem_group_tie_order_reconcile(v_group,v_previous_group_tie_order);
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

update public.cj7_pickem_entries e
set username = coalesce(
  nullif(btrim(u.raw_user_meta_data ->> 'username'), ''),
  nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
  e.username
)
from auth.users u
where u.id = e.user_id
  and e.username is distinct from coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    e.username
  );

notify pgrst, 'reload schema';
