// Run after dev-fixture.mjs and dev-server.mjs with the isolated browser session.
// CLI reads only this loopback page. No remote mutation is permitted.
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const session=process.env.APOSTUCA_BROWSER_SESSION||'apostuca-local';
const dir=new URL('../../docs/apostuca/',import.meta.url);
function browser(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:5*1024*1024});if(r.status!==0)throw new Error(r.stderr||r.stdout);const result=JSON.parse(r.stdout);if(!result.success)throw new Error(JSON.stringify(result.error));return result.data;}
const evaluate=code=>browser('eval',code).result;
assert.ok(evaluate("location.origin==='http://127.0.0.1:4317'"),'Run against the isolated loopback fixture only');
browser('network','route','https://**','--abort');
browser('open','http://127.0.0.1:4317/apostuca?area=accepted&season=COPA_JUNGE_7');
browser('wait','--text','Termos acordados');
const report={environment:'isolated synthetic PostgreSQL + loopback API; no real users',widths:[]};
for(const [width,height] of [[1280,1000],[768,1024],[390,844],[320,800]]){
 browser('set','viewport',String(width),String(height));
 const measure=evaluate(`(()=>{const m=document.getElementById('apostuca-main').getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,shellLeft:m.left,shellRight:innerWidth-m.right,identities:[...document.querySelectorAll('.apostuca-person strong')].map(n=>n.textContent),shortButtons:[...document.querySelectorAll('#apostuca-main button')].filter(n=>n.getBoundingClientRect().height>0&&n.getBoundingClientRect().height<44).map(n=>n.textContent)};})()`);
 assert.equal(measure.width,width);assert.equal(measure.scrollWidth,width);assert.ok(measure.shellLeft>=12&&measure.shellRight>=12);assert.deepEqual(measure.shortButtons,[]);
 assert.ok(measure.identities.includes('@teste_alfa'));assert.ok(measure.identities.includes('@teste_beta'));
 browser('eval','scrollTo(0,0)');browser('screenshot',`docs/apostuca/screenshots/accepted-${width}.png`);
 browser('eval',"document.querySelector('.apostuca-card').scrollIntoView({block:'start'})");browser('screenshot',`docs/apostuca/screenshots/accepted-card-${width}.png`);
 const audit=browser('a11y','--selector','#apostuca-main');assert.equal(audit.counts.violations,0);measure.a11y=audit.counts;report.widths.push(measure);
}
browser('eval','scrollTo(0,0)');browser('click','#apostuca-create');
assert.equal(evaluate("document.getElementById('apostuca-dialog').open"),true);
for(let i=0;i<14;i++){browser('press','Tab');assert.equal(evaluate("document.getElementById('apostuca-dialog').contains(document.activeElement)"),true);}
browser('press','Escape');assert.equal(evaluate("document.getElementById('apostuca-dialog').open"),false);assert.equal(evaluate("document.activeElement.id"),'apostuca-create');report.keyboard={tabContainedInDialog:true,escapeClosesDialog:true,focusReturnedToTrigger:true};
browser('click','#apostuca-create');browser('select','[name="kind"]','free');
const freeFields=evaluate("({statement:!!document.querySelector('[name=statement]'),criterion:!!document.querySelector('textarea[name=criterion]'),deadline:!!document.querySelector('[name=closes_at][required]'),noRequiredMatch:!document.querySelector('[name=match_id][required]')})");assert.ok(Object.values(freeFields).every(Boolean));
for(let i=0;i<15;i++){browser('press','Tab');assert.equal(evaluate("document.getElementById('apostuca-dialog').contains(document.activeElement)"),true);}
browser('press','Escape');assert.equal(evaluate("document.activeElement.id"),'apostuca-create');report.freeForm={...freeFields,keyboardContained:true};
browser('click','[data-competition-context="league"]');browser('wait','--url','**tab=ranking**');browser('wait','--fn',"document.querySelector('.portal-header')?.dataset.competitionType==='league'");
const context=evaluate("({path:location.pathname,tab:new URLSearchParams(location.search).get('tab'),context:document.querySelector('.portal-header').dataset.competitionType})");assert.equal(context.path,'/');assert.equal(context.tab,'ranking');assert.equal(context.context,'league');report.leagueSwitch=context;
mkdirSync(dir,{recursive:true});writeFileSync(new URL('browser-evidence.json',dir),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
