begin;
set local lock_timeout = '5s';

-- Add only the creator's public profile username to the existing ranking rows.
-- The team's name and stable auth FK already determine ownership; never expose
-- an email address or the rest of auth.users.raw_user_meta_data.
create or replace function fantasy_private.public_ranking_with_avatars() returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as materialized (select fantasy_private.partial_ranking() value),
  projected as (
    select item.value || jsonb_build_object(
      'avatar_url', case
        when length(u.raw_user_meta_data->>'steam_avatar_url') <= 2048
          and u.raw_user_meta_data->>'steam_avatar_url' ~* '^https://([a-zA-Z0-9-]+\.)+steamstatic\.com/[a-zA-Z0-9_./%~-]+\.(jpg|jpeg|png|webp)$'
        then u.raw_user_meta_data->>'steam_avatar_url' else null end,
      'owner_username', case
        when length(btrim(u.raw_user_meta_data->>'username')) between 2 and 24
          and btrim(u.raw_user_meta_data->>'username') !~ '[[:cntrl:]]'
        then btrim(u.raw_user_meta_data->>'username') else null end
    ) value, item.ordinality
    from base b cross join lateral jsonb_array_elements(b.value->'rows') with ordinality item(value, ordinality)
    left join public.fantasy_teams t on t.username = item.value->>'username'
    left join auth.users u on u.id = t.user_id
  )
  select jsonb_set(b.value, '{rows}', coalesce((select jsonb_agg(p.value order by p.ordinality) from projected p), '[]'::jsonb))
  from base b
$$;

-- Keep the existing public RPC contract and privileges; the private function
-- returns an allowlisted JSON shape and performs no writes.
revoke all on function fantasy_private.public_ranking_with_avatars() from public, anon, authenticated;
grant execute on function fantasy_private.public_ranking_with_avatars() to anon, authenticated;

commit;
notify pgrst, 'reload schema';
