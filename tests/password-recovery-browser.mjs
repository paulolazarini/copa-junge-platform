// Start `node tests/password-recovery-fixture.mjs` first. Only localhost is allowed.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const session='recovery-fix-20261020',origin='http://127.0.0.1:4527';
function b(...args){const r=spawnSync('agent-browser',['--session',session,'--allowed-domains','127.0.0.1','--json',...args],{encoding:'utf8',maxBuffer:4e6});assert.equal(r.status,0,r.stderr||r.stdout);const j=JSON.parse(r.stdout);assert.equal(j.success,true,JSON.stringify(j.error));return j.data;}
const evaluate=s=>b('eval',s).result;
const hash='#access_token=synthetic-session&refresh_token=synthetic-refresh&type=recovery&expires_in=3600';
const report={syntheticOnly:true,base:'a66e0b4',baseline:{},widths:[]};
b('open',origin+'/?baseline=1'+hash);
report.baseline=evaluate('({path:location.pathname,hashCleared:!location.hash,sessionSaved:!!JSON.parse(localStorage.getItem("cj7_supabase_auth_session")||"null")?.access_token,recoveryFormPresent:!!document.getElementById("recovery-form")})');
assert.deepEqual(report.baseline,{path:'/',hashCleared:true,sessionSaved:true,recoveryFormPresent:false});
b('open',origin+'/'+hash);b('wait','--fn','!!document.getElementById("recovery-password")&&!document.getElementById("account-recovery").hidden');
assert.equal(evaluate('document.activeElement.id'),'recovery-password');assert.equal(evaluate('location.hash'),'');
assert.equal(evaluate('window._authCalls.some(x=>x.method==="PUT")'),false);
for(const [w,h] of [[1280,1000],[768,1024],[390,844],[320,800]]){
 b('set','viewport',String(w),String(h));
 const layout=evaluate('({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,left:document.getElementById("account-recovery").getBoundingClientRect().left,right:innerWidth-document.getElementById("account-recovery").getBoundingClientRect().right,buttonHeight:document.querySelector("#recovery-form button").getBoundingClientRect().height})');
 assert.equal(layout.width,layout.scrollWidth);assert.ok(layout.left>=12&&layout.right>=12);assert.ok(layout.buttonHeight>=44);
 const audit=b('a11y','--selector','#account-recovery');assert.equal(audit.counts.violations,0);
 report.widths.push({...layout,a11y:audit.counts});b('screenshot',`${process.cwd()}/docs/password-recovery/recovery-${w}.png`);
}
b('reload');b('wait','--fn','!document.getElementById("account-recovery").hidden');
report.reloadKeepsRecovery=true;
b('fill','#recovery-password','synthetic-new-password');b('fill','#recovery-confirm','different-password');b('click','#recovery-form button');
assert.equal(evaluate('document.getElementById("recovery-message").textContent'),'As senhas novas não coincidem.');assert.equal(evaluate('window._authCalls.some(x=>x.method==="PUT")'),false);
b('fill','#recovery-confirm','synthetic-new-password');b('focus','#recovery-form button');b('press','Enter');b('wait','--fn','!document.getElementById("account-content").hidden');
assert.equal(evaluate('window._authCalls.filter(x=>x.method==="PUT").length'),1);
assert.equal(evaluate('document.getElementById("recovery-password").value'),'');
assert.equal(evaluate('JSON.parse(localStorage.getItem("cj7_supabase_auth_session")).recovery_pending'),false);
report.explicitKeyboardSubmit=true;report.passwordCleared=true;
writeFileSync('docs/password-recovery/browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
