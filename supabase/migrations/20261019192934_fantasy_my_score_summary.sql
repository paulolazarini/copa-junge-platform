-- Private authenticated read. No official writes, market transitions or new public picks.
create or replace function fantasy_private.my_score_summary(p_round integer default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  owner_team public.fantasy_teams; selected public.fantasy_rounds;
  ranking jsonb; own_row jsonb; current_number integer; official numeric; isolated numeric;
  selected_status text := 'pending'; total numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into owner_team from public.fantasy_teams where user_id=auth.uid();
  if not found then return null; end if;
  ranking := fantasy_private.partial_ranking();
  current_number := (ranking->>'round_number')::integer;
  select * into selected from public.fantasy_rounds where season='CJ7' and number=coalesce(p_round,current_number);
  if not found then raise exception 'Unknown CJ7 round' using errcode='22023'; end if;
  -- The unique canonical username is looked up exclusively from auth.uid(), never client input.
  select value into own_row from jsonb_array_elements(ranking->'rows') where value->>'username'=owner_team.username;
  select coalesce(sum(sc.points),0) into official from public.fantasy_user_round_scores sc
    join public.fantasy_rounds r on r.id=sc.round_id
    where sc.team_id=owner_team.id and r.season='CJ7' and r.status='FINALIZADA' and sc.version=r.version;
  if selected.status='FINALIZADA' then
    select points into isolated from public.fantasy_user_round_scores
      where team_id=owner_team.id and round_id=selected.id and version=selected.version;
    if isolated is not null then selected_status := 'official'; end if;
  elsif selected.number=current_number then
    isolated := (own_row->>'round_points')::numeric;
    if isolated is not null then selected_status := 'partial'; end if;
  end if;
  -- No active source / valid frozen lineup means pending, not an invented zero.
  if ranking->>'round_status'='FINALIZADA' then total := official;
  elsif own_row->>'round_points' is not null then total := (own_row->>'partial_points')::numeric;
  end if;
  return jsonb_build_object('schema_version',1,'season','CJ7','server_now',statement_timestamp(),
    'current_round',current_number,'selected_round',selected.number,'selected_round_status',selected.status,
    'official_points',official,'total_with_partial',total,'round_points',isolated,'score_status',selected_status,
    'partial',ranking->'partial');
end $$;
create or replace function public.fantasy_my_score_summary(p_round integer default null) returns jsonb
language sql stable security invoker set search_path='' as $$select fantasy_private.my_score_summary(p_round)$$;
revoke all on function fantasy_private.my_score_summary(integer), public.fantasy_my_score_summary(integer) from public,anon,authenticated;
grant execute on function fantasy_private.my_score_summary(integer), public.fantasy_my_score_summary(integer) to authenticated;
