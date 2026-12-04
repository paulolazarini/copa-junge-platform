import test from 'node:test';
import assert from 'node:assert/strict';
import {AUTH_SESSION_KEY, signOutSession} from '../services/auth-session.js';

function fixture() {
  const entries = new Map([[AUTH_SESSION_KEY, JSON.stringify({access_token:'fixture-old',user:{id:'old'}})], ['draft-agreement','preserve']]);
  return {getItem:key=>entries.get(key)||null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
}
const config = {url:'http://localhost:54321',publishableKey:'fixture-public'};

test('signout clears UI before network, revokes current session only, preserves agreements', async () => {
  const storage = fixture();
  const events = [];
  globalThis.window = {dispatchEvent:event=>events.push(event.type)};
  try {
    const result = await signOutSession({storage,config,fetch:async (url, init)=>{
      assert.equal(storage.getItem(AUTH_SESSION_KEY),null);
      assert.equal(url,'http://localhost:54321/auth/v1/logout?scope=local');
      assert.equal(init.headers.Authorization,'Bearer fixture-old');
      assert.equal(init.method,'POST');
      return {ok:true};
    }});
    assert.deepEqual(result,{revoked:true});
    assert.deepEqual(events,['cj7:session-ended','cj7:account-updated']);
    assert.equal(storage.getItem('draft-agreement'),'preserve');
  } finally {delete globalThis.window;}
});

test('late signout response cannot remove a replacement account', async () => {
  const storage = fixture();
  let complete;
  const result = signOutSession({storage,config,fetch:()=>new Promise(resolve=>complete=resolve)});
  storage.setItem(AUTH_SESSION_KEY,JSON.stringify({access_token:'new-login',user:{id:'new'}}));
  complete({ok:true});
  await result;
  assert.equal(JSON.parse(storage.getItem(AUTH_SESSION_KEY)).access_token,'new-login');
});

test('offline signout still clears local sensitive state and does not erase unrelated data', async () => {
  const storage = fixture();
  assert.deepEqual(await signOutSession({storage,config,fetch:async()=>{throw new TypeError('offline');}}),{revoked:false});
  assert.equal(storage.getItem(AUTH_SESSION_KEY),null);
  assert.equal(storage.getItem('draft-agreement'),'preserve');
});

test('repeating signout after cleanup sends no duplicate request', async () => {
  const storage=fixture();
  let calls=0;
  const options={storage,config,fetch:async()=>{calls++; return {ok:true};}};
  await signOutSession(options);
  await signOutSession(options);
  assert.equal(calls,1);
});
