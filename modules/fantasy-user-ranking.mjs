import {loadPitchRoundScores} from './fantasy-pitch-round-score.mjs';
import {createFantasyMount} from './fantasy-mount.mjs';
import {validatePublicLineup,renderPublicPitch} from './fantasy-ranking-pitch.mjs';
import {controlChevron,sortControlContent} from './table-controls.mjs';
import {loadFantasyPublicRanking,loadFantasyPublicLineup} from '../services/fantasy-public.js';
import {replaceFantasyHtml,getInitials} from './fantasy-view.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=value=>value===null?'—':value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const time=value=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value))+' (Brasília)';
const rankNameOrder=new Intl.Collator('pt-BR',{usage:'sort',sensitivity:'variant',caseFirst:'lower'});
const sortLabels={position:'Posição',username:'Time',points:'Pontos',wealth:'Patrimônio'};
const sortState=value=>({key:Object.hasOwn(sortLabels,value?.key)?value.key:'position',direction:value?.direction==='desc'?'desc':'asc'});
const numericOrder=(a,b,direction=1)=>{
  const missingA=typeof a!=='number'||!Number.isFinite(a),missingB=typeof b!=='number'||!Number.isFinite(b);
  return missingA||missingB?missingA===missingB?0:missingA?1:-1:direction*(a-b);
};
export function sortRankingRows(data,mode='partial',sort) {
  const partial=mode==='partial'&&data.partial,{key,direction}=sortState(sort),factor=direction==='desc'?-1:1;
  const position=row=>partial?row.partial_position:row.official_position;
  const names=(a,b)=>rankNameOrder.compare(a.username,b.username);
  const canonical=(a,b)=>numericOrder(position(a),position(b))||names(a,b)||(a.username<b.username?-1:a.username>b.username?1:0);
  const value=row=>key==='position'?position(row):key==='points'?(partial?row.partial_points:row.official_points):(partial?row.estimated_patrimony:row.official_patrimony);
  return [...data.rows].sort((a,b)=>(key==='username'?factor*names(a,b):numericOrder(value(a),value(b),factor))||canonical(a,b));
}
function sortHeading(key,label,subtitle,sort) {
  const active=sort.key===key,next=active&&sort.direction==='asc'?'decrescente':'crescente';
  return `<th scope="col" class="${key==='position'?'fantasy-ranking-position':key==='points'||key==='wealth'?'num':''}" aria-sort="${active?(sort.direction==='asc'?'ascending':'descending'):'none'}"><button class="cj-sort-button" type="button" name="ranking-sort-${key}" data-ranking-sort="${key}" aria-label="Ordenar por ${sortLabels[key]}, ${next}">${sortControlContent(label,subtitle)}</button></th>`;
}
export function safeRankingAvatar(value) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && url.hostname.endsWith('.steamstatic.com') && !url.username && !url.password
      && !url.port && !url.search && !url.hash && /\.(jpg|jpeg|png|webp)$/i.test(url.pathname) ? url.href : '';
  } catch { return ''; }
}
function participantIdentity(row) {
  // Only consume the explicit optional public field; never fetch private profile metadata.
  const avatar=safeRankingAvatar(row.avatar_url);
  const owner=typeof row.owner_username==='string'?row.owner_username.trim():'';
  return `<span class="fantasy-ranking-identity"><span class="fantasy-ranking-avatar-slot" aria-hidden="true"><span>${esc(getInitials(owner||row.username))}</span>${avatar?`<img class="fantasy-ranking-profile-image" src="${esc(avatar)}" alt="" width="32" height="32" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:''}</span><span class="fantasy-ranking-names"><span class="fantasy-ranking-name">${esc(row.username)}</span><small class="fantasy-ranking-owner-name">${owner?`por @${esc(owner)}`:'Criador indisponível'}</small></span></span>`;
}
export function renderUserRanking(data,mode='partial',order,pitch=null) {
  if(data?.schema_version!==1 || data.season!=='CJ7' || !Array.isArray(data.rows))throw new Error('Ranking inválido.');
  const partial=mode==='partial' && data.partial;
  const keys=['avatar_url','owner_username','username','official_position','official_points','official_patrimony','partial_position','round_points','partial_points','estimated_patrimony','estimated_variation'];
  if(data.rows.some(row=>Object.keys(row).some(key=>!keys.includes(key))))throw new Error('Campo não permitido no ranking público.');
  const sort=sortState(order),rows=sortRankingRows(data,mode,sort);
  const notice=partial?`<div class="fantasy-ranking-context"><div><p class="fantasy-ranking-eyebrow">Apuração parcial</p><p class="fantasy-ranking-coverage">Rodada ${data.round_number} · ${data.partial.matches}/${data.partial.total_matches} confrontos · ${data.partial.maps} mapas</p></div><p class="fantasy-ranking-source">Coleta revisada<time datetime="${esc(data.partial.collected_at)}">${esc(time(data.partial.collected_at))}</time></p></div>`:'<div class="fantasy-ranking-context is-official"><div><p class="fantasy-ranking-eyebrow">Classificação homologada</p><p class="fantasy-ranking-coverage">Somente rodadas homologadas · valores ausentes aparecem como “—”.</p></div></div>';
  const wealth=(row)=>{
    const variation=row.estimated_variation;
    return `<span class="fantasy-ranking-wealth">${num(partial?row.estimated_patrimony:row.official_patrimony)}</span>${partial&&variation!==null?`<small class="fantasy-ranking-delta ${variation>0?'is-positive':variation<0?'is-negative':'is-neutral'}"><span class="sr-only">Valorização estimada: </span>${variation>0?'+':''}${num(variation)} <span>estimado</span></small>`:''}`;
  };
  return notice+(!rows.length?'<p class="fantasy-empty">Nenhum participante disponível.</p>':`<table class="fantasy-table fantasy-ranking-table"><caption>Rodada ${data.round_number} · ${rows.length} participantes<span class="sr-only"> · ${partial?'Apuração parcial · estimativas':'Classificação homologada'}</span></caption><colgroup><col class="fantasy-ranking-col-position"><col class="fantasy-ranking-col-name"><col class="fantasy-ranking-col-points"><col class="fantasy-ranking-col-wealth"><col class="fantasy-ranking-pitch-col"></colgroup><thead><tr>${sortHeading('position','#','',sort)}${sortHeading('username','Time e criador','',sort)}${sortHeading('points','Pontos',partial?'com parcial':'homologados',sort)}${sortHeading('wealth','Patrimônio',(partial?'estimado':'confirmado')+' · pastucas',sort)}<th scope="col" class="fantasy-ranking-pitch-cell"><span class="sr-only">Campinho</span></th></tr></thead><tbody>${rows.map(row=>{
    const position=partial?row.partial_position:row.official_position;
    const id=`fantasy-ranking-pitch-${encodeURIComponent(row.username)}`,open=pitch?.username===row.username;
    const identity=`<button type="button" class="cj-disclosure cj-control-icon-only fantasy-ranking-pitch-toggle" name="${esc('ranking-pitch-'+row.username)}" data-ranking-pitch="${esc(row.username)}" aria-expanded="${open}" aria-controls="${esc(id)}" aria-label="${open?'Recolher':'Ver'} campinho de ${esc(row.username)}">${controlChevron()}</button>`;
    const panel=open?`<section aria-label="Escalação congelada de ${esc(row.username)}"><h3>Escalação de ${esc(row.username)}</h3>${pitch.phase==='loading'?'<p role="status">Consultando escalação congelada…</p>':renderPublicPitch(pitch.lineup,pitch.scores)}</section>`:'';
    return `<tr${Number.isInteger(position)&&position>=1&&position<=3?` class="fantasy-ranking-leader" data-ranking-emphasis="${position}"`:''}><td class="fantasy-ranking-position"><span>${position??'—'}</span></td><th scope="row" class="fantasy-ranking-participant">${participantIdentity(row)}${partial&&position===null?'<small class="fantasy-player-note">Sem projeção disponível</small>':''}</th><td class="num fantasy-ranking-points"><strong>${num(partial?row.partial_points:row.official_points)}</strong></td><td class="num">${wealth(row)}</td><td class="fantasy-ranking-pitch-cell">${identity}</td></tr><tr id="${esc(id)}" class="fantasy-ranking-pitch-panel" ${open?'':'hidden'}><td colspan="5">${panel}</td></tr>`;
  }).join('')}</tbody></table>`);

}
export function initializeUserRanking(doc=document,load=loadFantasyPublicRanking,loadLineup=loadFantasyPublicLineup,loadScores=loadPitchRoundScores) {
  const mount=createFantasyMount(doc);
  const $=id=>doc.getElementById(id);let data=null,loading=false,active=false,order={key:'position',direction:'asc'},pitch=null,pitchRequest=0,pitchTimer;
  function render(){if(!mount.alive())return;if(data)replaceFantasyHtml($('fantasy-leaderboard'),renderUserRanking(data,$('ranking-mode').value,order,pitch));$('ranking-sort-reset').hidden=order.key==='position'&&order.direction==='asc';}
  function clearPitch(redraw=false){pitchRequest++;clearTimeout(pitchTimer);pitch=null;if(redraw)render();}
  mount.onDispose(()=>clearPitch());
  async function togglePitch(username){
    if(pitch?.username===username){clearPitch(true);return;}
    clearPitch();const request=pitchRequest,input={username,roundNumber:data.round_number};
    pitch={username,phase:'loading'};render();
    try{
      const result=validatePublicLineup(await loadLineup(input),input);
      if(!mount.alive()||request!==pitchRequest||!active||doc.hidden||data.round_number!==input.roundNumber)return;
      pitch={username,phase:'ready',lineup:result};render();
      if(result.status==='available')void loadScores(input.roundNumber).then(scores=>{if(mount.alive()&&request===pitchRequest&&pitch?.lineup===result&&Date.parse(result.expires_at)>Date.now()){pitch.scores=scores;render();}}).catch(()=>{});
      pitchTimer=setTimeout(()=>clearPitch(true),Math.max(0,Date.parse(result.expires_at)-Date.now()));
    }catch{if(mount.alive()&&request===pitchRequest){pitch={username,phase:'unavailable'};render();}}
  }
  async function refresh(){
    if(!mount.alive()||loading)return;clearPitch(true);loading=true;$('fantasy-ranking-refresh').disabled=true;
    $('fantasy-ranking-status').textContent='Consultando classificação…';
    try{const next=await load();if(!mount.alive())return;renderUserRanking(next);data=next;
      $('ranking-mode').querySelector('[value="partial"]').disabled=!data.partial;
      if(!data.partial)$('ranking-mode').value='official';
      render();$('fantasy-ranking-status').textContent=`Consulta: ${time(data.server_now)}. ${data.partial?'':'Sem apuração parcial disponível nesta rodada.'}`;
    }catch{if(mount.alive())$('fantasy-ranking-status').textContent='Ranking indisponível. Tente atualizar; nenhum resultado foi estimado sem fonte confirmada.';}
    finally{loading=false;if(mount.alive())$('fantasy-ranking-refresh').disabled=false;}
  }
  function changeOrder(next){order=sortState(next);render();$('ranking-sort-status').textContent=`Ordenação: ${sortLabels[order.key]}, ${order.direction==='asc'?'crescente':'decrescente'}. Posições do ranking preservadas.`;}
  if(!mount.alive())return {refresh,dispose:mount.dispose};
  mount.on($('fantasy-leaderboard'),'click',event=>{const button=event.target.closest('button[data-ranking-sort]');if(button)changeOrder({key:button.dataset.rankingSort,direction:order.key===button.dataset.rankingSort&&order.direction==='asc'?'desc':'asc'});const disclosure=event.target.closest('button[data-ranking-pitch]');if(disclosure&&data&&!loading)void togglePitch(disclosure.dataset.rankingPitch);});
  mount.on($('ranking-sort-reset'),'click',()=>{changeOrder({key:'position',direction:'asc'});$('ranking-mode').focus();});
  mount.on($('fantasy-leaderboard'),'error',event=>{if(event.target?.classList?.contains('fantasy-ranking-profile-image'))event.target.remove();else if(event.target?.classList?.contains('fantasy-pitch-avatar')&&!event.target.src.endsWith('/assets/icons/user.svg'))event.target.src='/assets/icons/user.svg';},true);
  mount.on($('ranking-mode'),'change',()=>clearPitch(true));mount.on($('fantasy-ranking-refresh'),'click',refresh);
  function setArea(area){active=area==='ranking';if(active)void refresh();else clearPitch(true);}
  mount.on(globalThis,'cj7:fantasy-area',event=>{if(event.detail.area==='ranking'&&!active)setArea('ranking');else if(event.detail.area!=='ranking')setArea(event.detail.area);});
  mount.interval(()=>{if(active&&!doc.hidden)void refresh();},60000);
  mount.on(doc,'visibilitychange',()=>{clearPitch(true);if(active&&!doc.hidden)void refresh();});
  mount.on(globalThis,'pagehide',()=>clearPitch(true));
  mount.on(globalThis,'pageshow',()=>{if(active&&!doc.hidden)void refresh();});
  setArea(new URL(globalThis.location.href).searchParams.get('area'));
  return{refresh,dispose:()=>{clearPitch();mount.dispose();}};
}
if(typeof document!=='undefined' && document.getElementById('ranking-mode'))initializeUserRanking();
