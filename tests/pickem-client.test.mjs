import test from 'node:test';
import assert from 'node:assert/strict';
import {CJ7_GROUP_MATCHES,CJ7_TEAMS,normalizePickem} from '../modules/pickem-core.mjs';
import {
  clearPendingGroupTieOrder, createPickemClient, persistPendingGroupTieOrder, readPendingGroupTieOrder, validatePickemConfig,
} from '../services/pickem.js';

const remote = {url:'https://project.supabase.co',publishableKey:'sb_publishable_public'};
const local = {url:'http://127.0.0.1:54321',publishableKey:'public-anon-key'};

test('local browsing cannot call a remote Supabase project without explicit local allowance', () => {
  assert.throws(() => validatePickemConfig(remote,'http://localhost:39174'),/não pode acessar o Supabase remoto/);
  assert.deepEqual(validatePickemConfig(local,'http://localhost:39174'),{url:local.url,publishableKey:local.publishableKey});
  assert.throws(() => validatePickemConfig({...local,publishableKey:'sb_secret_private'},'http://localhost:39174'),/somente chave pública/);
});

test('saving a stage sends only that stage to the authenticated server RPC', async () => {
  const calls = [];
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'user-id'},access_token:'short-lived-session-token'}),
    fetch:async (url,options) => {
      calls.push({url,options});
      return new Response(JSON.stringify({username:'captain',updated_at:'2026-10-12T00:00:00Z'}),{status:200,headers:{'Content-Type':'application/json'}});
    },
  });
  const group = Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,'draw']));
  const tieOrder = [{points:5,teams:CJ7_TEAMS.map(team => team.id).reverse()}];
  const picks = {group,groupTieOrder:tieOrder};
  const result = await client.save('group',picks);
  assert.equal(new URL(calls[0].url).pathname,'/rest/v1/rpc/cj7_pickem_save_stage');
  assert.equal(calls[0].options.method,'POST');
  assert.equal(calls[0].options.headers.Authorization,'Bearer short-lived-session-token');
  assert.deepEqual(JSON.parse(calls[0].options.body),{p_stage:'group',p_picks:picks});
  assert.equal(result.groupTieOrderSaved,true);
  assert.equal(result.entry.username,'captain');
});

test('legacy server fallback saves groups while preserving local tie-order draft and playoffs', async () => {
  const calls = [];
  const userStorage = new Map();
  const storage = {
    getItem:key => userStorage.get(key) ?? null,
    setItem:(key,value) => userStorage.set(key,value),
    removeItem:key => userStorage.delete(key),
  };
  let storedPicks = {
    group:Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,match.home])),
    playoffs:{semifinal1:'imb4',semifinal2:'jubalecsttv',champion:'imb4'},
  };
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'user-id'},access_token:'short-lived-session-token'}),
    fetch:async (url,options) => {
      const body = JSON.parse(options.body);
      calls.push({url,body});
      if (body.p_picks.groupTieOrder) {
        return new Response(JSON.stringify({code:'P0001',message:'Save only the group stage'}),{status:400,headers:{'Content-Type':'application/json'}});
      }
      storedPicks = {...storedPicks,group:body.p_picks.group};
      return new Response(JSON.stringify({username:'captain',picks:storedPicks,updated_at:'2026-10-16T00:00:00Z'}),{status:200,headers:{'Content-Type':'application/json'}});
    },
  });
  const group = Object.fromEntries(CJ7_GROUP_MATCHES.map(match => [match.id,'draw']));
  const tieOrder = [{points:5,teams:CJ7_TEAMS.map(team => team.id).reverse()}];
  const picks = {group,groupTieOrder:tieOrder};
  const result = await client.save('group',picks);
  assert.equal(calls.length,2);
  assert.deepEqual(calls.map(call => call.body.p_picks),[picks,{group:picks.group}]);
  assert.equal(result.groupTieOrderSaved,false);
  assert.deepEqual(result.entry.picks.playoffs,storedPicks.playoffs);
  assert.deepEqual(storedPicks.group,picks.group);
  assert.equal(persistPendingGroupTieOrder('user-id',picks.groupTieOrder,storage),true);
  const reloadedOrder = readPendingGroupTieOrder('user-id',storage);
  assert.deepEqual(reloadedOrder,tieOrder);
  const reloadedPicks = normalizePickem({group:storedPicks.group,groupTieOrder:reloadedOrder});
  assert.deepEqual(reloadedPicks.groupTieOrder,tieOrder);
  assert.deepEqual(readPendingGroupTieOrder('another-user',storage),[]);
  assert.equal(clearPendingGroupTieOrder('user-id',storage),true);
  assert.deepEqual(readPendingGroupTieOrder('user-id',storage),[]);
});

test('legacy fallback is limited to the exact old group-stage payload rejection', async () => {
  let calls = 0;
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'user-id'},access_token:'short-lived-session-token'}),
    fetch:async () => {
      calls++;
      return new Response(JSON.stringify({code:'P0001',message:'All group matches are required'}),{status:400,headers:{'Content-Type':'application/json'}});
    },
  });
  await assert.rejects(client.save('group',{group:{},groupTieOrder:[{points:1,teams:['imb4','iagolas']}]}),/All group matches are required/);
  assert.equal(calls,1);
});

test('group saves without a manual tie order use the shared legacy payload', async () => {
  const calls = [];
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'user-id'},access_token:'short-lived-session-token'}),
    fetch:async (_url,options) => {
      calls.push(JSON.parse(options.body));
      return new Response(JSON.stringify({username:'captain',updated_at:'2026-10-16T00:00:00Z'}),{status:200,headers:{'Content-Type':'application/json'}});
    },
  });
  await client.save('group',{group:{'r1-1':'imb4'},groupTieOrder:[]});
  assert.deepEqual(calls,[{p_stage:'group',p_picks:{group:{'r1-1':'imb4'}}}]);
});

test('participant and public reads use the column-limited table API without account ids', async () => {
  const calls = [];
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'private-user-id'},access_token:'short-lived-session-token'}),
    fetch:async (url,options) => {
      calls.push({url,options});
      return new Response(JSON.stringify([{username:'captain',picks:{group:{},playoffs:{}},updated_at:'2026-10-12T00:00:00Z'}]),{status:200,headers:{'Content-Type':'application/json'}});
    },
  });
  const entry = await client.loadMine();
  assert.equal(new URL(calls[0].url).pathname,'/rest/v1/cj7_pickem_entries');
  assert.equal(calls[0].options.method,'GET');
  assert.equal(new URL(calls[0].url).searchParams.get('select'),'username,picks,updated_at');
  assert.equal(calls[0].url.includes('private-user-id'),false);
  assert.equal(entry.username,'captain');
  const publicEntries = await client.loadPublic();
  assert.equal(new URL(calls[1].url).pathname,'/rest/v1/cj7_pickem_public_entries');
  assert.equal(calls[1].options.method,'GET');
  assert.deepEqual(publicEntries,[entry]);
});

test('community odds read only public picks and validates exact paginated counts', async () => {
  const calls = [];
  const pages = new Map([
    [0,[{picks:{group:{'r1-1':'imb4'}}},{picks:{group:{'r1-1':'draw'}}}]],
    [2,[{picks:{group:{'r1-1':'iagolas'}}}]],
  ]);
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => null,
    fetch:async (url,options) => {
      const parsed = new URL(url);
      const offset = Number(options.headers.Range.split('-')[0]);
      const rows = pages.get(offset) || [];
      calls.push({parsed,options,offset});
      const last = offset + rows.length - 1;
      return new Response(JSON.stringify(rows),{status:206,headers:{'Content-Type':'application/json','Content-Range':rows.length ? `${offset}-${last}/3` : '*/0'}});
    },
  });
  const rows = await client.loadPublicGroupVotes({pageSize:2});
  assert.equal(rows.length,3);
  assert.deepEqual(calls.map(call => call.offset),[0,2]);
  assert.deepEqual(calls.map(call => call.parsed.searchParams.get('select')),['picks','picks']);
  assert.ok(calls.every(call => !call.parsed.searchParams.has('username') && !call.parsed.searchParams.has('updated_at') && !call.parsed.searchParams.has('offset')));
  assert.equal(calls[0].options.headers.Prefer,'count=exact');
  assert.equal(calls[0].options.headers.Range,'0-1');
  assert.equal(calls[1].options.headers.Range,'2-3');
});

test('community odds do not use a vote page without a verifiable total', async () => {
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => null,
    fetch:async () => new Response(JSON.stringify([{picks:{group:{}}}]),{status:200,headers:{'Content-Type':'application/json'}}),
  });
  await assert.rejects(client.loadPublicGroupVotes(),/confirmar a quantidade total/);
});

test('publishing playoff seeds uses the authenticated admin RPC', async () => {
  const calls = [];
  const client = createPickemClient(local,{
    origin:'http://localhost:39174',
    session:() => ({user:{id:'admin-user'},access_token:'short-lived-session-token'}),
    fetch:async (url,options) => {
      calls.push({url,options});
      return new Response(JSON.stringify({id:true,playoff_seeds:['jubalecsttv','iagolas','imb4','daftzera']}),{status:200,headers:{'Content-Type':'application/json'}});
    },
  });
  const seeds = ['jubalecsttv','iagolas','imb4','daftzera'];
  await client.setPlayoffSeeds(seeds);
  assert.equal(new URL(calls[0].url).pathname,'/rest/v1/rpc/cj7_pickem_publish_seeds');
  assert.deepEqual(JSON.parse(calls[0].options.body),{p_seeds:seeds});
});
