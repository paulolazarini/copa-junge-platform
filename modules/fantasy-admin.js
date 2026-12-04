const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = value => Number(value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});

export function initializeFantasyAdmin(container,client,state,reload,feedback) {
  container.hidden=!state.is_admin;
  if (!state.is_admin || container.dataset.ready) return;
  container.dataset.ready='true';
  container.innerHTML=`<h3>Administração da Pastola · Edição CJ7</h3><p>Operações autorizadas pelo servidor, registradas e transacionais. Importe resultados estruturados antes de consultar a prévia. Nenhuma prévia publica pontos.</p><form id="fantasy-admin-form">
    <label>Rodada<select name="round" class="input">${state.rounds.map(round => `<option value="${Number(round.number)}">Rodada ${Number(round.number)}</option>`).join('')}</select></label>
    <label>Operação<select name="action" class="input"><option value="import">Importar resultados</option><option value="preview">Prévia de homologação</option><option value="settle">Homologar rodada</option><option value="correct">Corrigir e recalcular dependências</option><option value="eliminate">Aplicar eliminações</option><option value="open">Abrir próxima rodada</option><option value="reschedule">Reagendar antes do primeiro jogo</option><option value="configure">Configurar faixa de detecção de erro</option><option value="configure_matches">Definir confrontos dos playoffs</option><option value="lock">Fechar mercado no deadline</option></select></label>
    <label>Dados estruturados JSON<textarea name="payload" rows="9" aria-describedby="fantasy-import-help" spellcheck="false">{}</textarea></label>
    <p id="fantasy-import-help">Importação: objeto matches com todos os confrontos da rodada. Cada confronto informa match_key, faceit_id real, status played ou cancelled, reason e records. Use rating_rule faceit-series-v1 e source_url do scoreboard FACEIT. Cada registro informa player_key, granularity serie e o rating oficial de Todos os mapas. Mapas ficam somente em map_details para auditoria. Sem agregado oficial, mantenha pendente. Ausências confirmadas entram em absent_players com player_key e reason, sem registro de rating: zero ponto e preço congelado. Configure rating_min e rating_max antes da primeira abertura. Playoffs exigem matches com match_key, team_a e team_b homologados.</p>
    <p>Reagendamento usa first_game_at em ISO com offset ou Z. Eliminação usa teams com os nomes oficiais dos times reais. A abertura da próxima rodada é sempre uma ação administrativa explícita.</p>
    <label>Chave idempotente<input name="key" required maxlength="100" autocomplete="off"></label>
    <label>Justificativa<input name="reason" required maxlength="500" autocomplete="off"></label>
    <button type="submit">Executar no servidor</button><p id="fantasy-admin-message" role="status"></p>
  </form><div id="fantasy-admin-preview"></div>`;
  const form=container.querySelector('form'), message=container.querySelector('#fantasy-admin-message'), preview=container.querySelector('#fantasy-admin-preview');
  let busy=false;
  form.addEventListener('change',event => { if (event.target.matches('[name="round"],[name="action"]')) preview.replaceChildren(); });
  form.addEventListener('submit',async event => {
    event.preventDefault(); if (busy) return;
    preview.replaceChildren();
    const fields=new FormData(form), action=fields.get('action'), button=form.querySelector('button');
    try {
      const payload=JSON.parse(fields.get('payload'));
      if (!payload || typeof payload!=='object') throw new Error('Informe um objeto ou lista JSON.');
      busy=true; button.disabled=true; message.textContent='Executando no servidor…';
      const result=action==='lock'?await client.rpc('fantasy_lock',{p_round:Number(fields.get('round'))}):await client.rpc('fantasy_admin',{p_action:action,p_round:Number(fields.get('round')),p_payload:payload,p_key:fields.get('key'),p_reason:fields.get('reason')});
      if (action==='preview') {
        const data=result.preview || result;
        const players=data.players || data.results || [], scores=data.scores || [], ranking=data.ranking || [];
        preview.innerHTML=`<h4>Prévia · sem alteração oficial</h4>${data.complete===false?'<p>Rodada incompleta: homologação bloqueada.</p>':''}<div class="fantasy-table-wrap" role="region" aria-label="Tabela de jogadores da prévia de homologação" tabindex="0"><table class="fantasy-table"><caption>Ratings e valorização</caption><thead><tr><th>Jogador</th><th>Rating da série</th><th>Preço anterior</th><th>Preço novo</th><th>Variação</th></tr></thead><tbody>${players.map(p => `<tr><td>${esc(p.nickname || p.player_key)}</td><td>${num(p.rating)}</td><td>${num(p.old_price ?? p.price_before)}</td><td>${num(p.new_price ?? p.price)}</td><td>${num(p.variation)}</td></tr>`).join('')}</tbody></table></div><h4>Pontos, capitão e patrimônio</h4><ul>${scores.map(s => `<li>${esc(s.username)} · ${s.captain_nickname?`Capitão ${esc(s.captain_nickname)} 2x`:'Escalação incompleta'} · ${num(s.points)} pontos · Saldo ${num(s.balance)} · Elenco ${num(s.roster_value)} · Patrimônio ${num(s.patrimony)} pastucas</li>`).join('')}</ul><h4>Ranking projetado</h4><ol>${ranking.map(r => `<li>${Number(r.position)} · ${esc(r.username)} · ${num(r.points)} pontos · ${num(r.patrimony)} pastucas</li>`).join('')}</ol>`;
        message.textContent='Prévia calculada. Verifique ratings, capitães, preços e ranking antes de homologar.';
      } else { await reload(); message.textContent='Operação concluída pelo servidor. Retry com a mesma chave preserva idempotência.'; feedback('Operação administrativa concluída.'); }
    } catch(error) { message.textContent=error.message; }
    finally { busy=false; button.disabled=false; }
  });
}
