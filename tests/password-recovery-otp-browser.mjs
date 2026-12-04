// Start node tests/password-recovery-fixture.mjs first. No real account/OTP is used.
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const session='recovery-otp-20261020',origin='http://127.0.0.1:4527';
function b(...args){const r=spawnSync('agent-browser',['--session',session,'--allowed-domains','127.0.0.1','--json',...args],{encoding:'utf8',maxBuffer:5e6});assert.equal(r.status,0,r.stderr||r.stdout);const j=JSON.parse(r.stdout);assert.equal(j.success,true,JSON.stringify(j.error));return j.data;}
const evaluate=s=>b('eval',s).result;
const report={syntheticOnly:true,widths:[],checks:{}};
b('open',origin+'/conta?forgot=1');b('wait','--fn','!document.getElementById("account-gate").hidden');
assert.equal(evaluate('document.getElementById("account-recovery").hidden'),true);
b('fill','#reset-email','fixture@example.invalid');b('click','#reset-send');b('wait','--fn','!document.getElementById("recovery-otp-form").hidden');
assert.equal(evaluate('document.activeElement.id'),'recovery-otp-code');
assert.equal(evaluate('document.getElementById("recovery-otp-resend").disabled'),true);
assert.equal(evaluate('window._authCalls.filter(x=>x.path==="/auth/v1/recover").length'),1);
assert.equal(evaluate('window._authCalls.some(x=>x.method==="PUT")'),false);
for(const [w,h] of [[1280,1000],[768,1024],[390,844],[320,800]]){
 b('set','viewport',String(w),String(h));
 const layout=evaluate('(()=>{const f=document.getElementById("recovery-otp-form").getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,left:f.left,right:innerWidth-f.right,minButtonHeight:Math.min(...Array.from(document.querySelectorAll("#recovery-otp-form button")).map(x=>x.getBoundingClientRect().height)),autocomplete:document.getElementById("recovery-otp-code").autocomplete}})()');
 assert.equal(layout.width,layout.scrollWidth);assert.ok(layout.left>=12&&layout.right>=12);assert.ok(layout.minButtonHeight>=44);assert.equal(layout.autocomplete,'one-time-code');
 const audit=b('a11y','--selector','#recovery-otp-form');assert.equal(audit.counts.violations,0);
 report.widths.push({...layout,a11y:audit.counts});b('screenshot',`${process.cwd()}/docs/password-recovery-otp/otp-${w}.png`);
}
b('fill','#recovery-otp-code','111111');b('click','#recovery-otp-form button[type=submit]');b('wait','--text','Código inválido, expirado ou já usado.');
assert.equal(evaluate('document.getElementById("account-recovery").hidden'),true);
assert.equal(evaluate('document.getElementById("recovery-otp-code").value'),'');
assert.equal(evaluate('!!localStorage.getItem("cj7_supabase_auth_session")'),false);
report.checks.wrongOtpRejected=true;
evaluate('window._otpFixture="expired"');b('fill','#recovery-otp-code','123456');b('click','#recovery-otp-form button[type=submit]');
b('wait','--fn','!document.getElementById("recovery-otp-form").querySelector("button[type=submit]").disabled');assert.equal(evaluate('document.getElementById("account-recovery").hidden'),true);report.checks.expiredRejected=true;
evaluate('window._otpFixture="offline"');b('fill','#recovery-otp-code','123456');b('click','#recovery-otp-form button[type=submit]');b('wait','--text','Não foi possível confirmar a operação por um problema de conexão.');assert.equal(evaluate('document.getElementById("account-recovery").hidden'),true);report.checks.offlineStaysAtOtp=true;
evaluate('window._otpFixture="valid"');b('fill','#recovery-otp-code','123 456');b('focus','#recovery-otp-form button[type=submit]');b('press','Enter');b('wait','--fn','!document.getElementById("account-recovery").hidden');
assert.equal(evaluate('document.activeElement.id'),'recovery-password');
assert.equal(evaluate('JSON.parse(localStorage.getItem("cj7_supabase_auth_session")).recovery_pending'),true);
assert.equal(evaluate('JSON.stringify(localStorage).includes("123456")'),false);assert.equal(evaluate('document.getElementById("recovery-otp-code").value'),'');
assert.equal(evaluate('window._authCalls.some(x=>x.method==="PUT")'),false);report.checks.recoveryOtpOpensPasswordWithoutPut=true;
b('reload');b('wait','--fn','!document.getElementById("account-recovery").hidden');report.checks.recoverySurvivesReload=true;
writeFileSync('docs/password-recovery-otp/browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
b('close');
