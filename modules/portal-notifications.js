import {readSession} from '../services/auth-session.js';
import {createPortalNotificationsClient} from '../services/portal-notifications.js';
import {mountNotifications} from './apostuca-notifications.mjs';
import {notificationPresentation} from './portal-notification-model.mjs';
import {renderIconHTML} from './icons.js';
const mounted=new WeakMap();
// Header owns the slot beside its avatar and its own account dropdown. No header DOM is replaced.
export function initPortalNotifications({slot=document.querySelector('#portal-notifications-slot,[data-portal-notifications-slot]'),closeAccountMenu=()=>{},getClient=()=>createPortalNotificationsClient(),identity=()=>{const session=readSession(globalThis.localStorage,{refresh:false});return session?.access_token?session.user?.id||null:null;},navigate=href=>{location.href=href;}}={}) {
 if(!slot)return null;if(mounted.has(slot))return mounted.get(slot);
 if(!document.querySelector('link[data-portal-notifications-css]')){const css=document.createElement('link');css.rel='stylesheet';css.href='/styles/portal-notifications.css';css.dataset.portalNotificationsCss='';document.head.append(css);}
 slot.classList.add('portal-notifications-slot');
 const root=document.createElement('div');root.className='portal-notifications';root.hidden=true;
 root.innerHTML=`<button type="button" class="portal-notifications-toggle" data-notices-toggle aria-label="Notificações" aria-expanded="false" aria-controls="portal-notifications-panel">${renderIconHTML('bell', {className: 'portal-notifications-icon'})}<span data-notices-count class="portal-notifications-count" hidden></span></button><section id="portal-notifications-panel" class="portal-notification-panel" data-notices-panel aria-labelledby="portal-notifications-title" hidden><div class="portal-notification-heading"><h2 id="portal-notifications-title">Notificações</h2><span data-notices-summary aria-live="polite" aria-atomic="true" class="portal-notification-summary"></span></div><p role="status" aria-live="polite" aria-atomic="true"></p><ol aria-label="Seus avisos"></ol><button type="button" class="btn btn-secondary" data-notices-more hidden>Carregar anteriores</button><p class="portal-notification-footer">Atualização automática enquanto esta página estiver aberta.</p></section>`;
 slot.append(root);
 const toggle=root.querySelector('[data-notices-toggle]'),panel=root.querySelector('[data-notices-panel]'),count=root.querySelector('[data-notices-count]');
 function position(){if(panel.hidden)return;const rect=toggle.getBoundingClientRect(),width=Math.min(400,innerWidth-24),left=Math.min(Math.max(12,rect.right-width),innerWidth-width-12),top=Math.max(12,Math.min(rect.bottom+8,innerHeight-160));panel.style.setProperty('--notice-left',`${left}px`);panel.style.setProperty('--notice-top',`${top}px`);panel.style.setProperty('--notice-width',`${width}px`);}
 function close({restoreFocus=false}={}){const wasOpen=!panel.hidden;panel.hidden=true;toggle.setAttribute('aria-expanded','false');if(wasOpen&&restoreFocus&&!root.hidden)toggle.focus();}
 const inbox=mountNotifications({root,getClient,identity,renderToggle:(_,unread)=>{slot.hidden=!identity();toggle.setAttribute('aria-label',`Notificações: ${unread} não lidas`);count.textContent=unread>99?'99+':String(unread);count.hidden=unread===0;},onBeforeOpen:()=>{closeAccountMenu();window.dispatchEvent(new CustomEvent('cj7:portal-panel-open',{detail:{id:panel.id}}));},onChange:()=>window.dispatchEvent(new Event('cj7:notifications-updated')),onOpen:async(_,item)=>{const p=notificationPresentation(item);if(p){close();navigate(p.href);}}});
 const open=()=>{if(!panel.hidden)position();};
 toggle.addEventListener('click',open);
 const outside=event=>{if(!root.contains(event.target))close();};
 const key=event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();close({restoreFocus:root.contains(document.activeElement)});}};
 const other=event=>{if(event.detail?.id!==panel.id)close();};
 const focus=event=>{if(!root.contains(event.target))close();};
 document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);document.addEventListener('focusin',focus);window.addEventListener('cj7:portal-panel-open',other);window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
 const controller={refresh:inbox.refresh,close,destroy(){inbox.destroy();document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true);document.removeEventListener('focusin',focus);window.removeEventListener('cj7:portal-panel-open',other);window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);root.remove();mounted.delete(slot);}};
 mounted.set(slot,controller);window.dispatchEvent(new Event('cj7:portal-notifications-ready'));return controller;
}
