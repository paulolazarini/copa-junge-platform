begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Prefer the public username. When absent, expose only the local part of the
-- user's email; never return "Jogador CJ" or empty labels.
create or replace function apostuca_private.identity_snapshot(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'username', coalesce(
      nullif(left(btrim(raw_user_meta_data->>'username'), 24), ''),
      case when position('@' in email) > 1
        and length(split_part(email, '@', 1)) between 1 and 64
        and split_part(email, '@', 1) !~ '[[:cntrl:]]'
      then split_part(email, '@', 1) else null end,
      'desafiante'
    ),
    'avatar', case when raw_user_meta_data->>'steam_avatar_url' ~ '^https://[a-zA-Z0-9.-]+\.steamstatic\.com/[^?#]*$' then raw_user_meta_data->>'steam_avatar_url' else null end
  ) from auth.users where id = p_user;
$$;
revoke all on function apostuca_private.identity_snapshot(uuid) from public, anon, authenticated;

-- Invoker-only helper inside existing read projection: dynamically resolve user identity
create or replace function apostuca_private.display_identity(p_user uuid, p_snapshot jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then null else
  jsonb_build_object('username', coalesce(
    (select normalize(btrim(u.raw_user_meta_data->>'username'), NFC)
     from auth.users u where u.id = p_user and not coalesce(u.is_anonymous, false) and u.deleted_at is null
     and normalize(btrim(u.raw_user_meta_data->>'username'), NFC) ~ '^[[:alnum:]_.-]{2,24}$'),
    (select split_part(u.email, '@', 1)
     from auth.users u where u.id = p_user and not coalesce(u.is_anonymous, false) and u.deleted_at is null
     and position('@' in u.email) > 1 and length(split_part(u.email, '@', 1)) between 1 and 64
     and split_part(u.email, '@', 1) !~ '[[:cntrl:]]'),
    case when p_snapshot->>'username' not in ('Jogador CJ', 'JogadorCJ') and p_snapshot->>'username' ~ '^[[:alnum:]_.-]{2,24}$' then p_snapshot->>'username' else null end,
    'desafiante'
  ),
  'avatar', p_snapshot->>'avatar') end;
$$;
revoke all on function apostuca_private.display_identity(uuid, jsonb) from public, anon, authenticated;

-- Backfill existing proposals snapshots that contain "Jogador CJ"
update apostuca_private.proposals p
set creator = jsonb_set(
  creator,
  '{username}',
  to_jsonb(coalesce(
    nullif(left(btrim(u.raw_user_meta_data->>'username'), 24), ''),
    case when position('@' in u.email) > 1
      and length(split_part(u.email, '@', 1)) between 1 and 64
      and split_part(u.email, '@', 1) !~ '[[:cntrl:]]'
    then split_part(u.email, '@', 1) else null end,
    'desafiante'
  ))
)
from auth.users u
where u.id = p.creator_id
  and (p.creator->>'username' in ('Jogador CJ', 'JogadorCJ') or p.creator->>'username' is null);

update apostuca_private.proposals p
set taker = jsonb_set(
  taker,
  '{username}',
  to_jsonb(coalesce(
    nullif(left(btrim(u.raw_user_meta_data->>'username'), 24), ''),
    case when position('@' in u.email) > 1
      and length(split_part(u.email, '@', 1)) between 1 and 64
      and split_part(u.email, '@', 1) !~ '[[:cntrl:]]'
    then split_part(u.email, '@', 1) else null end,
    'desafiante'
  ))
)
from auth.users u
where u.id = p.taker_id
  and (p.taker->>'username' in ('Jogador CJ', 'JogadorCJ') or p.taker->>'username' is null);

commit;
notify pgrst, 'reload schema';
