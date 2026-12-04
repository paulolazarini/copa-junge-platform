begin;
create temp table fixture_users(label text,id uuid);
with u as(insert into auth.users default values returning id) insert into fixture_users select 'admin',id from u;
with u as(insert into auth.users default values returning id) insert into fixture_users select 'player',id from u;
with u as(insert into auth.users default values returning id) insert into fixture_users select 'late',id from u;
insert into fantasy_private.admins select id from fixture_users where label='admin';
grant select on fixture_users to authenticated;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='player'),true);
set local role authenticated;
do $$begin
  begin perform public.fantasy_admin('open',1,'{}','test-unauthorized','Test fixture'); raise exception 'unauthorized admin accepted'; exception when insufficient_privilege then null; end;
  begin select * from public.fantasy_player_results; raise exception 'raw result access accepted'; exception when insufficient_privilege then null; end;
  begin select * from public.fantasy_audit_log; raise exception 'audit access accepted'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='admin'),true);
do $$begin
  begin perform public.fantasy_admin('open',1,'{}','test-open-without-range','Synthetic missing range'); raise exception 'unconfigured range opened';
    exception when raise_exception then if sqlerrm<>'Configure the versioned rating detection range first' then raise; end if; end;
end$$;
select public.fantasy_admin('configure',null,'{"rating_min":0,"rating_max":3}','test-configure','Synthetic test using the approved rating range');
reset role;
update public.fantasy_rounds set first_game_at=statement_timestamp()-interval '1 minute',deadline=statement_timestamp()-interval '31 minutes' where id=1;
set local role authenticated;
do $$begin
  begin perform public.fantasy_admin('reschedule',1,jsonb_build_object('first_game_at',statement_timestamp()+interval '1 day'),'test-late-reschedule','Synthetic started game'); raise exception 'started game reopened';
    exception when raise_exception then if sqlerrm<>'Round already started; keep market frozen' then raise; end if; end;
end$$;
reset role;
update public.fantasy_rounds set first_game_at='2026-10-18 19:00-03',deadline='2026-10-18 18:30-03' where id=1;
set local role authenticated;
do $$begin
  perform public.fantasy_admin('reschedule',1,'{"first_game_at":"2026-10-18T22:00:00Z"}','test-unopened-reschedule','Synthetic unopened reschedule');
  if public.fantasy_state()->'current_round'->>'status'<>'FECHADA' then raise exception 'reschedule bypassed initial opening'; end if;
end$$;
select public.fantasy_admin('open',1,'{}','test-open-1','Synthetic rehearsal');
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='player'),true);
select public.fantasy_create_team('Rehearsal');
reset role;
-- Preserve the historical 100-pastuca wallet in this correction regression fixture.
update public.fantasy_teams set initial_balance=100,balance=100 where username='Rehearsal';
set local role authenticated;
select public.fantasy_trade('rhandreco','buy');
select public.fantasy_trade('snalpinha','buy'); select public.fantasy_trade('leo1800','buy');
select public.fantasy_trade('medzr','buy'); select public.fantasy_trade('_hotz','buy');
select public.fantasy_captain('rhandreco');
reset role;
create function pg_temp.fail_settlement_price() returns trigger language plpgsql as $$begin
  if current_setting('fantasy.test_reject_settle',true)='on' then raise exception 'Synthetic settlement failure'; end if;
  return new;
end$$;
create trigger fail_settlement_price before insert on public.fantasy_player_prices for each row execute function pg_temp.fail_settlement_price();
create temp table fixture_payload(round_id integer primary key,payload jsonb);
-- Explicitly synthetic data, isolated local database, never official results.
insert into fixture_payload
select r.id,jsonb_build_object('matches',jsonb_agg(jsonb_build_object('match_key',m.match_key,'faceit_id','test-fixture-'||m.match_key,
  'status','played','records',(select jsonb_agg(jsonb_build_object('player_key',p.player_key,'granularity','serie',
    'rating',case when r.id=1 and p.player_key='rhandreco' then 0 else 1 end)) from public.fantasy_players p where p.real_team in(m.team_a,m.team_b)))))
from public.fantasy_rounds r join public.fantasy_matches m on m.round_id=r.id where r.id<=5 group by r.id;
grant select,update on fixture_payload to authenticated;
update public.fantasy_rounds set first_game_at=statement_timestamp()+interval '29 minutes',deadline=statement_timestamp()-interval '1 minute' where id=1;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='admin'),true);
set local role authenticated;
select public.fantasy_lock(1);
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='late'),true);
do $$declare s jsonb; begin
  s:=public.fantasy_create_team('LateEntry');
  if s->'team'->>'start_round' is distinct from '2' or (s->'team'->>'balance')::numeric is distinct from 90::numeric then raise exception 'late entrant did not start the next round with 90 pastucas'; end if;
  if s->'snapshot' is distinct from 'null'::jsonb then raise exception 'late entrant received a snapshot for the closed round'; end if;
end$$;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='admin'),true);
create function pg_temp.assert_import_rejected(p_payload jsonb,p_operation_key text,p_reason text,p_expected text)
returns void language plpgsql as $$
begin
  begin perform public.fantasy_admin('import',1,p_payload,p_operation_key,p_reason);
  exception when raise_exception then
    if sqlerrm=p_expected then return; end if;
    raise;
  end;
  raise exception 'Expected import rejection: %',p_expected;
end$$;
do $$declare p jsonb; bad jsonb; other_player text; begin
  select payload into p from fixture_payload where round_id=1;

  bad:=jsonb_set(p,'{matches,0,faceit_id}',p->'matches'->1->'faceit_id');
  perform pg_temp.assert_import_rejected(bad,'test-invalid-duplicate-faceit','Synthetic duplicate FACEIT ID','Duplicate FACEIT match ID');

  bad:=jsonb_set(p,'{matches,0,records,0,rating}','5.01'::jsonb);
  perform pg_temp.assert_import_rejected(bad,'test-invalid-rating-range','Synthetic out-of-range rating','Rating outside configured detection range');

  bad:=jsonb_set(p,'{matches,0,records,0,rating}','-0.01'::jsonb);
  perform pg_temp.assert_import_rejected(bad,'test-negative-rating','Synthetic negative rating','Rating outside configured detection range');

  bad:=jsonb_set(p,'{matches,0,records,0,granularity}','"mapa"'::jsonb);
  bad:=jsonb_set(bad,'{matches,0,records,0,map}','"de_mirage"'::jsonb);
  bad:=jsonb_set(bad,'{matches,0,records}',(bad->'matches'->0->'records')||
    jsonb_build_array((bad->'matches'->0->'records'->0)-'map'||jsonb_build_object('granularity','serie')));
  perform pg_temp.assert_import_rejected(bad,'test-invalid-mixed-granularity','Synthetic ambiguous player ratings','Mixed map and series granularities');

  bad:=jsonb_set(p,'{matches,0,records}',(
    select jsonb_agg(jsonb_set(jsonb_set(entry.value,'{granularity}','"mapa"'::jsonb),'{map}','"de_mirage"'::jsonb) order by entry.position)
    from jsonb_array_elements(p->'matches'->0->'records') with ordinality as entry(value,position)
  ) || jsonb_build_array(jsonb_set(jsonb_set(p->'matches'->0->'records'->0,'{granularity}','"mapa"'::jsonb),'{map}','"de_mirage"'::jsonb)));
  perform pg_temp.assert_import_rejected(bad,'test-invalid-duplicate-player-map','Synthetic duplicate player/map rating','Duplicate player rating unit');

  select fp.player_key into other_player from public.fantasy_players fp where fp.real_team not in (
    select m.team_a from public.fantasy_matches m where m.round_id=1 and m.match_key=(p->'matches'->0->>'match_key')
  ) and fp.real_team not in (
    select m.team_b from public.fantasy_matches m where m.round_id=1 and m.match_key=(p->'matches'->0->>'match_key')
  ) order by fp.player_key limit 1;
  bad:=jsonb_set(p,'{matches,0,records,0,player_key}',to_jsonb(other_player));
  perform pg_temp.assert_import_rejected(bad,'test-invalid-player-matchup','Synthetic incompatible matchup','Player incompatible with matchup');

  bad:=jsonb_set(p,'{matches}',(p->'matches')-0);
  perform pg_temp.assert_import_rejected(bad,'test-invalid-incomplete-round','Synthetic incomplete round','Every match must be resolved');

end$$;
reset role;
do $$begin
  if exists(select 1 from fantasy_private.imports where round_id=1)
    or exists(select 1 from public.fantasy_player_results where round_id=1)
    or exists(select 1 from public.fantasy_user_round_scores where round_id=1) then
    raise exception 'rejected result payload changed official or pending data';
  end if;
end$$;
set local role authenticated;
do $$declare p jsonb;s jsonb; begin
  select payload into p from fixture_payload where round_id=1;
  s:=jsonb_set(p,'{matches}',(select jsonb_agg(jsonb_set(m,'{records}',(select jsonb_agg(jsonb_set(x,'{rating}','1.00005')) from jsonb_array_elements(m->'records') x))) from jsonb_array_elements(p->'matches') m));
  perform public.fantasy_admin('import',1,s,'test-precision-import','Synthetic full-precision ratings');
  if (public.fantasy_admin('preview',1)->'scores'->0->>'points')::numeric<>6.0003 then raise exception 'individual ratings rounded before scoring'; end if;
  perform public.fantasy_admin('import',1,p,'test-import-1','Synthetic rehearsal');
  s:=public.fantasy_admin('preview',1);
  if (s->'scores'->0->>'points')::numeric<>4 then raise exception 'zero-rated captain points wrong'; end if;
  if (public.fantasy_state()->'ranking'->0->>'points')::numeric<>0 then raise exception 'provisional points leaked'; end if;
  if (select value->>'price' from jsonb_array_elements(public.fantasy_state()->'players') where value->>'player_key'='rhandreco')::numeric<>40.6 then raise exception 'preview mutated price'; end if;
end$$;
select set_config('fantasy.test_reject_settle','on',true);
do $$declare s jsonb; begin
  begin perform public.fantasy_admin('settle',1,'{}','test-failed-settle','Synthetic settlement failure');
    raise exception 'failed settlement committed';
  exception when raise_exception then if sqlerrm<>'Synthetic settlement failure' then raise; end if; end;
  s:=public.fantasy_state();
  if s->'current_round'->>'status'<>'EM_APURACAO' or (s->'ranking'->0->>'points')::numeric<>0 then
    raise exception 'failed settlement exposed provisional state'; end if;
end$$;
select set_config('fantasy.test_reject_settle','off',true);
reset role;
do $$begin
  if exists(select 1 from public.fantasy_player_results where round_id=1)
    or exists(select 1 from public.fantasy_player_prices where round_id=1)
    or exists(select 1 from public.fantasy_user_round_scores where round_id=1)
    or exists(select 1 from public.fantasy_settlements where operation_key='test-failed-settle') then
    raise exception 'failed settlement left partial official effects';
  end if;
end$$;
set local role authenticated;
do $$declare s jsonb; begin
  perform public.fantasy_admin('settle',1,'{}','test-settle-1','Synthetic rehearsal');
  perform public.fantasy_admin('settle',1,'{}','test-settle-1','Synthetic rehearsal');
  if (public.fantasy_state()->'ranking'->0->>'points')::numeric<>4 then raise exception 'settle retry duplicated points'; end if;
  s:=public.fantasy_state();
  if not exists(select 1 from jsonb_array_elements(s->'ranking') x where x->>'username'='LateEntry' and (x->>'points')::numeric=0) then raise exception 'late entrant scored the closed round'; end if;
  if exists(select 1 from jsonb_array_elements(s->'history') x where x->>'username'='LateEntry' and (x->>'round_number')::integer=1) then raise exception 'late entrant received a round score'; end if;
end$$;
reset role;
-- Repeat through real admin APIs; advancing the local fixture clock is SQL-only setup.
do $$declare n integer; begin
  for n in 2..5 loop
    perform public.fantasy_admin('open',n,'{}','test-open-'||n,'Synthetic rehearsal');
    update public.fantasy_rounds set first_game_at=statement_timestamp()+interval '29 minutes',deadline=statement_timestamp()-interval '1 minute' where id=n;
    perform public.fantasy_lock(n);
    perform public.fantasy_admin('import',n,(select payload from fixture_payload where round_id=n),'test-import-'||n,'Synthetic rehearsal');
    perform public.fantasy_admin('settle',n,'{}','test-settle-'||n,'Synthetic rehearsal');
  end loop;
end$$;
set local role authenticated;
select public.fantasy_admin('eliminate',5,'{"teams":["JubalecsTTV","LBasqueira"]}','test-eliminate-5','Synthetic eliminated teams');
select public.fantasy_admin('eliminate',5,'{"teams":["JubalecsTTV","LBasqueira"]}','test-eliminate-5','Synthetic eliminated teams');
do $$declare s jsonb; p jsonb; old_balance numeric; begin
  select payload into p from fixture_payload where round_id=1;
  p:=jsonb_set(p,'{matches}',(select jsonb_agg(jsonb_set(m,'{records}',(select jsonb_agg(case when x->>'player_key'='rhandreco' then jsonb_set(x,'{rating}','2') else x end) from jsonb_array_elements(m->'records') x))) from jsonb_array_elements(p->'matches') m));
  perform public.fantasy_admin('correct',1,p,'test-correct-1','Synthetic rating correction');
  perform public.fantasy_admin('correct',1,p,'test-correct-1','Synthetic rating correction');
  s:=public.fantasy_state();
  if (s->'ranking'->0->>'points')::numeric<>32 then raise exception 'dependent scores wrong'; end if;
  if exists(select 1 from jsonb_array_elements(s->'rounds') x where (x->>'number')::integer<=5 and (x->>'version')::integer<>2) then raise exception 'dependent versions not advanced once'; end if;
  if (select value->>'eligible' from jsonb_array_elements(s->'players') where value->>'player_key'='rhandreco')::boolean then raise exception 'eliminated returned to market'; end if;
end$$;
reset role;
do $$begin
  if (select count(*) from public.fantasy_user_round_scores)<>18 then raise exception 'old score versions lost or duplicate new scores'; end if;
  if (select count(*) from fantasy_private.ledger where kind='eliminate')<>3 then raise exception 'auto sale duplicated'; end if;
  if (select sum(balance) from public.fantasy_teams)<>(select sum(initial_balance) from public.fantasy_teams)+(select sum(delta) from fantasy_private.ledger) then raise exception 'wallet and ledger differ'; end if;
  if exists(select 1 from fantasy_private.ledger l where kind='eliminate' and delta<>fantasy_private.price(player_key,round_id+1)) then raise exception 'correction did not reprice auto sales'; end if;
end$$;
set local role authenticated;
select public.fantasy_admin('configure_matches',6,'{"matches":[{"match_key":"R6-M1","team_a":"imb4","team_b":"iAgoLas"},{"match_key":"R6-M2","team_a":"umone1","team_b":"daftzera"}]}','test-playoff-6','Synthetic playoff fixtures');
select public.fantasy_admin('open',6,'{}','test-open-6','Synthetic rehearsal');
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='player'),true);
do $$begin
  if jsonb_array_length(public.fantasy_state()->'roster')<>2 then raise exception 'auto sale did not leave slots empty'; end if;
  begin perform public.fantasy_trade('rhandreco','buy'); raise exception 'eliminated bought'; exception when raise_exception then if sqlerrm<>'Ineligible player' then raise; end if; end;
end$$;
select public.fantasy_trade('daftzera','buy'); select public.fantasy_trade('mwtheus','buy'); select public.fantasy_trade('pedr0bear','buy');
select public.fantasy_captain('daftzera');
reset role;
insert into fixture_payload
select 6,jsonb_build_object('matches',jsonb_agg(jsonb_build_object('match_key',m.match_key,'faceit_id','test-fixture-'||m.match_key,'status','played',
 'records',(select jsonb_agg(jsonb_build_object('player_key',p.player_key,'granularity','mapa','map','de_mirage','rating',1)) from public.fantasy_players p where p.real_team in(m.team_a,m.team_b)))))
from public.fantasy_matches m where round_id=6;
update public.fantasy_rounds set first_game_at=statement_timestamp()+interval '29 minutes',deadline=statement_timestamp()-interval '1 minute' where id=6;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='admin'),true);
set local role authenticated;
select public.fantasy_lock(6);
select public.fantasy_admin('import',6,(select payload from fixture_payload where round_id=6),'test-import-6','Synthetic semifinal ratings');
select public.fantasy_admin('settle',6,'{}','test-settle-6','Synthetic semifinal ratings');
select public.fantasy_admin('eliminate',6,'{"teams":["imb4","umone1"]}','test-eliminate-6','Synthetic semifinal eliminated teams');
select public.fantasy_admin('configure_matches',7,'{"matches":[{"match_key":"R7-M1","team_a":"iAgoLas","team_b":"daftzera"}]}','test-playoff-7','Synthetic final matchup');
select public.fantasy_admin('open',7,'{}','test-open-7','Synthetic rehearsal');
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='player'),true);
select public.fantasy_trade('r1tzx','buy'); select public.fantasy_trade('cissuu','buy');
reset role;
insert into fixture_payload
select 7,jsonb_build_object('matches',jsonb_agg(jsonb_build_object('match_key',m.match_key,'faceit_id','test-fixture-'||m.match_key,'status','cancelled','reason','Synthetic cancellation','records','[]'::jsonb)))
from public.fantasy_matches m where round_id=7;
update public.fantasy_rounds set first_game_at=statement_timestamp()+interval '29 minutes',deadline=statement_timestamp()-interval '1 minute' where id=7;
select set_config('request.jwt.claim.sub',(select id::text from fixture_users where label='admin'),true);
set local role authenticated;
select public.fantasy_lock(7);
select public.fantasy_admin('import',7,(select payload from fixture_payload where round_id=7),'test-import-7','Synthetic cancellation');
select public.fantasy_admin('settle',7,'{}','test-settle-7','Synthetic cancellation');
do $$begin
  if (select count(*) from jsonb_array_elements(public.fantasy_state()->'history') entry where entry->>'username'='Rehearsal')<>7 then
    raise exception 'homologated history does not expose every round'; end if;
end$$;
do $$declare p jsonb; s jsonb; begin
  select payload into p from fixture_payload where round_id=1;
  perform public.fantasy_admin('correct',1,p,'test-correct-again-1','Synthetic revert rating correction');
  s:=public.fantasy_state();
  if (s->'ranking'->0->>'points')::numeric<>34 then raise exception 'seven-round correction score chain wrong'; end if;
  if exists(select 1 from jsonb_array_elements(s->'rounds') x where (x->>'version')::integer<>case when (x->>'number')::integer<=5 then 3 else 2 end) then raise exception 'all seven dependent versions not advanced'; end if;
  if (s->'current_round'->>'number')::integer<>7 then raise exception 'final round unavailable after season end'; end if;
  if exists(select 1 from jsonb_array_elements(s->'prices') x where (x->>'round_number')::integer=7 and (x->>'variation')::numeric<>0) then raise exception 'cancelled final changed price'; end if;
end$$;
reset role;
-- Fail halfway through a correction: the old finalized state and all financial effects survive intact.
create function pg_temp.reject_test_price() returns trigger language plpgsql as $$begin raise exception 'Synthetic storage failure'; end$$;
create trigger reject_test_price before insert on public.fantasy_player_prices for each row execute function pg_temp.reject_test_price();
set local role authenticated;
do $$declare p jsonb; before_state jsonb; begin
  select payload into p from fixture_payload where round_id=1;
  before_state:=public.fantasy_state();
  begin perform public.fantasy_admin('correct',1,p,'test-failed-correction','Synthetic atomicity failure'); raise exception 'injected failure was ignored';
    exception when raise_exception then if sqlerrm<>'Synthetic storage failure' then raise; end if; end;
  if public.fantasy_state()-'server_now'<>before_state-'server_now' then raise exception 'failed correction left partial effects'; end if;
end$$;
reset role;
do $$begin
  if exists(select 1 from public.fantasy_settlements where operation_key='test-failed-correction') then raise exception 'failed correction committed idempotency key'; end if;
  if (select sum(balance) from public.fantasy_teams)<>(select sum(initial_balance) from public.fantasy_teams)+(select sum(delta) from fantasy_private.ledger) then raise exception 'seven-round wallet/ledger mismatch'; end if;
  if exists(select 1 from fantasy_private.ledger l where kind='eliminate' and delta<>fantasy_private.price(player_key,round_id+1)) then raise exception 'dependent auto sale not corrected'; end if;
end$$;
rollback;
