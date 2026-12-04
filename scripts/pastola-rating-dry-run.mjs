// Offline only. Restores a minimal data copy, then evaluates SELECT-only previews.
// No network, credentials, accounts, team trades, corrections, or publication.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(process.argv[2] || '');
assert(process.argv[2], 'Pass protected backup directory');
const read = name => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
const backup = read('pastola-r1-baseline.json');
const columns = read('pastola-schema-columns.json');
const official = read('ratings_reference.json');
const scout = JSON.parse(readFileSync(new URL('../scout-cj7.json', import.meta.url)));
const identities = JSON.parse(readFileSync(new URL('../data/player-identities.json', import.meta.url)));
const tables = backup.tables;
const payload = structuredClone(tables['fantasy_private.imports'].find(i => i.round_id === 1 && i.version === 1).payload);
const identityProof = [];
const excluded = [];
const sourceValues = new Map();
for (const m of official.matches) {
  assert.equal(m.players.length, 10);
  assert.equal(m.maps.length, 2);
  const imported = payload.matches.find(i => i.faceit_id === m.match_id);
  assert(imported, 'Unknown official match');
  const fixture = tables['public.fantasy_matches'].find(i => i.match_key === imported.match_key);
  const teamLinks = new Map();
  for (const p of m.players) {
    if (p.nickname === 'QGZERA') { excluded.push({ match_id: m.match_id, nickname: p.nickname, reason: 'Complete; never assigned to Junge' }); continue; }
    // Exact official nickname match; no fuzzy aliases or avatar IDs.
    const known = identities.identities.filter(i => [i.displayName,...(i.historicalNames||[]),...(i.confirmedAliases||[])].includes(p.nickname));
    assert.equal(known.length,1,`Known identity missing: ${p.nickname}`);
    const canonical = scout.participants.filter(s => known[0].faceitIds?.includes(s.id));
    assert.equal(canonical.length, 1, `Ambiguous identity: ${p.nickname}`);
    const s = canonical[0];
    const binding = identities.identities.filter(i => i.faceitIds?.includes(s.id));
    assert.equal(binding.length, 1, `Stable ID binding missing: ${p.nickname}`);
    const fantasy = tables['public.fantasy_players'].filter(f => f.nickname === s.name);
    assert.equal(fantasy.length, 1, `Exact fantasy nickname missing: ${p.nickname}`);
    const f = fantasy[0];
    assert([fixture.team_a, fixture.team_b].includes(f.real_team), 'Player/team/match mismatch');
    if (teamLinks.has(p.team_id)) assert.equal(teamLinks.get(p.team_id), f.real_team);
    teamLinks.set(p.team_id, f.real_team);
    identityProof.push({nickname:p.nickname, player_key:f.player_key, canonical_id:binding[0].id, faceit_id:s.id, team_id:p.team_id, real_team:f.real_team, match_id:m.match_id, provider_player_id_exposed:false});
    for (const mr of p.map_ratings) {
      const map = `de_${mr.map.toLowerCase()}`;
      const key = `${m.match_id}/${f.player_key}/${map}`;
      assert(!sourceValues.has(key));
      sourceValues.set(key, Number(mr.rating_display));
    }
  }
  assert.equal(teamLinks.size, 2);
}
const recordDiffs = [];
for (const m of payload.matches) for (const r of m.records) {
  if (r.player_key === 'jungee-') { assert.equal(r.rating, 0); assert.equal(r.granularity, 'serie'); continue; }
  assert.equal(r.granularity, 'mapa');
  const key = `${m.faceit_id}/${r.player_key}/${r.map}`;
  assert(sourceValues.has(key), `Official map missing: ${key}`);
  const after = sourceValues.get(key);
  recordDiffs.push({match_key:m.match_key, faceit_id:m.faceit_id, player_key:r.player_key, map:r.map, before:r.rating, after, changed:r.rating !== after});
  r.rating = after;
  sourceValues.delete(key);
}
assert.equal(sourceValues.size, 0);
assert.equal(recordDiffs.length, 58);
assert.equal(identityProof.length, 29);
const canonical = x => JSON.stringify(normalize(x));
function normalize(x) { return Array.isArray(x) ? x.map(normalize) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, normalize(x[k])])) : x; }
const sqlString = s => `'${String(s).replaceAll("'", "''")}'`;
const jsonSql = x => `${sqlString(JSON.stringify(x))}::jsonb`;
const bin = process.env.FANTASY_PG_BIN || '/opt/homebrew/opt/postgresql@16/bin';
const dir = mkdtempSync(path.join(root, 'restore-check-'));
let started = false;
function run(binary, args, input) {
  const r = spawnSync(path.join(bin,binary), args, {input, encoding:'utf8',maxBuffer:32*1024*1024});
  assert.equal(r.status, 0, `${binary} failed: ${r.stderr}`);
  return r.stdout;
}
const supplied = process.argv.includes('--read-results') ? read('canonical-select-results.json') : null;
const sql = q => supplied ? JSON.stringify(q.includes(JSON.stringify(payload)) ? supplied.after : supplied.before) : run('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h',dir,'-p','55479','-d','postgres'], q);
const write = (name,x) => writeFileSync(path.join(root,name),JSON.stringify(x,null,2)+'\n',{mode:0o600});
write('corrected-payload.json',payload);
write('identity-proof.json',identityProof);
if(process.argv.includes('--prepare')) { rmSync(dir,{recursive:true,force:true}); console.log('Prepared 58 official map records + unchanged administrative zero; 29 stable ID bindings.'); process.exit(0); }
try {
  if(!supplied) {
  run('initdb',['-D',path.join(dir,'data'),'-A','trust','--no-instructions','-c','shared_memory_type=mmap','-c','dynamic_shared_memory_type=posix']);
  run('pg_ctl',['-D',path.join(dir,'data'),'-l',path.join(dir,'pg.log'),'-o',`-k ${dir} -p 55479 -c listen_addresses='' -c timezone=UTC`,'-w','start']);
  started = true;
  sql("CREATE SCHEMA fantasy_private; SET check_function_bodies=off;");
  for (const [name,rows] of Object.entries(tables)) {
    assert(/^(public\.fantasy_[a-z_]+|fantasy_private\.[a-z_]+)$/.test(name));
    const cs = columns.filter(c => `${c.table_schema}.${c.table_name}` === name);
    assert(cs.length);
    sql(`CREATE TABLE ${name} (${cs.map(c => `"${c.column_name}" ${c.data_type}`).join(',')}); INSERT INTO ${name} SELECT * FROM jsonb_populate_recordset(NULL::${name}, ${jsonSql(rows)});`);
    const recovered = JSON.parse(sql(`SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') FROM ${name} t;`));
    assert.deepEqual(recovered.map(canonical).sort(),rows.map(canonical).sort(),`Recovery mismatch: ${name}`);
  }
  const funcs = ['maintenance','next_price','price','means','validate_import','preview'];
  sql('SET check_function_bodies=off;\n'+funcs.map(n => Object.entries(backup.functions).find(([k]) => k.startsWith(`fantasy_private.${n}(`))[1]+';').join('\n'));
  }
  const oldPayload = tables['fantasy_private.imports'][0].payload;
  const preview = data => JSON.parse(sql(`BEGIN READ ONLY; SELECT fantasy_private.validate_import(1,${jsonSql(data)}); SELECT fantasy_private.preview(1,${jsonSql(data)}); COMMIT;`).trim());
  const before = preview(oldPayload);
  const after = preview(payload);
  for(const p of before.players) {
    const saved = tables['public.fantasy_player_prices'].find(x => x.player_key === p.player_key && x.round_id === 1 && x.version === 1);
    assert.equal(p.price,saved.price); assert.equal(p.rating,saved.rating);
  }
  for(const s of before.scores) {
    const team = tables['public.fantasy_teams'].find(x => x.username === s.username);
    const saved = tables['public.fantasy_user_round_scores'].find(x => x.team_id === team.id && x.round_id === 1 && x.version === 1);
    assert.equal(s.points,saved.points); assert.equal(s.patrimony,saved.patrimony);
  }
  const teamDiffs = after.scores.map(s => {
    const old = before.scores.find(x => x.username === s.username);
    const t = tables['public.fantasy_teams'].find(x => x.username === s.username);
    const roster = tables['public.fantasy_rosters'].filter(x => x.team_id === t.id);
    const oldValue = roster.reduce((v,r) => v+before.players.find(x => x.player_key === r.player_key).price,0);
    const value = roster.reduce((v,r) => v+after.players.find(x => x.player_key === r.player_key).price,0);
    const ledgerBalance = t.initial_balance+tables['fantasy_private.ledger'].filter(l=>l.team_id===t.id).reduce((v,l)=>v+l.delta,0);
    assert(Math.abs(ledgerBalance-t.balance)<1e-8,'Ledger/balance mismatch');
    return {username:s.username, points_before:old.points, points_after:s.points, points_delta:Number((s.points-old.points).toFixed(4)), historical_patrimony_before:old.patrimony,historical_patrimony_after:s.patrimony,current_balance:t.balance, current_patrimony_before:Number((t.balance+oldValue).toFixed(1)),current_patrimony_after:Number((t.balance+value).toFixed(1)),roster_count:roster.length,budget_invalid:t.balance<0};
  });
  assert.equal(tables['fantasy_private.eliminations'].length,0);
  const summary = {captured_at:backup.captured_at,restored_tables:supplied?0:Object.keys(tables).length,restore_exact:!supplied,type_recovered_tables:supplied?Object.values(supplied.type_recovery).filter(Boolean).length:0,baseline_reproduced:true,changed_map_records:recordDiffs.filter(r=>r.changed).length,official_map_records:58,identity_links:29,excluded_completes:1,players_rating_changed:after.players.filter(p=>p.rating!==before.players.find(x=>x.player_key===p.player_key).rating).length,players_price_changed:after.players.filter(p=>p.price!==before.players.find(x=>x.player_key===p.player_key).price).length,teams_points_changed:teamDiffs.filter(t=>t.points_delta!==0).length,teams_historical_patrimony_changed:teamDiffs.filter(t=>t.historical_patrimony_before!==t.historical_patrimony_after).length,teams_current_patrimony_changed:teamDiffs.filter(t=>t.current_patrimony_before!==t.current_patrimony_after).length,budget_invalid_teams:teamDiffs.filter(t=>t.budget_invalid).length,reset_required:0,reason_no_reset:'Existing correction reprices elimination entries only; no eliminations exist. Historical ordinary buy/sell entries stay at executed prices; all balances reconcile and are nonnegative.',mutations_on_real_teams:0};
  write('corrected-payload.json',payload);
  write('identity-proof.json',identityProof);
  write('dry-run-result.json',{summary,excluded,recordDiffs,before,after,teamDiffs});
  write('recovery-manifest.json',{sha256:createHash('sha256').update(readFileSync(path.join(root,'pastola-r1-baseline.json'))).digest('hex'),tables:Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,v.length])),recovery:supplied?'All 18 table rowsets reconstructed exactly with PostgreSQL jsonb_populate_recordset in READ ONLY transaction; baseline prices/scores/patrimony reproduced with production functions. Local PostgreSQL server restore blocked by macOS SysV shared memory exhaustion; constraints/triggers and full disaster restore pending.':'All rows restored exactly in isolated PostgreSQL 16; financial baseline reproduced. Constraints/triggers/Auth not restored.'});
  console.log(JSON.stringify(summary,null,2));
} finally {
  if(started) run('pg_ctl',['-D',path.join(dir,'data'),'-m','fast','-w','stop']);
  rmSync(dir,{recursive:true,force:true});
}
