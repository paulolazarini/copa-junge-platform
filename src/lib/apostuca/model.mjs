// CJ-010: lógica pura da Apostuca extraída de modules/apostuca.js (sem DOM), para o port React.
// Mantém textos, regras de ações e payloads idênticos ao legado. O servidor continua sendo a fonte da verdade.
import {APOSTUCA_OPEN_VERSION,APOSTUCA_FIXED_VERSION,fixedQuantityTerms,openOddsTerms,initialOfferTerms,pastryTerms} from '../../../modules/apostuca-terms.mjs';
import {isFinal,winnerSide,inResultArea,finalLabel} from '../../../modules/apostuca-completed.mjs';

export const labels={open:'Em aberto',accepted:'Em andamento',cancelled:'Cancelada',expired:'Prazo encerrado'};
export const when=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value))+' · Brasília';

export const isGenericHandle = (handle) => {
  if (!handle) return true;
  const clean = String(handle).replace(/^@/, '').trim().toLowerCase();
  return !clean || clean === 'jogador cj' || clean === 'jogadorcj' || clean === 'jogador_cj' || clean.startsWith('jogador cj');
};

export const cleanHandle = (handle, email) => {
  const clean = String(handle || '').replace(/^@/, '').trim();
  if (clean && !isGenericHandle(clean) && clean !== 'desafiante') return clean;
  if (email && email.includes('@')) {
    const prefix = email.split('@')[0].trim();
    if (prefix && !isGenericHandle(prefix)) return prefix;
  }
  return '';
};

export const username = (person, user) => {
  if (!person) return '@Aguardando desafiante';
  let name = cleanHandle(person.username, person.email);
  if (!name && (person.is_user || (user && person.id === user.id))) {
    name = cleanHandle(user?.user_metadata?.username, user?.email);
  }
  if (!name) {
    const raw = String(person.username || '').replace(/^@/, '').trim();
    if (raw && raw !== 'Jogador CJ' && raw !== 'JogadorCJ' && raw !== 'desafiante') {
      name = raw;
    }
  }
  if (!name && person?.email && person.email.includes('@')) {
    name = person.email.split('@')[0].trim();
  }
  if (!name && user?.email && (person.is_user || (user && person.id === user.id))) {
    name = user.email.split('@')[0].trim();
  }
  return name ? (name.startsWith('@') ? name : `@${name}`) : '@desafiante';
};

export const creatorLabel = (p, user) => {
  const name = cleanHandle(p?.creator?.username, p?.creator?.email) ||
    (p?.is_creator ? cleanHandle(user?.user_metadata?.username, user?.email) : '');
  const display = name ? username({ username: name }) : username(p?.creator, user);
  return p?.is_creator ? `Você (${display})` : display;
};

export function currentLabel(user) {
  const handle = cleanHandle(user?.user_metadata?.username, user?.email) || 'desafiante';
  return `Você (@${handle})`;
}
export const isFixed=t=>t?.contract_version===APOSTUCA_FIXED_VERSION;
export const originalTerm=p=>p?.terms.find(t=>t.id===p.original_term_id);
export const isNew=p=>!p||[APOSTUCA_OPEN_VERSION,APOSTUCA_FIXED_VERSION].includes(originalTerm(p)?.contract_version);
export const condition=(term,side)=>term.kind==='free'?(side==='creator'?'Se o palpite acontecer':'Se o palpite não acontecer'):`Se ${side==='creator'?term.creator_outcome:term.taker_outcome}`;

export function negotiationTaker(p,t,user){
 const cur=currentLabel(user);
 const userHandle = cleanHandle(user?.user_metadata?.username, user?.email);
 if(p.taker) {
   const takerName = cleanHandle(p.taker.username, p.taker.email) || (p.is_taker ? userHandle : p.taker.username);
   const display = username({ username: takerName }, user);
   return p.is_taker ? `Você (${display})` : display;
 }
 if(p.invitation&&(!t||t.id===p.original_term_id)) {
   const invName = cleanHandle(p.invitation.invitee?.username, p.invitation.invitee?.email) || (p.is_invitee ? userHandle : p.invitation.invitee?.username);
   const display = username({ username: invName }, user);
   return p.is_invitee ? `Você (${display})` : display;
 }
 if(!t||(!t.base&&!isFixed(t)))return p.is_creator?'Quem enviar uma oferta':cur;
 if(isFixed(t)&&t.id===p.original_term_id)return p.is_creator?'Quem aceitar':cur;
 if(!isNew(p))return t.id===p.original_term_id?(p.is_creator?'Quem aceitar':cur):(p.is_creator?username(t.author, user):cur);
 const person=t.creator_authored?t.recipient:t.author;
 const pName = cleanHandle(person?.username, person?.email) || (!p.is_creator && (t.is_author || t.is_recipient) ? userHandle : person?.username);
 const pDisplay = username({ username: pName }, user);
 return !p.is_creator&&(t.is_author||t.is_recipient)?`Você (${pDisplay})`:pDisplay;
}

/** Dados de duesHTML: o React renderiza a mesma informação. */
export function duesModel(term,creator,taker){
 const open=term.contract_version===APOSTUCA_OPEN_VERSION&&term.base===null;
 const receives=open?`Quantidade ofertada${term.multiplier_side==='creator'?` × ${term.odds}`:''}`:String(term.taker_due??term.base);
 const delivers=open?`Quantidade ofertada${term.multiplier_side==='taker'?` × ${term.odds}`:''}`:String(term.creator_due);
 return {
  free:term.kind==='free'?{criterion:term.criterion,context_note:term.context_note||'',closes:when(term.closes_at)}:null,
  multiplier:term.multiplier_side?{odds:term.odds,who:term.multiplier_side==='creator'?creator:taker}:null,
  open,
  rows:[{cond:condition(term,'creator'),amount:receives+(open?'':' pastucas'),person:creator},{cond:condition(term,'taker'),amount:delivers+(open?'':' pastucas'),person:taker}],
 };
}

export function isOpen(p,now){return p.state==='open'&&now<Date.parse(p.match.closes_at)&&(!p.match.starts_at||now<Date.parse(p.match.starts_at));}

const btn=(action,term,label,primary=false,offerMode)=>({action,termId:term?.id||null,label,primary,offerMode:offerMode||null});
const EVENT_LABELS={create:'Proposta criada',offer:'Oferta enviada',counter:'Contraproposta enviada',accept:'Termos aceitos',cancel:'Proposta cancelada',reject:'Contraproposta recusada',withdraw:'Contraproposta retirada',invite:'Convite exclusivo enviado',invite_declined:'Convite recusado',result_proposed:'Resultado informado',result_disputed:'Resultado contestado',result_confirmed:'Resultado confirmado',result_adjudicated:'Resultado decidido pelo Admin'};
export const eventLabel=k=>EVENT_LABELS[k]||k;

/** Equivalente a card(p) do legado, em dados. `result` = resultUI.resultFor(p). */
export function cardModel(p,{now,result,user}){
 const term=p.terms.find(t=>t.id===(p.agreed_term_id||p.original_term_id));if(!term)return null;
 const winner=winnerSide(p,result),open=isOpen(p,now),status=p.state==='open'&&!open?'expired':p.state;
 const userHandle = cleanHandle(user?.user_metadata?.username, user?.email);
 if (p.is_creator && p.creator && userHandle && (!p.creator.username || p.creator.username === 'Jogador CJ' || p.creator.username === 'JogadorCJ')) {
   p.creator = { ...p.creator, username: userHandle, is_user: true };
 }
 if (p.is_taker && p.taker && userHandle && (!p.taker.username || p.taker.username === 'Jogador CJ' || p.taker.username === 'JogadorCJ')) {
   p.taker = { ...p.taker, username: userHandle, is_user: true };
 }
 let actions=[];
 if(p.state==='open'&&p.is_creator)actions=[btn('cancel',null,'Cancelar proposta')];
 else if(open&&(!p.invitation||(p.is_invitee&&!p.invitation.declined_at)))actions=isNew(p)&&!isFixed(originalTerm(p))?[btn('offer',term,'Fazer proposta',true,'proposal'),btn('offer',term,'Fazer contraproposta',false,'counter')]:[btn('accept',term,'Revisar e aceitar',true),btn('counter',term,'Enviar contraproposta')];
 if(open&&p.is_invitee&&p.invitation&&!p.invitation.declined_at)actions.push(btn('decline_invite',null,'Recusar convite'));
 if(p.state==='accepted'&&!result&&(p.is_creator||p.is_taker))actions=[btn('cancel',null,'Cancelar acordo')];
 const counters=p.terms.filter(t=>t.id!==p.original_term_id).map(t=>{
  const available=open&&!p.invitation?.declined_at&&!t.decision&&now<Date.parse(t.closes_at);
  const recipient=isNew(p)?t.is_recipient:p.is_creator;
  const st=t.decision==='rejected'?'Recusada':t.decision==='withdrawn'?'Retirada':t.decision==='superseded'?'Substituída por nova versão':p.agreed_term_id===t.id?'Acordada':!open?'Encerrada para aceite':'Aguardando destinatário';
  const acts=available?(recipient?[btn('accept',t,'Revisar e aceitar',true),...(isNew(p)?[btn('counter',t,'Enviar contraproposta')]:[]),btn('reject',t,'Recusar')]:t.is_author?[btn('withdraw',t,'Retirar oferta')]:[]):[];
  return {id:t.id,title:`${!isFixed(t)&&isNew(p)&&t.parent_term_id===p.original_term_id?'Oferta':'Contraproposta'} de ${username(t.author, user)}${t.recipient?` para ${username(t.recipient, user)}`:''}`,statement:p.kind==='free'?t.statement:null,
   dues:duesModel(t,creatorLabel(p, user),isNew(p)?negotiationTaker(p,t,user):(t.is_author?currentLabel(user):username(t.author, user))),pricing:isFixed(t)?'Valores fixos':`Odd ${t.odds}`,status:st,actions:acts};
 });
 const statusLabel=p.invitation?.declined_at&&status==='open'?'Convite recusado':isFinal(p,result)?finalLabel(result):labels[status];
 const takerHandle = cleanHandle(p.taker?.username, p.taker?.email) || (p.is_taker ? userHandle : '');
 const takerDisplay = takerHandle ? username({ username: takerHandle }, user) : (p.taker && !isGenericHandle(p.taker.username) ? username(p.taker, user) : '@desafiante');
 const takerName=p.taker?(p.is_taker?`Você (${takerDisplay})`:takerDisplay):p.invitation?username(p.invitation.invitee, user):'Quem aceitar';
 const orig=originalTerm(p);
 const otherPerson = p.taker
   ? { ...p.taker, username: cleanHandle(p.taker.username, p.taker.email) || (p.is_taker ? userHandle : '') || 'desafiante', is_user: !!p.is_taker }
   : (p.invitation?.invitee
       ? { ...p.invitation.invitee, username: cleanHandle(p.invitation.invitee.username, p.invitation.invitee.email) || (p.is_invitee ? userHandle : '') || 'desafiante', is_user: !!p.is_invitee }
       : null);
 return {term,winner,open,status,statusLabel,actions,counters,
  title:p.kind==='free'?term.statement:p.match.title,
  inviteState:p.invitation&&status==='open'?`${p.invitation.declined_at?'Convite recusado':'Aguardando convidado aceitar aposta'} · ${username(p.invitation.invitee, user)}`:null,
  cancel:p.state==='cancelled'?{reason:p.cancelled_reason||'Justificativa não registrada na versão anterior.',by:`${p.cancelled_by?`Cancelado por ${username(p.cancelled_by, user)}`:'Cancelamento registrado'}${p.cancelled_at?` · ${when(p.cancelled_at)}`:''}.`}:null,
  summary:p.kind==='free'?{free:true}:{free:false,outcome:term.creator_outcome},pricing:isFixed(term)?'Valores fixos':`Odd ${term.odds}`,
  dues:duesModel(term,creatorLabel(p, user),takerName),closes:when(p.match.closes_at),
  other:{person:otherPerson,role:p.taker?'Quem aceitou':p.invitation?'Convidado':'Quem aceitou'},
  history:p.mine?{created:`Criada em ${when(p.created_at)}${p.accepted_at?` · Aceita em ${when(p.accepted_at)}`:''}.`,
   original:p.agreed_term_id&&p.agreed_term_id!==p.original_term_id&&orig?{statement:p.kind==='free'?orig.statement:null,dues:duesModel(orig,creatorLabel(p, user),p.invitation?username(p.invitation.invitee, user):'Quem aceitar')}:null,
   events:(p.events||[]).map(e=>`${eventLabel(e.kind)} · ${when(e.created_at)}`)}:null};
}

export function listTitle(area){return area==='proposal'?'Proposta compartilhada':area==='open'?'À espera de um desafiante':area==='accepted'?'Termos acordados':area==='completed'?'Apostucas concluídas':area==='cancelled'?'Propostas e acordos cancelados':'Propostas e acordos da minha conta';}

export function filterProposals(proposals,area,{now,resultFor,target}){
 return (proposals||[]).filter(p=>area==='proposal'?p.id===target:area==='open'?isOpen(p,now):['accepted','completed','cancelled'].includes(area)?inResultArea(p,resultFor(p),area):p.mine);
}

export function emptyState(area,authed){
 return {title:area==='mine'&&!authed?'Entre para consultar seu histórico':area==='completed'?'Nenhuma Apostuca concluída ainda':'Nenhuma proposta por aqui ainda',
  text:area==='open'?'Quando a comunidade criar propostas, elas aparecem aqui.':area==='completed'?'Aparecem aqui os resultados confirmados pelo outro participante ou decididos pelo Admin. Empates e inconclusivas não têm vencedor.':'Os registros disponíveis ficam nesta área.'};
}

export function pricingMode(p,values){return p?(isFixed(originalTerm(p))?'fixed':'odds'):(values.pricing_mode||'fixed');}
export function formKind(p,values){return p?.kind||values.kind||'match';}

/** formTerms(p) do legado. dialog = {action,t,offerMode}. */
export function formTerms(p,values,dialog,now){
 const kind=formKind(p,values);
 const amounts=dialog?.action==='offer'?initialOfferTerms(dialog.t,values,dialog.offerMode):pricingMode(p,values)==='fixed'?fixedQuantityTerms(values.taker_quantity,values.creator_quantity):isNew(p)?openOddsTerms(values.odds,values.multiplier_side,dialog?.action==='create'?null:values.base):pastryTerms(values.base,values.odds);
 if(dialog?.action==='offer')return {...dialog.t,...amounts,kind};
 if(kind==='free'){
  const deadline=values.closes_at?new Date(values.closes_at).toISOString():null;
  if(!deadline||Date.parse(deadline)<=now)throw new Error('Informe um prazo de aceite no futuro.');
  if(p&&Date.parse(deadline)>Date.parse(p.match.closes_at))throw new Error('O prazo não pode ultrapassar o da proposta original.');
  if(String(values.statement||'').trim().length<10||String(values.criterion||'').trim().length<10)throw new Error('Enunciado e critério devem ter pelo menos 10 caracteres.');
  return {...amounts,kind,statement:values.statement.trim(),criterion:values.criterion.trim(),context_note:values.context_note?.trim()||'',closes_at:deadline,creator_outcome:'O enunciado se confirma',taker_outcome:'O enunciado não se confirma'};
 }
 if(values.creator_outcome===values.taker_outcome)throw new Error('Escolha dois resultados distintos.');
 return {...amounts,kind,creator_outcome:values.creator_outcome,taker_outcome:values.taker_outcome};
}

/** Payload do submit do legado (apostuca_command). */
export function buildPayload(p,values,dialog,now){
 const {action,t}=dialog,payload=p?{proposal_id:p.id}:{};
 if(['create','offer','counter'].includes(action)){
  const term=formTerms(p,values,dialog,now);
  if(action==='offer')Object.assign(payload,dialog.offerMode==='proposal'?{base:term.base}:{base:term.base,odds:term.odds,multiplier_side:term.multiplier_side});
  else{
   if(isFixed(term)){Object.assign(payload,{taker_quantity:term.taker_quantity,creator_quantity:term.creator_quantity});if(action==='create')payload.contract_version=APOSTUCA_FIXED_VERSION;else payload.term_id=t.id;}
   else{Object.assign(payload,{odds:term.odds});if(action==='counter')payload.base=term.base;
    if(isNew(p)){payload.multiplier_side=term.multiplier_side;if(action==='create')payload.contract_version=APOSTUCA_OPEN_VERSION;else payload.term_id=t.id;}}
   if(term.kind==='free')Object.assign(payload,{statement:term.statement,criterion:term.criterion,context_note:term.context_note,closes_at:term.closes_at});else Object.assign(payload,{creator_outcome:term.creator_outcome,taker_outcome:term.taker_outcome});
   if(action==='create'){if(dialog.invitee)payload.invitee_id=dialog.invitee.id;payload.kind=term.kind;if(term.kind==='match')payload.match_id=values.match_id;}
  }
 }else if(action==='cancel')payload.reason=String(values.reason||'').trim();
 else if(t&&action!=='decline_invite')payload.term_id=t.id;
 payload.fictional_rules_version='fictional-points-v1';payload.fictional_rules_confirmed=true;
 return payload;
}

export const DIALOG_TITLES=action=>({create:'Criar Apostuca',decline_invite:'Recusar convite',offer:'Fazer contraproposta',counter:'Enviar contraproposta',accept:'Revisar e aceitar',cancel:'Cancelar proposta',reject:'Recusar oferta',withdraw:'Retirar oferta'})[action];
export const SUBMIT_LABELS={create:'Registrar proposta',decline_invite:'Confirmar recusa do convite',offer:'Enviar esta oferta',counter:'Enviar estes termos',accept:'Concordo com estes termos',cancel:'Confirmar cancelamento',reject:'Confirmar recusa',withdraw:'Confirmar retirada'};
export const inviteLimitMessage=m=>m.startsWith('Limite de convites atingido')?'Limite de convites atingido. Há limites por autor, por destinatário e entre convites repetidos. Aguarde antes de tentar novamente. As propostas já abertas continuam disponíveis. Para criar uma proposta aberta, remova o convidado antes de enviar.':m;
export {isFinal,winnerSide,inResultArea,finalLabel,APOSTUCA_FIXED_VERSION,APOSTUCA_OPEN_VERSION};
