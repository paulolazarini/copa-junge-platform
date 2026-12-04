import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createPasswordRecoveryClient, normalizeRecoveryEmail, RECOVERY_RESEND_SECONDS} from '../services/password-recovery.mjs';
const account = readFileSync(new URL('../modules/account.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replace('void initialize();', 'globalThis.testAccount = {initialize, resetPassword, sendResetEmail, verifyRecoveryCode, showOtp};');
const route = readFileSync(new URL('../modules/auth-recovery-route.js', import.meta.url), 'utf8');
const user = {id:'synthetic-user',email:'fixture@example.invalid',user_metadata:{}};
const session = {access_token:'synthetic-session',user,expires_at:Date.now()+3600000};
function fixture({hash='',search='',stored=null,status=200,offline=false,fetchOverride}={}) {
  const elements=new Map(), requests=[], entries=new Map(), listeners=new Map();
  if(stored) entries.set('session',JSON.stringify(stored));
  const element=id=>{
    if(!elements.has(id)) elements.set(id,{hidden:true,value:'',textContent:'',dataset:{},attrs:{},disabled:false,
      addEventListener(){},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];},
      querySelectorAll(){return [];},querySelector(){return element('gate-copy');},focus(){context.focused=id;},reset(){context.resets++;}});
    return elements.get(id);
  };
  let time=Date.now();
  const timers=new Map();let timerId=0;
  const context={createPasswordRecoveryClient:cfg=>createPasswordRecoveryClient(cfg,{fetch:(...args)=>context.fetch(...args)}), normalizeRecoveryEmail, RECOVERY_RESEND_SECONDS, setTimeout:(fn,delay)=>{timers.set(++timerId,{fn,at:time+delay});return timerId;}, clearTimeout:id=>timers.delete(id),URL,URLSearchParams,AbortSignal,Event,Date:{now:()=>time},Number,console,AUTH_KEY:'session',resets:0,
    location:{pathname:'/conta',origin:'https://local.invalid',hash,search},
    history:{replaceState(_a,_b,url){context.cleaned=url;}},
    document:{getElementById:element},localStorage:{getItem:k=>entries.get(k)||null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)},
    readSession:()=>JSON.parse(entries.get('session')||'null'),refreshSession:async()=>{},
    fetch:async(url,init={})=>{requests.push({url,init});if(fetchOverride)return fetchOverride(url,init);if(offline)throw Error('offline');return {ok:status===200,status,json:async()=>user};},
    window:{CJ7SupabaseConfig:{url:'https://synthetic.invalid',publishableKey:'synthetic-public'},dispatchEvent(){},addEventListener:(name,fn)=>listeners.set(name,fn)},
  };
  vm.createContext(context);vm.runInContext(account,context);
  return {context,element,requests,entries,listeners,api:context.testAccount,advance:ms=>{time+=ms;for(const [id,t] of timers)if(t.at<=time){timers.delete(id);t.fn();}}};
}
const recovery='#access_token=synthetic-session&refresh_token=synthetic-refresh&type=recovery&expires_in=3600';
test('all recovery landings route to account, normal login stays normal',()=>{
  for(const pathname of ['/','/fantasy','/scout']) {
    let destination;
    vm.runInNewContext(route,{URLSearchParams,window:{},location:{pathname,hash:recovery,search:'',replace:x=>destination=x}});
    assert.equal(destination,'/conta?recovery=1'+recovery);
  }
  for(const hash of ['#access_token=synthetic&type=signup','#s=simulation']) {
    vm.runInNewContext(route,{URLSearchParams,window:{},location:{pathname:'/',hash,search:'',replace:()=>assert.fail('ordinary login redirected')}});
  }
  const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(home.indexOf('src="/modules/auth-recovery-route.js"')<home.indexOf('async function handleAuthHash'));
  assert.match(home,/async function handleAuthHash\(\) \{\s*if \(window.CJ7RecoveryRedirecting\) return;/);
});
test('valid recovery verifies user, cleans hash before request and focuses form without writing password',async()=>{
  const f=fixture({hash:recovery});await f.api.initialize();
  assert.equal(f.context.cleaned,'/conta?recovery=1');
  assert.equal(f.element('account-recovery').hidden,false);assert.equal(f.element('account-content').hidden,true);
  assert.equal(f.context.focused,'recovery-password');assert.equal(f.requests.length,1);
  assert.equal(f.requests[0].init.method,'GET');assert.equal(JSON.parse(f.entries.get('session')).recovery_pending,true);
});
test('normal login, recovery reload and forgot while signed in have distinct views',async()=>{
  for(const [stored,search,expected] of [[session,'','account-content'],[{...session,recovery_pending:true},'?recovery=1','account-recovery'],[session,'?forgot=1','account-gate'],[session,'?recovery=1','account-gate']]){
    const f=fixture({stored,search});await f.api.initialize();assert.equal(f.element(expected).hidden,false);
  }
});
test('invalid, expired, used, unsupported and offline links never expose active reset form or erase prior login',async()=>{
  for(const options of [{hash:'#error=access_denied&error_code=otp_expired'},{hash:recovery,status:401},{hash:recovery,status:403},{hash:'#access_token=synthetic&type=unknown'},{hash:'#type=recovery&refresh_token=synthetic'},{search:'?recovery=1&code=synthetic-code'},{hash:recovery,offline:true}]){
    const f=fixture({...options,stored:session});await f.api.initialize();
    assert.equal(f.element('account-gate').hidden,false);assert.equal(f.element('account-recovery').hidden,true);
    assert.ok(!f.context.cleaned.includes('#'));assert.equal(JSON.parse(f.entries.get('session')).access_token,session.access_token);
    await f.api.resetPassword({preventDefault(){},currentTarget:f.element('recovery-form')});
    assert.equal(f.requests.filter(r=>r.init.method==='PUT').length,0);
  }
});
test('password length and confirmation checked; explicit success clears recovery and fields',async()=>{
  const f=fixture({hash:recovery});await f.api.initialize();const event={preventDefault(){},currentTarget:f.element('recovery-form')};
  f.element('recovery-password').value='short';f.element('recovery-confirm').value='short';await f.api.resetPassword(event);
  f.element('recovery-password').value='synthetic-new-password';f.element('recovery-confirm').value='different';await f.api.resetPassword(event);
  assert.equal(f.requests.length,1);
  f.element('recovery-confirm').value='synthetic-new-password';await f.api.resetPassword(event);
  assert.equal(f.requests.length,2);assert.equal(f.requests[1].init.method,'PUT');
  assert.deepEqual(JSON.parse(f.requests[1].init.body),{password:'synthetic-new-password'});
  assert.equal(JSON.parse(f.entries.get('session')).recovery_pending,false);assert.equal(f.context.cleaned,'/conta');assert.equal(f.context.resets,1);
  await f.api.resetPassword(event);assert.equal(f.requests.length,2);
});
test('logout during callback or password update cannot resurrect session or form',async()=>{
  let finish;
  const f=fixture({hash:recovery,fetchOverride:()=>new Promise(resolve=>finish=resolve)});
  const pending=f.api.initialize();f.entries.delete('session');f.listeners.get('cj7:session-ended')();
  finish({ok:true,status:200,json:async()=>user});await pending;
  assert.equal(f.entries.get('session'),undefined);assert.equal(f.element('account-recovery').hidden,true);
  let finishUpdate;
  const g=fixture({hash:recovery,fetchOverride:async(_url,init)=>init.method==='PUT'?new Promise(resolve=>finishUpdate=resolve):{ok:true,status:200,json:async()=>user}});
  await g.api.initialize();g.element('recovery-password').value=g.element('recovery-confirm').value='synthetic-password';
  const update=g.api.resetPassword({preventDefault(){},currentTarget:g.element('recovery-form')});
  g.entries.delete('session');g.listeners.get('cj7:session-ended')();finishUpdate({ok:true,status:200,json:async()=>user});await update;
  assert.equal(g.entries.get('session'),undefined);assert.equal(g.element('account-recovery').hidden,true);
});
test('renewed recovery token is adopted but replacement account cannot receive password update',async()=>{
  for(const replaced of [false,true]){
    const f=fixture({hash:recovery});await f.api.initialize();
    f.entries.set('session',JSON.stringify({...session,recovery_pending:!replaced,access_token:'synthetic-renewed',user:replaced?{id:'other-user'}:user}));
    f.element('recovery-password').value=f.element('recovery-confirm').value='synthetic-password';
    await f.api.resetPassword({preventDefault(){},currentTarget:f.element('recovery-form')});
    const puts=f.requests.filter(r=>r.init.method==='PUT');assert.equal(puts.length,replaced?0:1);
    if(!replaced)assert.equal(puts[0].init.headers.Authorization,'Bearer synthetic-renewed');
  }
});
test('refresh while callback is pending does not discard valid recovery',async()=>{
  let finish;
  const f=fixture({hash:recovery,stored:session,fetchOverride:()=>new Promise(resolve=>finish=resolve)});
  const pending=f.api.initialize();f.entries.set('session',JSON.stringify({...session,access_token:'synthetic-renewed'}));
  finish({ok:true,status:200,json:async()=>user});await pending;
  assert.equal(f.element('account-recovery').hidden,false);assert.equal(JSON.parse(f.entries.get('session')).recovery_pending,true);
});
test('refresh while password update is pending preserves latest access and refresh tokens',async()=>{
  let finish;
  const f=fixture({hash:recovery,fetchOverride:async(_url,init)=>init.method==='PUT'?new Promise(resolve=>finish=resolve):{ok:true,status:200,json:async()=>user}});
  await f.api.initialize();f.element('recovery-password').value=f.element('recovery-confirm').value='synthetic-password';
  const pending=f.api.resetPassword({preventDefault(){},currentTarget:f.element('recovery-form')});
  f.entries.set('session',JSON.stringify({...session,recovery_pending:true,access_token:'synthetic-renewed',refresh_token:'synthetic-renewed-refresh'}));
  finish({ok:true,status:200,json:async()=>user});await pending;
  const saved=JSON.parse(f.entries.get('session'));assert.equal(saved.access_token,'synthetic-renewed');assert.equal(saved.refresh_token,'synthetic-renewed-refresh');assert.equal(saved.recovery_pending,false);
});
const otpResponse=(data,status=200)=>({ok:status===200,status,json:async()=>data});
const otpSession={access_token:'synthetic-otp-access',refresh_token:'synthetic-otp-refresh',expires_in:3600,user};
const submitFor=f=>id=>({preventDefault(){},currentTarget:f.element(id)});

test('OTP UI does not open password form from ordinary session; verified recovery does, with no code persisted',async()=>{
 const f=fixture({stored:session,search:'?forgot=1',fetchOverride:async url=>otpResponse(url.endsWith('/verify')?otpSession:user)});
 await f.api.initialize();f.api.showOtp();
 assert.equal(f.element('account-recovery').hidden,true);assert.equal(f.requests.length,0);
 f.element('recovery-otp-email').value=user.email;f.element('recovery-otp-code').value='123 456';
 await f.api.verifyRecoveryCode(submitFor(f)('recovery-otp-form'));
 assert.equal(f.element('account-recovery').hidden,false);assert.equal(f.element('account-gate').hidden,true);assert.equal(f.context.focused,'recovery-password');
 assert.equal(f.requests.length,2);assert.equal(f.requests[0].init.method,'POST');assert.equal(JSON.parse(f.requests[0].init.body).type,'recovery');
 assert.equal(f.element('recovery-otp-code').value,'');assert.equal(JSON.stringify([...f.entries.values()]).includes('123456'),false);
 assert.equal(JSON.parse(f.entries.get('session')).recovery_pending,true);assert.equal(f.requests.some(r=>r.init.method==='PUT'),false);
});
test('wrong/expired OTP stays at code step without changing an existing login',async()=>{
 const f=fixture({stored:session,search:'?forgot=1',fetchOverride:async()=>otpResponse({error_code:'otp_expired'},403)});
 await f.api.initialize();f.api.showOtp();f.element('recovery-otp-email').value=user.email;f.element('recovery-otp-code').value='123456';
 await f.api.verifyRecoveryCode(submitFor(f)('recovery-otp-form'));
 assert.equal(f.element('account-recovery').hidden,true);assert.equal(f.element('recovery-otp-form').hidden,false);
 assert.match(f.element('recovery-otp-message').textContent,/inválido, expirado ou já usado/);
 assert.equal(JSON.parse(f.entries.get('session')).access_token,session.access_token);assert.equal(f.element('recovery-otp-code').value,'');
});
test('send and resend have shared cooldown, no automatic retry, correct email and no premature password UI',async()=>{
 const f=fixture({fetchOverride:async()=>otpResponse({})});await f.api.initialize();f.element('reset-email').value=user.email;
 await f.api.sendResetEmail(submitFor(f)('reset-request-form'));
 assert.equal(f.requests.length,1);assert.equal(f.element('recovery-otp-form').hidden,false);assert.equal(f.element('account-recovery').hidden,true);
 assert.equal(f.element('recovery-otp-resend').disabled,true);assert.equal(f.element('reset-send').disabled,true);
 await f.api.sendResetEmail(submitFor(f)('recovery-otp-form'),true);assert.equal(f.requests.length,1);
 f.advance(60001);assert.equal(f.element('recovery-otp-resend').disabled,false);assert.equal(f.requests.length,1);
 f.element('recovery-otp-email').value='other@example.invalid';await f.api.sendResetEmail(submitFor(f)('recovery-otp-form'),true);
 assert.equal(f.requests.length,2);assert.equal(JSON.parse(f.requests[1].init.body).email,'other@example.invalid');
});
test('logout, duplicate verify and account replacement while OTP is pending cannot restore stale identity',async()=>{
 for(const change of ['logout','replace']){
  let finish;const f=fixture({stored:session,search:'?forgot=1',fetchOverride:async url=>url.endsWith('/verify')?new Promise(resolve=>finish=resolve):otpResponse(user)});
  await f.api.initialize();f.api.showOtp();f.element('recovery-otp-email').value=user.email;f.element('recovery-otp-code').value='123456';
  const event=submitFor(f)('recovery-otp-form');const pending=f.api.verifyRecoveryCode(event);await f.api.verifyRecoveryCode(event);assert.equal(f.requests.length,1);
  if(change==='logout'){f.entries.delete('session');f.listeners.get('cj7:session-ended')();}
  else f.entries.set('session',JSON.stringify({...session,user:{id:'other'}}));
  finish(otpResponse(otpSession));await pending;
  assert.equal(f.element('account-recovery').hidden,true);
  assert.equal(f.entries.get('session')?JSON.parse(f.entries.get('session')).user.id:null,change==='logout'?null:'other');
 }
});
test('verify respects server Retry-After independently of normal resend cooldown',async()=>{
 const f=fixture({fetchOverride:async()=>({ok:false,status:429,headers:{get:()=> '120'},json:async()=>({})})});await f.api.initialize();f.api.showOtp();
 f.element('recovery-otp-email').value=user.email;f.element('recovery-otp-code').value='123456';
 const event=submitFor(f)('recovery-otp-form');await f.api.verifyRecoveryCode(event);
 assert.equal(f.element('recovery-otp-submit').disabled,true);await f.api.verifyRecoveryCode(event);assert.equal(f.requests.length,1);
 f.advance(119000);assert.equal(f.element('recovery-otp-submit').disabled,true);
 f.advance(1001);assert.equal(f.element('recovery-otp-submit').disabled,false);
});
test('MFA, reauthentication and current-password policies rejected by server never become password success',async()=>{
 for(const [status,code] of [[401,'insufficient_aal'],[400,'reauthentication_needed'],[400,'current_password_required']]){
  const f=fixture({fetchOverride:async(url,init)=>init.method==='PUT'?otpResponse({code},status):otpResponse(url.endsWith('/verify')?otpSession:user)});
  await f.api.initialize();f.api.showOtp();f.element('recovery-otp-email').value=user.email;f.element('recovery-otp-code').value='123456';
  await f.api.verifyRecoveryCode(submitFor(f)('recovery-otp-form'));
  f.element('recovery-password').value=f.element('recovery-confirm').value='synthetic-new-password';
  await f.api.resetPassword(submitFor(f)('recovery-form'));
  assert.equal(f.requests.filter(r=>r.init.method==='PUT').length,1);
  assert.notEqual(f.element('password-message').textContent,'Senha atualizada.');
  assert.equal(f.element('account-content').hidden,true);
  assert.equal(JSON.parse(f.entries.get('session')).recovery_pending,true);
 }
});
