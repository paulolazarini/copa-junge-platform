// Read-only UI regression with synthetic loopback RPC responses.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
const origin='http://127.0.0.1:4327',rpc='http://127.0.0.1:4327/rest/v1/rpc/apostuca_state',session='apostuca-maintenance-qa';
function browser(...args){const r=spawnSync('agent-browser',['--session',session,'--json',...args],{encoding:'utf8',maxBuffer:2*1024*1024});if(r.status!==0)throw Error(r.stderr||r.stdout);const out=JSON.parse(r.stdout);if(!out.success)throw Error(JSON.stringify(out.error));return out.data;}
const evaluate=code=>browser('eval',code).result;
writeFileSync('apostuca/config.local.json',JSON.stringify({url:'http://127.0.0.1:4327',publishableKey:'synthetic-local'}));
mkdirSync('docs/apostuca/maintenance-screenshots',{recursive:true});
const report={environment:'Isolated browser, synthetic loopback RPC only',checks:[]};
try{
browser('network','route','https://**','--abort');
for(const mode of ['maintenance','failed','empty']){
 browser('network','unroute',rpc);
 browser('network','route',rpc,...(mode==='failed'?['--abort']:['--body',JSON.stringify({enabled:mode==='empty',server_now:new Date().toISOString(),matches:[],proposals:[]})]));
 browser('open',origin+'/apostuca?area=open');
 browser('wait','--fn',mode==='maintenance'?"document.querySelector('#apostuca-list-title').textContent==='Apostuca em manutenção'":mode==='failed'?"document.querySelector('#apostuca-list-title').textContent==='Listagem indisponível'":"document.querySelector('#apostuca-list').textContent.includes('Nenhuma proposta')");
 assert.equal(evaluate("document.querySelector('#apostuca-create').disabled"),mode!=='empty');
 assert.equal(evaluate("document.querySelector('#apostuca-list').textContent.includes('Nenhuma proposta')"),mode==='empty');
 for(const width of [320,390,768,1280]){browser('set','viewport',String(width),'900');browser('wait','--fn','document.documentElement.scrollWidth<=innerWidth');if(mode==='maintenance')browser('screenshot',`docs/apostuca/maintenance-screenshots/maintenance-${width}.png`);}
 report.checks.push({mode,create_disabled:mode!=='empty',false_empty_state:false,horizontal_overflow:false});
}
console.log('PASS maintenance, failed fetch and genuine empty state at 320/390/768/1280');
writeFileSync('docs/apostuca/maintenance-browser-evidence.json',JSON.stringify(report,null,2)+'\n');
}finally{browser('close');}
