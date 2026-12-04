import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated PostgreSQL proves SQL behavior, not Supabase Auth or PostgREST.
const dir = mkdtempSync(path.join(os.tmpdir(), 'fantasy-cj7-db-'));
const bin = process.env.FANTASY_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin';
const port = 55432;
const correctionReversal=process.argv.includes('--correction-reversal')||process.argv.includes('--known-correction-blocker');
let started = false;
function cleanup() {
  if (started) {
    try {
      run(path.join(bin, 'pg_ctl'), ['-D', path.join(dir, 'data'), '-m', 'fast', '-w', 'stop']);
    } catch (error) {
      throw new Error(`PostgreSQL did not stop; retained isolated test data at ${dir}: ${error.message}`);
    }
    started=false;
  }
  rmSync(dir, { recursive: true, force: true });
}
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });
function run(command, args, input) {
  const result = spawnSync(command, args, { input, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${path.basename(command)} failed:\n${result.stderr || result.stdout}`);
  return result.stdout;
}
const psql = args => run(path.join(bin, 'psql'), ['-X', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-p', String(port), '-d', 'postgres', ...args]);
function concurrently(sql) {
  return new Promise(resolve => {
    const child = spawn(path.join(bin, 'psql'), ['-X','-q','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-c',sql]);
    let output=''; child.stdout.on('data', data => {output+=data}); child.stderr.on('data', data => {output+=data});
    child.on('error', error => resolve({code:-1,output:error.message}));
    child.on('close', code => resolve({code,output}));
  });
}
async function waitForSql(condition,description,timeoutMs=1500) {
  const deadline=Date.now()+timeoutMs;
  while(Date.now()<deadline) {
    if(psql(['-At','-c',`select (${condition})::text`]).trim()==='true') return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error(description);
}
try {
  run(path.join(bin, 'initdb'), ['-D', path.join(dir, 'data'), '-A', 'trust', '--no-instructions']);
  run(path.join(bin, 'pg_ctl'), ['-D', path.join(dir, 'data'), '-l', path.join(dir, 'postgres.log'), '-o', `-k ${dir} -p ${port} -c listen_addresses=''`, '-w', 'start']);
  started = true;
  psql(['-c', `create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key default gen_random_uuid());
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`]);
  const migrations = ['supabase/migrate-fantasy-schema.sql'];
  if (!process.argv.includes('--schema-only')) migrations.push('supabase/migrate-fantasy-market.sql','supabase/migrate-fantasy-late-entry.sql');
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) migrations.push('supabase/migrate-fantasy-settlement.sql');
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) migrations.push('supabase/migrate-fantasy-correction-reversal.sql');
  if (!process.argv.includes('--schema-only')) migrations.push('supabase/migrate-fantasy-snapshot-trigger-security.sql');
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) migrations.push('supabase/migrations/20261013031854_fantasy_initial_balance_80.sql');
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) migrations.push('supabase/migrations/20261013041545_fantasy_pr_only_initial_prices_v2.sql');
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) migrations.push('supabase/migrations/20261013120000_fantasy_pricing_coefficient_90_reset.sql');
  for (const file of migrations) {
    if (file.endsWith('_fantasy_pr_only_initial_prices_v2.sql')) {
      psql(['-c', `with admin_user as (insert into auth.users default values returning id)
        insert into fantasy_private.admins(user_id) select id from admin_user;
        with trade_user as (insert into auth.users default values returning id)
        insert into public.fantasy_teams(user_id,username,start_round,initial_balance,balance)
          select id,'pricing-fixture',1,80,80 from trade_user;
        insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta)
          select t.id,1,p.player_key,k.kind,case k.kind when 'buy' then -p.initial_price else p.initial_price end
          from public.fantasy_teams t
          cross join (select player_key,initial_price from public.fantasy_players order by player_key limit 9) p
          cross join (values('buy'::text),('sell'::text)) k(kind)
          where t.username='pricing-fixture';
        update public.fantasy_rounds set status='ABERTA',first_game_at=statement_timestamp()+interval '90 minutes',
          deadline=statement_timestamp()+interval '60 minutes' where season='CJ7' and number=1;`]);
    }
    if (!file.endsWith('_fantasy_pricing_coefficient_90_reset.sql')) psql(['-f', file]);
    if (file.endsWith('_fantasy_pr_only_initial_prices_v2.sql')) {
      psql(['-f', 'supabase/test-fantasy-pricing-v2.sql']);
      psql(['-f', file]);
      psql(['-f', 'supabase/test-fantasy-pricing-v2.sql']);
      psql(['-c', `delete from public.fantasy_audit_log where action='initial_prices_pr_only';
        delete from public.fantasy_settlements where operation_key='fantasy-cj7-pr-only-initial-prices-v2';
        delete from fantasy_private.ledger where team_id in(select id from public.fantasy_teams where username='pricing-fixture');
        delete from public.fantasy_teams where username='pricing-fixture';
        delete from fantasy_private.admins where user_id not in(select user_id from public.fantasy_teams);
        delete from auth.users where not exists(select 1 from public.fantasy_teams t where t.user_id=auth.users.id)
          and not exists(select 1 from fantasy_private.admins a where a.user_id=auth.users.id);
        update public.fantasy_rounds set status='FECHADA',first_game_at='2026-10-18 19:00:00-03',
          deadline='2026-10-18 18:30:00-03' where season='CJ7' and number=1;`]);
      console.log('PASS PR-only initial prices migration, 24 changed values, idempotent retry, audit, and unchanged trade ledger.');
    }
    if (file.endsWith('_fantasy_pricing_coefficient_90_reset.sql')) {
      psql(['-c', `with admin_user as (insert into auth.users default values returning id)
        insert into fantasy_private.admins(user_id) select id from admin_user;
        with trade_user as (insert into auth.users default values returning id)
        insert into public.fantasy_teams(user_id,username,start_round,initial_balance,balance)
          select id,'pricing-roster',1,80,80 from trade_user;
        do $$declare cost numeric; tid bigint; begin
          select id into tid from public.fantasy_teams where username='pricing-roster';
          with chosen as (select player_key,initial_price,row_number() over(order by initial_price,player_key)::integer slot
            from public.fantasy_players where pot=5 order by initial_price,player_key limit 4)
          insert into public.fantasy_rosters(team_id,player_key,slot,is_captain)
            select tid,player_key,slot,slot=1 from chosen;
          select sum(p.initial_price) into cost from public.fantasy_rosters ro join public.fantasy_players p using(player_key) where ro.team_id=tid;
          update public.fantasy_teams set balance=80-cost where id=tid;
          insert into fantasy_private.ledger(team_id,round_id,player_key,kind,delta)
            select tid,1,p.player_key,'buy',-p.initial_price from public.fantasy_rosters ro
            join public.fantasy_players p using(player_key) where ro.team_id=tid;
          update public.fantasy_rounds set status='ABERTA',first_game_at=statement_timestamp()+interval '90 minutes',
            deadline=statement_timestamp()+interval '60 minutes' where id=1;
        end$$;`]);
      psql(['-f', file]);
      psql(['-f', 'supabase/test-fantasy-pricing-v3.sql']);
      psql(['-f', file]);
      psql(['-f', 'supabase/test-fantasy-pricing-v3.sql']);
      psql(['-c', `delete from fantasy_private.ledger where team_id in(select id from public.fantasy_teams where username='pricing-roster');
        delete from public.fantasy_teams where username='pricing-roster';
        delete from public.fantasy_audit_log where action='initial_prices_pr_only_reset';
        delete from public.fantasy_settlements where operation_key='fantasy-cj7-prices-52-7-balance-90-v3';
        delete from fantasy_private.admins;
        delete from auth.users where not exists(select 1 from public.fantasy_teams t where t.user_id=auth.users.id);
        update public.fantasy_rounds set status='FECHADA',first_game_at='2026-10-18 19:00:00-03',
          deadline='2026-10-18 18:30:00-03' where id=1;`]);
      console.log('PASS v3 coefficient 52.7, exact 90-pastuca lineup, roster liquidation, all-team reset, audit, and idempotent retry.');
    }
  }
  psql(['-f', 'supabase/test-fantasy.sql']);
  if (correctionReversal) {
    if (process.argv.includes('--schema-only') || process.argv.includes('--market-only')) throw new Error('The known blocker requires the full schema');
    const setup=readFileSync('supabase/test-fantasy-settlement.sql','utf8');
    const boundary="select public.fantasy_trade('daftzera','buy');";
    if (!setup.includes(boundary)) throw new Error('Known blocker fixture boundary changed');
    run(path.join(bin,'psql'),['-X','-v','ON_ERROR_STOP=1','-h',dir,'-p',String(port),'-d','postgres','-f','-'],
      setup.slice(0,setup.indexOf(boundary))+readFileSync('supabase/reproduce-fantasy-correction-blocker.sql','utf8'));
    console.log('PASS FCJ7-010 covered reversals and insufficient-refund rollback preserve snapshots, wallet, ledger, roster, audit, and idempotency.');
  } else {
  if (!process.argv.includes('--schema-only')) psql(['-f', 'supabase/test-fantasy-market.sql']);
  if (!process.argv.includes('--schema-only') && !process.argv.includes('--market-only')) psql(['-f', 'supabase/test-fantasy-settlement.sql']);
  if (!process.argv.includes('--schema-only')) {
    psql(['-c', `create table public.fantasy_test_users(label text primary key,id uuid not null);
      with u as (insert into auth.users default values returning id) insert into public.fantasy_test_users select 'trader',id from u;
      with u as (insert into auth.users default values returning id) insert into public.fantasy_test_users select 'late',id from u;
      select set_config('request.jwt.claim.sub',(select id::text from public.fantasy_test_users where label='trader'),false);
      update public.fantasy_rounds set status='ABERTA' where id=1;
      set role authenticated; select public.fantasy_create_team('ConcurrencyFixture');`]);
    const claim=`select set_config('request.jwt.claim.sub',(select id::text from public.fantasy_test_users where label='trader'),false); set role authenticated;`;
    const lateClaim=`select set_config('request.jwt.claim.sub',(select id::text from public.fantasy_test_users where label='late'),false); set role authenticated;`;
    const attempts=await Promise.all(['rhandreco','leon1d4s','nollan9'].map(player => concurrently(`${claim} select public.fantasy_trade('${player}','buy');`)));
    if (attempts.filter(r => r.code===0).length!==2 || attempts.some(r => r.code!==0 && !r.output.includes('Insufficient pastucas'))) throw new Error('Concurrent budget test failed');
    psql(['-c', `do $$begin if (select balance from public.fantasy_teams)<0 or (select count(*) from public.fantasy_rosters)<>2 then raise exception 'Concurrent overspend'; end if; end$$;
      update public.fantasy_rounds set deadline=statement_timestamp()+interval '3 seconds',first_game_at=statement_timestamp()+interval '30 minutes 3 seconds' where id=1;`]);
    const blocker=concurrently(`begin; select 1 from public.fantasy_seasons where id='CJ7' for update; select pg_sleep(5) as fantasy_test_lock_holder; commit;`);
    const waiters=`exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%LateLockEntry%')
      and exists(select 1 from pg_stat_activity where wait_event_type='Lock' and query like '%snalpinha%')`;
    const pending=[blocker];
    try {
      await waitForSql(`exists(select 1 from pg_stat_activity where wait_event='PgSleep' and query like '%fantasy_test_lock_holder%')`,'Season lock holder did not acquire the lock');
      const lateTrade=concurrently(`${claim} select public.fantasy_trade('snalpinha','buy');`);
      const lateJoin=concurrently(`${lateClaim} do $$declare s jsonb; begin
        s:=public.fantasy_create_team('LateLockEntry');
        if s->'team'->>'start_round' is distinct from '2' or (s->'team'->>'balance')::numeric is distinct from 90::numeric
          or s->'snapshot' is distinct from 'null'::jsonb then raise exception 'late team did not wait into the next round'; end if;
      end$$;`);
      pending.push(lateTrade,lateJoin);
      await waitForSql(`${waiters} and clock_timestamp()<(select deadline from public.fantasy_rounds where id=1)`,'Lock waiters did not start before the deadline');
      await waitForSql(`${waiters} and clock_timestamp()>=(select deadline from public.fantasy_rounds where id=1)`,'Lock waiters did not remain blocked until the server deadline passed',4000);
    } catch (error) {
      await Promise.allSettled(pending);
      throw error;
    }
    const [blocked,late,joining]=await Promise.all(pending);
    if (blocked.code!==0 || joining.code!==0) throw new Error(`Team creation did not recheck the server deadline after waiting on the season lock (blocker=${blocked.code}: ${blocked.output}; join=${joining.code}: ${joining.output})`);
    if (late.code===0 || !late.output.includes('Market closed')) throw new Error('Waiting trade crossed the server deadline');
    psql(['-c', 'select public.fantasy_lock(1);']);
    console.log('PASS concurrent purchases and team/trade deadline rechecks after verified lock waits.');
    if (!process.argv.includes('--market-only')) {
      psql(['-c', `insert into fantasy_private.admins select id from auth.users;
        update public.fantasy_seasons set parameters='{"rating_min":0,"rating_max":3,"version":1}';
        ${claim}
        select public.fantasy_admin('import',1,(select jsonb_build_object('matches',jsonb_agg(jsonb_build_object(
          'match_key',m.match_key,'faceit_id','test-concurrent-'||m.match_key,'status','played','records',
          (select jsonb_agg(jsonb_build_object('player_key',p.player_key,'granularity','serie','rating',1))
            from public.fantasy_players p where p.real_team in(m.team_a,m.team_b)))))
          from public.fantasy_matches m where round_id=1),'test-concurrent-import','Synthetic concurrency fixture');`]);
      const settlements=await Promise.all([1,2].map(() => concurrently(`${claim} select public.fantasy_admin('settle',1,'{}','test-concurrent-settle','Synthetic concurrency fixture');`)));
      if (settlements.some(r => r.code!==0)) throw new Error('Concurrent settlement retry failed');
      psql(['-c', `do $$begin
        if (select count(*) from public.fantasy_user_round_scores)<>1 or (select count(*) from public.fantasy_player_prices)<>30 then raise exception 'Duplicate concurrent settlement effects'; end if;
        if (select count(*) from public.fantasy_settlements where operation_key='test-concurrent-settle')<>1 then raise exception 'Duplicate settlement key'; end if;
      end$$;`]);
      console.log('PASS concurrent settlement retries (one score set and one price set).');
    }
  }
  console.log('PASS Fantasy PostgreSQL integration (isolated auth claims; no network).');
  }
} finally {
  cleanup();
}
