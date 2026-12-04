-- DRAFT ONLY: coordinate rollback of frontend first, then this read projection.
-- Restores the exact pre-candidate read bodies; no data, result or ledger rollback.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $guard$
begin
 if exists(select 1 from pg_proc where oid in('apostuca_private.state()'::regprocedure,'apostuca_private.public_proposal(text)'::regprocedure) and proowner<>current_user::regrole::oid) then
  raise exception 'Read core owner differs; coordinate rollback ownership.';
 end if;
 if (select md5(prosrc) from pg_proc where oid='apostuca_private.state()'::regprocedure)<>'fe4c7e85524093e8fa545b79749b5683' then
  raise exception 'Apostuca state differs from completed candidate; inspect before rollback.';
 end if;
 if (select md5(prosrc) from pg_proc where oid='apostuca_private.public_proposal(text)'::regprocedure)<>'1edf39482c368fcffd05644fe47c3c66' then
  raise exception 'Apostuca public_proposal differs from completed candidate; inspect before rollback.';
 end if;
end $guard$;
do $patch$
declare signature text; definition text;
 marker text:=$marker$'result',apostuca_private.completed_result(p.id),'original_term_id',p.original_term_id$marker$;
begin
 foreach signature in array array['apostuca_private.state()','apostuca_private.public_proposal(text)'] loop
  definition:=pg_get_functiondef(signature::regprocedure);
  if (length(definition)-length(replace(definition,marker,'')))/length(marker)<>1 then
   raise exception 'Unexpected rollback marker: %',signature;
  end if;
  execute replace(definition,marker,$replacement$'original_term_id',p.original_term_id$replacement$);
 end loop;
end $patch$;
drop function apostuca_private.completed_result(uuid);
notify pgrst,'reload schema';
commit;
