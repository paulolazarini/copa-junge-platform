begin;
set local lock_timeout='5s';

-- Public profile photo only. No profile directory, table grants or ranking rule changes.
create or replace function fantasy_private.public_ranking_with_avatars() returns jsonb
language sql stable security definer set search_path='' as $$
  with base as materialized (select fantasy_private.partial_ranking() value),
  projected as (
    select item.value || jsonb_build_object('avatar_url',case
      when length(u.raw_user_meta_data->>'steam_avatar_url')<=2048
        and u.raw_user_meta_data->>'steam_avatar_url' ~* '^https://([a-zA-Z0-9-]+\.)+steamstatic\.com/[a-zA-Z0-9_./%~-]+\.(jpg|jpeg|png|webp)$'
      then u.raw_user_meta_data->>'steam_avatar_url' else null end) value,item.ordinality
    from base b cross join lateral jsonb_array_elements(b.value->'rows') with ordinality item(value,ordinality)
    -- The displayed name comes from the team in partial_ranking; photo ownership uses its stable auth FK.
    left join public.fantasy_teams t on t.username=item.value->>'username'
    left join auth.users u on u.id=t.user_id
  )
  select jsonb_set(b.value,'{rows}',coalesce((select jsonb_agg(p.value order by p.ordinality) from projected p),'[]'::jsonb)) from base b
$$;
create or replace function public.fantasy_public_ranking() returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_private.public_ranking_with_avatars()$$;
revoke all on function fantasy_private.public_ranking_with_avatars(),public.fantasy_public_ranking() from public,anon,authenticated;
grant execute on function fantasy_private.public_ranking_with_avatars(),public.fantasy_public_ranking() to anon,authenticated;

commit;
notify pgrst,'reload schema';
