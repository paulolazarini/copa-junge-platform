// Test-only support. Loads official Pastola commands; Pick'em publisher body has ONLY its
// future cutoff moved into the past because the host clock precedes the playoff stage.
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
export function installSources(db){
 for(const p of ['supabase/migrate-fantasy-schema.sql','supabase/migrate-fantasy-market.sql','supabase/migrate-fantasy-settlement.sql'])db.sql(file(p));
 db.sql(`create schema cj7_private;grant usage on schema cj7_private to authenticated;
 create table public.cj7_pickem_settings(id boolean primary key default true check(id),playoff_seeds text[],playoff_pick_deadline timestamptz not null);
 insert into public.cj7_pickem_settings values(true,null,statement_timestamp()+interval '30 days');
 create table public.cj7_pickem_entries(user_id uuid,username text,picks jsonb,updated_at timestamptz);
 alter table public.cj7_pickem_settings enable row level security;revoke all on public.cj7_pickem_settings from public,anon,authenticated;
 create policy read_settings on public.cj7_pickem_settings for select to authenticated using(id);grant select on public.cj7_pickem_settings to authenticated;
 update public.fantasy_rounds set status='FECHADA',lock_version=0,locked_at=null,deadline=statement_timestamp()+interval '2 days',first_game_at=statement_timestamp()+interval '2 days 30 minutes';
 update public.fantasy_seasons set parameters='{"rating_min":0,"rating_max":3,"version":1}';`);
 const migration=file('supabase/migrations/20261013045601_cj7_pickem_two_stages.sql'),start=migration.indexOf('create or replace function cj7_private.cj7_pickem_publish_seeds_core');
 const body=migration.slice(start,migration.indexOf('\n$$;',start)+4),adminEmail=/v_email <> '([^']+)'/.exec(body)[1];
 db.sql(body.replace("timestamptz '2026-11-23T21:00:00-03:00'","timestamptz '2000-01-01T00:00:00Z'"));
 db.sql(`revoke all on function cj7_private.cj7_pickem_publish_seeds_core(jsonb) from public,anon;grant execute on function cj7_private.cj7_pickem_publish_seeds_core(jsonb) to authenticated;
 create function public.cj7_pickem_publish_seeds(p_seeds jsonb) returns jsonb language sql security invoker as $$select cj7_private.cj7_pickem_publish_seeds_core(p_seeds)$$;
 revoke all on function public.cj7_pickem_publish_seeds(jsonb) from public,anon;grant execute on function public.cj7_pickem_publish_seeds(jsonb) to authenticated;`);
 return{adminEmail};
}
export function installCentral(db){db.sql(file('supabase/migrate-apostuca-notifications.sql'));db.sql(file('supabase/migrate-portal-notifications.sql'));}
