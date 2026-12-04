-- DRAFT ONLY: coordinate and review before applying. No business data writes.
-- Requires 20261020041322_apostuca_current_display.sql and existing result flow.
-- Add only homologated status/outcome to the proposals already visible in each read core.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $guard$
begin
 if exists(select 1 from pg_proc where oid in('apostuca_private.state()'::regprocedure,'apostuca_private.public_proposal(text)'::regprocedure) and proowner<>current_user::regrole::oid) then
  raise exception 'Read core owner differs; coordinate helper ownership.';
 end if;
 if (select md5(prosrc) from pg_proc where oid='apostuca_private.state()'::regprocedure)<>'4ab2c57c5338f8ae686f709e503c721b' then
  raise exception 'Apostuca state changed or completed projection already installed; inspect before applying.';
 end if;
 if (select md5(prosrc) from pg_proc where oid='apostuca_private.public_proposal(text)'::regprocedure)<>'c6a2d5fd14cde81e1ee5b9a6974ae817' then
  raise exception 'Apostuca public_proposal changed or completed projection already installed; inspect before applying.';
 end if;
end $guard$;
-- Invoker-only, private, no client execute grant. Called inside the existing read cores.
create function apostuca_private.completed_result(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('status',r.status,'outcome',r.outcome)
 from apostuca_private.results r join apostuca_private.proposals p on p.id=r.proposal_id
 where p.id=p_id and p.state='accepted' and r.term_id=p.agreed_term_id and r.status='final';
$$;
revoke all on function apostuca_private.completed_result(uuid) from public,anon,authenticated;
do $patch$
declare signature text; definition text;
 marker text:=$marker$'original_term_id',p.original_term_id$marker$;
begin
 foreach signature in array array['apostuca_private.state()','apostuca_private.public_proposal(text)'] loop
  definition:=pg_get_functiondef(signature::regprocedure);
  if (length(definition)-length(replace(definition,marker,'')))/length(marker)<>1 then
   raise exception 'Unexpected read projection marker: %',signature;
  end if;
  execute replace(definition,marker,$replacement$'result',apostuca_private.completed_result(p.id),'original_term_id',p.original_term_id$replacement$);
 end loop;
end $patch$;
notify pgrst,'reload schema';
commit;
