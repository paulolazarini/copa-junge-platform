import {createNotificationPoller} from './apostuca-notification-poller.mjs';
import {notificationPresentation} from './portal-notification-model.mjs';
import {createIconElement} from './icons.js';
const itemKey=n=>n.key||n.id;
// Presentation only: accepted kinds and destinations remain in notificationPresentation.
function visualContext(n){
 if(n.kind==='fantasy_market_open')return {context:'Pastola',icon:'clipboard-list'};
 if(n.kind==='pickem_playoffs_open')return {context:'Pick’ems',icon:'target'};
 const icons={invite:'users-round',invite_declined:'users-round',offer:'messages-square',counter:'messages-square',accept:'list-checks',cancel:'rotate-ccw-clock',result_proposed:'trophy',result_disputed:'swords',result_confirmed:'trophy',result_adjudicated:'shield'};
 return {context:'Apostuca',icon:icons[n.kind]||'bell'};
}
function decorativeIcon(name){
 return createIconElement(name, {className: 'portal-notification-event-icon'});
}
export function mountNotifications({root,getClient,identity,onOpen,onChange,renderToggle,onBeforeOpen=()=>{}}) {
 const enhanced=root.classList.contains('portal-notifications');
 const summary=root.querySelector('[data-notices-summary]');
 let destroyed=false,items=[],unread=0,signature='',generation=0,pageEpoch=0,hasMore=false,loading=false;
 const panel=root.querySelector('[data-notices-panel]'),list=root.querySelector('ol'),toggle=root.querySelector('[data-notices-toggle]'),status=root.querySelector('[role=status]'),more=root.querySelector('[data-notices-more]');
 const date=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(value));
 function render(){
  root.hidden=!identity();
  if(summary){summary.textContent=unread===1?'1 não lida':`${unread} não lidas`;summary.hidden=panel.dataset.state==='loading';}
  if(renderToggle)renderToggle(toggle,unread);else toggle.textContent=`Notificações (${unread} não lidas)`;
  const focused=list.contains(document.activeElement)?{action:document.activeElement.dataset.noticeAction,id:document.activeElement.dataset.id}:null;
  list.replaceChildren();
  for(const n of items){
   const presentation=notificationPresentation(n);if(!presentation)continue;
   const li=document.createElement('li'),link=document.createElement('a'),button=document.createElement('button'),time=document.createElement('time');
   link.textContent=presentation.label;link.href=presentation.href;link.dataset.noticeAction='open';link.dataset.id=presentation.key;
   time.dateTime=n.created_at;time.textContent=`${n.read_at?'Lida':'Não lida'} · ${date(n.created_at)}`;
   button.type='button';button.className='btn btn-secondary';button.textContent=n.read_at?'Marcar não lida':'Marcar lida';button.dataset.noticeAction='read';button.dataset.id=presentation.key;
   if(enhanced){
    const {context,icon}=visualContext(n),body=document.createElement('div'),origin=document.createElement('span'),meta=document.createElement('div'),state=document.createElement('span');
    li.className='portal-notification-item';li.dataset.read=String(Boolean(n.read_at));body.className='portal-notification-body';origin.className='portal-notification-context';origin.textContent=context;
    link.className='portal-notification-message';meta.className='portal-notification-meta';state.className='portal-notification-state';state.textContent=n.read_at?'Lida':'Não lida';
    time.textContent=date(n.created_at);button.className='portal-notification-read';button.setAttribute('aria-label',`${button.textContent}: ${presentation.label}`);
    meta.append(state,time);body.append(origin,link,meta,button);li.append(decorativeIcon(icon),body);
   }else li.append(link,time,button);
   list.append(li);
  }
  if(!items.length&&(!enhanced||panel.dataset.state==='ready')){const li=document.createElement('li');li.textContent='Nenhuma notificação por aqui ainda.';list.append(li);}
  more.hidden=!hasMore;more.disabled=loading;
  if(focused){const {action,id}=focused;list.querySelector(`[data-notice-action="${action}"][data-id="${id}"]`)?.focus({preventScroll:true});}
 }
 const poller=createNotificationPoller({identity,visible:()=>document.visibilityState==='visible',fetchInbox:async()=> (await getClient()).notifications(),
  onReset(){generation++;pageEpoch++;items=[];unread=0;signature='';hasMore=false;loading=false;panel.dataset.state='loading';panel.setAttribute('aria-busy','true');panel.hidden=true;toggle.setAttribute('aria-expanded','false');status.textContent=enhanced&&identity()?'Carregando notificações…':'';render();},
  onError(){panel.dataset.state='error';panel.setAttribute('aria-busy','false');render();status.textContent='Não foi possível atualizar os avisos. Tentaremos novamente automaticamente.';},
  onData(data){
   if(!data||!Array.isArray(data.items))throw new Error('Invalid inbox');
   const previousState=panel.dataset.state;panel.dataset.state='ready';panel.setAttribute('aria-busy','false');
   const next=JSON.stringify(data);
   const message=enhanced?'':`${data.unread_count} notificações não lidas. Atualização automática enquanto esta página estiver aberta.`;
   if(status.textContent!==message)status.textContent=message;
   if(next===signature){if(enhanced&&previousState!=='ready')render();return;}
   const changed=signature!=='';signature=next;unread=data.unread_count;
   const fresh=new Set(data.items.map(itemKey)),overlap=items.some(n=>fresh.has(itemKey(n)));
   if(!overlap){pageEpoch++;loading=false;items=data.items;hasMore=data.items.length===30;}
   else{items=[...data.items,...items.filter(n=>!fresh.has(itemKey(n)))];if(items.length<=30)hasMore=data.items.length===30;}
   render();if(changed)onChange?.();
  }});
 toggle.addEventListener('click',()=>{if(destroyed)return;if(panel.hidden)onBeforeOpen();panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));void poller.refresh();});
 root.addEventListener('click',async event=>{
  if(destroyed)return;
  const button=event.target.closest('[data-notice-action]');if(!button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();const item=items.find(n=>itemKey(n)===button.dataset.id);if(!item)return;
  if(button.getAttribute('aria-disabled')==='true')return;
  const version=generation,owner=identity(),read=button.dataset.noticeAction==='open'||!item.read_at;button.setAttribute('aria-disabled','true');
  try{
   const client=await getClient();if(version!==generation||owner!==identity())return;
   const ok=await client.notificationRead(itemKey(item),read);
   if(version!==generation||owner!==identity())return;
   if(!ok)throw new Error('Unavailable');
   items=items.map(n=>itemKey(n)===itemKey(item)?{...n,read_at:read?(n.read_at||new Date().toISOString()):null}:n);render();
   if(button.dataset.noticeAction==='open')await onOpen(item.proposal_id,item);
   await poller.refresh();
  }catch{if(version===generation){panel.dataset.state='error';status.textContent='Não foi possível confirmar a leitura. Tente novamente.';}}
  finally{button.removeAttribute('aria-disabled');}
 });
 more.addEventListener('click',async()=>{
  if(destroyed||loading||!items.length)return;const version=generation,pageVersion=pageEpoch,owner=identity(),last=items.at(-1);loading=true;more.disabled=true;
  try{const data=await(await getClient()).notifications(last.created_at,itemKey(last));if(version!==generation||pageVersion!==pageEpoch||owner!==identity())return;
   items=[...items,...data.items.filter(n=>!items.some(old=>itemKey(old)===itemKey(n)))];hasMore=data.items.length===30;render();
  }catch{if(version===generation&&pageVersion===pageEpoch){panel.dataset.state='error';status.textContent='Não foi possível carregar avisos anteriores. Tente novamente.';}}
  finally{if(version===generation&&pageVersion===pageEpoch){loading=false;more.disabled=false;}}
 });
 const account=()=>void poller.accountChanged(),visibility=()=>void poller.visibilityChanged(),online=()=>void poller.refresh();
 window.addEventListener('cj7:account-updated',account);document.addEventListener('visibilitychange',visibility);window.addEventListener('online',online);
 void poller.accountChanged();
 return {...poller,destroy(){destroyed=true;generation++;pageEpoch++;poller.stop();window.removeEventListener('cj7:account-updated',account);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',online);}};
}
