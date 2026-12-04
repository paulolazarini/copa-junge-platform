import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

const source = stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/steam-profile/index.ts', import.meta.url), 'utf8'));
const endpoint = 'https://fixture.supabase.co/functions/v1/steam-profile';
const avatar = 'https://avatars.fastly.steamstatic.com/fixture_full.jpg';

function functionHandler(authStatus = 200) {
  let handler;
  const calls = [];
  vm.runInNewContext(source, {
    URL, Response, AbortSignal,
    Deno:{serve:fn => { handler = fn; }, env:{get:() => 'https://fixture.supabase.co'}},
    fetch:async url => {
      calls.push(String(url));
      if (String(url).endsWith('/auth/v1/user')) return Response.json({id:'fixture'}, {status:authStatus});
      return new Response(`<profile><steamID64>76561198000000000</steamID64><avatarFull><![CDATA[${avatar}]]></avatarFull></profile>`);
    },
  });
  return {handler, calls};
}

test('Steam photo preflight permits both production domains and the existing Vercel domain', async () => {
  const {handler} = functionHandler();
  for (const origin of ['https://www.copajunge.games', 'https://copajunge.games', 'https://simulador-cj7.vercel.app']) {
    const response = await handler(new Request(endpoint, {method:'OPTIONS', headers:{Origin:origin}}));
    assert.equal(response.status, 200, origin);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.match(response.headers.get('Access-Control-Allow-Headers'), /authorization/);
  }
});

test('lookalike domains remain forbidden', async () => {
  const {handler} = functionHandler();
  for (const origin of ['https://copajunge.games.attacker.example', 'https://attacker-copajunge.games', 'http://www.copajunge.games']) {
    const response = await handler(new Request(endpoint, {method:'OPTIONS', headers:{Origin:origin}}));
    assert.equal(response.status, 403);
  }
});

test('production domain can resolve the avatar after session validation', async () => {
  const {handler, calls} = functionHandler();
  const response = await handler(new Request(endpoint, {
    method:'POST',
    headers:{Origin:'https://www.copajunge.games', Authorization:'Bearer fixture', apikey:'fixture-public', 'Content-Type':'application/json'},
    body:JSON.stringify({steam_url:'https://steamcommunity.com/id/fixture'}),
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://www.copajunge.games');
  assert.deepEqual(await response.json(), {steam_id:'76561198000000000', avatar_url:avatar, profile_url:'https://steamcommunity.com/profiles/76561198000000000'});
  assert.deepEqual(calls, ['https://fixture.supabase.co/auth/v1/user', 'https://steamcommunity.com/id/fixture/?xml=1']);
});

test('allowing the production origin does not permit invalid sessions to fetch Steam', async () => {
  const {handler, calls} = functionHandler(401);
  const response = await handler(new Request(endpoint, {
    method:'POST',
    headers:{Origin:'https://www.copajunge.games', Authorization:'Bearer invalid-fixture', apikey:'fixture-public'},
    body:JSON.stringify({steam_url:'https://steamcommunity.com/id/fixture'}),
  }));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://www.copajunge.games');
  assert.equal(calls.length, 1);
});
