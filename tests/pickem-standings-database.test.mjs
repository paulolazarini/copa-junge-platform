import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
import {startDatabase,seed,userIds,asUser,quote,jsonResult} from './apostuca/db-harness.mjs';
import {installSources} from './notifications/source-fixture.mjs';
const migration='supabase/migrations/'+readdirSync('supabase/migrations').find(f=>f.endsWith('_cj7_pickem_official_group_standings.sql'));
const ids=['jubalecsttv','iagolas','imb4','daftzera','lbasqueira','umone1'];
test('six-place classification preserves legacy publisher, authorization, cutoff, atomicity and immutable seeds',t=>{
 const db=startDatabase();t.after(()=>db.cleanup());seed(db);const {adminEmail}=installSources(db);
 const source=readFileSync(migration,'utf8');db.sql(source);
 const [admin,other]=userIds;
 const call=(value,email=adminEmail)=>asUser(admin,`select public.cj7_pickem_publish_standings(${quote(JSON.stringify(value))}::jsonb)`,{email});
 assert.throws(()=>db.sql(call(ids)),/cannot open before/);
 // Test-only cutoff change; migration keeps production cutoff unmodified.
 db.sql(source.slice(source.indexOf('create or replace function cj7_private.cj7_pickem_publish_seeds_core'),source.indexOf('\ncreate or replace function cj7_private.cj7_pickem_publish_standings_core')).replace("timestamptz '2026-11-23T21:00:00-03:00'","timestamptz '2000-01-01T00:00:00Z'"));
 assert.throws(()=>db.sql(call(ids,'not-admin@example.invalid')),/authorized site admin/);
 assert.throws(()=>db.sql('set role anon;select public.cj7_pickem_publish_standings(\'[]\')'),/permission denied/);
 for(const invalid of [null,ids.slice(0,4),[...ids.slice(0,5),ids[0]],[...ids.slice(0,5),'unknown'],[...ids.slice(0,5),null]])assert.throws(()=>db.sql(call(invalid)),/six distinct/);
 const result=jsonResult(db.sql(call(ids)));assert.deepEqual(result.group_standings,ids);assert.deepEqual(result.playoff_seeds,ids.slice(0,4));
 assert.equal(db.sql(`select has_column_privilege('anon','public.cj7_pickem_settings','group_standings','SELECT')`),'t');
 assert.equal(db.sql(`select has_table_privilege('authenticated','public.cj7_pickem_settings','UPDATE')`),'f');
 db.sql(call(ids));assert.equal(db.sql('select cardinality(group_standings) from public.cj7_pickem_settings'),'6');
 db.sql(asUser(admin,`select public.cj7_pickem_publish_seeds(${quote(JSON.stringify(ids.slice(0,4)))}::jsonb)`,{email:adminEmail}));assert.equal(db.sql('select cardinality(group_standings) from public.cj7_pickem_settings'),'6');
 const swapped=[ids[1],ids[0],...ids.slice(2)];db.sql(asUser(admin,`select public.cj7_pickem_publish_seeds(${quote(JSON.stringify(swapped.slice(0,4)))}::jsonb)`,{email:adminEmail}));assert.equal(db.sql('select group_standings is null from public.cj7_pickem_settings'),'t');
 db.sql(call(swapped));db.sql(`insert into public.cj7_pickem_entries(user_id,username,picks)values('${other}','test','{"playoffs":{"champion":"iagolas"}}')`);
 assert.throws(()=>db.sql(call(ids)),/cannot change after/);
 assert.deepEqual(JSON.parse(db.sql('select to_json(group_standings) from public.cj7_pickem_settings')),swapped);
 // Resolving 5th/6th with the same immutable top four remains valid.
 const tail=[...swapped.slice(0,4),swapped[5],swapped[4]];assert.deepEqual(jsonResult(db.sql(call(tail))).group_standings,tail);
});
