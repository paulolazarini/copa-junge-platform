// Browser DOM regressions with a controlled synthetic inbox. Never calls any API.
import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';import {writeFileSync} from 'node:fs';
const code=`(async()=>{
 if(location.origin!=='http://127.0.0.1:4517')throw Error('Local fixture only');
 const {mountNotifications}=await import('/modules/apostuca-notifications.mjs');
 const root=document.createElement('section');root.id='synthetic-ui-regression';root.innerHTML='<button data-notices-toggle>Notificações</button><div data-notices-panel hidden><h2>Avisos sintéticos</h2><p role="status"></p><ol></ol><button data-notices-more>Mais</button></div>';document.body.append(root);
 const record=i=>({id:'90000000-0000-4000-8000-'+String(i).padStart(12,'0'),proposal_id:'80000000-0000-4000-8000-000000000001',kind:'offer',created_at:new Date(1800000000000+i*1000).toISOString(),read_at:null});
 const range=(from,count)=>Array.from({length:count},(_,i)=>record(from-i));
 let head=range(35,30),resolvePage,pageCursor=null,pageCalls=0,failRead=false,holdRead=false,resolveRead,navigated=0;
 const client={notifications:async before=>{
  if(!before)return{unread_count:100,items:head};
  pageCursor=before;pageCalls++;if(pageCalls===1)return new Promise(resolve=>resolvePage=resolve);
  return{unread_count:100,items:range(70,30)};
 },notificationRead:async()=>{if(holdRead)return new Promise(resolve=>resolveRead=resolve);if(failRead)throw Error('synthetic');return true;}};
 const poller=mountNotifications({root,getClient:async()=>client,identity:()=> 'synthetic',onOpen:async()=>navigated++});
 const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};await flush();
 if(root.querySelectorAll('li').length!==30)throw Error('Initial page');
 root.querySelector('[data-notices-toggle]').click();await flush();
 root.querySelector('[data-notices-more]').click();await flush();
 head=range(100,30);await poller.refresh();resolvePage({unread_count:100,items:range(5,5)});await flush();
 if(root.querySelectorAll('li').length!==30)throw Error('Late page restored stale tail');
 if(root.querySelector('[data-notices-more]').hidden)throw Error('Lost older page access');
 root.querySelector('[data-notices-more]').click();await flush();
 if(pageCursor!==record(71).created_at||root.querySelectorAll('li').length!==60)throw Error('Incorrect cursor after burst');
 const button=()=>root.querySelector('li:last-child button');button().click();await flush();
 if(button().textContent!=='Marcar não lida')throw Error('Older read stuck');button().click();await flush();
 if(button().textContent!=='Marcar lida')throw Error('Older unread stuck');failRead=true;button().click();await flush();
 if(button().textContent!=='Marcar lida'||!root.querySelector('[role=status]').textContent.includes('Não foi possível confirmar'))throw Error('Unconfirmed read mutated UX');
 failRead=false;holdRead=true;root.querySelector('li a').click();await flush();poller.destroy();resolveRead(true);await flush();if(navigated!==0)throw Error('Destroyed controller navigated from stale read');root.remove();
 const other=document.createElement('section');other.innerHTML='<button data-notices-toggle>Avisos</button><div data-notices-panel hidden><p role="status"></p><ol></ol><button data-notices-more>Mais</button></div>';document.body.append(other);
 let owner='a',deferClient=false,resolveClient,writes=0;const client2={notifications:async()=>({unread_count:1,items:[record(500)]}),notificationRead:async()=>{writes++;return true;}};
 const c=mountNotifications({root:other,identity:()=>owner,getClient:async()=>{if(deferClient)return new Promise(resolve=>resolveClient=resolve);return client2;},onOpen:async()=>{}});await flush();deferClient=true;other.querySelector('li button').click();await flush();owner='b';resolveClient(client2);await flush();if(writes!==0)throw Error('Account switch before client resolution wrote new account read state');c.destroy();other.remove();return{accountSwitchBeforeClientDoesNotWrite:true,destroyDiscardsPendingNavigation:true,synthetic:true,oldReadUnread:true,failedReadNotOptimistic:true,burstDuringPagination:true,stalePageDiscarded:true,cursorRecovered:true};
})()`;
const r=spawnSync('agent-browser',['--session',process.env.NOTIFICATIONS_BROWSER_SESSION||'apostuca-notifications-20261019','--json','eval',code],{encoding:'utf8',maxBuffer:3*1024*1024});assert.equal(r.status,0,r.stderr||r.stdout);const data=JSON.parse(r.stdout);assert.equal(data.success,true,JSON.stringify(data.error));writeFileSync('docs/apostuca/notification-ui-regressions.json',JSON.stringify(data.data.result,null,2)+'\n');console.log(data.data.result);
