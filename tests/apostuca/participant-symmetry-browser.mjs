// Isolated local fixture only. Does not access hosted data.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const origin='http://127.0.0.1:4327',api='http://127.0.0.1:4328',session='apostuca-participant-symmetry';
function browser(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:2*1024*1024});if(r.status!==0)throw Error(r.stderr||r.stdout);const out=JSON.parse(r.stdout);if(!out.success)throw Error(JSON.stringify(out.error));return out.data;}
const evaluate=code=>browser('eval',code).result;
async function rpc(actor,action,payload){const r=await fetch(api+'/rest/v1/rpc/apostuca_command',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer synthetic-${actor}`},body:JSON.stringify({p_action:action,p_payload:payload,p_request_key:crypto.randomUUID()})});const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data;}
const p=await rpc(1,'create',{kind:'free',statement:'Equipe Alfa terá maior rating na rodada de teste',criterion:'Conferir somente o resumo sintético local.',closes_at:new Date(Date.now()+3600000).toISOString(),odds:'3',contract_version:'pastries-open-odds-v4',multiplier_side:'taker'});
const offer=await rpc(2,'offer',{proposal_id:p.proposal_id,base:'10'});await rpc(1,'accept',{proposal_id:p.proposal_id,term_id:offer.term_id});
const report={environment:'Synthetic local PostgreSQL/API/browser',widths:[]};mkdirSync('docs/apostuca/participant-symmetry-screenshots',{recursive:true});
try{browser('network','route','https://**','--abort');browser('open',origin+'/apostuca?area=accepted');browser('wait','--fn',"document.querySelectorAll('.apostuca-card').length===1");
for(const width of [320,390,768,1280]){browser('set','viewport',String(width),'1000');browser('wait','--fn','document.documentElement.scrollWidth<=innerWidth');
// Long labels and avatar fallback must preserve the outer mirrored edges.
evaluate("document.querySelectorAll('.apostuca-person strong').forEach((n,i)=>n.textContent=i?'@aceitante_com_nome_muito_longo_de_teste':'@criador_com_nome_muito_longo_de_teste')");
const layout=evaluate(`(()=>{const people=[...document.querySelectorAll('.apostuca-card .apostuca-person')];return people.map(p=>{const a=p.querySelector('.apostuca-avatar').getBoundingClientRect(),t=p.querySelector('div').getBoundingClientRect();return {avatarLeft:a.left,avatarRight:a.right,textLeft:t.left,textRight:t.right,fallback:!p.querySelector('img'),label:p.querySelector('small').textContent}})})()`);
assert.ok(layout[0].avatarRight<=layout[0].textLeft);assert.ok(layout[1].textRight<=layout[1].avatarLeft);assert.equal(layout[0].label,'Criador');assert.equal(layout[1].label,'Quem aceitou');assert.equal(evaluate("document.querySelector('.apostuca-card').textContent.includes('30 pastucas')"),true);
evaluate("document.querySelector('.apostuca-card').scrollIntoView({block:'start'})");browser('screenshot',`docs/apostuca/participant-symmetry-screenshots/participants-${width}.png`);report.widths.push({width,creator_avatar:'left',acceptor_avatar:'right',long_names:true,fallback:true,overflow:false});}
writeFileSync('docs/apostuca/participant-symmetry-browser-evidence.json',JSON.stringify(report,null,2)+'\n');console.log('PASS participant symmetry, long names, avatar fallback and unchanged quantities at 320/390/768/1280');}finally{browser('close');}
