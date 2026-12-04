-- Run against an isolated database after schema.sql. The transaction is rolled back.
-- psql -v simulation_json='<completed snapshot>' -f test.sql
\set ON_ERROR_STOP on
begin;
select set_config('cj7.test_fixture', :'simulation_json', true);
set local role anon;

insert into public.cj7_simulations(id,mode,initial_order,picks)
select '11111111-1111-4111-8111-111111111111', 'pr',
       array(select jsonb_array_elements_text(current_setting('cj7.test_fixture')::jsonb->'initial_order')::integer),
       current_setting('cj7.test_fixture')::jsonb->'picks';
insert into public.cj7_simulations(id,mode,initial_order,picks)
select '22222222-2222-4222-8222-222222222222', 'pr', initial_order, picks from public.cj7_simulations limit 1;
insert into public.cj7_simulations(id,mode,initial_order,picks)
select '33333333-3333-4333-8333-333333333333', 'manual', initial_order, picks from public.cj7_simulations limit 1;
-- Mirrors PostgREST's resolution=ignore-duplicates retry.
insert into public.cj7_simulations(id,mode,initial_order,picks)
select '11111111-1111-4111-8111-111111111111', 'pr', initial_order, picks from public.cj7_simulations limit 1
on conflict (id) do nothing;

do $$
declare
    fixture jsonb := current_setting('cj7.test_fixture')::jsonb;
    order_ids integer[] := array(select jsonb_array_elements_text(fixture->'initial_order')::integer);
    picks jsonb := fixture->'picks';
    stats jsonb;
    modified jsonb;
begin
    if (select count(*) from public.cj7_simulations) <> 3 then raise exception 'Duplicate retry counted twice'; end if;
    if not public.cj7_valid_draft(order_ids,picks) then raise exception 'Valid draft rejected'; end if;
    if public.cj7_valid_draft(array[0,0,2,3,4,5],picks) then raise exception 'Duplicate captain accepted'; end if;
    if public.cj7_valid_draft(order_ids, '[]'::jsonb) then raise exception 'Incomplete draft accepted'; end if;
    if public.cj7_valid_draft(null,picks) then raise exception 'Null order accepted'; end if;
    if public.cj7_valid_draft(order_ids, null) then raise exception 'Null picks accepted'; end if;
    modified := jsonb_set(picks, '{1,player}', picks->0->'player');
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'Repeated player accepted'; end if;
    modified := jsonb_set(picks, '{0,player}', '23'::jsonb);
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'Wrong pot accepted'; end if;
    modified := jsonb_set(picks, '{0,team}', to_jsonb(((picks->0->>'team')::integer + 1) % 6));
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'Wrong turn accepted'; end if;
    modified := jsonb_set(picks, '{0,player}', '"0"'::jsonb);
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'String player ID accepted'; end if;
    modified := jsonb_set(picks, '{0,player}', '1.1'::jsonb);
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'Fractional player ID accepted'; end if;
    modified := jsonb_set(picks, '{0,extra}', 'true'::jsonb);
    if public.cj7_valid_draft(order_ids,modified) then raise exception 'Unknown fields accepted'; end if;
    stats := public.cj7_stats('pr');
    if (stats->>'total')::integer <> 2 then raise exception 'Wrong PR denominator'; end if;
    if jsonb_array_length(stats->'players') <> 24 then raise exception 'Wrong frequency count'; end if;
    if exists(select 1 from jsonb_array_elements(stats->'players') p where (p->>'count')::integer <> 2) then raise exception 'Wrong player frequencies'; end if;
    if jsonb_array_length(stats->'formations') <> 6 then raise exception 'Wrong complete formation count'; end if;
    if exists(select 1 from jsonb_array_elements(stats->'formations') f where jsonb_array_length(f->'players') <> 4 or (f->>'count')::integer <> 2) then raise exception 'Wrong formation frequencies'; end if;
    if (public.cj7_stats('manual')->>'total')::integer <> 1 then raise exception 'Manual filter failed'; end if;
    if (public.cj7_stats('all')->>'total')::integer <> 3 then raise exception 'All-mode filter failed'; end if;
    if (public.cj7_stats('unknown')->>'total')::integer <> 0 then raise exception 'Invalid filter returns data'; end if;
    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks) values ('44444444-4444-4444-8444-444444444444','pr',order_ids,'[]'::jsonb);
        raise exception 'Constraint failed to reject incomplete draft';
    exception when check_violation then null;
    end;
    begin
        update public.cj7_simulations set mode='manual';
        raise exception 'Anonymous update allowed';
    exception when insufficient_privilege then null;
    end;
    begin
        delete from public.cj7_simulations;
        raise exception 'Anonymous delete allowed';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks,created_at) values ('55555555-5555-4555-8555-555555555555','pr',order_ids,picks,now());
        raise exception 'Caller could overwrite creation time';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks,version) values ('55555555-5555-4555-8555-555555555555','pr',order_ids,picks,'cj7-v2');
        raise exception 'Caller could overwrite data version';
    exception when insufficient_privilege then null;
    end;
end;
$$;
rollback;
\echo PASS: anonymous save/read, complete-draft validation, unique IDs, mode filters, frequencies, lineups, and denied updates/deletes/metadata writes.
