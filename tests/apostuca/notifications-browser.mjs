// Requires NOTIFICATIONS_TEST fixture on 4518 and dev-server on 4517. Synthetic only.
import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';import {mkdirSync,writeFileSync} from 'node:fs';
const session='apostuca-notifications-20261019',origin='http://127.0.0.1:4517',api='http://127.0.0.1:4518';
function browser(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:5*1024*1024});if(r.status!==0)throw Error(r.stderr||r.stdout);const j=JSON.parse(r.stdout);if(!j.success)throw Error(JSON.stringify(j.error));return j.data;}
const evaluate=code=>browser('eval',code).result;
async function rpc(actor,name,args={}){const r=await fetch(`${api}/rest/v1/rpc/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Connection:'close',Authorization:`Bearer synthetic-${actor}`},body:JSON.stringify(args)});const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data;}
const command=(actor,action,payload)=>rpc(actor,'apostuca_command',{p_action:action,p_payload:payload,p_request_key:crypto.randomUUID()});
function login(actor){evaluate(`localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-${actor}',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'10000000-0000-4000-8000-00000000000${actor}',user_metadata:{username:'teste_${actor}'}}}));window.dispatchEvent(new Event('cj7:account-updated'));true`);}
assert.equal(evaluate('location.origin'),origin);browser('open',`${origin}/apostuca`);browser('network','route','https://**','--abort');login(1);
const initial=(await rpc(1,'apostuca_notifications')).unread_count;
const proposal=await command(1,'create',{contract_version:'pastries-open-odds-v4',kind:'free',statement:'Alfa será MVP da rodada SINTÉTICA',criterion:'Conferir apenas relatório de teste sintético.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'2',multiplier_side:'creator'});
await command(2,'offer',{proposal_id:proposal.proposal_id,base:'2'});
browser('wait','--fn',`document.querySelector('[data-notices-toggle]').textContent==='Notificações (${initial+1} não lidas)'`);
browser('click','[data-notices-toggle]');browser('wait','--fn',"document.querySelector('#apostuca-notifications ol a')!==null");
const target=(await rpc(1,'apostuca_notifications')).items[0];
browser('click',`[data-notice-action="open"][data-id="${target.id}"]`);browser('wait','--fn',`document.activeElement.id==='apostuca-proposal-${proposal.proposal_id}'`);
assert.equal(evaluate("new URLSearchParams(location.search).get('proposal')"),proposal.proposal_id);assert.ok(evaluate("document.activeElement.querySelector('details[open]')!==null"));
assert.equal((await rpc(1,'apostuca_notifications')).unread_count,initial);
// Reload/new-tab destination must restore and reveal the linked item.
browser('open',`${origin}/apostuca?area=mine&proposal=${proposal.proposal_id}`);browser('wait','--fn',`document.activeElement.id==='apostuca-proposal-${proposal.proposal_id}'`);
browser('click','[data-notices-toggle]');
for(let i=0;i<34;i++)await command(2,'offer',{proposal_id:proposal.proposal_id,base:'2'});
evaluate("window.dispatchEvent(new Event('online'));true");browser('wait','--fn',"document.querySelectorAll('#apostuca-notifications ol li').length===30");browser('click','[data-notices-more]');browser('wait','--fn',"document.querySelectorAll('#apostuca-notifications ol li').length>=35");
const older=evaluate("document.querySelector('#apostuca-notifications ol li:last-child button').dataset.id");
browser('click',`[data-notice-action="read"][data-id="${older}"]`);browser('wait','--fn',`document.querySelector('[data-notice-action="read"][data-id="${older}"]').textContent==='Marcar não lida'`);
browser('click',`[data-notice-action="read"][data-id="${older}"]`);browser('wait','--fn',`document.querySelector('[data-notice-action="read"][data-id="${older}"]').textContent==='Marcar lida'`);
// A >30 burst must discard stale pagination and let the user recover the gap.
for(let i=0;i<35;i++)await command(2,'offer',{proposal_id:proposal.proposal_id,base:'2'});
evaluate("window.dispatchEvent(new Event('online'));true");browser('wait','--fn',"document.querySelectorAll('#apostuca-notifications ol li').length===30&&!document.querySelector('[data-notices-more]').hidden");
browser('click','[data-notices-more]');browser('wait','--fn',"document.querySelectorAll('#apostuca-notifications ol li').length===60");browser('click','[data-notices-more]');browser('wait','--fn',"document.querySelectorAll('#apostuca-notifications ol li').length>=70");
const report={environment:'loopback only + ephemeral PostgreSQL + synthetic identities',withoutReload:true,persistentReadState:true,oldItemReadUnread:true,burstPagination:true,deepLink:true,widths:[]};
mkdirSync('docs/apostuca/notification-screenshots',{recursive:true});
for(const [width,height] of [[1280,1000],[768,1024],[390,844],[320,800]]){
 browser('set','viewport',String(width),String(height));evaluate('scrollTo(0,0);true');
 const measure=evaluate(`(()=>{const shell=document.getElementById('apostuca-main').getBoundingClientRect();return{width:innerWidth,scrollWidth:document.documentElement.scrollWidth,left:shell.left,right:innerWidth-shell.right,smallTargets:[...document.querySelectorAll('#apostuca-notifications button,#apostuca-notifications a')].filter(n=>n.getBoundingClientRect().height>0&&n.getBoundingClientRect().height<44).length}})()`);
 assert.equal(measure.scrollWidth,width);assert.ok(measure.left>=12&&measure.right>=12);assert.equal(measure.smallTargets,0);
 browser('screenshot',`docs/apostuca/notification-screenshots/${width}.png`);const audit=browser('a11y','--selector','#apostuca-notifications');assert.equal(audit.counts.violations,0);report.widths.push({...measure,a11y:audit.counts});
}
browser('focus','[data-notices-toggle]');browser('press','Enter');assert.equal(evaluate("document.querySelector('[data-notices-toggle]').getAttribute('aria-expanded')"),'false');browser('press','Enter');assert.equal(evaluate("document.querySelector('[data-notices-toggle]').getAttribute('aria-expanded')"),'true');report.keyboardToggle=true;
login(3);browser('wait','--fn',"document.querySelector('#apostuca-notifications ol').textContent.includes('Nenhuma notificação')");assert.equal(evaluate("document.querySelector('#apostuca-notifications ol a')===null"),true);report.accountIsolation=true;
evaluate("localStorage.removeItem('cj7_supabase_auth_session');window.dispatchEvent(new Event('cj7:account-updated'));true");assert.equal(evaluate("document.getElementById('apostuca-notifications').hidden"),true);report.logoutClearsImmediately=true;
writeFileSync('docs/apostuca/notification-browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
