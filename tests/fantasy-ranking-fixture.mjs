import {readFileSync} from 'node:fs';import {startDatabase} from './apostuca/db-harness.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
export function setupRankingDatabase({market=false}={}) {
 const db=startDatabase();try{db.sql(file('supabase/migrate-fantasy-schema.sql'));if(market)db.sql(file('supabase/migrate-fantasy-market.sql'));db.sql(file('supabase/migrations/20261019162104_fantasy_public_stats.sql'));db.sql(file('supabase/migrations/20261019164020_fantasy_popularity_eligible_catalog.sql'));db.sql(file('supabase/migrations/20261019164654_fantasy_partial_user_ranking.sql'));
 const catalog=JSON.parse(file('data/fantasy-cj7-v3.json')).players;
 db.sql(`update public.fantasy_players p set initial_price=v.price from jsonb_to_recordset('${JSON.stringify(catalog).replaceAll("'","''")}'::jsonb) as v(player_key text,price numeric) where p.player_key=v.player_key;`);
 db.sql(`insert into auth.users(id,email) select ('91000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'synthetic-'||n||'@example.invalid' from generate_series(1,34) n;
 insert into public.fantasy_teams(user_id,username,start_round,initial_balance,balance) select id,'team_'||lpad(row_number() over(order by id)::text,2,'0'),1,90,90 from auth.users;
 update public.fantasy_rounds set deadline=statement_timestamp()-interval '1 day',first_game_at=statement_timestamp()-interval '1 day'+interval '30 minutes',locked_at=statement_timestamp()-interval '1 hour',lock_version=1 where number=1;
 begin;
 insert into public.fantasy_snapshots(round_id,team_id,balance,lock_version) select 1,id,90-(select sum(initial_price) from public.fantasy_players where player_key in('imb4','jungee-','medzr','leon1d4s','mwtheus')),1 from public.fantasy_teams order by id limit 33;
 insert into public.fantasy_snapshot_players(snapshot_id,player_key,price,is_captain)
 select sn.id,p.player_key,p.initial_price,p.i=1 from public.fantasy_snapshots sn cross join
 (select fp.*,row_number() over(order by player_key) i from public.fantasy_players fp where player_key in('imb4','jungee-','medzr','leon1d4s','mwtheus')) p;
 commit;`);
 return db;
 }catch(error){db.cleanup();throw error;}
}
