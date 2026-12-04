// Read-only copies of the completed account-menu artifact, served only as a disposable local fixture.
// Does not change the account worktree or merge its branch into this delivery.
import {readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';
const source=process.env.ACCOUNT_MENU_WORKTREE||'/Users/paulolazarini/Documents/Codex/2026-10-19/task-7/avatar-account',session='portal-notifications-20261019';
function b(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:5*1024*1024});assert.equal(r.status,0,r.stderr||r.stdout);const j=JSON.parse(r.stdout);assert.equal(j.success,true,JSON.stringify(j.error));return j.data;}
const evaluate=s=>b('eval',s).result;
const files=['modules/portal-header-account-qa.js','services/auth-session-account-qa.js','styles/dashboard-account-qa.css'];
mkdirSync('_qa-portal-account',{recursive:true});
try{
 writeFileSync(files[0],readFileSync(source+'/modules/portal-header.js','utf8').replace("'../services/auth-session.js'","'../services/auth-session-account-qa.js'"));
 writeFileSync(files[1],readFileSync(source+'/services/auth-session.js','utf8'));writeFileSync(files[2],readFileSync(source+'/styles/dashboard.css','utf8'));
 let html=readFileSync('apostuca/index.html','utf8').replace('href="/styles/dashboard.css"','href="/styles/dashboard-account-qa.css"');
 html=html.replace('<script type="module" src="/modules/apostuca.js"></script>',`<script type="module">globalThis.CJ7SupabaseConfig={url:'http://127.0.0.1:4518',publishableKey:'synthetic-public-local'};await import('/modules/portal-header-account-qa.js');const{initPortalNotifications}=await import('/modules/portal-notifications.js');window._noticeContract=initPortalNotifications();</script>`);
 writeFileSync('_qa-portal-account/index.html',html);
 evaluate("localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-1',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'10000000-0000-4000-8000-000000000001',email:'alfa@example.invalid',user_metadata:{username:'teste_alfa'}}}));true");
 b('open','http://127.0.0.1:4517/_qa-portal-account/index.html?season=COPA_JUNGE_7');b('wait','--fn',"!!document.getElementById('portal-account-toggle')&&!!document.querySelector('.portal-notifications-toggle')");b('wait','--fn',"document.querySelector('.portal-notifications ol').textContent.includes('Pick’ems dos playoffs')");
 b('click','#portal-account-toggle');assert.equal(evaluate("document.getElementById('portal-account-toggle').getAttribute('aria-expanded')"),'true');b('click','.portal-notifications-toggle');assert.equal(evaluate("document.getElementById('portal-account-toggle').getAttribute('aria-expanded')"),'false');assert.equal(evaluate("document.getElementById('portal-notifications-panel').hidden"),false);
 b('click','#portal-account-toggle');assert.equal(evaluate("document.getElementById('portal-notifications-panel').hidden"),true);b('press','Escape');assert.equal(evaluate("document.activeElement.id"),'portal-account-toggle');
 const report={accountCommit:'4756b141d6732321a280d383b8e8a22528cd79c5',localCopiesOnly:true,slot:'portal-notifications-slot',event:'cj7:portal-panel-open',accountToBellClosesAccount:true,bellToAccountClosesBell:true,widths:[]};
 for(const [w,h] of [[1280,1000],[768,1024],[390,844],[320,800]]){
  b('set','viewport',String(w),String(h));b('click','.portal-notifications-toggle');
  const r=evaluate(`(()=>{const b=document.querySelector('.portal-notifications-toggle').getBoundingClientRect(),a=document.getElementById('portal-account-toggle').getBoundingClientRect(),p=document.getElementById('portal-notifications-panel').getBoundingClientRect();return{width:innerWidth,scrollWidth:document.documentElement.scrollWidth,bellWidth:b.width,bellHeight:b.height,bellBeforeAvatar:b.right<=a.left,panelLeft:p.left,panelRight:innerWidth-p.right,panelBottom:p.bottom,viewportHeight:innerHeight}})()`);
  assert.equal(r.scrollWidth,w);assert.equal(r.bellWidth,44);assert.equal(r.bellHeight,44);assert.equal(r.bellBeforeAvatar,true);assert.ok(r.panelLeft>=12&&r.panelRight>=12&&r.panelBottom<=h-12);
  const audit=b('a11y','--selector','.portal-utilities');assert.equal(audit.counts.violations,0);report.widths.push({...r,a11y:audit.counts});b('screenshot',`docs/notifications/screenshots/account-and-bell-${w}.png`);
  b('focus','.portal-notifications-toggle');b('press','Tab');assert.equal(evaluate("document.activeElement.matches('.portal-notifications a')"),true);b('press','Escape');assert.equal(evaluate("document.activeElement.matches('.portal-notifications-toggle')"),true);assert.equal(evaluate("document.getElementById('portal-notifications-panel').hidden"),true);
 }
 // Mobile navigation must survive the first Escape, which belongs to the open notification panel.
 b('click','.portal-mobile-nav-toggle');assert.equal(evaluate("document.querySelector('.portal-header').classList.contains('is-mobile-nav-open')"),true);b('click','.portal-notifications-toggle');b('press','Escape');assert.equal(evaluate("document.querySelector('.portal-header').classList.contains('is-mobile-nav-open')"),true);assert.equal(evaluate("document.getElementById('portal-notifications-panel').hidden"),true);report.escapeClosesBellBeforeMobileNavigation=true;
 b('click','#portal-account-toggle');b('click','.portal-account-signout');b('wait','--fn',"document.querySelector('.portal-notifications').hidden&&document.getElementById('auth-nav-btn').style.display!=='none'");report.accountLogoutClearsBell=true;
 writeFileSync('docs/notifications/account-contract-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{for(const f of files)rmSync(f,{force:true});rmSync('_qa-portal-account',{recursive:true,force:true});}
