// Start panel-fixture.mjs first. Uses only the synthetic local fixture.
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const session='cj-notifications-ui-20261020',origin='http://127.0.0.1:4537';
const out=resolve('docs/notification-panel-ui');mkdirSync(out+'/screenshots',{recursive:true});
function b(...args){const r=spawnSync('agent-browser',['--session',session,'--allowed-domains','127.0.0.1','--json',...args],{encoding:'utf8',maxBuffer:5e6});assert.equal(r.status,0,r.stderr||r.stdout);const j=JSON.parse(r.stdout);assert.equal(j.success,true,JSON.stringify(j.error));return j.data;}
const evaluate=code=>b('eval',code).result;
const wait=code=>b('wait','--fn',code);
const panel='document.querySelector("[data-notices-panel]")';
b('open',origin+'/qa');wait('document.querySelectorAll(".portal-notification-item").length===2');
b('click','.portal-notifications-toggle');
const report={syntheticOnly:true,externalTrafficBlocked:true,widths:[],states:{}};
for(const [width,height] of [[1280,900],[768,1024],[390,844],[320,800]]){
 b('set','viewport',String(width),String(height));evaluate('window.dispatchEvent(new Event("resize"));true');
 // The shared header closes open popovers while changing its responsive layout.
 b('hover','.portal-notifications-toggle');
 if(evaluate(`${panel}.hidden`))b('click','.portal-notifications-toggle');
 wait(`${panel}.hidden===false&&${panel}.getBoundingClientRect().right<=innerWidth-12`);
 const layout=evaluate(`(()=>{const p=${panel}.getBoundingClientRect(),a=document.querySelector('#portal-account-toggle').getBoundingClientRect(),bell=document.querySelector('.portal-notifications-toggle').getBoundingClientRect();return{width:innerWidth,scrollWidth:document.documentElement.scrollWidth,left:p.left,right:innerWidth-p.right,bottom:p.bottom,height:innerHeight,avatarSeparate:a.left>=bell.right||a.right<=bell.left,smallTargets:[...document.querySelectorAll('.portal-notifications button,.portal-notifications a')].filter(n=>{const r=n.getBoundingClientRect();return r.height>0&&(r.height<44||r.width<44)}).length}})()`);
 assert.equal(layout.scrollWidth,width);assert.ok(layout.left>=12&&layout.right>=12);assert.ok(layout.bottom<=height-12);assert.equal(layout.avatarSeparate,true);assert.equal(layout.smallTargets,0);
 const a11y=b('a11y','--selector','.portal-notifications');assert.equal(a11y.counts.violations,0);
 report.widths.push({...layout,a11y:a11y.counts});
 assert.equal(evaluate(`${panel}.hidden`),false);b('screenshot',out+`/screenshots/after-${width}.png`);
}
b('focus','.portal-notifications-toggle');b('press','Tab');assert.equal(evaluate('document.activeElement.matches(".portal-notification-message")'),true);
b('press','Escape');assert.equal(evaluate(`${panel}.hidden&&document.activeElement.matches('.portal-notifications-toggle')`),true);b('press','Enter');
b('click','#portal-account-toggle');assert.equal(evaluate(`${panel}.hidden`),true);b('click','.portal-notifications-toggle');assert.equal(evaluate('document.querySelector("#portal-account-toggle").getAttribute("aria-expanded")'),'false');
report.keyboardAndAccountMenu=true;
b('click','.portal-notification-item:first-child button');wait('document.querySelector(".portal-notification-item:first-child").dataset.read==="true"');
assert.equal(evaluate('window._reads.length'),1);b('click','.portal-notification-item:first-child button');wait('document.querySelector(".portal-notification-item:first-child").dataset.read==="false"');report.syntheticReadUnread=true;
// The existing merge contract preserves the older Apostuca notice alongside 30 fresh portal notices.
evaluate(`window._items=Array.from({length:30},(_,i)=>({...window._items[0],id:'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),key:'portal:20000000-0000-4000-8000-'+String(i+1).padStart(12,'0')}));window.dispatchEvent(new Event('online'));true`);wait('document.querySelectorAll(".portal-notification-item").length===31');
const scroll=evaluate(`(()=>{const list=document.querySelector('.portal-notifications ol');list.scrollTop=100;return{scrollHeight:list.scrollHeight,height:list.clientHeight,top:list.scrollTop,panelBottom:${panel}.getBoundingClientRect().bottom,viewport:innerHeight}})()`);assert.ok(scroll.scrollHeight>scroll.height&&scroll.top>0);assert.ok(scroll.panelBottom<=scroll.viewport-12);report.longList=scroll;
// A stable poll must keep DOM nodes, focus and scroll instead of rebuilding the list.
evaluate('window._firstNotice=document.querySelector(".portal-notification-message");window._scroll=document.querySelector(".portal-notifications ol").scrollTop;window.dispatchEvent(new Event("online"));true');evaluate('(async()=>{await new Promise(resolve=>setTimeout(resolve,100));return true;})()');assert.equal(evaluate('window._firstNotice===document.querySelector(".portal-notification-message")'),true);
// Independent review regression: fixed chrome must not collapse the list in short viewports.
b('press','Escape');b('set','viewport','768','240');evaluate('window.dispatchEvent(new Event("resize"));true');b('hover','.portal-notifications-toggle');if(evaluate(`${panel}.hidden`))b('click','.portal-notifications-toggle');
wait(`${panel}.hidden===false`);
const shortViewport=evaluate(`(()=>{const p=${panel},list=p.querySelector('ol');p.scrollTop=0;return{panelHeight:p.clientHeight,panelScrollHeight:p.scrollHeight,listHeight:list.clientHeight,overflow:getComputedStyle(p).overflowY,bottom:p.getBoundingClientRect().bottom,height:innerHeight}})()`);
assert.ok(shortViewport.panelScrollHeight>shortViewport.panelHeight);assert.ok(shortViewport.listHeight>0);assert.equal(shortViewport.overflow,'auto');assert.ok(shortViewport.bottom<=shortViewport.height-12);
b('screenshot',out+'/screenshots/short-768x240.png');
b('focus','.portal-notification-item:last-child button');assert.ok(evaluate(`${panel}.scrollTop`)>0);report.shortViewport={...shortViewport,lastItemReachableByFocus:true};
b('press','Escape');b('set','viewport','320','800');evaluate('window.dispatchEvent(new Event("resize"));true');b('hover','.portal-notifications-toggle');if(evaluate(`${panel}.hidden`))b('click','.portal-notifications-toggle');
evaluate('window._items=[];window.dispatchEvent(new Event("online"));true');wait('document.querySelector(".portal-notifications ol").textContent.includes("Nenhuma notificação")');report.states.empty=true;b('screenshot',out+'/screenshots/empty-320.png');
evaluate('window._state="loading";window.dispatchEvent(new Event("cj7:account-updated"));true');wait(`${panel}.dataset.state==='loading'`);b('click','.portal-notifications-toggle');assert.equal(evaluate(`${panel}.getAttribute('aria-busy')`),'true');assert.equal(evaluate('document.querySelector(".portal-notifications ol").textContent'),'');report.states.loading=true;b('screenshot',out+'/screenshots/loading-320.png');
evaluate('window._state="error";window.dispatchEvent(new Event("cj7:account-updated"));true');wait(`${panel}.dataset.state==='error'`);b('click','.portal-notifications-toggle');assert.equal(evaluate(`${panel}.getAttribute('aria-busy')`),'false');report.states.error=true;b('screenshot',out+'/screenshots/error-320.png');
evaluate('window._state="ready";window.dispatchEvent(new Event("online"));true');wait(`${panel}.dataset.state==='ready'`);assert.equal(evaluate('document.querySelector(".portal-notifications [role=status]").textContent'),'');report.states.recoveryWithoutReload=true;
writeFileSync(out+'/browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
