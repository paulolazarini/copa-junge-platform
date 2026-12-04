import assert from 'node:assert/strict';
import { validateConfig, createFantasyClient } from '../services/fantasy.js';

assert.throws(() => validateConfig({}, 'http://localhost:3000'), /configurad/);
assert.throws(() => validateConfig({url:'https://remote.supabase.co',publishableKey:'public'}, 'http://localhost:3000'), /local/);
assert.deepEqual(validateConfig({url:'https://remote.supabase.co',publishableKey:'public',allowRemote:true}, 'http://localhost:300'), {url:'https://remote.supabase.co',publishableKey:'public'});
assert.deepEqual(validateConfig({url:'https://remote.supabase.co',publishableKey:'public'}, 'https://simulador-cj7.vercel.app'), {url:'https://remote.supabase.co',publishableKey:'public'});
assert.throws(() => validateConfig({url:'http://127.0.0.1:54321',publishableKey:'sb_secret_bad'}, 'http://localhost:3000'), /pública/);
const privilegedPayload=Buffer.from(JSON.stringify({role:'service_role',fixture:'\uffff'})).toString('base64url');
assert.match(privilegedPayload, /[_-]/);
assert.throws(() => validateConfig({url:'http://127.0.0.1:54321',publishableKey:`test.${privilegedPayload}.test`}, 'http://localhost:3000'), /pública/);
let request;
const signupStored = new Map();
globalThis.localStorage = {setItem:(key,value)=>signupStored.set(key,String(value)),removeItem:key=>signupStored.delete(key)};
const client = createFantasyClient({url:'http://127.0.0.1:54321',publishableKey:'public'}, {
  session: () => ({access_token:'volatile-test-token'}),
  fetch: async (url, options) => {
    request = {url,options};
    return {ok:true,json:async () => url.includes('/auth/v1/signup')
      ? {user:{id:'signup-user-fixture',email:'steam-test@example.invalid',user_metadata:{username:'Júnior_7',steam_username:'Junge'}},access_token:'signup-access-fixture',refresh_token:'signup-refresh-fixture',expires_in:3600}
      : {balance:90}};
  },
});
assert.deepEqual(await client.rpc('fantasy_create_team', {p_username:'teste'}), {balance:90});
assert.equal(request.options.headers.Authorization, 'Bearer volatile-test-token');
assert.equal(request.options.cache, 'no-store');
assert.equal(request.options.body, '{"p_username":"teste"}');
await client.signup('steam-test@example.invalid', 'fixture-only', 'https://copajunge.games/', {
  username:'Júnior_7',
  steam_username:'Junge',
  steam_profile_url:'https://steamcommunity.com/id/Junge',
  email:'must-not-overwrite-login',
});
const signupBody = JSON.parse(request.options.body);
assert.equal(signupBody.email, 'steam-test@example.invalid');
assert.deepEqual(signupBody.data, {username:'Júnior_7',steam_username:'Junge',steam_profile_url:'https://steamcommunity.com/id/Junge'},
  'A inscrição persiste o username Copa Junge e os campos Steam opcionais sem substituir o e-mail da conta.');
assert.deepEqual(JSON.parse(signupStored.get('cj7_supabase_auth_session')).user.user_metadata,
  {username:'Júnior_7',steam_username:'Junge'}, 'A sessão da primeira inscrição conserva os metadados retornados pelo Auth.');
await assert.rejects(client.signup('fixture@example.invalid','fixture-only','https://copajunge.games/',{username:'x'}),/username Copa Junge/);
const duplicateEmail = createFantasyClient({url:'https://fixture.invalid',publishableKey:'public'}, {
  fetch:async()=>new Response(JSON.stringify({code:'user_already_exists',msg:'User already registered'}),{status:400}),
});
await assert.rejects(duplicateEmail.signup('fixture@example.invalid','fixture-only','https://copajunge.games/',{username:'Junge'}),/User already registered/);
await assert.rejects(client.rpc('arbitrary_write'), /Opera/);
const transportFailure = createFantasyClient({url:'https://private-project-ref.supabase.example',publishableKey:'public'}, {
  fetch:async () => { throw Object.assign(new TypeError('Failed to fetch https://private-project-ref.supabase.example/rest/v1/rpc/fantasy_state'),{code:'ECONNREFUSED'}); },
});
await assert.rejects(transportFailure.rpc('fantasy_state'), error => {
  assert.equal(error.message,'Pastola indisponível no momento. Tente novamente.');
  assert.deepEqual(error.cause,{name:'TypeError',code:'ECONNREFUSED'});
  return true;
});
const malformedDiagnostic = createFantasyClient({url:'https://private-project-ref.supabase.example',publishableKey:'public'}, {
  fetch:async () => { throw Object.assign(new Error('ignored'),{name:'ProjectRefLeaked',code:'TOKEN_SECRET'}); },
});
await assert.rejects(malformedDiagnostic.rpc('fantasy_state'), error => {
  assert.deepEqual(error.cause,{name:'NetworkError'});
  return true;
});
let stored;
let removed=false;
globalThis.localStorage = {setItem:(_,value) => { stored = JSON.parse(value); },removeItem:() => { removed=true; }};
const auth = createFantasyClient({url:'http://127.0.0.1:54321',publishableKey:'public'}, {fetch:async () => ({ok:true,json:async () => ({user:{id:'test-only'},access_token:'volatile',refresh_token:'volatile',expires_in:3600})})});
await auth.login('test-only@example.invalid','test-only');
assert.deepEqual(stored.user,{id:'test-only'});
const logout = createFantasyClient({url:'http://127.0.0.1:54321',publishableKey:'public'}, {session:() => ({access_token:'volatile'}),fetch:async () => ({ok:true,status:204})});
await logout.logout(); assert.equal(removed,true);
delete globalThis.localStorage;
for (const [status, data, expected] of [
  [429, {error_code:'over_email_send_rate_limit',msg:'Email rate limit exceeded'}, /Limite de envio de emails.*aguarde/i],
  [429, {msg:'Too many requests'}, /Muitas tentativas.*aguarde/i],
  [400, {error_code:'invalid_credentials',msg:'Invalid login credentials'}, /Email ou senha incorretos/],
  [400, {error_code:'email_not_confirmed',msg:'Email not confirmed'}, /Confirme seu email/],
  [400, {msg:'Auth error fixture'}, /Auth error fixture/],
  [400, {message:'RPC error fixture'}, /RPC error fixture/],
]) {
  const failing = createFantasyClient({url:'https://fixture.invalid',publishableKey:'public'}, {
    fetch:async () => new Response(JSON.stringify(data), {status}),
  });
  await assert.rejects(failing.login('fixture@example.invalid','fixture-only'), expected);
}
console.log('PASS: configuração fechada, chave pública e RPC autenticada sem cache.');
