-- Isolated database only, after schema.sql and migrate-pr-996.sql.
-- psql -v legacy_json='<v1 draft>' -v current_json='<v2 draft>' -f test-pr-996.sql
\set ON_ERROR_STOP on
begin;
select set_config('cj7.legacy_fixture', :'legacy_json', true);
select set_config('cj7.current_fixture', :'current_json', true);
set local role anon;

do $$
declare
    old_draft jsonb := current_setting('cj7.legacy_fixture')::jsonb;
    new_draft jsonb := current_setting('cj7.current_fixture')::jsonb;
    old_order integer[] := array(select jsonb_array_elements_text(old_draft->'initial_order')::integer);
    new_order integer[] := array(select jsonb_array_elements_text(new_draft->'initial_order')::integer);
    total_before integer := (public.cj7_stats('all')->>'total')::integer;
    manual_before integer := (public.cj7_stats('manual')->>'total')::integer;
    pr_before integer := (public.cj7_stats('pr')->>'total')::integer;
begin
    if not public.cj7_valid_draft(old_order, old_draft->'picks', 'cj7-v1') then raise exception 'Old rules rejected'; end if;
    if not public.cj7_valid_draft(new_order, new_draft->'picks', 'cj7-v2') then raise exception 'PR 996 rejected'; end if;
    if not public.cj7_valid_draft(old_order, old_draft->'picks') then raise exception 'Legacy RPC broken'; end if;
    if public.cj7_valid_draft(new_order, new_draft->'picks', 'cj7-v1') then raise exception 'New picks accepted under old rules'; end if;
    if public.cj7_valid_draft(old_order, old_draft->'picks', 'cj7-v2') then raise exception 'Old picks accepted under new rules'; end if;
    if public.cj7_valid_draft(new_order, new_draft->'picks', null) or public.cj7_valid_draft(new_order, new_draft->'picks', 'unknown') then raise exception 'Invalid version accepted'; end if;
    if public.cj7_valid_draft(new_order, '[]'::jsonb, 'cj7-v2') then raise exception 'Incomplete draft accepted'; end if;
    if public.cj7_valid_draft(new_order, jsonb_set(new_draft->'picks', '{1,player}', new_draft->'picks'->0->'player'), 'cj7-v2') then raise exception 'Repeated player accepted'; end if;

    insert into public.cj7_simulations(id, mode, initial_order, picks)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'manual', old_order, old_draft->'picks');
    if (select version from public.cj7_simulations where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') <> 'cj7-v1' then raise exception 'Old-client default changed'; end if;
    insert into public.cj7_simulations(id, mode, initial_order, picks, version)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'pr', new_order, new_draft->'picks', 'cj7-v2');
    insert into public.cj7_simulations(id, mode, initial_order, picks, version)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'pr', new_order, new_draft->'picks', 'cj7-v2') on conflict(id) do nothing;
    if (public.cj7_stats('all')->>'total')::integer <> total_before + 2 then raise exception 'Versions not combined or duplicate counted'; end if;
    if (public.cj7_stats('manual')->>'total')::integer <> manual_before + 1 then raise exception 'Manual filter broken'; end if;
    if (public.cj7_stats('pr')->>'total')::integer <> pr_before + 1 then raise exception 'PR filter broken'; end if;
    if public.cj7_stats('all') <> public.cj7_stats('all', 'cj7-v1') or public.cj7_stats('all') <> public.cj7_stats('all', 'cj7-v2') or public.cj7_stats('all') <> public.cj7_stats('all', 'unknown') then raise exception 'Published clients still filter by version'; end if;
    if (select sum((p->>'count')::integer) from jsonb_array_elements(public.cj7_stats('all')->'players') p) <> (total_before + 2) * 24 then raise exception 'Combined pick frequencies incorrect'; end if;
    if (select sum((f->>'count')::integer) from jsonb_array_elements(public.cj7_stats('all')->'formations') f) <> (total_before + 2) * 6 then raise exception 'Combined lineups incorrect'; end if;

    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks,version)
        values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','pr',new_order,new_draft->'picks','cj7-v1');
        raise exception 'Constraint accepted wrong rules';
    exception when check_violation then null;
    end;
    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks,version)
        values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','pr',new_order,new_draft->'picks','unknown');
        raise exception 'Constraint accepted unknown version';
    exception when check_violation or insufficient_privilege then null;
    end;
    begin
        update public.cj7_simulations set version='cj7-v2';
        raise exception 'Anonymous update allowed';
    exception when insufficient_privilege then null;
    end;
    begin
        delete from public.cj7_simulations;
        raise exception 'Anonymous delete allowed';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.cj7_simulations(id,mode,initial_order,picks,version,created_at)
        values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','pr',new_order,new_draft->'picks','cj7-v2',now());
        raise exception 'Caller could set creation time';
    exception when insufficient_privilege then null;
    end;
end;
$$;
rollback;
\echo PASS: PR 996, original PR 1209, combined stats/frequencies/lineups, published clients, duplicate retry, and denied metadata/update/delete writes.
