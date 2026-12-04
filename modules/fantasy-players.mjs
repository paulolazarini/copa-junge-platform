import {controlChevron} from './table-controls.mjs';
import {createFantasyMount} from './fantasy-mount.mjs';
import {loadFantasyPublicStats,loadFantasyAthleteProjection} from '../services/fantasy-public.js';
import {buildPlayerRows,filterPlayerRows} from './fantasy-public-model.mjs';
import {aggregateFantasyPopularity} from './fantasy-popularity.mjs';
import {buildRoundPreview} from './fantasy-round-preview.mjs';
import {formatTeamDisplay,getTeamLogo} from './fantasy-view.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = value => value===null ? '—' : value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const variation = (value,state) => value===null ? ['official','official-missing'].includes(state)?'Não disponível':'Aguardando homologação' : `${value>0?'+':''}${number(value)}`;
const status = row => ({official:row.rating===null?'Sem rating homologado':'Homologada','official-missing':'Dados homologados indisponíveis',partial:'Apuração parcial','confirmed-absent':'Ausência confirmada · parcial',pending:'Aguardando apuração','awaiting-game':'Aguardando jogo','awaiting-rating':'Aguardando rating'}[row.state]);
const time = value => new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value))+' (Brasília)';
const mapsHtml = maps => maps.length ? `<details><summary class="cj-disclosure">Mapas da parcial</summary><ul>${maps.map(m=>`<li>${esc(m.map.replace('de_',''))}: ${number(m.rating)} · <a href="${esc(m.source)}" target="_blank" rel="noopener noreferrer">Fonte</a></li>`).join('')}</ul></details>` : '';
function photo(row) {
  const image=globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.({player_key:row.playerKey,real_team:row.team});
  return image ? `<img class="fantasy-avatar" src="${esc(image.src)}" ${image.srcSet?`srcset="${esc(image.srcSet)}" sizes="36px"`:''} width="36" height="36" alt="" loading="lazy" decoding="async">` : '';
}
export function renderPlayersTable(rows, expanded = new Set()) {
  if(!rows.length) return '<p class="fantasy-empty">Nenhum jogador encontrado para estes filtros.</p>';
  return `<table class="fantasy-table fantasy-players-table"><caption>Jogadores · valores em pastucas e notas individuais da rodada selecionada</caption><thead><tr><th scope="col">Jogador / time</th><th scope="col" class="num">Valor na rodada</th><th scope="col" class="num">Pontuação</th><th scope="col">Valorização homologada</th><th scope="col">Δ estimado (Pastucas)</th><th scope="col">Valor projetado</th></tr></thead><tbody>${rows.map(row=>{
    const open=expanded.has(row.playerKey),id=`fantasy-player-history-${row.playerKey}`;
    return `<tr><th scope="row"><button type="button" class="fantasy-player-expand cj-disclosure" data-player-history="${esc(row.playerKey)}" aria-expanded="${open}" aria-controls="${esc(id)}">${photo(row)}<span class="cj-control-label"><strong>${esc(row.nickname)}</strong><small>${getTeamLogo(row.team)?`<img src="${esc(getTeamLogo(row.team))}" width="14" height="14" alt="">`:''}${esc(formatTeamDisplay(row.team))}</small><span class="fantasy-player-history-label">${open?'Ocultar':'Ver'} histórico por rodada</span></span>${controlChevron()}</button></th><td class="num">${number(row.price)}</td><td class="num"><strong>${number(row.rating)}</strong><small class="fantasy-player-note">${esc(status(row))}</small></td><td>${variation(row.variation,row.state)}</td><td>${row.estimatedVariation===null?'Aguardando':variation(row.estimatedVariation,row.state)}</td><td>${number(row.projectedPrice)}</td></tr>
    <tr id="${esc(id)}" class="fantasy-player-history" ${open?'':'hidden'}><td colspan="6"><table class="fantasy-table"><caption>Histórico de ${esc(row.nickname)}</caption><thead><tr><th scope="col">Rodada</th><th scope="col">Valor</th><th scope="col">Pontuação</th><th scope="col">Valorização</th><th scope="col">Δ estimado</th><th scope="col">Valor projetado</th><th scope="col">Apuração</th></tr></thead><tbody>${row.history.map(h=>`<tr><th scope="row">${h.round}</th><td>${number(h.price)}</td><td>${number(h.rating)}</td><td>${variation(h.variation,h.state)}</td><td>${h.estimatedVariation===null?'—':variation(h.estimatedVariation,h.state)}</td><td>${number(h.projectedPrice)}</td><td>${esc(status(h))}${h.maintenanceRating!==null?`<p>Preço base da estimativa: ${number(h.basePrice)} · Rating de manutenção: ${number(h.maintenanceRating)}</p>`:''}${h.reason?`<p>${esc(h.reason)}</p>`:''}${mapsHtml(h.maps)}</td></tr>`).join('')}</tbody></table></td></tr>`;
  }).join('')}</tbody></table>`;
}
export function renderPopularityTable(result) {
  if(!['ready','empty'].includes(result.status) || !result.rows.length) return `<p class="fantasy-empty">${esc({pending:'O ranking aparecerá após uma rodada fechar de fato.',empty:'Nenhuma escalação válida nesta rodada.',unavailable:'Agregados indisponíveis ou inconsistentes. Tente atualizar.'}[result.status])}</p>`;
  return `${result.status==='empty'?'<p class="fantasy-empty">Nenhuma escalação válida nesta rodada. Todos os jogadores elegíveis têm zero escalações.</p>':''}<table class="fantasy-table"><caption>Mais escalados · rodada ${result.roundNumber}</caption><thead><tr><th scope="col">Posição</th><th scope="col">Jogador</th><th scope="col">Escalações</th><th scope="col">Percentual</th></tr></thead><tbody>${result.rows.map(row=>`<tr><td>${row.position}</td><th scope="row">${esc(row.nickname)}</th><td>${row.picked} de ${result.validLineups}</td><td>${row.selectedPercent===null?'—':number(row.selectedPercent)+'%'}</td></tr>`).join('')}</tbody></table>`;
}

export function initializeFantasyPlayers(doc = document, load = loadFantasyPublicStats, request = globalThis.fetch.bind(globalThis), loadProjection = loadFantasyAthleteProjection) {
  const $=id=>doc.getElementById(id);
  const mount=createFantasyMount(doc);
  let data=null,partial=null,athletes=null,loading=false,lastArea=null,requestId=0;
  const expanded=new Set();
  function render() {
    if(!mount.alive()||!data)return;
    const selected=Number($('players-round').value)||data.current_round.number;
    try {
      const rows=filterPlayerRows(buildPlayerRows(data,partial,selected,athletes),{search:$('players-search').value,team:$('players-team').value,sort:$('players-sort').value});
      const target=$('fantasy-players-table'),focused=doc.activeElement?.dataset?.playerHistory;
      target.innerHTML=renderPlayersTable(rows,expanded);
      if(focused) [...target.querySelectorAll('[data-player-history]')].find(b=>b.dataset.playerHistory===focused)?.focus({preventScroll:true});
      const finalized=data.rounds.find(r=>r.number===selected)?.status==='FINALIZADA';
      const apuration=finalized?' · Homologada':athletes?.partial&&athletes.round_number===selected?` · Estimativa R${selected}: ${time(athletes.partial.collected_at)}`:partial?.round===selected?` · Parcial R${selected}: ${time(partial.collectedAt)}`:'';
      $('fantasy-players-summary').textContent=`${rows.length} jogadores · ${selected===data.current_round.number?'Rodada atual':'Rodada'} ${selected} · Consulta: ${time(data.server_now)}${apuration}`;
      const popularity=aggregateFantasyPopularity(data);
      $('fantasy-popularity-summary').textContent=popularity.roundNumber ? `Rodada ${popularity.roundNumber} · última rodada com mercado efetivamente fechado · ${popularity.validLineups} escalações válidas agregadas` : 'Nenhuma rodada com fechamento efetivo confirmado.';
      $('fantasy-popularity-table').innerHTML=renderPopularityTable(popularity);
    }catch{
      $('fantasy-players-table').innerHTML='<p class="fantasy-empty">Histórico indisponível por inconsistência na fonte.</p>';
    }
  }
  async function refresh() {
    if(!mount.alive()||loading)return;
    loading=true;const version=++requestId;
    $('fantasy-public-refresh').disabled=true;$('fantasy-public-refresh').setAttribute('aria-busy','true');
    $('fantasy-public-status').textContent='Consultando dados públicos…';
    try {
      const [next,preview,projection]=await Promise.all([load(),(async()=>{
        try{
          const urls=['/data/fantasy-round-preview-cj7-r1.json','/data/fantasy-cj7-v3.json','/data/player-identities.json'];
          const values=await Promise.all(urls.map(async url=>{const r=await request(url,{method:'GET',cache:'no-store',credentials:'omit'});if(!r.ok)throw new Error();return r.json();}));
          return buildRoundPreview(values[0],values[1].players,values[2]);
        }catch{return null;}
      })(),loadProjection().catch(()=>null)]);
      if(!mount.alive()||version!==requestId)return;
      buildPlayerRows(next,preview,next.current_round.number,projection); // Validate before replacing a previously good view.
      const selected=$('players-round').value,team=$('players-team').value;
      const followCurrent=!data || !selected || Number(selected)===data.current_round.number;
      data=next;partial=preview;athletes=projection;
      $('players-round').innerHTML=data.rounds.filter(r=>r.number<=data.current_round.number).sort((a,b)=>b.number-a.number).map(r=>`<option value="${r.number}">Rodada ${r.number}${r.number===data.current_round.number?' · atual':''}</option>`).join('');
      $('players-round').value=!followCurrent && data.rounds.some(r=>String(r.number)===selected&&r.number<=data.current_round.number)?selected:String(data.current_round.number);
      $('players-team').innerHTML='<option value="">Todos os times</option>'+[...new Set(data.players.map(p=>p.real_team))].sort().map(t=>`<option value="${esc(t)}">${esc(formatTeamDisplay(t))}</option>`).join('');
      if(data.players.some(p=>p.real_team===team))$('players-team').value=team;
      $('fantasy-public-status').textContent='Consulta pública atualizada; consulta automática a cada minuto enquanto esta aba estiver visível. Pontuações parciais não alteram preços ou resultados homologados.';
      render();
    }catch{
      if(!mount.alive())return;
      $('fantasy-public-status').textContent='Histórico e agregados indisponíveis. A fonte pública de leitura precisa estar disponível; tente atualizar.';
      if(!data){$('fantasy-players-summary').textContent='Valores atuais e histórico ainda não confirmados.';$('fantasy-popularity-summary').textContent='Agregados ainda não confirmados.';}
    }finally{loading=false;if(mount.alive()){$('fantasy-public-refresh').disabled=false;$('fantasy-public-refresh').setAttribute('aria-busy','false');}}
  }
  if(!mount.alive())return {refresh,render,dispose:mount.dispose};
  mount.on($('fantasy-players-filters'),'submit',e=>e.preventDefault());
  mount.on($('fantasy-players-filters'),'input',event=>{if(event.target.id==='players-search')render();});
  mount.on($('fantasy-players-filters'),'change',event=>{if(event.target.tagName==='SELECT')render();});
  mount.on($('fantasy-players-table'),'click',e=>{
    const button=e.target.closest('[data-player-history]');if(!button)return;
    const key=button.dataset.playerHistory;expanded.has(key)?expanded.delete(key):expanded.add(key);render();
  });
  mount.on($('fantasy-public-refresh'),'click',refresh);
  function setArea(area){
    if(!mount.alive())return;
    const active=['jogadores','populares'].includes(area);
    $('fantasy-public-controls').hidden=!active;
    if(active && (!data || lastArea!==area))void refresh();
    lastArea=area;
  }
  mount.on(globalThis,'cj7:fantasy-area',e=>setArea(e.detail.area));
  mount.interval(()=>{if(!doc.hidden && ['jogadores','populares'].includes(lastArea))void refresh();},60000);
  mount.on(globalThis,'pageshow',()=>{if(['jogadores','populares'].includes(lastArea))void refresh();});
  setArea(new URL(globalThis.location.href).searchParams.get('area'));
  return {refresh,render,dispose:mount.dispose};
}
if(typeof document!=='undefined' && document.getElementById('fantasy-jogadores'))initializeFantasyPlayers();
