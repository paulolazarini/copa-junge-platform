// Visibility and privacy regression: synthetic loopback data only. No hosted calls or real emails.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const origin='http://127.0.0.1:4327',api='http://127.0.0.1:4328',session='apostuca-visibility-qa';
const reason='JUSTIFICATIVA_PUBLICA_TESTE <img src=x onerror=alert(1)>';
const report={environment:'Disposable local PostgreSQL + synthetic API + isolated browser',roles:[]};
async function rpc(actor,action,payload){const r=await fetch(api+'/rest/v1/rpc/apostuca_command',{method:'POST',headers:{'Content-Type':'application/json',apikey:'synthetic-public-local',Authorization:`Bearer synthetic-${actor}`},body:JSON.stringify({p_action:action,p_payload:payload,p_request_key:crypto.randomUUID()})});assert.equal(r.status,200);return r.json();}
function browser(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:3*1024*1024});if(r.status!==0)throw new Error(r.stderr||r.stdout);const result=JSON.parse(r.stdout);if(!result.success)throw new Error(JSON.stringify(result.error));return result.data;}
const evaluate=code=>browser('eval',code).result;
const deadline=new Date(Date.now()+3600000).toISOString();
const free={kind:'free',statement:'Alfa terá maior rating na rodada',criterion:'Conferir resumo oficial; sem confirmação não há vencedor.',closes_at:deadline,odds:'3'};
const legacy=await rpc(1,'create',{...free,base:'10'});await rpc(2,'accept',{proposal_id:legacy.proposal_id,term_id:legacy.term_id});await rpc(2,'cancel',{proposal_id:legacy.proposal_id,reason});
const proposal=await rpc(1,'create',{...free,contract_version:'pastries-open-odds-v4',multiplier_side:'taker'}),offer=await rpc(2,'offer',{proposal_id:proposal.proposal_id,base:'10'});await rpc(1,'accept',{proposal_id:proposal.proposal_id,term_id:offer.term_id});await rpc(1,'cancel',{proposal_id:proposal.proposal_id,reason});
mkdirSync('docs/apostuca/cancellation-visibility-screenshots',{recursive:true});browser('network','route','https://**','--abort');browser('open',origin+'/apostuca?area=cancelled');assert.equal(evaluate('location.origin'),origin);
for(const actor of [0,3,1,2]){
 evaluate(actor?`localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-${actor}',refresh_token:'synthetic-refresh',expires_at:Date.now()+3600000,user:{id:'10000000-0000-4000-8000-00000000000${actor}',user_metadata:{username:'teste_${['','alfa','beta','gama'][actor]}'}}}))`:"localStorage.removeItem('cj7_supabase_auth_session')");
 browser('open',origin+'/apostuca?area=cancelled');browser('wait','--fn',"document.querySelectorAll('.apostuca-card').length===2");
 const before=evaluate("document.querySelector('#apostuca-main').textContent");assert.equal(before.includes('JUSTIFICATIVA_PUBLICA_TESTE'),true);
 evaluate("document.querySelectorAll('#apostuca-list details').forEach(d=>d.open=true)");
 const after=evaluate("document.querySelector('#apostuca-main').textContent");assert.equal(after.includes('JUSTIFICATIVA_PUBLICA_TESTE'),true);assert.equal(evaluate("document.querySelectorAll('.apostuca-card img[onerror]').length"),0);
 const response=await fetch(api+'/rest/v1/rpc/apostuca_state',{method:'POST',headers:{'Content-Type':'application/json',Authorization:actor?`Bearer synthetic-${actor}`:'Bearer synthetic-public-local'},body:'{}'});const data=await response.json();for(const row of data.proposals)assert.equal(row.cancelled_reason,reason);
 browser('set','viewport',actor===0?'1280':'390',actor===0?'1000':'844');browser('wait','--fn','document.documentElement.scrollWidth===innerWidth');
 if(actor===0||actor===2){evaluate("document.querySelector('.apostuca-card').scrollIntoView({block:'start'})");browser('screenshot',`docs/apostuca/cancellation-visibility-screenshots/${actor===0?'public-1280':'participant-390'}.png`);}
 report.roles.push({actor:actor===0?'anonymous':actor===3?'nonparticipant':actor===1?'creator':'acceptor',list_correct:true,expanded_details_correct:true,api_correct:true,xss_executable_nodes:0});console.log('PASS:',report.roles.at(-1).actor,'public reason in list + details + API; XSS escaped');
}
// Verify the cancellation confirmation discloses the public audience warning.
evaluate("localStorage.setItem('cj7_supabase_auth_session',JSON.stringify({access_token:'synthetic-1',expires_at:Date.now()+3600000,user:{id:'10000000-0000-4000-8000-000000000001',user_metadata:{username:'teste_alfa'}}}))");
const open=await rpc(1,'create',{...free,contract_version:'pastries-open-odds-v4',multiplier_side:'creator'});browser('open',origin+'/apostuca?area=open');browser('wait','--fn',`!!document.querySelector('[data-proposal="${open.proposal_id}"][data-action=cancel]')`);browser('click',`[data-proposal="${open.proposal_id}"][data-action=cancel]`);assert.ok(evaluate("document.querySelector('#apostuca-fields').textContent").includes('O motivo será público na aba Canceladas, inclusive para visitantes. Não inclua dados pessoais ou sensíveis.'));report.modal_audience_explained=true;assert.equal(evaluate("document.querySelector('[data-area=cancelled]').textContent"),'Canceladas');report.tab_label='Canceladas';
browser('close');writeFileSync('docs/apostuca/cancellation-visibility-browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log('Visibility browser QA complete');
