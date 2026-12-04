import {demoPlayerDetails,demoMapKey} from '../services/cj7-demo-stats.mjs';
import {emptyEngineFlashes,engineFlashPlayerDetails,ENGINE_FLASH_LABEL,ENGINE_FLASH_EXPLANATION} from '../services/cj7-demo-engine-flashes.mjs';

const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = value => value == null ? 'N/D' : value.toLocaleString('pt-BR');
const metricLabels = {kills:'Kills', deaths:'Deaths', assists:'Assists'};

export function engineFlashPresentation(dataset, player, {loading=false,unavailable=false}={}) {
  const details=engineFlashPlayerDetails(dataset,player);
  return {total:details.expectedMaps ? number(details.total) : '0',
    coverage:`${details.coveredMaps}/${details.expectedMaps} mapas com medição`,
    status:!details.expectedMaps?'Sem medição atribuída neste recorte.':loading?'Contador do jogo em carregamento.':unavailable?'Contador do jogo indisponível; demais dados preservados.':`Contador do jogo: ${details.coveredMaps}/${details.expectedMaps} mapas no recorte.`,
    observations:new Map(details.observations.map(p=>[p.key,number(p.engineEnemiesFlashed)]))};
}

export function renderDemoDetails(dataset, player, roster, {unavailable = false, loading = false, headingLevel = 3,engineFlashes=emptyEngineFlashes(),engineLoading=false,engineUnavailable=false} = {}) {
  const details = demoPlayerDetails(dataset, player);
  const engine=engineFlashPresentation(engineFlashes,player,{loading:engineLoading,unavailable:engineUnavailable});
  const level = headingLevel === 2 ? 2 : 3;
  const names = new Map(roster.map(p=>[p.id,p.nickname]));
  const lead = !details.expectedMaps ? 'Sem participação no recorte. Zeros apenas de apresentação; nenhuma medição de demo foi atribuída.'
    : loading ? 'Análise de demos em carregamento. As estatísticas FACEIT já estão disponíveis.'
    : unavailable ? 'Complemento de demos indisponível. As estatísticas FACEIT permanecem disponíveis.'
    : !details.coveredMaps ? 'Nenhuma demo validada integrada para este recorte.'
    : `${details.coveredMaps}/${details.expectedMaps} mapas do jogador com demo validada neste recorte.`;
  return `<section class="stats-demo" data-demo-player="${escape(player.id)}" data-demo-heading="${level}"><h${level}>Análise de demos · fonte separada</h${level}>
    <p>${lead}${details.expectedMaps ? ' N/D significa dado indisponível; 0 significa zero observado.' : ''}</p>
    <dl class="stats-demo-totals">
      <div><dt title="${escape(ENGINE_FLASH_EXPLANATION)}">${ENGINE_FLASH_LABEL}</dt><dd><span data-engine-total>${engine.total}</span><small data-engine-coverage>${engine.coverage}</small></dd></div>
      <div><dt>Dano de utilitários · demo (HP)</dt><dd>${number(details.expectedMaps ? details.utilityDamage : 0)}<small>${details.coverage.utilityDamage}/${details.expectedMaps} mapas com medição</small></dd></div>
      <div><dt>Inimigos cegados — eventos</dt><dd>${number(details.expectedMaps ? details.enemiesFlashed : 0)}<small>${details.coverage.enemiesFlashed}/${details.expectedMaps} mapas com medição</small></dd></div>
    </dl><p>Totais exigem cobertura de todos os mapas jogados no recorte. Estes dados não substituem FACEIT nem entram na Pastola.</p>
    <p data-engine-status>${engine.status}</p><p>${escape(ENGINE_FLASH_EXPLANATION)}</p>
    ${details.expectedMaps && details.coverage.enemiesFlashed < details.expectedMaps ? '<p>Cegamentos por eventos indisponíveis em parte ou todos os mapas do recorte. O contador do jogo não é usado como substituto.</p>' : ''}
    ${details.records.map(record=>`<details class="stats-demo-map"><summary class="cj-disclosure">R${record.round} · ${escape(record.map.replace('de_',''))} · mapa ${record.mapIndex}</summary>
      <p>Inimigos cegados — contador do jogo: <span data-engine-map="${escape(demoMapKey(record))}">${engine.observations.get(demoMapKey(record)) || 'N/D'}</span> · Eventos de cegamento: ${number(record.enemiesFlashed)} ocorrências · Dano de utilitários: ${number(record.utilityDamage)} HP.</p>
      <p>Ocorrências de cegamento em adversários, com duração maior que ${number(record.definitions.blindThresholdSeconds)} s; não são jogadores únicos. Dano em HP de HE, molotov e incendiária contra adversários.</p>
      ${record.headToHead == null ? '<p>Head-to-head indisponível neste mapa.</p>' : `<div class="stats-demo-scroll" role="region" tabindex="0" aria-label="Head-to-head de ${escape(player.nickname)} no mapa ${record.mapIndex} ${escape(record.map)}; tabela com rolagem horizontal"><table class="stats-demo-duels"><caption>Head-to-head · adversários oficiais · kills e deaths neste mapa</caption><thead><tr><th scope="col">Adversário</th><th scope="col">Kills</th><th scope="col">Deaths</th></tr></thead><tbody>${record.headToHead.map(duel=>`<tr><th scope="row">${escape(names.get(duel.opponentSteamId64))}</th><td>${number(duel.kills)}</td><td>${number(duel.deaths)}</td></tr>`).join('')}</tbody></table></div><p>Apenas adversários oficiais; exclui teamkills, suicídios, mortes sem adversário e completes. Esta tabela pode não somar às kills/deaths totais do mapa.</p>`}
      ${record.conflicts.length ? `<p class="stats-demo-conflict"><strong>Divergência entre fontes; FACEIT preservada.</strong> ${record.conflicts.map(c=>`${metricLabels[c.metric]}: FACEIT ${number(c.faceit)}, demo ${number(c.demo)}`).join(' · ')}.</p>` : ''}
      <p class="stats-demo-provenance">Origem: demo · Parser ${escape(record.provenance.parser)} ${escape(record.provenance.parserVersion)} · Validação ${escape(record.provenance.validatedAt)}<br>SHA256: <code>${escape(record.provenance.demoSha256)}</code></p>
    </details>`).join('')}
  </section>`;
}
