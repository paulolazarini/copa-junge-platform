import {controlChevron,sortControlContent} from './table-controls.mjs';
import {statsRows,displayMetric,METRICS} from '../services/cj7-stats.mjs';
import {applyFaceitStats} from '../services/cj7-faceit-stats.mjs';
import {statsViewFromUrl,statsViewUrl} from './cj7-stats-view.mjs';
import {statsPlayerHref} from './cj7-stats-profile.mjs';
import {setStatsPlayerExpanded} from './cj7-stats-disclosure.mjs';
import {emptyDemoStats,normalizeDemoStats} from '../services/cj7-demo-stats.mjs';
import {renderDemoDetails,engineFlashPresentation} from './cj7-demo-stats-view.mjs';
import {emptyEngineFlashes,normalizeEngineFlashes} from '../services/cj7-demo-engine-flashes.mjs';
import {teamLogo} from './pickem-core.mjs';
import {renderIconHTML} from './icons.js';
import './cj7-player-photos.js';
const $=id=>document.getElementById(id);
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={matches:'Partidas',maps:'Mapas',rating:'Rating FACEIT médio',kills:'Kills',deaths:'Deaths',assists:'Assists',kd:'KDR',adr:'ADR',hsPercent:'HS%',mvpRounds:'MVPs de rounds',firstKills:'FK',firstDeaths:'FD',enemiesFlashed:'Inimigos cegados',utilityDamage:'Dano de utilitários (HP)'};
const tips={enemiesFlashed:'Total de ocorrências de inimigos cegados, não jogadores únicos. N/D para quem jogou quando a fonte não informar.',utilityDamage:'Dano total causado por utilitários, em pontos de vida (HP), não média por round. N/D para quem jogou quando a fonte não informar.',kd:'Kill/death ratio = soma kills / soma deaths. Com deaths = 0, N/D para quem jogou quando a fonte não informar.',mvpRounds:'Quantidade de rounds em que foi MVP, somada dos mapas. Campo mvps da fonte; não é MVP da rodada de campeonato nem pontuação Pastola.',firstKills:'First Kills: primeiras eliminações dos rounds. N/D para quem jogou quando a fonte não informar.',firstDeaths:'First Deaths: primeiras mortes dos rounds. N/D para quem jogou quando a fonte não informar.',matches:'Salas FACEIT/MD2 distintas com participação neste recorte. Uma MD2 com 2 mapas jogados = 1 Partida e 2 Mapas.',maps:'Mapas com participação neste recorte',rating:'Média aritmética do FACEIT Rating oficial das partidas disputadas no recorte. Cada MD2 usa Todos os mapas; filtro de mapa usa o rating oficial do mapa. N/D se faltar nota oficial em alguma partida.',adr:'ADR ponderado por rounds',hsPercent:'Aproximado: soma (HS% do mapa × kills) / soma kills. A fonte fornece percentuais arredondados, sem headshots absolutos.'};
const mapName=name=>name.replace('de_','').replace(/^./,s=>s.toUpperCase());
const format=(row,key)=>{const n=displayMetric(row,key);return n==null?'N/D':n.toLocaleString('pt-BR',{minimumFractionDigits:['rating','kd'].includes(key)?2:['adr','hsPercent'].includes(key)?1:0,maximumFractionDigits:['rating','kd'].includes(key)?2:1});};
const DEFAULT_SORT='rating';
const state={direction:'desc',view:statsViewFromUrl(window.location.href)};
let dataset;
let demoDataset=emptyDemoStats();
let demosUnavailable=false;
let demosLoading=true;
let engineFlashes=emptyEngineFlashes();
let engineLoading=true;
let engineUnavailable=false;
const CARD_PRIMARY_METRICS=['matches','maps','rating','kills','kd','adr'];
const TABLE_PRIMARY_METRICS=['matches','maps','rating','kills','deaths','assists','kd','adr','hsPercent'];
const ADVANCED_METRICS=['mvpRounds','firstKills','firstDeaths','enemiesFlashed','utilityDamage'];
const CARD_EXTRA_METRICS=['deaths','assists','hsPercent'];
const metricList=(p,keys)=>`<dl>${keys.map(k=>`<div${state.view==='team'?' class="cj7-team-stat"':''}><dt ${k==='hsPercent'?'aria-describedby="stats-hs-method"':k==='matches'?'aria-describedby="stats-matches-method"':''} title="${escape(tips[k]||labels[k])}">${labels[k]}</dt><dd>${format(p,k)}</dd></div>`).join('')}</dl>`;
function filters(){return {...state,query:$('stats-query').value,team:$('stats-team').value,round:$('stats-round').value,map:$('stats-map').value,sort:$('stats-sort').value,played:$('stats-played').checked};}
const teamBadge=p=>`<span class="stats-team-badge" aria-hidden="true">${renderIconHTML('shield')}${teamLogo(p.teamId)?`<img src="${escape(teamLogo(p.teamId))}" alt="" width="28" height="28" loading="lazy">`:''}</span>`;
const teamWatermark=p=>teamLogo(p.teamId)?`<img class="stats-team-watermark" src="${escape(teamLogo(p.teamId))}" alt="" aria-hidden="true" width="220" height="220" loading="lazy">`:'';
function person(p,card=false){
 const photo=(card?window.CJ7PlayerPhotos.getCJ7PlayerPhoto(p):p.photo)||p.photo||'/assets/CJL-logo-color-s1.png';
 const portrait=`<img class="stats-portrait" src="${escape(photo)}" width="${card?80:44}" height="${card?80:52}" alt="" loading="lazy">`;
 return `<div class="stats-person">${card?`<span class="stats-portrait-frame cj7-team-portrait" data-team-id="${escape(p.teamId||'')}">${portrait}</span>`:portrait}<div${card?' class="stats-person-meta"':''}><div class="stats-name-team"><a class="stats-player-link" href="${escape(statsPlayerHref(p))}">${escape(p.nickname)}</a><small>${escape(p.team)}</small></div>${card?teamBadge(p):''}${!p.hasParticipation?'<small class="stats-no-participation">Sem participação no recorte</small>':''}</div></div>`;
}
function expandButton(p){return `<button id="expand-player-${escape(p.id)}" class="stats-expand-button cj-disclosure cj-control-icon-only" type="button" data-expand-player="${escape(p.id)}" data-player-name="${escape(p.nickname)}" aria-expanded="false" aria-controls="detail-${escape(p.id)}" aria-label="Mostrar detalhes de ${escape(p.nickname)}">${controlChevron()}</button>`;}
function rememberFilters(){
 const {view,...snapshot}=filters();
 const previous=window.history.state;
 window.history.replaceState({...((previous && typeof previous==='object')?previous:{}),cj7Stats:snapshot},'',window.location.href);
}
function syncDirection(){const asc=state.direction==='asc';$('stats-direction').textContent=asc?'Crescente':'Decrescente';$('stats-direction').setAttribute('aria-label',asc?'Ordem crescente; ativar ordem decrescente':'Ordem decrescente; ativar ordem crescente');}
function restoreFilters(){
 const saved=window.history.state?.cj7Stats;
 if(!saved || typeof saved!=='object')return;
 $('stats-query').value=typeof saved.query==='string'?saved.query:'';
 for(const key of ['team','round','map','sort']){const input=$(`stats-${key}`);if([...input.options].some(option=>option.value===saved[key]))input.value=saved[key];}
 $('stats-played').checked=saved.played===true;
 state.direction=saved.direction==='asc'?'asc':'desc';syncDirection();
}
function teamHeading(name,id){
 const logo=teamLogo(id);
 return `<h2 class="stats-team-heading cj7-team-title" data-cj7-team="${escape(id||'')}">${logo?`<img src="${escape(logo)}" width="40" height="40" alt="" aria-hidden="true" loading="lazy">`:''}<span>${escape(name)}</span></h2>`;
}
function seriesHistory(p){return [...new Set(p.records.map(r=>r.matchId))].map(id=>{const match=dataset.matches.find(m=>m.matchId===id),rating=match.seriesRatings?.find(r=>r.playerId===p.id)?.rating;return `<p><a href="${escape(match.ratingSource?.url||match.faceitUrl)}" target="_blank" rel="noopener noreferrer">R${match.round} · ${escape(match.teams.join(' × '))}</a> · FACEIT Rating da MD2 (Todos os mapas): <strong>${rating==null?'Pendente':format({rating,hasParticipation:true},'rating')}</strong></p>`;}).join('');}
function history(p){return p.records.length?`<div>${seriesHistory(p)}<ul>${p.records.map(r=>`<li><a href="${escape(r.faceitUrl)}" target="_blank" rel="noopener noreferrer">R${r.round} · ${mapName(r.map)} · ${r.score.join('–')}</a> · ${escape(r.teams.join(' × '))}<br>${r.kills??'N/D'} K / ${r.deaths??'N/D'} D / ${r.assists??'N/D'} A · Rating FACEIT ${r.rating??'N/D'} · ADR ${r.adr??'N/D'} · MVPs de rounds ${r.mvpRounds??'N/D'} · FK ${r.firstKills??'N/D'} · FD ${r.firstDeaths??'N/D'}<br>Inimigos cegados: ${r.enemiesFlashed??'N/D'} ocorrências · Dano de utilitários: ${r.utilityDamage??'N/D'} HP</li>`).join('')}</ul></div>`:'<p>Sem participação registrada neste recorte. Os zeros são apenas de apresentação.</p>';}
function demoSection(p,level=3){return renderDemoDetails(demoDataset,p,dataset.roster,{unavailable:demosUnavailable,loading:demosLoading,headingLevel:level,engineFlashes,engineLoading,engineUnavailable});}
function advancedSummary(p,level=3){return `<section class="stats-advanced"><h${level}>Estatísticas avançadas · totais no recorte</h${level}>${metricList(p,ADVANCED_METRICS)}<p>Totais exigem dados em todos os mapas do recorte. Para quem jogou, N/D significa indisponível; não significa zero observado.</p></section>${demoSection(p,level)}`;}
function demoCoverageText(){
  const fmtDate=(d)=>{if(!d)return '';try{const dt=new Date(d);if(!isNaN(dt.getTime()))return dt.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});}catch{}return d;};
  return demosLoading?'Demos: carregando complemento':demosUnavailable?'Complemento de demos indisponível':demoDataset.maps.length?`Demos validadas: ${demoDataset.maps.length}/${dataset.matches.reduce((n,m)=>n+m.maps.length,0)} mapas · atualizado em ${fmtDate(demoDataset.updatedAt)} · ${engineLoading?'Contador do jogo: carregando':engineUnavailable?'Contador do jogo indisponível':`Contador do jogo: ${engineFlashes.maps.length}/${demoDataset.maps.length} mapas`}`:'Demos: aguardando dataset validado';
}
function renderCoverage(){
 const maps=dataset.matches.reduce((n,m)=>n+m.maps.length,0);
 $('stats-coverage').textContent=`Cobertura parcial: ${dataset.matches.length} MD2 · ${maps} mapas · ${statsRows(dataset).filter(p=>p.hasParticipation).length}/30 participantes · atualizado em ${new Date(dataset.updatedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} (Brasília) · ${demoCoverageText()}`;
 if($('stats-demo-source'))$('stats-demo-source').textContent=`${demoCoverageText()}. Fonte independente da FACEIT; definições, SHA256 e divergências ficam na expansão por mapa.`;
}
async function loadDemos(){
 try{const response=await fetch('/data/cj7-demo-stats.json');if(!response.ok)throw new Error('Demo indisponível');demoDataset=normalizeDemoStats(await response.json(),dataset);}catch{demosUnavailable=true;engineLoading=false;engineUnavailable=true;}
 demosLoading=false;
 // Refresh only the complement: preserve open FACEIT details, filters and focused controls.
 const rows=new Map(statsRows(dataset,filters()).map(p=>[p.id,p]));
 document.querySelectorAll('[data-demo-player]').forEach(section=>{const p=rows.get(section.dataset.demoPlayer);if(p)section.outerHTML=demoSection(p,Number(section.dataset.demoHeading));});
 renderCoverage();
 if(!demosUnavailable)void loadEngineFlashes();
}
async function loadEngineFlashes(){
 try{const response=await fetch('/data/cj7-demo-engine-flashes.json');if(!response.ok)throw new Error('Contador indisponível');engineFlashes=normalizeEngineFlashes(await response.json(),dataset,demoDataset);}catch{engineUnavailable=true;}
 engineLoading=false;
 const rows=new Map(statsRows(dataset,filters()).map(p=>[p.id,p]));
 // Patch text only so an open map and its focused summary survive the optional fetch.
 document.querySelectorAll('[data-demo-player]').forEach(section=>{
  const p=rows.get(section.dataset.demoPlayer);if(!p)return;
  const value=engineFlashPresentation(engineFlashes,p,{loading:engineLoading,unavailable:engineUnavailable});
  for(const [selector,text] of [['[data-engine-total]',value.total],['[data-engine-coverage]',value.coverage],['[data-engine-status]',value.status]]){const node=section.querySelector(selector);if(node)node.textContent=text;}
  section.querySelectorAll('[data-engine-map]').forEach(node=>{node.textContent=value.observations.get(node.dataset.engineMap) || 'N/D';});
 });
 renderCoverage();
}
function render(){
 const rows=statsRows(dataset,filters());
 rememberFilters();
 $('stats-result-count').textContent=`${rows.length} de 30 jogadores oficiais · ${rows.filter(p=>p.hasParticipation).length} com participação no recorte`;
 const output=$('stats-output');
 output.setAttribute('aria-busy','false');
 if(!rows.length){output.innerHTML='<p>Nenhum jogador encontrado. Ajuste ou limpe os filtros.</p>';return;}
 if(state.view==='table'){
 output.innerHTML=`<div class="stats-scroll" role="region" aria-label="Estatísticas dos jogadores; tabela com rolagem horizontal" tabindex="0"><table class="stats-table"><caption>Desempenho CJ7 · o nome abre o perfil; a seta no fim da linha abre detalhes. Métricas avançadas e histórico ficam na expansão do jogador.</caption><colgroup><col class="stats-col-player">${TABLE_PRIMARY_METRICS.map(()=>'<col class="stats-col-metric">').join('')}<col class="stats-col-detail"></colgroup><thead><tr><th scope="col">Jogador / time</th>${TABLE_PRIMARY_METRICS.map(key=>`<th scope="col" ${key===filters().sort?`aria-sort="${state.direction==='asc'?'ascending':'descending'}"`:''}><button class="cj-sort-button" type="button" data-sort="${key}" ${key==='hsPercent'?'aria-describedby="stats-hs-method"':key==='matches'?'aria-describedby="stats-matches-method"':''} title="${escape(tips[key]||labels[key])}">${sortControlContent(labels[key])}</button></th>`).join('')}<th scope="col"><span class="sr-only">Detalhes</span></th></tr></thead><tbody>${rows.map(p=>`<tr><th scope="row">${person(p)}</th>${TABLE_PRIMARY_METRICS.map(k=>`<td class="${k==='rating'?'stats-rating':''}">${format(p,k)}</td>`).join('')}<td>${expandButton(p)}</td></tr><tr class="stats-detail" id="detail-${escape(p.id)}" hidden><td colspan="${TABLE_PRIMARY_METRICS.length+2}"><div class="stats-detail-toolbar"><h2 data-detail-title tabindex="-1">Detalhes de ${escape(p.nickname)}</h2><button class="btn btn-secondary" type="button" data-close-player="${escape(p.id)}">Recolher detalhes de ${escape(p.nickname)}</button></div>${advancedSummary(p,3)}<h3>Histórico por mapa · valores da fonte</h3>${history(p)}</td></tr>`).join('')}</tbody></table></div>`;
 }else{
 output.innerHTML=[...new Set(rows.map(p=>p.team))].sort().map(team=>`<section aria-label="${escape(team)}">${teamHeading(team,rows.find(p=>p.team===team).teamId)}<div class="stats-team-grid">${rows.filter(p=>p.team===team).map(p=>`<article class="stats-player-card" data-cj7-team="${escape(p.teamId||'')}">${teamWatermark(p)}${person(p,true)}${metricList(p,CARD_PRIMARY_METRICS)}<details class="stats-card-extra"><summary class="cj-disclosure">Mais estatísticas</summary><h3>Totais e precisão</h3>${metricList(p,CARD_EXTRA_METRICS)}${advancedSummary(p)}</details><details><summary class="cj-disclosure">Mapas de ${escape(p.nickname)}</summary>${history(p)}</details></article>`).join('')}</div></section>`).join('');
 }
 output.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{if(img.matches('.stats-team-watermark,.stats-team-badge img,.stats-team-heading img'))img.remove();else img.src='/assets/CJL-logo-color-s1.png';},{once:true}));
 output.setAttribute('aria-busy','false');
}
function setView(view,push=false){
 if(push && view!==state.view)window.history.pushState(window.history.state,'',statsViewUrl(window.location.href,view));
 state.view=view;
 $('stats-team-view').setAttribute('aria-pressed',String(view==='team'));
 $('stats-table-view').setAttribute('aria-pressed',String(view==='table'));
 if(dataset)render();
}
async function init(){try{
 const header=document.querySelector('.portal-header');
 if(header && typeof ResizeObserver !== 'undefined')new ResizeObserver(()=>document.documentElement.style.setProperty('--stats-header-clearance',`${header.getBoundingClientRect().height+16}px`)).observe(header);
 const response=await fetch('/data/cj7-stats.json');if(!response.ok)throw new Error('Falha ao carregar');dataset=await response.json();
 try{
  const extRes=await fetch('/data/cj7-faceit-stats.json');
  if(extRes.ok)dataset=applyFaceitStats(dataset,await extRes.json());
 }catch{}
 renderCoverage();
 for(const team of [...new Set(dataset.roster.map(p=>p.team))].sort())$('stats-team').add(new Option(team,team));
 for(const round of [...new Set(dataset.matches.map(m=>m.round))].sort((a,b)=>a-b))$('stats-round').add(new Option(`Rodada ${round}`,round));
 for(const map of [...new Set(dataset.matches.flatMap(m=>m.maps.map(m=>m.name)))].sort())$('stats-map').add(new Option(mapName(map),map));
 for(const key of METRICS)$('stats-sort').add(new Option(labels[key],key));$('stats-sort').value=DEFAULT_SORT;
 $('stats-sources').innerHTML=dataset.matches.map(m=>`<div class="stats-source"><a href="${escape(m.faceitUrl)}" target="_blank" rel="noopener noreferrer">R${m.round} · ${escape(m.teams.join(' × '))}</a><p>${m.maps.map(map=>`${mapName(map.name)} ${map.score.join('–')}`).join(' · ')} · <a href="${escape(m.source)}" target="_blank" rel="noopener noreferrer">Demais métricas · StatsCJ</a>${m.ratingSource?.kind==='faceit-public-scoreboard'?` · <a href="${escape(m.ratingSource.url)}" target="_blank" rel="noopener noreferrer">Rating oficial FACEIT</a> · observado em ${escape(m.ratingSource.observedAt)}`:' · Rating oficial ainda indisponível'}${m.extendedSource?.url?` · <a href="${escape(m.extendedSource.url)}" target="_blank" rel="noopener noreferrer">Scoreboard estendido FACEIT</a> · verificado em ${escape(m.extendedSource.observedAt)}`:''}</p></div>`).join('');
 $('stats-sources').insertAdjacentHTML('beforeend','<div class="stats-source"><p id="stats-demo-source"></p></div>');
 renderCoverage();
 for(const id of ['stats-query','stats-team','stats-round','stats-map','stats-sort','stats-played'])$(id).addEventListener(id==='stats-query'?'input':'change',render);
 $('stats-direction').addEventListener('click',()=>{state.direction=state.direction==='desc'?'asc':'desc';syncDirection();render();});
 for(const [id,view] of [['stats-team-view','team'],['stats-table-view','table']])$(id).addEventListener('click',()=>setView(view,true));
 window.addEventListener('popstate',()=>{restoreFilters();setView(statsViewFromUrl(window.location.href));});
 $('stats-reset').addEventListener('click',()=>{for(const id of ['stats-query','stats-team','stats-round','stats-map'])$(id).value='';$('stats-played').checked=false;$('stats-sort').value=DEFAULT_SORT;state.direction='desc';syncDirection();render();});
 $('stats-output').addEventListener('click',event=>{const sort=event.target.closest('[data-sort]');if(sort){const key=sort.dataset.sort;if($('stats-sort').value===key)$('stats-direction').click();else{$('stats-sort').value=key;render();}document.querySelector(`[data-sort="${key}"]`)?.focus();}const player=event.target.closest('[data-expand-player]');if(player){const detail=$(`detail-${player.dataset.expandPlayer}`);setStatsPlayerExpanded(player,detail,detail.hidden);}const close=event.target.closest('[data-close-player]');if(close)setStatsPlayerExpanded($(`expand-player-${close.dataset.closePlayer}`),$(`detail-${close.dataset.closePlayer}`),false);});
 restoreFilters();
 setView(statsViewFromUrl(window.location.href));
 document.querySelector('.stats-controls').inert=false;
 void loadDemos();
 }catch(error){$('stats-coverage').textContent='Estatísticas indisponíveis no momento. Recarregue a página para tentar novamente.';$('stats-output').setAttribute('aria-busy','false');document.querySelector('.stats-controls').hidden=true;}}
void init();
