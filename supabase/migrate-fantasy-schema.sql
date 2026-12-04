-- Historical v1 bootstrap only. A fresh environment must continue through the ordered
-- Supabase migrations, including 20261013120000_fantasy_pricing_coefficient_90_reset.sql,
-- before it serves users; this script alone is not the current production schema.
-- Apply in order: schema, market, settlement, then fantasy seed generated from the versioned fixture.
begin;
set local lock_timeout = '5s';
create schema if not exists fantasy_private;
revoke all on schema fantasy_private from public, anon, authenticated;
grant usage on schema fantasy_private to anon, authenticated;

create table if not exists public.fantasy_seasons (
  id text primary key, initial_balance numeric(12,1) not null check(initial_balance=80),
  economy_version text not null check(economy_version='cj7-economy-v1'),
  parameters jsonb not null default '{"rating_min":null,"rating_max":null,"version":1}',
  recalculating boolean not null default false
);
create table if not exists public.fantasy_rounds (
  id integer primary key check(id between 1 and 7), season text not null references public.fantasy_seasons,
  number integer not null unique check(number between 1 and 7),
  status text not null default 'FECHADA' check(status in ('ABERTA','FECHADA','EM_APURACAO','FINALIZADA')),
  first_game_at timestamptz not null, deadline timestamptz not null,
  version integer not null default 0, lock_version integer not null default 0, locked_at timestamptz, check(deadline=first_game_at-interval '30 minutes')
);
create table if not exists public.fantasy_matches (
  match_key text primary key, round_id integer not null references public.fantasy_rounds,
  team_a text, team_b text, scheduled_at timestamptz not null,
  label text not null, check(team_a is null or team_b is null or team_a<>team_b)
);
create index if not exists fantasy_matches_round on public.fantasy_matches(round_id);
create table if not exists public.fantasy_players (
  player_key text primary key, nickname text not null unique, real_team text not null,
  pot integer not null check(pot between 1 and 5), rating numeric not null,
  pr numeric not null, matches integer not null check(matches>=0), avatar text,
  initial_price numeric(5,1) not null check(initial_price between 6 and 50), eligible boolean not null default true
);
create table if not exists public.fantasy_player_prices (
  round_id integer not null, player_key text not null references public.fantasy_players,
  version integer not null, price numeric(5,1) not null check(price between 6 and 50),
  variation numeric(5,1) not null, rating numeric(12,4),
  primary key(round_id,player_key,version)
);
create table if not exists public.fantasy_teams (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references auth.users on delete restrict,
  username text not null check(username ~ '^[A-Za-z0-9_-]{3,24}$'),
  initial_balance numeric(12,1) not null default 80 check(initial_balance>=0),
  balance numeric(12,1) not null default 80 check(balance>=0),
  start_round integer not null check(start_round between 1 and 8), created_at timestamptz not null default clock_timestamp()
);
create unique index if not exists fantasy_username_unique on public.fantasy_teams(lower(username));
create table if not exists public.fantasy_rosters (
  team_id bigint not null references public.fantasy_teams,
  player_key text not null references public.fantasy_players,
  slot integer not null check(slot between 1 and 5), is_captain boolean not null default false,
  primary key(team_id,player_key), unique(team_id,slot)
);
create unique index if not exists fantasy_one_captain on public.fantasy_rosters(team_id) where is_captain;
create table if not exists public.fantasy_snapshots (
  id bigint generated always as identity primary key, round_id integer not null references public.fantasy_rounds,
  team_id bigint not null references public.fantasy_teams, balance numeric(12,1) not null, lock_version integer not null,
  created_at timestamptz not null default clock_timestamp(), unique(round_id,team_id,lock_version)
);
create table if not exists public.fantasy_snapshot_players (
  snapshot_id bigint not null references public.fantasy_snapshots,
  player_key text not null references public.fantasy_players, price numeric(5,1) not null,
  is_captain boolean not null, primary key(snapshot_id,player_key)
);
create unique index if not exists fantasy_snapshot_one_captain on public.fantasy_snapshot_players(snapshot_id) where is_captain;
create table if not exists public.fantasy_player_results (
  round_id integer not null references public.fantasy_rounds, version integer not null,
  match_key text not null references public.fantasy_matches, faceit_id text not null,
  player_key text not null references public.fantasy_players,
  granularity text not null check(granularity in ('mapa','serie')), unit text not null,
  rating numeric(12,4) not null, primary key(round_id,version,match_key,player_key,unit),
  check((granularity='serie' and unit='serie') or (granularity='mapa' and unit<>'serie'))
);
create index if not exists idx_fantasy_player_results_match_key on public.fantasy_player_results(match_key);
create table if not exists public.fantasy_user_round_scores (
  round_id integer not null references public.fantasy_rounds, version integer not null,
  team_id bigint not null references public.fantasy_teams, points numeric(12,4) not null,
  patrimony numeric(12,1) not null, primary key(round_id,version,team_id)
);
create table if not exists public.fantasy_settlements (
  operation_key text primary key check(length(operation_key) between 8 and 120),
  action text not null, round_id integer references public.fantasy_rounds,
  version integer, request jsonb not null, response jsonb not null,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_fantasy_settlements_round_id on public.fantasy_settlements(round_id);
create table if not exists public.fantasy_audit_log (
  id bigint generated always as identity primary key, actor uuid not null references auth.users,
  action text not null, round_id integer, reason text not null,
  detail jsonb not null, created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_fantasy_audit_log_actor on public.fantasy_audit_log(actor);
create table if not exists fantasy_private.admins(user_id uuid primary key references auth.users);
create table if not exists fantasy_private.imports (
  round_id integer not null references public.fantasy_rounds, version integer not null,
  payload jsonb not null, reason text not null, primary key(round_id,version)
);
-- Ledger records actual executed prices; corrections never retroactively reprice voluntary trades.
create table if not exists fantasy_private.ledger (
  id bigint generated always as identity primary key, team_id bigint not null references public.fantasy_teams,
  round_id integer not null, player_key text not null references public.fantasy_players,
  kind text not null check(kind in ('buy','sell','eliminate')), delta numeric(12,1) not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(team_id,round_id,player_key,kind,id)
);
create unique index if not exists fantasy_once_eliminated on fantasy_private.ledger(team_id,player_key) where kind='eliminate';
create table if not exists fantasy_private.eliminations (
  round_id integer not null references public.fantasy_rounds,
  real_team text not null unique, primary key(round_id,real_team)
);
create index if not exists fantasy_ledger_team on fantasy_private.ledger(team_id,round_id);

create or replace function fantasy_private.maintenance(p numeric) returns numeric language sql immutable set search_path='' as $$
  select 0.80+sqrt(greatest(p-12,0)/55)
$$;
create or replace function fantasy_private.next_price(p numeric,r numeric) returns numeric language sql immutable set search_path='' as $$
  select case when r is null then p else round(least(50,greatest(6,p+least(least(1.5,p*0.15),greatest(-least(1.5,p*0.10),5*(r-fantasy_private.maintenance(p)))))),1) end
$$;
create or replace function fantasy_private.price(p_player text,p_round integer default 8) returns numeric language sql stable set search_path='' as $$
  select coalesce((select pp.price from public.fantasy_player_prices pp join public.fantasy_rounds r on r.id=pp.round_id
    where pp.player_key=p_player and r.status='FINALIZADA' and pp.version=r.version and r.number<p_round
    order by r.number desc limit 1),(select initial_price from public.fantasy_players where player_key=p_player))
$$;
create or replace function fantasy_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(select 1 from fantasy_private.admins where user_id=auth.uid())
$$;
create or replace function fantasy_private.immutable_snapshot() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Snapshot is immutable'; end$$;
drop trigger if exists immutable_snapshot on public.fantasy_snapshots;
create trigger immutable_snapshot before update or delete on public.fantasy_snapshots for each row execute function fantasy_private.immutable_snapshot();
drop trigger if exists immutable_snapshot_players on public.fantasy_snapshot_players;
create trigger immutable_snapshot_players before update or delete on public.fantasy_snapshot_players for each row execute function fantasy_private.immutable_snapshot();
create or replace function fantasy_private.valid_snapshot() returns trigger language plpgsql set search_path='' as $$
begin
  if (select count(*) from public.fantasy_snapshot_players where snapshot_id=new.id)<>5
    or (select count(*) from public.fantasy_snapshot_players where snapshot_id=new.id and is_captain)<>1 then raise exception 'Snapshot requires five players and one captain'; end if;
  return new;
end$$;
drop trigger if exists valid_snapshot on public.fantasy_snapshots;
create constraint trigger valid_snapshot after insert on public.fantasy_snapshots deferrable initially deferred for each row execute function fantasy_private.valid_snapshot();

do $$declare t text; begin
  foreach t in array array['fantasy_seasons','fantasy_rounds','fantasy_matches','fantasy_players','fantasy_player_prices','fantasy_teams','fantasy_rosters','fantasy_snapshots','fantasy_snapshot_players','fantasy_player_results','fantasy_user_round_scores','fantasy_settlements','fantasy_audit_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
  foreach t in array array['fantasy_seasons','fantasy_rounds','fantasy_matches','fantasy_players'] loop
    execute format('grant select on public.%I to anon,authenticated',t);
    execute format('drop policy if exists fantasy_public_read on public.%I',t);
    execute format('create policy fantasy_public_read on public.%I for select to anon,authenticated using(true)',t);
  end loop;
  foreach t in array array['admins','imports','ledger','eliminations'] loop
    execute format('alter table fantasy_private.%I enable row level security',t);
    execute format('revoke all on fantasy_private.%I from public,anon,authenticated',t);
  end loop;
end$$;
grant select on public.fantasy_teams,public.fantasy_rosters to authenticated;
drop policy if exists fantasy_own_team on public.fantasy_teams;
create policy fantasy_own_team on public.fantasy_teams for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists fantasy_own_roster on public.fantasy_rosters;
create policy fantasy_own_roster on public.fantasy_rosters for select to authenticated using(team_id in(select id from public.fantasy_teams where user_id=(select auth.uid())));
revoke all on all functions in schema fantasy_private from public,anon,authenticated;

insert into public.fantasy_seasons(id,initial_balance,economy_version) values('CJ7',80,'cj7-economy-v1') on conflict (id) do nothing;
-- Calendar is interpreted in America/Sao_Paulo (BRT), stored as UTC instants.
insert into public.fantasy_rounds(id,season,number,first_game_at,deadline)
select n,'CJ7',n,start_at,start_at-interval '30 minutes' from (values
 (1,'2026-10-18 19:00:00-03'::timestamptz),(2,'2026-10-25 19:00:00-03'::timestamptz),
 (3,'2026-11-08 19:00:00-03'::timestamptz),(4,'2026-11-15 19:00:00-03'::timestamptz),
 (5,'2026-11-22 19:00:00-03'::timestamptz),(6,'2026-11-29 19:00:00-03'::timestamptz),
 (7,'2026-12-06 21:00:00-03'::timestamptz)) as x(n,start_at)
on conflict (id) do nothing;
insert into public.fantasy_matches values
 ('R1-M1',1,'imb4','iAgoLas','2026-10-18 19:00-03','imb4 × iAgoLas'),
 ('R1-M2',1,'LBasqueira','JubalecsTTV','2026-10-18 21:00-03','LBasqueira × JubalecsTTV'),
 ('R1-M3',1,'umone1','daftzera','2026-10-19 21:00-03','umone1 × daftzera'),
 ('R2-M1',2,'JubalecsTTV','daftzera','2026-10-25 19:00-03','JubalecsTTV × daftzera'),
 ('R2-M2',2,'iAgoLas','umone1','2026-10-25 21:00-03','iAgoLas × umone1'),
 ('R2-M3',2,'imb4','LBasqueira','2026-10-26 21:00-03','imb4 × LBasqueira'),
 ('R3-M1',3,'LBasqueira','umone1','2026-11-08 19:00-03','LBasqueira × umone1'),
 ('R3-M2',3,'iAgoLas','daftzera','2026-11-08 21:00-03','iAgoLas × daftzera'),
 ('R3-M3',3,'imb4','JubalecsTTV','2026-11-09 21:00-03','imb4 × JubalecsTTV'),
 ('R4-M1',4,'LBasqueira','daftzera','2026-11-15 19:00-03','LBasqueira × daftzera'),
 ('R4-M2',4,'imb4','umone1','2026-11-15 21:00-03','imb4 × umone1'),
 ('R4-M3',4,'iAgoLas','JubalecsTTV','2026-11-16 21:00-03','iAgoLas × JubalecsTTV'),
 ('R5-M1',5,'JubalecsTTV','umone1','2026-11-22 19:00-03','JubalecsTTV × umone1'),
 ('R5-M2',5,'imb4','daftzera','2026-11-22 21:00-03','imb4 × daftzera'),
 ('R5-M3',5,'iAgoLas','LBasqueira','2026-11-23 21:00-03','iAgoLas × LBasqueira'),
 ('R6-M1',6,null,null,'2026-11-29 19:00-03','2º colocado × 3º colocado'),
 ('R6-M2',6,null,null,'2026-11-29 21:00-03','1º colocado × 4º colocado'),
 ('R7-M1',7,null,null,'2026-12-06 21:00-03','Vencedores das semifinais')
on conflict (match_key) do nothing;
insert into public.fantasy_players(player_key,nickname,real_team,pot,rating,pr,matches,avatar,initial_price)
select player_key,nickname,real_team,pot,rating,pr,matches,avatar,price from jsonb_to_recordset($seed$[{"player_key":"rhandreco","nickname":"rhandreco","real_team":"JubalecsTTV","pot":1,"rating":1.54,"pr":1.594,"matches":148,"price":42.1,"avatar":"https://distribution.faceit-cdn.net/images/272fda2e-029d-4853-90a8-542f92160010.jpg"},{"player_key":"leon1d4s","nickname":"LEON1D4S","real_team":"imb4","pot":1,"rating":1.46,"pr":1.409,"matches":102,"price":34.5,"avatar":"https://distribution.faceit-cdn.net/images/6ea375dc-1e62-4cb0-8943-7ffd7cf95571.jpg"},{"player_key":"nollan9","nickname":"nollan9","real_team":"iAgoLas","pot":1,"rating":1.36,"pr":1.421,"matches":134,"price":29.5,"avatar":"https://distribution.faceit-cdn.net/images/e3c96b86-3cca-43ff-b5fd-c3c4bac9da19.jpg"},{"player_key":"bobz1k4hs","nickname":"bobz1k4hs","real_team":"LBasqueira","pot":1,"rating":1.35,"pr":1.387,"matches":168,"price":28.7,"avatar":"https://distribution.faceit-cdn.net/images/d8f73628-afa1-4057-8c96-5063be775388.jpg"},{"player_key":"pauletovski","nickname":"Pauletovski","real_team":"daftzera","pot":1,"rating":1.29,"pr":1.423,"matches":109,"price":26.3,"avatar":"https://distribution.faceit-cdn.net/images/e18c5198-40d9-4c0f-b97e-14403fc371a7.jpg"},{"player_key":"snoop-d0gg","nickname":"Snoop-D0gg","real_team":"LBasqueira","pot":2,"rating":1.29,"pr":1.255,"matches":313,"price":24.9,"avatar":"https://distribution.faceit-cdn.net/images/3554b558-b74b-4d2c-9551-dc78cc312991.jpg"},{"player_key":"roxu__","nickname":"Roxu__","real_team":"umone1","pot":1,"rating":1.26,"pr":1.259,"matches":170,"price":23.5,"avatar":"https://distribution.faceit-cdn.net/images/2a65ce4e-43df-44f9-be2b-e569bf5acfc0.jpg"},{"player_key":"tohru_sc","nickname":"tohru_sc","real_team":"umone1","pot":3,"rating":1.21,"pr":1.107,"matches":101,"price":20.2,"avatar":"https://distribution.faceit-cdn.net/images/34d36ba0-f4e9-4fd1-a930-5bbe6fe5e3ae.jpg"},{"player_key":"iagolas","nickname":"iAgoLas","real_team":"iAgoLas","pot":2,"rating":1.16,"pr":1.14,"matches":245,"price":19,"avatar":"https://distribution.faceit-cdn.net/images/cc71dea4-8feb-4529-a10f-5016aa4843ef.jpg"},{"player_key":"polippera","nickname":"polippera","real_team":"imb4","pot":2,"rating":1.16,"pr":1.144,"matches":255,"price":19,"avatar":"https://distribution.faceit-cdn.net/images/9c106404-81a6-495f-91a3-5490b50b43bb.jpg"},{"player_key":"lbasqueira","nickname":"LBasqueira","real_team":"LBasqueira","pot":3,"rating":1.14,"pr":1.138,"matches":196,"price":18.3,"avatar":"https://distribution.faceit-cdn.net/images/119400af-9a86-4666-b874-dc54d1344734.jpg"},{"player_key":"mromanino","nickname":"Mromanino","real_team":"daftzera","pot":2,"rating":1.13,"pr":1.143,"matches":334,"price":18,"avatar":"https://distribution.faceit-cdn.net/images/de614e8f-f74d-4015-81cb-118c1da215ba.jpg"},{"player_key":"dhigo92","nickname":"dhigo92","real_team":"umone1","pot":3,"rating":1.11,"pr":1.071,"matches":193,"price":17.1,"avatar":"https://distribution.faceit-cdn.net/images/c555ab7c-d357-4f09-836b-e0aa194a485a.jpg"},{"player_key":"imb4","nickname":"imb4","real_team":"imb4","pot":3,"rating":1.1,"pr":1.103,"matches":181,"price":16.9,"avatar":"https://distribution.faceit-cdn.net/images/8878107c-913d-4ac3-b8de-39db359f39a7.jpg"},{"player_key":"jubalecsttv","nickname":"JubalecsTTV","real_team":"JubalecsTTV","pot":2,"rating":1.09,"pr":1.146,"matches":192,"price":16.8,"avatar":"https://distribution.faceit-cdn.net/images/d1ccedbc-f502-4212-bb23-b4c351f9d24b.jpg"},{"player_key":"daftzera","nickname":"daftzera","real_team":"daftzera","pot":3,"rating":1.09,"pr":1.127,"matches":263,"price":16.7,"avatar":"https://distribution.faceit-cdn.net/images/b968b48d-035c-4bbc-b590-7b059ea79462.jpg"},{"player_key":"r1tzx","nickname":"R1tzx","real_team":"iAgoLas","pot":3,"rating":1.08,"pr":1.128,"matches":104,"price":16.6,"avatar":"https://distribution.faceit-cdn.net/images/e0c75283-f757-46fd-8592-f3115e33a234.jpg"},{"player_key":"l1ttle-xddd","nickname":"L1TTLE-xddd","real_team":"JubalecsTTV","pot":4,"rating":1.07,"pr":0.986,"matches":210,"price":15.7,"avatar":"https://distribution.faceit-cdn.net/images/cda84fa4-980c-43b3-8059-c4c5b1ee6aa8.jpg"},{"player_key":"umone1","nickname":"umone1","real_team":"umone1","pot":2,"rating":1.04,"pr":1.154,"matches":280,"price":15.4,"avatar":"https://distribution.faceit-cdn.net/images/95c89501-2379-4425-b5e4-684b536df851.jpg"},{"player_key":"cissuu","nickname":"Cissuu","real_team":"iAgoLas","pot":4,"rating":1.04,"pr":0.972,"matches":100,"price":14.8,"avatar":"https://distribution.faceit-cdn.net/images/a918dedd-9a74-4e35-aee6-ccc586691c8b.jpg"},{"player_key":"jungee-","nickname":"jungee-","real_team":"imb4","pot":4,"rating":0.93,"pr":1.01,"matches":121,"price":13.2,"avatar":"https://distribution.faceit-cdn.net/images/7d1960e2-6d71-4d48-9b16-4cc401beafe2.jpg"},{"player_key":"caiosergioo","nickname":"caiosergioo","real_team":"JubalecsTTV","pot":4,"rating":0.92,"pr":0.955,"matches":247,"price":12.9,"avatar":"https://distribution.faceit-cdn.net/images/bcb90ace-808f-4cfc-8168-bfba78ed93f1.jpg"},{"player_key":"mwtheus","nickname":"mwtheus","real_team":"daftzera","pot":5,"rating":0.93,"pr":0.885,"matches":167,"price":12.9,"avatar":"https://distribution.faceit-cdn.net/images/575fac2d-7e97-4b59-a1cd-5acaf57581cb.jpg"},{"player_key":"pedr0bear","nickname":"pedr0bear","real_team":"daftzera","pot":4,"rating":0.9,"pr":0.953,"matches":113,"price":12.7,"avatar":"https://distribution.faceit-cdn.net/images/148fc95f-ce5e-4522-b4ec-379799e54c1a.jpg"},{"player_key":"kgadoo","nickname":"KgAdOo","real_team":"iAgoLas","pot":5,"rating":0.91,"pr":0.883,"matches":109,"price":12.6,"avatar":"https://distribution.faceit-cdn.net/images/291e62d0-a9dd-4b2c-b345-35caa8488fea.jpg"},{"player_key":"zorkk","nickname":"zorKk","real_team":"JubalecsTTV","pot":5,"rating":0.91,"pr":0.887,"matches":6,"price":12.6,"avatar":"https://distribution.faceit-cdn.net/images/5a04d500-be5f-4cc1-aca0-595df8328601.jpg"},{"player_key":"medzr","nickname":"MedzR","real_team":"imb4","pot":5,"rating":0.9,"pr":0.866,"matches":129,"price":12.5,"avatar":"https://distribution.faceit-cdn.net/images/4e0240bd-f96d-4042-803c-4c5f1a79b26d.jpg"},{"player_key":"leo1800","nickname":"Leo1800","real_team":"umone1","pot":5,"rating":0.88,"pr":0.858,"matches":112,"price":12.3,"avatar":"https://distribution.faceit-cdn.net/images/d52dbd99-7e71-4407-9d94-806edb1fd612.jpg"},{"player_key":"snalpinha","nickname":"SnalpinhA","real_team":"LBasqueira","pot":5,"rating":0.87,"pr":0.846,"matches":100,"price":12.3,"avatar":"https://distribution.faceit-cdn.net/images/5db650fe-aadc-4e68-918f-55c8be57fb63.jpg"},{"player_key":"_hotz","nickname":"_hoTz","real_team":"LBasqueira","pot":4,"rating":0.86,"pr":0.888,"matches":289,"price":12.2,"avatar":"https://distribution.faceit-cdn.net/images/f99f8df7-8994-4a16-9c09-7fd06595f76a.jpg"}]$seed$::jsonb)
as p(player_key text,nickname text,real_team text,pot integer,rating numeric,pr numeric,matches integer,avatar text,price numeric)
on conflict (player_key) do nothing;
commit;
