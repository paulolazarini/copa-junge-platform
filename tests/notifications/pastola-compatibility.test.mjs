import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {setupRankingDatabase} from '../fantasy-ranking-fixture.mjs';import {asUser,jsonResult} from '../apostuca/db-harness.mjs';
const file=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('notification migrations coexist with published Pastola partial ranking without backfill or financial writes',t=>{
 const db=setupRankingDatabase();t.after(()=>db.cleanup());
 db.sql(`create table public.cj7_pickem_settings(id boolean primary key,playoff_seeds text[],playoff_pick_deadline timestamptz);insert into public.cj7_pickem_settings values(true,null,statement_timestamp()+interval '30 days')`);
 const fingerprint=()=>db.sql(`select md5(jsonb_build_object('rounds',(select jsonb_agg(r order by id) from public.fantasy_rounds r),'teams',(select jsonb_agg(t order by id) from public.fantasy_teams t),'prices',(select jsonb_agg(p order by round_id,player_key,version) from public.fantasy_player_prices p),'snapshots',(select jsonb_agg(s order by id) from public.fantasy_snapshots s),'scores',(select jsonb_agg(s order by round_id,team_id,version) from public.fantasy_user_round_scores s),'ledger',(select jsonb_agg(l order by id) from fantasy_private.ledger l),'partial',(select jsonb_agg(s order by round_id,revision) from fantasy_private.partial_snapshots s))::text)`);
 const ranking=()=>jsonResult(db.sql('set role anon;select public.fantasy_public_ranking();reset role;')).rows;
 const before=fingerprint(),rows=ranking();db.sql(file('supabase/migrate-apostuca-notifications.sql'));db.sql(file('supabase/migrate-portal-notifications.sql'));
 const user='91000000-0000-4000-8000-000000000001';for(let i=0;i<3;i++){const n=jsonResult(db.sql(asUser(user,'select public.portal_notifications()')));assert.equal(n.unread_count,0);assert.deepEqual(n.items,[]);}
 assert.equal(db.sql('select count(*) from portal_private.notification_events'),'0');assert.equal(fingerprint(),before);assert.deepEqual(ranking(),rows);
});
