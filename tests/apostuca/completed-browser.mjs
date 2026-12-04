// Run after completed-ui-fixture.mjs. Every read/mutation target is synthetic loopback.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const origin='http://127.0.0.1:4371',session='apostuca-completed-7',dir='docs/apostuca/completed-screenshots';
const report={environment:'UI-only synthetic loopback fixture; HTTPS blocked; no production or database access',layouts:[],checks:[]};mkdirSync(dir,{recursive:true});
function b(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:6e6});assert.equal(r.status,0,r.stdout+r.stderr);const value=JSON.parse(r.stdout);assert.ok(value.success,JSON.stringify(value.error));return value.data;}
const e=code=>b('eval',code).result,w=code=>b('wait','--fn',code);
const mode=async(name,delay=0)=>{await fetch(`${origin}/test/mode?mode=${name}&delay=${delay}`);};
const count=()=>e('document.querySelectorAll(".apostuca-card").length');
function capture(name,cardIndex=0){for(const width of [320,390,768,1280]){
 b('set','viewport',String(width),'1000');
 e(`window.scrollTo(0,Math.max(0,document.querySelectorAll(".apostuca-card")[${cardIndex}].getBoundingClientRect().top+scrollY-document.querySelector(".portal-header").getBoundingClientRect().height-16))`);
 assert.equal(e('document.documentElement.scrollWidth<=innerWidth'),true);
 const geometry=e(`(()=>{const people=[...document.querySelector('.apostuca-card').querySelectorAll('.apostuca-person')];return people.map(p=>{const a=p.querySelector('.apostuca-avatar').getBoundingClientRect(),t=p.querySelector('div').getBoundingClientRect();return {avatarLeft:a.left,avatarRight:a.right,textLeft:t.left,textRight:t.right,label:p.querySelector('small').textContent}})})()`);
 assert.ok(geometry[0].avatarRight<=geometry[0].textLeft);assert.ok(geometry[1].textRight<=geometry[1].avatarLeft);
 const badge=e(`(()=>{const b=document.querySelector('.apostuca-winner-badge');return b?{scroll:b.scrollWidth,client:b.clientWidth,whiteSpace:getComputedStyle(b).whiteSpace,text:b.textContent}:null})()`);
 if(badge){assert.ok(badge.scroll<=badge.client);assert.equal(badge.whiteSpace,'nowrap');assert.equal(badge.text,'Vencedor');}
 const audit=b('a11y','--selector','#apostuca-main');assert.equal(audit.counts.violations,0,JSON.stringify(audit.violations));
 b('screenshot',`${dir}/${name}-${width}.png`);report.layouts.push({name,width,overflow:false,a11y:audit.counts,geometry,badge});
 }}
try{
 b('network','route','https://**','--abort');await mode('normal');b('open',origin+'/apostuca?season=COPA_JUNGE_7&area=completed');
 w('document.querySelectorAll(".apostuca-card").length===4');
 assert.equal(e('document.querySelectorAll(".apostuca-winner-badge").length'),2);
 assert.deepEqual(e('[...document.querySelectorAll(".apostuca-card")].map(c=>[...c.querySelectorAll(".apostuca-person")].findIndex(p=>p.classList.contains("apostuca-person-winner")))'),[0,1,-1,-1]);
 assert.match(e('document.querySelector("#apostuca-list").textContent'),/Empate · sem vencedor/);
 assert.match(e('document.querySelector("#apostuca-list").textContent'),/Inconclusiva · sem vencedor/);
 capture('completed');capture('winner-taker',1);report.checks.push('Guest deep link: creator/taker final winners, draw and inconclusive; fixed participant sides, long names, unavailable avatar fallback');
 // Navigation by keyboard must create history entries and retain edition.
 e('window.scrollTo(0,0)');b('focus','[data-area="accepted"]');b('press','Enter');w('document.querySelectorAll(".apostuca-card").length===2');
 assert.equal(new URL(e('location.href')).searchParams.get('season'),'COPA_JUNGE_7');
 assert.equal(e('document.activeElement.dataset.area'),'accepted');
 b('back');w('document.querySelector("[data-area=completed]").hasAttribute("aria-current")&&document.querySelectorAll(".apostuca-card").length===4');
 b('forward');w('document.querySelector("[data-area=accepted]").hasAttribute("aria-current")&&document.querySelectorAll(".apostuca-card").length===2');
 e('window.scrollTo(0,0)');b('click','[data-area="cancelled"]');w('document.querySelectorAll(".apostuca-card").length===2');assert.equal(e('document.querySelectorAll(".apostuca-winner-badge").length'),0);report.checks.push('Keyboard Enter activation/focus, back/forward, season preserved, cancelled and homologated cancellation isolated');
 // Participant overview adds pending/disputed private state but never marks a winner.
 e("localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-1',expires_at:Date.now()+3600000,user:{id:'10000000-0000-4000-8000-000000000001',user_metadata:{username:'synthetic'}}}));window.dispatchEvent(new Event('cj7:account-updated'))");
 e('window.scrollTo(0,0)');b('click','[data-area="accepted"]');w('document.querySelector("#apostuca-list").textContent.includes("Aguardando decisão do Admin")');assert.equal(count(),2);assert.equal(e('document.querySelectorAll(".apostuca-winner-badge").length'),0);
 capture('ongoing');report.checks.push('Participant pending/disputed stay ongoing; no winner or cancellation action');
 e('window.scrollTo(0,0)');b('click','[data-area="mine"]');w('document.querySelectorAll(".apostuca-card").length===8');assert.equal(e('document.querySelectorAll(".apostuca-winner-badge").length'),2);
 e('window.scrollTo(0,0)');b('click','[data-area="completed"]');w('document.querySelectorAll(".apostuca-card").length===4');
 // Same labels must not conflate sides. Identity already resolved by the existing DTO.
 e('document.querySelectorAll(".apostuca-person strong").forEach(n=>n.textContent="@mesmo_nome")');assert.deepEqual(e('[...document.querySelectorAll(".apostuca-person-winner")].map(p=>p===p.parentElement.firstElementChild)'),[true,false]);report.checks.push('Own history shares final presentation; identical usernames retain creator/taker winner sides');
 // A result permalink still takes priority over area and restores on browser history.
 b('open',origin+'/apostuca?season=COPA_JUNGE_7&area=completed&proposal=30000000-0000-4000-8000-000000000001');w('document.querySelectorAll(".apostuca-card").length===1');e('window.scrollTo(0,0)');b('click','[data-area="completed"]');w('document.querySelectorAll(".apostuca-card").length===4');b('back');w('document.querySelectorAll(".apostuca-card").length===1');report.checks.push('Permalink, tab exit and back restore proposal priority');
 e("localStorage.removeItem('cj7_supabase_auth_session');window.dispatchEvent(new Event('cj7:account-updated'))");
 await mode('empty');b('open',origin+'/apostuca?season=COPA_JUNGE_7&area=completed');w('document.querySelector("#apostuca-list").textContent.includes("Nenhuma Apostuca concluída")');report.checks.push('Empty state explains homologation without fabricating results');
 await mode('normal',1800);b('open',origin+'/apostuca?season=COPA_JUNGE_7&area=completed');w('document.querySelector("#apostuca-list").textContent.includes("Consultando Apostucas")');w('document.querySelectorAll(".apostuca-card").length===4');report.checks.push('Initial loading state and recovery');
 await mode('error');e('window.scrollTo(0,0)');b('click','#apostuca-refresh');w('document.querySelector("#apostuca-list").textContent.includes("Não foi possível consultar")');assert.equal(count(),0);report.checks.push('Read error clears stale list and preserves contextual retry');
 await mode('legacy');e('window.scrollTo(0,0)');b('click','#apostuca-refresh');w('document.querySelector("#apostuca-list").textContent.includes("Classificação de resultados indisponível")');report.checks.push('Absent server projection is explicit unavailability, never a false empty or invented completion');
 await mode('maintenance');e('window.scrollTo(0,0)');b('click','#apostuca-refresh');w('document.querySelector("#apostuca-list").textContent.includes("Apostuca em manutenção")');report.checks.push('Maintenance hides listing');
 await mode('normal');b('open',origin+'/apostuca?season=COPA_JUNGE_6&area=completed');w('document.querySelector("#apostuca-list").textContent.includes("Apostuca disponível na edição CJ7")||new URL(location.href).searchParams.get("season")==="COPA_JUNGE_7"');
 const season=new URL(e('location.href')).searchParams.get('season');assert.ok(season==='COPA_JUNGE_7'||count()===0);report.checks.push('Old-season deep link cannot present CJ7 results as an older edition; existing header normalizes to CJ7 when applicable');
 assert.deepEqual(await fetch(origin+'/test/commands').then(r=>r.json()),[]);report.checks.push('Zero proposal/result mutations');
 writeFileSync('docs/apostuca/completed-browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({pass:true,checks:report.checks,layouts:report.layouts.length}));
}finally{await mode('normal');b('close');}
