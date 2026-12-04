const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function proposalUrl(id){if(!uuid.test(id))throw Error('Proposta inválida.');return `https://www.copajunge.games/apostuca?season=COPA_JUNGE_7&proposal=${encodeURIComponent(id.toLowerCase())}`;}
export function publicShareTerm(proposal){return proposal?.terms?.find(t=>t.id===(proposal.agreed_term_id||proposal.original_term_id))||null;}
const name=p=>p?.username?`@${p.username}`:'Quem aceitar';
const quantity=v=>{if(typeof v!=='string'||!/^[1-9][0-9]{0,6}(?:\.0+)?$/.test(v))return null;const whole=v.split('.')[0];return BigInt(whole)<=1000000n?whole:null;};
export function proposalShareText(p,at=Date.now()){
 const t=publicShareTerm(p);if(!t)throw Error('Termos públicos indisponíveis para compartilhar.');
 const creator=name(p.creator),other=name(p.taker||p.invitation?.invitee),open=p.state==='open'&&Date.parse(t.closes_at)>at&&(!p.match?.starts_at||Date.parse(p.match.starts_at)>at);
 const status=p.state==='cancelled'?'Cancelada':p.state==='accepted'?'Termos acordados':p.invitation?.declined_at?'Convite recusado':open?'Em aberto':'Prazo encerrado';
 const lines=['Apostuca · Copa Junge',p.kind==='free'?t.statement:p.match?.title,`Criador: ${creator}`,`Estado: ${status}`];
 if(t.contract_version==='pastries-open-odds-v4'&&t.base===null){
  if(!/^[0-9]+(?:\.[0-9]+)?$/.test(String(t.odds))||!['creator','taker'].includes(t.multiplier_side))throw Error('ODD pública indisponível.');
  lines.push(`Odd ${t.odds} · multiplicador para ${t.multiplier_side==='creator'?creator:other}. Quantidade em aberto.`);
 }else{
  const a=quantity(t.taker_due??t.base),b=quantity(t.creator_due);if(!a||!b)throw Error('Quantidades públicas indisponíveis.');
  lines.push(`${p.kind==='free'?'Se o palpite acontecer':`Se ${t.creator_outcome}`}: ${creator}, ${a} Pastucas.`,`${p.kind==='free'?'Se o palpite não acontecer':`Se ${t.taker_outcome}`}: ${other}, ${b} Pastucas.`);
 }
 if(p.invitation)lines.push(`Participação exclusiva de ${name(p.invitation.invitee)}. Os demais podem acompanhar.`);
 if(!open||p.invitation?.declined_at)lines.push('Sem novos aceites nesta proposta.');
 if(p.kind==='free'&&t.criterion)lines.push(`Critério: ${t.criterion}`);
 lines.push(proposalUrl(p.id));return lines.filter(Boolean).join('\n');
}
export function whatsappDraftUrl(text){if(!text.trim()||text.length>4000)throw Error('Use uma mensagem de até 4.000 caracteres.');const url=new URL('https://wa.me/');url.searchParams.set('text',text);return url.href;}
export function mountProposalSharing(){
 const dialog=document.createElement('dialog');dialog.id='apostuca-share-dialog';dialog.className='apostuca-dialog';dialog.setAttribute('aria-labelledby','apostuca-share-title');
 dialog.innerHTML='<div class="apostuca-dialog-top"><h2 id="apostuca-share-title">Compartilhar Apostuca</h2><button type="button" class="btn btn-secondary" data-share-close>Fechar</button></div><p>Revise a mensagem. Você escolhe a conversa e confirma o envio no WhatsApp.</p><p>O link público fica disponível por até 30 dias após o prazo da proposta. Participantes mantêm o histórico na conta.</p><label for="apostuca-share-message">Mensagem para compartilhar</label><textarea class="input" id="apostuca-share-message" rows="9" maxlength="4000"></textarea><label for="apostuca-share-link">Link público da proposta</label><input class="input" id="apostuca-share-link" readonly><div class="apostuca-actions apostuca-share-actions"><a class="btn btn-primary" data-share-whatsapp target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a><button class="btn btn-secondary" type="button" data-share-copy>Copiar link</button></div><p data-share-status role="status" aria-live="polite"></p>';
 document.body.append(dialog);const message=dialog.querySelector('textarea'),link=dialog.querySelector('input'),anchor=dialog.querySelector('a'),status=dialog.querySelector('[role=status]');let focusOrigin;
 function update(){try{anchor.href=whatsappDraftUrl(message.value);anchor.removeAttribute('aria-disabled');status.textContent='';}catch(error){anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');status.textContent=error.message;}}
 message.addEventListener('input',update);dialog.querySelector('[data-share-close]').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{message.value='';anchor.removeAttribute('href');if(focusOrigin?.isConnected)focusOrigin.focus();else document.getElementById('apostuca-create')?.focus();});
 dialog.querySelector('[data-share-copy]').addEventListener('click',async()=>{try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(link.value);status.textContent='Link copiado.';}catch{link.focus();link.select();status.textContent='Selecione o link e copie. A cópia automática não está disponível.';}});
 dialog.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const controls=[...dialog.querySelectorAll('button,input,textarea,a[href]')].filter(n=>n.getClientRects().length),first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}});
 return {isOpen:()=>dialog.open,close(){if(dialog.open)dialog.close();},open(p,origin,at){const text=proposalShareText(p,at);focusOrigin=origin;message.value=text;link.value=proposalUrl(p.id);update();dialog.showModal();}};
}
