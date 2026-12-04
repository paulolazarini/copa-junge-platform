import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';import{startDatabase,seed,userIds,commandSQL,jsonResult,asUser}from'./db-harness.mjs';
const source=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('instalação preserva acordos/termos anteriores e não cria saldo por backfill',()=>{
 const db=startDatabase({fixed:true});try{
 seed(db);db.sql('alter table auth.users add column email_confirmed_at timestamptz');for(const x of['notifications','exclusive-invites','email-preparation'])db.sql(source(`supabase/migrate-apostuca-${x}.sql`));db.sql(source('supabase/apostuca-email-invites.template.sql'));db.sql(source('supabase/migrate-apostuca-results.sql'));
 const[a,b]=userIds;for(const legacy of[true,false]){
  const p=jsonResult(db.sql(commandSQL(a,'create',{kind:'free',statement:'Acordo anterior exclusivamente sintético',criterion:'Critério local para validar preservação dos contratos.',closes_at:new Date(Date.now()+86400000).toISOString(),...(legacy?{base:'2',odds:'1.5'}:{contract_version:'pastries-fixed-quantities-v5',taker_quantity:'2',creator_quantity:'7'}),fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true})));
  db.sql(commandSQL(b,'accept',{proposal_id:p.proposal_id,term_id:p.term_id,fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true}));
 }
 const fingerprint=()=>db.sql("select md5(string_agg(to_jsonb(p)::text,','order by id))from apostuca_private.proposals p")+'|'+db.sql("select md5(string_agg(to_jsonb(t)::text,','order by id))from apostuca_private.terms t");
 const before=fingerprint(),command=db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)");db.sql(source('supabase/migrate-apostuca-meter.sql'));
 const after=db.sql("select md5(string_agg((to_jsonb(p)-'edition')::text,','order by id))from apostuca_private.proposals p")+'|'+db.sql("select md5(string_agg(to_jsonb(t)::text,','order by id))from apostuca_private.terms t");assert.equal(after,before);assert.equal(db.sql("select pg_get_functiondef('apostuca_private.command(text,jsonb,uuid)'::regprocedure)"),command);
 assert.equal(db.sql('select count(*)from apostuca_private.realized_entries'),'0');const meter=jsonResult(db.sql(asUser(null,'select public.apostuca_meter()')));assert.deepEqual(meter.items.map(x=>x.agreements),['2','2']);assert.deepEqual(meter.items.map(x=>x.total_risk),['10','4']);assert.ok(meter.items.every(x=>x.realized==='0'));assert.equal(db.sql("select count(*)from apostuca_private.proposals where edition='COPA_JUNGE_7'"),'2');
 assert.throws(()=>db.sql(source('supabase/migrate-apostuca-meter.sql')),/já instalado/);
 }finally{db.cleanup();}
});
