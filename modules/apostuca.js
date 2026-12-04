import {areaFromURL,isFinal,winnerSide,inResultArea,finalLabel} from './apostuca-completed.mjs';
import {mountApostucaResults} from './apostuca-results.mjs';
import {mountProposalSharing} from './apostuca-share.mjs';
import {invitePickerHTML,mountInvitePicker} from './apostuca-invite-picker.mjs';
import './auth-modal.js';
import {mountNotifications} from './apostuca-notifications.mjs';
import {readSession as sharedReadSession} from '../services/auth-session.js';
import {loadApostucaClient} from '../services/apostuca.js';
import {renderIconHTML} from './icons.js';
import {APOSTUCA_OPEN_VERSION,APOSTUCA_FIXED_VERSION,fixedQuantityTerms,openOddsTerms,initialOfferTerms,pastryTerms,escapeHtml as esc,safeAvatar} from './apostuca-terms.mjs';
// Resolve the environment before the shared header starts session monitoring.
let bootstrapClient;
try{bootstrapClient=await loadApostucaClient();}catch{
 if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))globalThis.CJ7SupabaseConfig={url:location.origin,publishableKey:'unconfigured-apostuca-local'};
}
await import('./portal-header.js');
const readSession=()=>sharedReadSession(globalThis.localStorage,{refresh:false});
const $=id=>document.getElementById(id);
const labels={open:'Em aberto',accepted:'Em andamento',cancelled:'Cancelada',expired:'Prazo encerrado'};
let client=bootstrapClient,state,area=areaFromURL(location.href),busy=false,dialogAction=null,focusOrigin=null,serverAt=0,syncedAt=0,loadVersion=0;
let initialProposalPending=true,invitePicker,loading=true;
const resultUI=mountApostucaResults({getClient,identity:()=>readSession()?.user?.id,onChanged:async()=>{await load();await resultUI.refresh();}});
const sharing=mountProposalSharing();
const requestStorageKey='cj7_apostuca_pending_requests';
let requests;
try{requests=new Map(JSON.parse(sessionStorage.getItem(requestStorageKey)||'[]'));}catch{requests=new Map();}
function persistRequests(){try{sessionStorage.setItem(requestStorageKey,JSON.stringify([...requests]));}catch{}}

const now=()=>serverAt+performance.now()-syncedAt;
const when=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value))+' · Brasília';
const isGenericHandle=handle=>{if(!handle)return true;const clean=String(handle).replace(/^@/,'').trim().toLowerCase();return !clean||clean==='jogador cj'||clean==='jogadorcj'||clean==='jogador_cj'||clean.startsWith('jogador cj');};
const cleanHandle=(handle,email)=>{const clean=String(handle||'').replace(/^@/,'').trim();if(clean&&!isGenericHandle(clean))return clean;if(email&&email.includes('@')){const prefix=email.split('@')[0].trim();if(prefix&&!isGenericHandle(prefix))return prefix;}return '';};
const username=person=>{if(!person)return '@Aguardando desafiante';let name=cleanHandle(person.username,person.email);if(!name){const raw=String(person.username||'').replace(/^@/,'').trim();name=isGenericHandle(raw)?'desafiante':raw;}return name.startsWith('@')?name:`@${name}`;};
const creatorLabel=p=>p.is_creator?`Você (${username(p.creator)})`:username(p.creator);
const currentLabel=()=>{const u=readSession()?.user;const handle=cleanHandle(u?.user_metadata?.username,u?.email)||'desafiante';return `Você (${username({username:handle})})`;};
function feedback(message){$('apostuca-feedback').textContent=message;}
function authenticated(afterLogin){if(readSession()?.access_token)return true;window.CJ7RequireLogin(afterLogin);return false;}
async function getClient(){return client ||= await loadApostucaClient();}
window.CJ7AuthSubmit=async({mode,email,password,signupMetadata={}})=>{
 const auth=(await getClient()).auth;
 if(mode==='signup'){const result=await auth.signup(email,password,new URL('/apostuca',location.origin).href,signupMetadata);if(!result.access_token)return{message:'Confirme seu email para entrar.',tone:'success'};}
 else await auth.login(email,password);
 return{authenticated:true};
};
window.logoutSupabase=async()=>{await(await getClient()).auth.logout();window.dispatchEvent(new Event('cj7:account-updated'));};
function personHTML(person,role,winner=false){
  const avatar=safeAvatar(person?.avatar);
  const u=readSession()?.user;
  const isMe=person?.is_user||(u&&(person?.id===u.id||(role==='Quem aceitou'&&person?.is_taker)||(role==='Criador'&&person?.is_creator)));
  let name=cleanHandle(person?.username,person?.email);
  if(!name&&isMe&&u){name=cleanHandle(u?.user_metadata?.username,u?.email)||(u?.email?u.email.split('@')[0].trim():'');}
  if(!name&&person?.email&&person.email.includes('@')){name=person.email.split('@')[0].trim();}
  const isWaiting=!person||!name||isGenericHandle(name);
  const initial=(!isWaiting?name:'?').slice(0,1).toUpperCase();
  const displayName=!isWaiting?`@${name}`:(role==='Quem aceitou'?'Aguardando desafiante':'Aguardando desafiante');
  return `<div class="apostuca-person${winner?' apostuca-person-winner':''}"><span class="apostuca-avatar" aria-hidden="true" data-initial="${esc(initial)}">${avatar?`<img loading="lazy" width="36" height="36" src="${esc(avatar)}" alt="">`:esc(initial)}</span><div><small>${role}</small><strong class="${isWaiting?'apostuca-waiting-text':''}">${esc(displayName)}</strong>${winner?`<span class="apostuca-winner-badge">${renderIconHTML('trophy')}Vencedor</span>`:''}</div></div>`;
}
const isFixed=t=>t?.contract_version===APOSTUCA_FIXED_VERSION;
const originalTerm=p=>p?.terms.find(t=>t.id===p.original_term_id);
const isNew=p=>!p||[APOSTUCA_OPEN_VERSION,APOSTUCA_FIXED_VERSION].includes(originalTerm(p)?.contract_version);
const condition=(term,side)=>term.kind==='free'?(side==='creator'?'Se o palpite acontecer':'Se o palpite não acontecer'):`Se ${side==='creator'?term.creator_outcome:term.taker_outcome}`;
function negotiationTaker(p,t){
 if(p.taker)return p.is_taker?`Você (${username(p.taker)})`:username(p.taker);
 if(p.invitation&&(!t||t.id===p.original_term_id))return p.is_invitee?`Você (${username(p.invitation.invitee)})`:username(p.invitation.invitee);
 if(!t||(!t.base&&!isFixed(t)))return p.is_creator?'Quem enviar uma oferta':currentLabel();
 if(isFixed(t)&&t.id===p.original_term_id)return p.is_creator?'Quem aceitar':currentLabel();
 if(!isNew(p))return t.id===p.original_term_id?(p.is_creator?'Quem aceitar':currentLabel()):(p.is_creator?username(t.author):currentLabel());
 const person=t.creator_authored?t.recipient:t.author;
 return !p.is_creator&&(t.is_author||t.is_recipient)?`Você (${username(person)})`:username(person);
}
function duesHTML(term,creator,taker){
 const open=term.contract_version===APOSTUCA_OPEN_VERSION&&term.base===null;
 const receives=open?`Quantidade ofertada${term.multiplier_side==='creator'?` × ${esc(term.odds)}`:''}`:esc(term.taker_due??term.base);
 const delivers=open?`Quantidade ofertada${term.multiplier_side==='taker'?` × ${esc(term.odds)}`:''}`:esc(term.creator_due);
 return `${term.kind==='free'?`<p><strong>Como conferir o resultado:</strong> ${esc(term.criterion)}</p>${term.context_note?`<p>Contexto: ${esc(term.context_note)}</p>`:''}<p>Prazo destes termos: ${when(term.closes_at)}</p>`:''}${term.multiplier_side?`<p>Odd ${esc(term.odds)} · Multiplicador para ${esc(term.multiplier_side==='creator'?creator:taker)}.</p>`:''}${open?'<p>Quantidade em aberto. Uma oferta com quantidade precisa ser revisada e aceita para virar acordo.</p>':''}<dl class="apostuca-dues"><div><dt>${esc(condition(term,'creator'))}</dt><dd><img src="/assets/pastuca.png" alt=""> ${receives}${open?'':' pastucas'}<small>${esc(creator)}</small></dd></div><div><dt>${esc(condition(term,'taker'))}</dt><dd><img src="/assets/pastuca.png" alt=""> ${delivers}${open?'':' pastucas'}<small>${esc(taker)}</small></dd></div></dl>`;
}
function actionButton(action,p,term,label,primary=false,offerMode){return `<button type="button" class="btn ${primary?'btn-primary':'btn-secondary'}" data-action="${action}" ${offerMode?`data-offer-mode="${offerMode}"`: ''} data-proposal="${p.id}" ${term?`data-term="${term.id}"`:''} ${busy?'disabled':''}>${label}</button>`;}
function isOpen(p){return p.state==='open'&&now()<Date.parse(p.match.closes_at)&&(!p.match.starts_at||now()<Date.parse(p.match.starts_at));}
function card(p){const term=p.terms.find(t=>t.id===(p.agreed_term_id||p.original_term_id));if(!term)return '';const result=resultUI.resultFor(p),winner=winnerSide(p,result);const open=isOpen(p);const status=p.state==='open'&&!open?'expired':p.state;
 let actions='';
 if(p.state==='open'&&p.is_creator)actions=actionButton('cancel',p,null,'Cancelar proposta');
 else if(open&&(!p.invitation||(p.is_invitee&&!p.invitation.declined_at)))actions=isNew(p)&&!isFixed(originalTerm(p))?actionButton('offer',p,term,'Fazer proposta',true,'proposal')+actionButton('offer',p,term,'Fazer contraproposta',false,'counter'):actionButton('accept',p,term,'Revisar e aceitar',true)+actionButton('counter',p,term,'Enviar contraproposta');
 if(open&&p.is_invitee&&p.invitation&&!p.invitation.declined_at)actions+=actionButton('decline_invite',p,null,'Recusar convite');
 if(p.state==='accepted'&&!result&&(p.is_creator||p.is_taker))actions=actionButton('cancel',p,null,'Cancelar acordo');
 const counters=p.terms.filter(t=>t.id!==p.original_term_id).map(t=>{
  const available=open&&!p.invitation?.declined_at&&!t.decision&&now()<Date.parse(t.closes_at);
  const recipient=isNew(p)?t.is_recipient:p.is_creator;
  const status=t.decision==='rejected'?'Recusada':t.decision==='withdrawn'?'Retirada':t.decision==='superseded'?'Substituída por nova versão':p.agreed_term_id===t.id?'Acordada':!open?'Encerrada para aceite':'Aguardando destinatário';
  return `<div class="apostuca-counter"><strong>${!isFixed(t)&&isNew(p)&&t.parent_term_id===p.original_term_id?'Oferta':'Contraproposta'} de ${esc(username(t.author))}${t.recipient?` para ${esc(username(t.recipient))}`:''}</strong>${p.kind==='free'?`<h4>${esc(t.statement)}</h4>`:''}${duesHTML(t,creatorLabel(p),isNew(p)?negotiationTaker(p,t):(t.is_author?currentLabel():username(t.author)))}<p>${isFixed(t)?'Valores fixos':`Odd ${esc(t.odds)}`} · ${status}</p>${available?`<div class="apostuca-actions">${recipient?actionButton('accept',p,t,'Revisar e aceitar',true)+(isNew(p)?actionButton('counter',p,t,'Enviar contraproposta'):'')+actionButton('reject',p,t,'Recusar'):t.is_author?actionButton('withdraw',p,t,'Retirar oferta'):''}</div>`:''}</div>`;
 }).join('');
 return `<article class="apostuca-card" id="apostuca-proposal-${p.id}" tabindex="-1"><div class="apostuca-people">${personHTML(p.creator,'Criador',winner==='creator')}<span class="apostuca-vs" aria-hidden="true">VS</span>${personHTML(p.taker||p.invitation?.invitee,p.taker?'Quem aceitou':p.invitation?'Convidado':'Quem aceitou',winner==='taker')}</div><h3>${esc(p.kind==='free'?term.statement:p.match.title)}</h3><span class="apostuca-status">${p.invitation?.declined_at&&status==='open'?'Convite recusado':isFinal(p,result)?finalLabel(result):labels[status]}</span>${p.invitation&&status==='open'?`<p class="apostuca-invite-state">${p.invitation.declined_at?'Convite recusado':'Aguardando convidado aceitar aposta'} · ${esc(username(p.invitation.invitee))}</p>`:''}${p.state==='cancelled'?`<p><strong>Motivo do cancelamento:</strong> ${esc(p.cancelled_reason||'Justificativa não registrada na versão anterior.')}</p><p>${p.cancelled_by?`Cancelado por ${esc(username(p.cancelled_by))}`:'Cancelamento registrado'}${p.cancelled_at?` · ${when(p.cancelled_at)}`:''}.</p>`:''}<p>${p.kind==='free'?'Se o palpite acontecer, vale o resultado do criador.':`Previsão do criador: <strong>${esc(term.creator_outcome)}</strong>`} · ${isFixed(term)?'Valores fixos':`Odd ${esc(term.odds)}`}</p>${duesHTML(term,creatorLabel(p),p.taker?(p.is_taker?`Você (${username(p.taker)})`:username(p.taker)):p.invitation?username(p.invitation.invitee):'Quem aceitar')}<p><time datetime="${esc(p.match.closes_at)}">Aceites até ${when(p.match.closes_at)}</time></p><div class="apostuca-actions">${actions}<button type="button" class="btn btn-secondary" data-action="share" data-proposal="${p.id}">Compartilhar</button></div>${counters?`<details><summary>Ofertas e contrapropostas (${p.terms.length-1})</summary>${counters}</details>`:''}${p.mine?`<details><summary>Histórico do acordo</summary><p>Criada em ${when(p.created_at)}${p.accepted_at?` · Aceita em ${when(p.accepted_at)}`:''}.</p>${p.agreed_term_id&&p.agreed_term_id!==p.original_term_id?`<h4>Termos originais preservados</h4>${p.kind==='free'?`<h4>${esc(p.terms.find(t=>t.id===p.original_term_id).statement)}</h4>`:''}${duesHTML(p.terms.find(t=>t.id===p.original_term_id),creatorLabel(p),p.invitation?username(p.invitation.invitee):'Quem aceitar')}`:''}${p.events.map(e=>`<p>${esc(({create:'Proposta criada',offer:'Oferta enviada',counter:'Contraproposta enviada',accept:'Termos aceitos',cancel:'Proposta cancelada',reject:'Contraproposta recusada',withdraw:'Contraproposta retirada',invite:'Convite exclusivo enviado',invite_declined:'Convite recusado',result_proposed:'Resultado informado',result_disputed:'Resultado contestado',result_confirmed:'Resultado confirmado',result_adjudicated:'Resultado decidido pelo Admin'})[e.kind]||e.kind)} · ${when(e.created_at)}</p>`).join('')}</details>`:''}</article>`;
}
function render(){document.querySelectorAll('[data-area]').forEach(b=>{if(b.dataset.area===area)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 $('apostuca-create').disabled=busy||!state||!state.enabled;
 const season=new URLSearchParams(location.search).get('season');
 if(season&&season!=='COPA_JUNGE_7'){
  resultUI.showArea('open');$('apostuca-create').disabled=true;
  $('apostuca-list-title').textContent='Edição indisponível';
  $('apostuca-list').innerHTML='<div class="apostuca-empty" role="status"><h3>Apostuca disponível na edição CJ7</h3><p>Não há listagem de Apostucas para esta temporada.</p><a href="/apostuca?season=COPA_JUNGE_7&area=completed">Ver concluídas da CJ7</a></div>';
  return;
 }
 if(resultUI.showArea(area))return;
 if(loading&&!state){
  $('apostuca-list').innerHTML='<div class="apostuca-empty" role="status">Consultando Apostucas…</div>';
  return;
 }
 if(!state||!state.enabled){
  $('apostuca-list-title').textContent=state?'Apostuca em manutenção':'Listagem indisponível';
  $('apostuca-list').innerHTML=`<div class="apostuca-empty" role="status"><h3>${state?'Apostuca em manutenção':'Não foi possível consultar a listagem'}</h3><p>A listagem está temporariamente indisponível. Isso não significa que seus registros foram apagados. Tente atualizar em instantes.</p></div>`;
  return;
 }
 $('apostuca-list-title').textContent=area==='proposal'?'Proposta compartilhada':area==='open'?'À espera de um desafiante':area==='accepted'?'Termos acordados':area==='completed'?'Apostucas concluídas':area==='cancelled'?'Propostas e acordos cancelados':'Propostas e acordos da minha conta';
 // Missing projection is unavailable, never evidence that no final results exist.
 if(['accepted','completed','cancelled'].includes(area)&&(state.proposals||[]).some(p=>p.state==='accepted'&&!resultUI.hasResultFor(p))){
  $('apostuca-list').innerHTML='<div class="apostuca-empty" role="status"><h3>Classificação de resultados indisponível</h3><p>Não foi possível separar os acordos em andamento, concluídos e anulados. Tente atualizar em instantes.</p></div>';
  return;
 }
 const proposals=(state?.proposals||[]).filter(p=>area==='proposal'?p.id===new URLSearchParams(location.search).get('proposal')?.toLowerCase():area==='open'?isOpen(p):['accepted','completed','cancelled'].includes(area)?inResultArea(p,resultUI.resultFor(p),area):p.mine);
 if(area==='proposal'&&!proposals.length){$('apostuca-list').innerHTML='<div class="apostuca-empty" role="status"><h3>Link não disponível publicamente</h3><p>Confira o endereço ou consulte o histórico da sua conta.</p></div>';return;}
 $('apostuca-list').innerHTML=proposals.map(card).join('')||`<div class="apostuca-empty" role="status"><h3>${area==='mine'&&!readSession()?.access_token?'Entre para consultar seu histórico':area==='completed'?'Nenhuma Apostuca concluída ainda':'Nenhuma proposta por aqui ainda'}</h3><p>${area==='open'?'Quando a comunidade criar propostas, elas aparecem aqui.':area==='completed'?'Aparecem aqui os resultados confirmados pelo outro participante ou decididos pelo Admin. Empates e inconclusivas não têm vencedor.':'Os registros disponíveis ficam nesta área.'}</p></div>`;
 resultUI.decorate(proposals);
}
async function load(){
 const version=++loadVersion;loading=true;render();
 try{
  const service=await getClient(),next=await service.state();
  if(version!==loadVersion)return;
  const target=new URLSearchParams(location.search).get('proposal')?.toLowerCase();
  if(target&&next.enabled&&!next.proposals?.some(p=>p.id===target)){
   const detail=await service.publicProposal(target);
   if(version!==loadVersion)return;
   if(target!==new URLSearchParams(location.search).get('proposal')?.toLowerCase()){void load();return;}
   if(detail.enabled===false){next.enabled=false;next.proposals=[];next.server_now=detail.server_now;}
   else if(detail.proposal?.id===target){next.proposals=[...(next.proposals||[]),detail.proposal];next.server_now=detail.server_now;}
  }
  await resultUI.hydrate();if(version!==loadVersion)return;
  if(target!==new URLSearchParams(location.search).get('proposal')?.toLowerCase()){void load();return;}
  loading=false;state=next;serverAt=Date.parse(state.server_now);syncedAt=performance.now();if(target)area='proposal';
  feedback(state.enabled?'Confira os dois resultados e as quantidades antes de combinar.':'Apostuca em manutenção. A listagem e as ações estão temporariamente indisponíveis.');render();
  if(initialProposalPending&&target){initialProposalPending=false;revealNotificationProposal(target);}
 }catch(error){if(version!==loadVersion)return;loading=false;state=null;render();feedback(error.message);}
}
function localDateInput(value){if(!value)return '';const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function formKind(p){return p?.kind||$('apostuca-form').elements.kind?.value||'match';}
function pricingMode(p){return p?(isFixed(originalTerm(p))?'fixed':'odds'):($('apostuca-form').elements.pricing_mode?.value||'fixed');}
function valueFields(p,t,action,mode=pricingMode(p)){
 if(mode==='fixed')return `<label>${p?'Pastucas do criador se o palpite acontecer':'Suas Pastucas se acertar'}<input class="input" name="taker_quantity" inputmode="numeric" pattern="[0-9]+" required value="${esc(t?.taker_due||'')}"></label><label>${p?'Pastucas de quem entrar se o palpite não acontecer':'Pastucas de quem entrar se você errar'}<input class="input" name="creator_quantity" inputmode="numeric" pattern="[0-9]+" required value="${esc(t?.creator_due||'')}"></label>`;
 const amount=action==='create'?'':`<label>${isNew(p)?'Quantidade base da oferta':'Pontuação base do criador se acertar'}<input class="input" name="base" inputmode="numeric" value="${esc(t?.base||'')}" pattern="[0-9]+" required></label>`;
 if(action==='offer'&&dialogAction?.offerMode==='proposal')return amount+`<p>Odd original ${esc(t.odds)} · Multiplicador para ${esc(t.multiplier_side==='creator'?creatorLabel(p):currentLabel())}. A proposta mantém estes termos; informe apenas a quantidade.</p>`;
 const odds=`<label>Odd da proposta<input class="input" name="odds" inputmode="decimal" value="${esc(t?.odds||'')}" required></label>${isNew(p)?`<label>Quem recebe o multiplicador<select class="input" name="multiplier_side" required><option value="">Escolha um lado</option><option value="creator" ${t?.multiplier_side==='creator'?'selected':''}>Criador${p?` · ${esc(username(p.creator))}`:''}</option><option value="taker" ${t?.multiplier_side==='taker'?'selected':''}>Quem entrar</option></select></label>`:''}`;
 return amount+odds;
}
function termsFields(p,t,chosenKind,action=dialogAction?.action){
 const matches=state?.matches||[],kind=chosenKind||p?.kind||(matches.length?'match':'free');
 const typeField=!p?`<label>Tipo de proposta<select class="input" name="kind"><option value="match" ${kind==='match'?'selected':''} ${!matches.length?'disabled':''}>Confronto</option><option value="free" ${kind==='free'?'selected':''}>Proposta livre</option></select></label>`:`<p>Criador: ${esc(username(p.creator))} · ${kind==='free'?'Proposta livre':esc(p.match.title)}</p>`;
 const subject=action==='offer'?`<h3>${esc(kind==='free'?t.statement:p.match.title)}</h3>`:kind==='free'?`<label>Enunciado da proposta<input class="input" name="statement" required minlength="10" maxlength="280" value="${esc(t?.statement||'')}" placeholder="Caiosergio será MVP da rodada 2"></label><label>Como conferir o resultado<textarea class="input" name="criterion" required minlength="10" maxlength="1000" rows="3" placeholder="Descreva a fonte e o critério para conferir o palpite.">${esc(t?.criterion||'')}</textarea></label><label>Rodada ou contexto (opcional)<input class="input" name="context_note" maxlength="80" value="${esc(t?.context_note||'')}"></label><label>Prazo de aceite (horário deste dispositivo)<input class="input" type="datetime-local" name="closes_at" required value="${esc(localDateInput(t?.closes_at))}"></label><p>Se o palpite acontecer, vale o resultado do criador. Se o palpite não acontecer, vale o resultado de quem aceitar. Se não for possível confirmar o resultado, não há vencedor nem pontuação definida.</p>`:`${!p?`<label>Confronto<select class="input" name="match_id" required>${matches.map(m=>`<option value="${m.id}">${esc(m.title)}</option>`).join('')}</select></label>`:''}<label>Previsão do criador<select class="input" name="creator_outcome" required></select></label><label>Resultado favorável a quem aceitar<select class="input" name="taker_outcome" required></select></label>`;
 const mode=pricingMode(p),modeField=!p?`<label>Como definir as pastucas<select class="input" name="pricing_mode" required><option value="fixed" ${mode==='fixed'?'selected':''}>Valores fixos</option><option value="odds" ${mode==='odds'?'selected':''}>ODDs</option></select></label>`:'';
 return typeField+subject+modeField+(!p&&state?.features?.exclusive_invites?invitePickerHTML(dialogAction?.invitee):'')+`<div id="apostuca-value-fields" class="apostuca-form-grid">${valueFields(p,t,action,mode)}</div><div id="apostuca-terms-preview" aria-live="polite"></div><label><span><input type="checkbox" name="confirmed" required> Li o palpite, as Pastucas de cada lado e a regra: sem valor monetário, prêmio ou obrigação real. ${action==='create'?'Sei que ainda não existe acordo.':''}</span></label><p id="apostuca-form-requirements" role="status" aria-live="polite"></p>`;
}
function setupInvitePicker(){
 invitePicker?.destroy();invitePicker=null;
 const root=$('apostuca-fields').querySelector('[data-invite-picker]');
 if(root)invitePicker=mountInvitePicker({root,selected:dialogAction?.invitee,searchUsers:async q=>(await getClient()).inviteUsers(q),onSelect:person=>{if(dialogAction?.action!=='create')return;dialogAction.invitee=person;$('apostuca-form').elements.confirmed.checked=false;previewTerms(null);}});
}
function updateOutcomes(p,t){const form=$('apostuca-form');if(formKind(p)==='free'||dialogAction?.action==='offer')return;const m=p?.match||state.matches.find(m=>m.id===form.elements.match_id?.value);if(!m)return;for(const name of ['creator_outcome','taker_outcome'])form.elements[name].innerHTML=m.outcomes.map((v,i)=>`<option value="${esc(v)}" ${(t?.[name]===v||(!t&&i===(name==='creator_outcome'?0:1)))?'selected':''}>${esc(v)}</option>`).join('');}
function formTerms(p){const form=$('apostuca-form'),kind=formKind(p),values=Object.fromEntries(new FormData(form)),amounts=dialogAction?.action==='offer'?initialOfferTerms(dialogAction.t,values,dialogAction.offerMode):pricingMode(p)==='fixed'?fixedQuantityTerms(values.taker_quantity,values.creator_quantity):isNew(p)?openOddsTerms(values.odds,values.multiplier_side,dialogAction?.action==='create'?null:values.base):pastryTerms(values.base,values.odds);
 if(dialogAction?.action==='offer')return {...dialogAction.t,...amounts,kind};
 if(kind==='free'){
  const deadline=values.closes_at?new Date(values.closes_at).toISOString():null;
  if(!deadline||Date.parse(deadline)<=now())throw new Error('Informe um prazo de aceite no futuro.');
  if(p&&Date.parse(deadline)>Date.parse(p.match.closes_at))throw new Error('O prazo não pode ultrapassar o da proposta original.');
  if(String(values.statement||'').trim().length<10||String(values.criterion||'').trim().length<10)throw new Error('Enunciado e critério devem ter pelo menos 10 caracteres.');
  return {...amounts,kind,statement:values.statement.trim(),criterion:values.criterion.trim(),context_note:values.context_note?.trim()||'',closes_at:deadline,creator_outcome:'O enunciado se confirma',taker_outcome:'O enunciado não se confirma'};
 }
 if(values.creator_outcome===values.taker_outcome)throw new Error('Escolha dois resultados distintos.');
 return {...amounts,kind,creator_outcome:values.creator_outcome,taker_outcome:values.taker_outcome};
}
function updateSubmitState(){
 const form=$('apostuca-form'),button=$('apostuca-submit'),hint=$('apostuca-form-requirements');
 let reason=dialogAction?'':'Abra uma proposta para continuar.';
 try{if(['create','offer','counter'].includes(dialogAction?.action))formTerms(dialogAction.p);}catch(error){reason=error.message;}
 if(!reason&&dialogAction?.action==='create'&&form.elements.invitee_query?.value.trim()&&!dialogAction.invitee)reason='Selecione um usuário da busca ou limpe o campo de convite.';
 if(!reason&&dialogAction?.action==='cancel'&&!form.elements.reason?.value.trim())reason='Escreva o motivo do cancelamento para continuar.';
 if(!reason&&[...form.elements].some(el=>el.name!=='confirmed'&&el.willValidate&&!el.validity.valid))reason='Preencha todos os campos obrigatórios com valores válidos.';
 if(!reason&&!form.elements.confirmed?.checked)reason='Marque a ciência dos termos para continuar.';
 if(busy)reason='Enviando. Aguarde a confirmação.';
 button.disabled=busy||!!reason;
 if(hint)hint.textContent=reason||'Tudo pronto para enviar estes termos.';
 return !button.disabled;
}
function previewTerms(p){try{const term=formTerms(p);$('apostuca-terms-preview').innerHTML=duesHTML(term,p?creatorLabel(p):currentLabel(),p?negotiationTaker(p,dialogAction.t):dialogAction?.invitee?username(dialogAction.invitee):isFixed(term)?'Quem aceitar':'Quem enviar uma oferta');}catch(e){$('apostuca-terms-preview').textContent=e.message;}updateSubmitState();}
function openDialog(action,p,t,origin,offerMode='counter'){
 if(!authenticated(()=>openDialog(action,p,t,origin,offerMode)))return;if(!state?.enabled){feedback('Apostuca em manutenção. A listagem e as ações estão temporariamente indisponíveis.');return;}
 if(p?.invitation&&!p.is_creator&&!p.is_invitee){feedback('Esta proposta é exclusiva para o convidado.');return;}
 if(p?.invitation?.declined_at&&action!=='cancel'){feedback('O convite foi recusado.');return;}
 if(action==='cancel'||action==='decline_invite')t=p.terms.find(term=>term.id===(p.agreed_term_id||p.original_term_id));
 focusOrigin=origin;invitePicker?.destroy();invitePicker=null;dialogAction={action,p,t,offerMode,invitee:null};$('apostuca-form').reset();$('apostuca-form-message').textContent='';
 $('apostuca-dialog-title').textContent=({create:'Criar Apostuca',decline_invite:'Recusar convite',offer:offerMode==='proposal'?'Fazer proposta':'Fazer contraproposta',counter:'Enviar contraproposta',accept:'Revisar e aceitar',cancel:'Cancelar proposta',reject:'Recusar oferta',withdraw:'Retirar oferta'})[action];
 $('apostuca-submit').textContent=({create:'Registrar proposta',decline_invite:'Confirmar recusa do convite',offer:'Enviar esta oferta',counter:'Enviar estes termos',accept:'Concordo com estes termos',cancel:'Confirmar cancelamento',reject:'Confirmar recusa',withdraw:'Confirmar retirada'})[action];
 if(['create','offer','counter'].includes(action)){$('apostuca-fields').innerHTML=termsFields(p,t);setupInvitePicker();updateOutcomes(p,t);previewTerms(p);}
 else{const counter=t&&t.id!==p.original_term_id;const taker=action==='cancel'||isNew(p)?negotiationTaker(p,t):(p.is_creator&&counter?username(t.author):currentLabel());$('apostuca-fields').innerHTML=`<h3>${esc(p.kind==='free'?(t?.statement||p.terms.find(t=>t.id===p.original_term_id)?.statement):p.match.title)}</h3>${t?duesHTML(t,creatorLabel(p),taker):''}${action==='decline_invite'?'<p>Recusar o convite não aceita os termos nem apaga o histórico. A proposta continuará pública como convite recusado; o criador poderá cancelá-la. Somente você pode recusar este convite.</p>':''}${action==='cancel'?'<p>O cancelamento é imediato e não exige aprovação da outra parte. Participantes, quantidades e histórico serão preservados. O motivo será público na aba Canceladas, inclusive para visitantes. Não inclua dados pessoais ou sensíveis.</p><label>Justificativa do cancelamento<textarea class="input" name="reason" required maxlength="1000" rows="3" placeholder="Explique por que deseja cancelar."></textarea></label>':''}<label><span><input type="checkbox" name="confirmed" required> ${action==='accept'?'Li e concordo com o palpite, as Pastucas de cada lado e a regra: sem valor monetário, prêmio ou obrigação real.':'Confirmo esta ação com Pastucas, sem valor monetário, prêmio ou obrigação real.'}</span></label><p id="apostuca-form-requirements" role="status" aria-live="polite"></p>`;}
 updateSubmitState();$('apostuca-dialog').showModal();
}
async function mutate(action,payload){const signature=JSON.stringify({action,payload});let key=requests.get(signature);if(!key){key=crypto.randomUUID();requests.set(signature,key);persistRequests();}await(await getClient()).command(action,payload,key);requests.delete(signature);persistRequests();}
$('apostuca-form').addEventListener('input',event=>{
 if(event.target.name==='confirmed'){updateSubmitState();return;}
 if(['create','offer','counter'].includes(dialogAction?.action)){$('apostuca-form').elements.confirmed.checked=false;previewTerms(dialogAction.p);}
 else if(dialogAction?.action==='cancel'){$('apostuca-form').elements.confirmed.checked=false;updateSubmitState();}
});
$('apostuca-form').addEventListener('change',event=>{
 if(event.target.name==='kind'){const kind=event.target.value;$('apostuca-fields').innerHTML=termsFields(null,null,kind);setupInvitePicker();updateOutcomes();previewTerms();}
 else if(event.target.name==='pricing_mode'){$('apostuca-value-fields').innerHTML=valueFields(null,null,'create',event.target.value);$('apostuca-form').elements.confirmed.checked=false;previewTerms();}
 else if(event.target.name==='match_id'){updateOutcomes();$('apostuca-form').elements.confirmed.checked=false;previewTerms();}
 else if(event.target.name==='confirmed')updateSubmitState();
 else if(['create','offer','counter'].includes(dialogAction?.action)){$('apostuca-form').elements.confirmed.checked=false;previewTerms(dialogAction.p);}
 else if(dialogAction?.action==='cancel'){$('apostuca-form').elements.confirmed.checked=false;updateSubmitState();}
});
$('apostuca-form').addEventListener('submit',async event=>{
 event.preventDefault();if(busy||!dialogAction||!authenticated()||!updateSubmitState())return;
 const {action,p,t}=dialogAction,form=event.target,payload=p?{proposal_id:p.id}:{};
 try{
  if(['create','offer','counter'].includes(action)){
   const values=Object.fromEntries(new FormData(form)),term=formTerms(p);
   if(action==='offer')Object.assign(payload,dialogAction.offerMode==='proposal'?{base:term.base}:{base:term.base,odds:term.odds,multiplier_side:term.multiplier_side});
   else{
    if(isFixed(term)){Object.assign(payload,{taker_quantity:term.taker_quantity,creator_quantity:term.creator_quantity});if(action==='create')payload.contract_version=APOSTUCA_FIXED_VERSION;else payload.term_id=t.id;}
    else{Object.assign(payload,{odds:term.odds});if(action==='counter')payload.base=term.base;
     if(isNew(p)){payload.multiplier_side=term.multiplier_side;if(action==='create')payload.contract_version=APOSTUCA_OPEN_VERSION;else payload.term_id=t.id;}}
    if(term.kind==='free')Object.assign(payload,{statement:term.statement,criterion:term.criterion,context_note:term.context_note,closes_at:term.closes_at});else Object.assign(payload,{creator_outcome:term.creator_outcome,taker_outcome:term.taker_outcome});
    if(action==='create'){if(dialogAction.invitee)payload.invitee_id=dialogAction.invitee.id;payload.kind=term.kind;if(term.kind==='match')payload.match_id=values.match_id;}
   }
  }else if(action==='cancel')payload.reason=form.elements.reason.value.trim();
  else if(t&&action!=='decline_invite')payload.term_id=t.id;
  payload.fictional_rules_version='fictional-points-v1';payload.fictional_rules_confirmed=true;busy=true;updateSubmitState();$('apostuca-form-message').textContent='Enviando…';await mutate(action,payload);if(action==='cancel'){area='cancelled';const url=new URL(location.href);url.searchParams.set('area',area);url.searchParams.delete('proposal');history.replaceState(null,'',url);}$('apostuca-dialog').close();await load();feedback('Registro atualizado. Os termos ficam preservados no histórico.');
 }catch(error){$('apostuca-form-message').textContent=error.message.startsWith('Limite de convites atingido')?'Limite de convites atingido. Há limites por autor, por destinatário e entre convites repetidos. Aguarde antes de tentar novamente. As propostas já abertas continuam disponíveis. Para criar uma proposta aberta, remova o convidado antes de enviar.':error.message;}
 finally{busy=false;updateSubmitState();render();}
});
$('apostuca-list').addEventListener('error',event=>{if(event.target.tagName==='IMG'&&event.target.parentElement.matches('.apostuca-avatar')){const wrapper=event.target.parentElement;wrapper.textContent=wrapper.dataset.initial;}},true);
$('apostuca-list').addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button)return;const p=state.proposals.find(p=>p.id===button.dataset.proposal),t=p?.terms.find(t=>t.id===button.dataset.term);if(p&&button.dataset.action==='share'){try{sharing.open(p,button,now());}catch(error){feedback(error.message);}return;}if(p)openDialog(button.dataset.action,p,t,button,button.dataset.offerMode);});
$('apostuca-create').addEventListener('click',event=>openDialog('create',null,null,event.currentTarget));
$('apostuca-close').addEventListener('click',()=>{if(!busy)$('apostuca-dialog').close();});
$('apostuca-dialog').addEventListener('close',()=>{if($('apostuca-dialog').open)return;invitePicker?.destroy();invitePicker=null;dialogAction=null;$('apostuca-submit').disabled=true;if(focusOrigin?.isConnected)focusOrigin.focus();else $('apostuca-create').focus();});
$('apostuca-dialog').addEventListener('keydown',event=>{
 if(event.key!=='Tab')return;
 const controls=[...event.currentTarget.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')].filter(node=>node.getClientRects().length);
 const first=controls[0],last=controls.at(-1);
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
});
$('apostuca-dialog').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
$('apostuca-refresh').addEventListener('click',load);

document.querySelectorAll('[data-area]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.area==='mine'&&!authenticated(()=>button.click()))return;area=button.dataset.area;const url=new URL(location.href);url.searchParams.set('area',area);url.searchParams.delete('proposal');history.pushState(null,'',url);render();}));
window.addEventListener('popstate',()=>{area=areaFromURL(location.href);void load();});
let displayedActor=readSession()?.user?.id;
window.addEventListener('cj7:account-updated',()=>{const actor=readSession()?.user?.id;if(actor!==displayedActor){displayedActor=actor;++loadVersion;sharing.close();resultUI.reset();state=null;$('apostuca-dialog').close();render();void load();}else if(!busy&&!($('apostuca-dialog').open||resultUI.isOpen()||sharing.isOpen()))void load();});
window.addEventListener('storage',event=>{if(event.key==='cj7_supabase_auth_session'||event.key===null)window.dispatchEvent(new Event('cj7:account-updated'));});
setInterval(()=>{if(document.visibilityState==='visible'&&!busy&&!($('apostuca-dialog').open||resultUI.isOpen()||sharing.isOpen())&&!$('apostuca-list').contains(document.activeElement)&&!$('apostuca-list').querySelector('details[open]'))void load();},30000);
void load();

async function openNotificationProposal(id){
 const url=new URL(location.href);url.searchParams.set('area','mine');url.searchParams.set('proposal',id);history.replaceState(null,'',url);area='mine';
 await load();revealNotificationProposal(id);
}
function revealNotificationProposal(id){const card=document.getElementById(`apostuca-proposal-${id}`);
 if(card){card.querySelectorAll('details').forEach(d=>d.open=true);card.focus();card.scrollIntoView({block:'start',behavior:'instant'});}
 else feedback('Este item está indisponível no momento. Seu aviso foi preservado.');
}
let localNotifications;
function refreshNotifiedProposals(){if(!busy&&!($('apostuca-dialog').open||resultUI.isOpen()||sharing.isOpen())&&!$('apostuca-list').contains(document.activeElement)&&!$('apostuca-list').querySelector('details[open]'))void load();}
window.addEventListener('cj7:notifications-updated',refreshNotifiedProposals);
window.addEventListener('cj7:portal-notifications-ready',()=>{localNotifications?.destroy();$('apostuca-notifications').hidden=true;});
if(!document.querySelector('.portal-notifications'))localNotifications=mountNotifications({root:$('apostuca-notifications'),getClient,identity:()=>readSession()?.user?.id||null,onOpen:openNotificationProposal,
 onChange:refreshNotifiedProposals});
