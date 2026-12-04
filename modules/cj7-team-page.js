import {CJ7_GROUP_MATCHES,CJ7_PLAYOFFS,CJ7_TEAMS,teamName,teamLogo,teamCaptain} from './pickem-core.mjs';
import {normalizeNickname as normalize,teamAnalysis} from './cj7-team-analysis.mjs';
import {matchupAnalysis} from './cj7-matchup-analysis.mjs';
import './cj7-anthems.js';

const root = document.getElementById('cj7-team-page');
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = (value,digits=2) => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value).toLocaleString('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : 'Não disponível';
const dateTime = value => new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
const validUrl = value => /^https:\/\//.test(String(value || '')) ? String(value) : '';

function metricList(entries) {
  return `<dl class="cj7-player-stats">${entries.map(([label,value]) => `<div class="cj7-team-stat"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
const percent = value => value == null ? 'Não disponível' : `${number(value,1)}%`;
const count = value => number(value,0);
const bulletList = values => values?.length ? `<ul>${values.map(value => `<li>${esc(value)}</li>`).join('')}</ul>` : '<p>Não disponível nesta fonte.</p>';

function getMapKey(mapIdOrName) {
  if (!mapIdOrName) return 'de_dust2';
  const clean = String(mapIdOrName).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.includes('ancient')) return 'de_ancient';
  if (clean.includes('anubis')) return 'de_anubis';
  if (clean.includes('cache')) return 'de_cache';
  if (clean.includes('dust')) return 'de_dust2';
  if (clean.includes('inferno')) return 'de_inferno';
  if (clean.includes('mirage')) return 'de_mirage';
  if (clean.includes('nuke')) return 'de_nuke';
  return 'de_dust2';
}

function getMapIcon(mapIdOrName) {
  return `/assets/maps/${getMapKey(mapIdOrName)}.png`;
}

function getMapBg(mapIdOrName) {
  return `/assets/maps/bgs/${getMapKey(mapIdOrName)}.jpg`;
}

function getMatchResult(fixture) {
  return globalThis.CJ7MatchResults?.resultForFixture?.(fixture) || null;
}

function scoreForTeam(result, teamId) {
  if (!result) return null;
  const score = globalThis.CJ7MatchResults?.seriesScore?.(result);
  if (!score) return null;
  return result.teamA === teamId ? score.teamA : score.teamB;
}

function mapScoreForTeam(map, result, teamId) {
  return result.teamA === teamId
    ? `${map.teamAScore}–${map.teamBScore}`
    : `${map.teamBScore}–${map.teamAScore}`;
}

function playerCard(player, team) {
  const stat = player.scout;
  const captain = Boolean(player.is_captain) || (team?.captain && normalize(player.nickname) === normalize(team.captain)) || (player.captain && normalize(player.nickname) === normalize(player.captain)) || normalize(player.nickname) === normalize(player.real_team);
  const stats = stat?.statsCJ || {};
  const tactical = stat?.tactical || {};
  const review = stat?.tacticalReview;
  const photo = globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
  const avatar = photo?.src || validUrl(player.avatar || stat?.avatar);
  const provenance = stat?.matchProvenance;
  return `<article class="cj7-player-card ${captain ? 'is-captain' : ''}">
    <header class="cj7-player-head">${avatar ? `<span class="cj7-team-portrait"><img src="${esc(avatar)}" ${photo?`srcset="${esc(photo.srcSet)}" sizes="80px"`:''} alt="" width="80" height="80" loading="lazy" decoding="async" onerror="this.hidden=true"></span>` : `<span class="cj7-player-initial cj7-team-portrait" aria-hidden="true">${esc(player.nickname.slice(0,1).toUpperCase())}</span>`}<div><span class="cj7-player-pot">${captain ? 'CAPITÃO' : `POTE ${esc(player.pot)}`}</span><h3>${esc(player.nickname)}</h3><p>${esc(stat?.playstyle?.archetype || 'Arquétipo não disponível')}</p></div></header>
    ${metricList([
      ['PR oficial',number(player.pr,3)],['FACEIT Elo',count(stat?.faceit?.elo)],['Nível FACEIT',count(stat?.faceit?.level)],
      ['Rating',number(stats.rating)],['ADR',number(stats.adr,1)],['Win rate',percent(stats.winRate)],
      ['K/D',number(stats.kd)],['HS',percent(stats.headshotPercentage)],['Partidas CJ',count(stats.matchesPlayed)],
    ])}
    ${!stat ? '<p>Scout indisponível para este jogador.</p>' : `<details class="cj7-player-detail"><summary class="cj-disclosure">Estatísticas e mapas de ${esc(player.nickname)}</summary>
      ${metricList([
        ['Vitórias',count(stats.wins)],['Derrotas',count(stats.losses)],['K/R',number(stats.kr)],
        ['Kills/jogo',number(stats.kills,1)],['Mortes/jogo',number(stats.deaths,1)],['Assist./jogo',number(stats.assists,1)],
        ['Ranking CJ',count(stats.position)],['Pontos CJ',count(stats.rankingPoints)],['Pico de pontos',count(stats.peakRankingPoints)],
        ['Sequência atual',count(stats.currentStreak)],['Maior sequência',count(stats.longestWinStreak)],['Temporadas',count(stats.activeSeasonsCount)],
        ['First kills',count(tactical.firstKills)],['First deaths',count(tactical.firstDeaths)],['Duelos ganhos',percent(tactical.firstKillRate)],
        ['Clutches ganhos',count(tactical.clutchWins)],['Tentativas clutch',count(tactical.clutchAttempts)],['Clutch WR',percent(tactical.clutchRate)],
        ['1v1 ganhos',count(tactical.clutch1v1)],['Tentativas 1v1',count(tactical.clutch1v1Attempts)],['Conversão 1v1',tactical.clutch1v1Attempts > 0 ? percent(tactical.clutch1v1/tactical.clutch1v1Attempts*100) : 'Não disponível'],
        ['Dano utilitário',count(tactical.utilityDamage)],['Flashes eficientes',count(tactical.flashSuccesses)],['Dano util./jogo',stats.matchesPlayed > 0 && tactical.utilityDamage != null ? number(tactical.utilityDamage/stats.matchesPlayed,1) : 'Não disponível'],
        ['Flashes/jogo',stats.matchesPlayed > 0 && tactical.flashSuccesses != null ? number(tactical.flashSuccesses/stats.matchesPlayed,1) : 'Não disponível'],
        ['País',stat.country?.toUpperCase() || 'Não disponível'],['Jogos nos mapas',count(stat.mapPoolSummary?.totalMatches)],['V / D nos mapas',`${count(stat.mapPoolSummary?.wins)} / ${count(stat.mapPoolSummary?.losses)}`],['WR nos mapas',percent(stat.mapPoolSummary?.winRate)],
        ['Pentakills',count(tactical.pentaKills)],['Kills de faca',count(tactical.knifeKills)],['Preço na escalação',number(player.price,1)],
      ])}
      <h4>Estilo e custo-benefício</h4><p>${esc(stat.playstyle?.archetypeDesc || 'Descrição não disponível.')}</p>
      <p>${esc(stat.costBenefit?.status || 'Custo-benefício não disponível')} · diferença rating/PR: ${number(stat.costBenefit?.diff,3)}</p>
      <h4>Forças</h4>${bulletList(stat.playstyle?.strengths)}<h4>Pontos de atenção</h4>${bulletList(stat.playstyle?.weaknesses)}
      <h4>Mapas individuais</h4><div class="cj7-data-table" role="region" aria-label="Mapas de ${esc(player.nickname)}" tabindex="0"><table><thead><tr><th scope="col">Mapa</th><th scope="col">Jogos</th><th scope="col">V / D</th><th scope="col">WR</th><th scope="col">Rating</th><th scope="col">ADR</th></tr></thead><tbody>${Object.values(stat.maps || {}).map(map => `<tr><th scope="row">${esc(map.name)}</th><td>${count(map.matches)}</td><td>${count(map.wins)} / ${count(map.losses)}</td><td>${percent(map.winRate)}</td><td>${number(map.avgRating)}</td><td>${number(map.avgAdr,1)}</td></tr>`).join('')}</tbody></table></div>
      <p>Melhor mapa: ${esc(stat.bestMap?.name || 'Não disponível')} · maior dificuldade: ${esc(stat.worstMap?.name || 'Não disponível')}.</p>
      <p>Distribuição estimada da base: ${count(provenance?.cjStats)} jogos CJ, ${count(provenance?.faceit)} FACEIT e ${count(provenance?.csNormal)} CS normal. Total estimado: ${count(provenance?.total)}.</p>
    </details>
    ${review ? `<details class="cj7-player-detail"><summary class="cj-disclosure">Dossiê tático de ${esc(player.nickname)}</summary><p>Dossiê de referência anual.</p><p><strong>${esc(review.verdict)}</strong></p><p>${esc(review.diagnosis)}</p><h4>Forças</h4>${bulletList(review.strengths)}<h4>Gargalos</h4>${bulletList(review.bottlenecks)}<h4>Ajustes de jogo</h4>${bulletList(review.playstyleOptimization)}<h4>Conselhos de mapas</h4>${bulletList(Object.values(review.mapPoolAdvice || {}))}</details>` : ''}`}
    <nav class="cj7-player-links" aria-label="Perfis de ${esc(player.nickname)}">${Object.entries(stat?.links || {}).filter(([,url]) => validUrl(url)).map(([source,url]) => `<a class="cj7-player-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc({faceit:'FACEIT',statscj:'StatsCJ',steam:'Steam',csstats:'CSStats'}[source] || source)} <span aria-hidden="true">↗</span></a>`).join('')}</nav>
  </article>`;
}

function renderAnalysis(roster) {
  const analysis = teamAnalysis(roster);
  const completeMaps = analysis.maps.filter(map => map.coverage === roster.length && map.winRate !== null);
  const best = completeMaps[0];
  const worst = completeMaps.length > 1 ? completeMaps.at(-1) : null;
  return `<section class="cj7-team-analysis" aria-labelledby="team-analysis-title"><header class="cj7-team-section-head"><h2 id="team-analysis-title">Sinergia e perfil do time</h2><span>${analysis.coverage}/5 jogadores com scout</span></header>
    ${metricList([['PR médio oficial',number(roster.reduce((total,player) => total+player.pr,0)/roster.length,3)],['Rating médio',number(analysis.rating)],['ADR médio',number(analysis.adr,1)],['Elo médio',count(analysis.elo)],['Duelos de abertura',percent(analysis.openingRate)],['First kills / deaths',`${count(analysis.firstKills)} / ${count(analysis.firstDeaths)}`],['Clutches individuais',count(analysis.clutches)]])}
    <div class="cj7-team-analysis-roles"><h3>Composição de funções</h3><ul class="cj7-team-roles">${Object.entries(analysis.roles).map(([role,total]) => `<li><strong>${total}</strong> ${esc(role)}</li>`).join('')}</ul>${bulletList(analysis.insights)}</div>
    <p>Leitura tática baseada nos arquétipos individuais. Médias e totais históricos não são resultados do time na CJ7 e podem incluir partidas em comum.</p>
  </section>
  <section class="cj7-team-analysis" aria-labelledby="team-maps-title">
    <header class="cj7-team-section-head">
      <div>
        <span class="portal-kicker">7 mapas competitivos</span>
        <h2 id="team-maps-title">Map pool do elenco</h2>
      </div>
      <span>Referência histórica individual</span>
    </header>
    ${best ? `<p class="cj7-map-summary-text">Maior aproveitamento agregado: <strong>${esc(best.name)} (${percent(best.winRate)})</strong>${worst ? ` · menor aproveitamento: <strong>${esc(worst.name)} (${percent(worst.winRate)})</strong>` : ''}.</p>` : '<p class="cj7-map-summary-text">Não há cobertura completa para comparar os mapas dos cinco jogadores.</p>'}
    
    <div class="cj7-map-grid" role="region" aria-label="Map pool do elenco em cards">
      ${analysis.maps.map(map => {
        const key = getMapKey(map.id || map.name);
        const bg = getMapBg(key);
        const icon = getMapIcon(key);
        const wr = map.winRate !== null ? percent(map.winRate) : '—';
        return `
          <article class="cj7-map-card">
            <div class="cj7-map-card-bg" style="background-image: url('${bg}');" aria-hidden="true"></div>
            <div class="cj7-map-card-overlay" aria-hidden="true"></div>
            <div class="cj7-map-card-content">
              <div class="cj7-map-card-header">
                <img src="${icon}" alt="" class="cj7-map-pin" width="48" height="48" loading="lazy">
              </div>
              <div class="cj7-map-card-highlight">
                <span class="cj7-map-wr-value font-display">${wr}</span>
                <span class="cj7-map-wr-label">Aproveitamento</span>
              </div>
              <h3 class="cj7-map-card-title">${esc(map.name)}</h3>
              <div class="cj7-map-card-metrics">
                <div class="cj7-map-metric-pill">
                  <span class="cj7-map-metric-lbl">Rating</span>
                  <strong class="cj7-map-metric-val">${number(map.rating)}</strong>
                </div>
                <div class="cj7-map-metric-pill">
                  <span class="cj7-map-metric-lbl">ADR</span>
                  <strong class="cj7-map-metric-val">${number(map.adr, 1)}</strong>
                </div>
                <div class="cj7-map-card-footer">
                  <span class="cj7-map-sample-text"><strong>${count(map.matches)}</strong> jogos</span>
                  <span class="cj7-map-coverage-tag">${map.coverage}/5 jog.</span>
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('')}
    </div>

    <details class="cj7-map-table-details">
      <summary class="cj7-map-table-summary">Ver dados em tabela tradicional</summary>
      <div class="cj7-data-table" role="region" aria-label="Comparação de mapas do elenco" tabindex="0">
        <table>
          <caption>WR = soma de vitórias ÷ soma de jogos individuais. Rating e ADR são médias dos jogadores com dados. As amostras podem compartilhar partidas.</caption>
          <thead><tr><th scope="col">Mapa</th><th scope="col">WR histórico</th><th scope="col">Rating médio</th><th scope="col">ADR médio</th><th scope="col">Amostras</th><th scope="col">Jogadores</th></tr></thead>
          <tbody>${analysis.maps.map(map => `<tr><th scope="row">${esc(map.name)}</th><td>${percent(map.winRate)}</td><td>${number(map.rating)}</td><td>${number(map.adr, 1)}</td><td>${count(map.matches)}</td><td>${map.coverage}/5</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </details>
    <p class="cj7-map-disclaimer">WR = soma de vitórias ÷ soma de jogos individuais. Rating e ADR são médias dos jogadores com dados. Amostras podem compartilhar partidas. Mapas disponíveis no snapshot do scout; não representam um map pool oficial divulgado para a CJ7.</p>
  </section>`;
}

function renderSchedule(team) {
  const matches = CJ7_GROUP_MATCHES.filter(match => match.home === team.id || match.away === team.id);
  return `<section class="cj7-team-schedule" aria-labelledby="team-schedule-title"><header class="cj7-team-section-head"><div><span class="portal-kicker">5 confrontos</span><h2 id="team-schedule-title">Fase de grupos</h2></div><span>Horário de Brasília</span></header>
    <ol class="cj7-team-fixtures">${matches.map(match => {
      const opponentId = match.home === team.id ? match.away : match.home;
      const oppLogo = teamLogo(opponentId);
      const result = getMatchResult(match);
      const seriesScore = scoreForTeam(result, team.id);
      const opponentScore = result ? scoreForTeam(result, opponentId) : null;
      return `<li><span class="cj7-team-round">R${match.round}</span><time datetime="${match.scheduledAt}">${dateTime(match.scheduledAt)}</time><div class="cj7-team-versus"><span class="cj7-team-versus-names">${team.logo ? `<img src="${esc(team.logo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}<strong>${esc(team.name)}</strong><i aria-hidden="true">×</i><a href="/times/${esc(opponentId)}?season=COPA_JUNGE_7">${oppLogo ? `<img src="${esc(oppLogo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}${esc(teamName(opponentId))}</a></span>${result ? `<strong class="cj7-team-series-score" aria-label="Série: ${esc(team.name)} ${seriesScore} a ${opponentScore} ${esc(teamName(opponentId))}">${seriesScore}–${opponentScore}</strong><ol class="cj7-team-map-scores" aria-label="Mapas disputados">${result.maps.map(map => `<li><span>${esc(map.name)}</span><strong>${mapScoreForTeam(map, result, team.id)}</strong></li>`).join('')}</ol>` : ''}</div><div class="cj7-fixture-actions"><span class="cj7-fixture-state ${result ? 'is-completed' : ''}">${result ? 'Concluída' : 'Agendada'}</span>${result ? `<a class="btn-secondary cj7-match-room-link" href="${esc(result.faceitUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir sala FACEIT: ${esc(team.name)} contra ${esc(teamName(opponentId))}">Sala FACEIT <span aria-hidden="true">↗</span></a>` : ''}<a class="portal-subnav-btn cj7-matchup-link" href="/confronto/${esc(match.id)}?season=COPA_JUNGE_7">Raio-X <span aria-hidden="true">→</span></a></div></li>`;
    }).join('')}</ol>
    <p>Calendário conforme a tabela oficial da CJ7. Placar e mapas aparecem somente quando os dois jogos da série estão completos e conferidos.</p>
  </section>
  <section class="cj7-team-playoffs" aria-labelledby="team-playoffs-title"><header class="cj7-team-section-head"><div><span class="portal-kicker">Se terminar entre os quatro primeiros</span><h2 id="team-playoffs-title">Possíveis jogos de playoffs</h2></div></header>
    <ol>${CJ7_PLAYOFFS.map(match => `<li><span>${esc(match.label)}</span><time datetime="${match.date}T${match.time}:00-03:00">${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(`${match.date}T${match.time}:00-03:00`))}</time><small>${esc(match.home)} × ${esc(match.away)}</small></li>`).join('')}</ol>
    <p>O horário do time depende da colocação final. Não há disputa de terceiro lugar.</p>
  </section>`;
}

function renderTeam(team,players,scout) {
  const statsByName = new Map(scout.participants.map(item => [normalize(item.name),item]));
  const roster = players.filter(player => player.real_team === team.name || player.captain === team.captain || player.draft_team === team.captain).sort((a,b) => a.pot-b.pot).map(player => {
    const raw = statsByName.get(normalize(player.nickname));
    const period = raw?.statsByTimeframe?.['1y'];
    return {...player,scout:raw && {...raw,...period,matchProvenance:raw.provenanceByTimeframe?.['1y'] || raw.matchProvenance}};
  });
  if (roster.length !== 5) throw new Error(`Formação incompleta para ${team.name}.`);
  root.dataset.cj7Team = team.id;
  document.title = `${team.name} · Times CJ7 · Copa Junge`;
  root.innerHTML = `<nav class="portal-breadcrumb" aria-label="Breadcrumb"><a class="breadcrumb-item" href="/?tab=times&amp;season=COPA_JUNGE_7">Times CJ7</a><span class="breadcrumb-separator" aria-hidden="true">/</span><span class="breadcrumb-current" aria-current="page">${esc(team.name)}</span></nav>
    <header class="competition-page-head competition-page-head-cup cj7-team-hero">
      <div class="cj7-team-hero-brand">
        ${team.logo ? `<img src="${esc(team.logo)}" alt="${esc(team.name)}" class="cj7-team-hero-logo" width="76" height="76" loading="lazy">` : ''}
        <div>
          <h1 class="font-display cj7-team-title">${esc(team.name)}</h1>
          <p>Capitão: ${esc(team.captain || team.name)} · ${team.pr.toLocaleString('pt-BR')} PR de formação</p>
        </div>
      </div>
      <div class="cj7-team-hero-actions">
        ${globalThis.CJ7Anthems.renderLink(team.id, 'COPA_JUNGE_7') || '<span class="cj7-anthem-pending">Hino ainda não disponível</span>'}
        <a class="portal-subnav-btn" href="/?tab=times&amp;season=COPA_JUNGE_7">Todos os times</a>
      </div>
    </header>
    <dl class="cj7-team-identity">
      <div><dt>Nome oficial</dt><dd><strong>${esc(team.name)}</strong></dd></div>
      <div><dt>Logo oficial</dt><dd class="cj7-identity-logo">${team.logo ? `<img src="${esc(team.logo)}" alt="${esc(team.name)}" class="cj7-fixture-team-logo" width="24" height="24"> ` : ''}Confirmada</dd></div>
      <div><dt>Capitão</dt><dd>${esc(team.captain || team.name)}</dd></div>
    </dl>
    <p class="cj7-team-note">Equipe e identidade visual oficiais da Copa Junge 7. A formação segue a arte oficial pós-draft. Base estatística: 1 ano. Métricas são referências históricas individuais, não resultados desta competição.</p>
    ${renderSchedule(team)}
    ${renderAnalysis(roster)}
    <section class="cj7-team-roster" aria-labelledby="team-roster-title"><header class="cj7-team-section-head"><h2 id="team-roster-title">Detalhes dos cinco jogadores</h2><span>Ordenados por pote do draft</span></header><div class="cj7-player-grid">${roster.map(player => playerCard(player, team)).join('')}</div></section>
    <nav class="portal-subnav cj7-tools" aria-label="Ferramentas da CJ7"><span class="portal-nav-label portal-nav-label-tournament">CJ7</span><a class="portal-subnav-btn" href="/?tab=pickem&amp;season=COPA_JUNGE_7">Pick’em CJ7</a><a class="portal-subnav-btn" href="/scout?season=COPA_JUNGE_7">Scout e dossiê</a></nav>`;
}

function renderMatchup(match, teamA, rosterA, teamB, rosterB, allMatches, allTeams, getRoster) {
  const analysis = matchupAnalysis(teamA, rosterA, teamB, rosterB);
  const a = analysis.teamA.analysis;
  const b = analysis.teamB.analysis;
  const vetoA = analysis.vetoA;
  const vetoB = analysis.vetoB;
  const matchResult = getMatchResult(match);
  const resultScore = matchResult ? globalThis.CJ7MatchResults.seriesScore(matchResult) : null;

  document.title = `Raio-X: ${teamA.name} × ${teamB.name} · CJ7`;

  root.innerHTML = `<nav class="portal-breadcrumb" aria-label="Breadcrumb">
      <a class="breadcrumb-item" href="/?tab=times&amp;season=COPA_JUNGE_7">Times CJ7</a>
      <span class="breadcrumb-separator" aria-hidden="true">/</span>
      <span class="breadcrumb-item">Confrontos</span>
      <span class="breadcrumb-separator" aria-hidden="true">/</span>
      <span class="breadcrumb-current" aria-current="page">${esc(teamA.name)} × ${esc(teamB.name)}</span>
    </nav>

    <header class="competition-page-head competition-page-head-cup cj7-team-hero">
      <div class="cj7-matchup-hero-teams">
        <div class="cj7-matchup-hero-team">
          ${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="${esc(teamA.name)}" class="cj7-team-hero-logo" width="60" height="60">` : ''}
          <div>
            <span class="portal-kicker">Time A</span>
            <h1 class="font-display">${esc(teamA.name)}</h1>
            <small>Capitão: ${esc(teamA.captain || teamA.name)}</small>
          </div>
        </div>
        <span class="cj7-matchup-vs font-display" aria-hidden="true">VS</span>
        <div class="cj7-matchup-hero-team">
          ${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="${esc(teamB.name)}" class="cj7-team-hero-logo" width="60" height="60">` : ''}
          <div>
            <span class="portal-kicker">Time B</span>
            <h1 class="font-display">${esc(teamB.name)}</h1>
            <small>Capitão: ${esc(teamB.captain || teamB.name)}</small>
          </div>
        </div>
      </div>
      <p class="cj7-matchup-meta">Rodada ${match.round} · Fase de Grupos · MD2 · ${dateTime(match.scheduledAt)} (Horário de Brasília) · ${matchResult ? 'Resultado concluído · análise tática histórica' : 'Raio-X pré-jogo &amp; análise tática'}</p>
      <div class="cj7-matchup-select-wrap">
        <label for="cj7-matchup-select" class="sr-only">Trocar confronto</label>
        <select id="cj7-matchup-select" class="input">
          ${allMatches.map(m => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>R${m.round}: ${esc(teamName(m.home))} × ${esc(teamName(m.away))}</option>`).join('')}
        </select>
      </div>
    </header>

    <nav class="portal-subnav" aria-label="Navegação dos times no confronto" style="margin:16px 0 24px;">
      <a class="portal-subnav-btn" href="/times/${esc(teamA.id)}?season=COPA_JUNGE_7">${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="" class="portal-menu-team-logo" width="16" height="16"> ` : ''}${esc(teamA.name)}</a>
      <a class="portal-subnav-btn" href="/times/${esc(teamB.id)}?season=COPA_JUNGE_7">${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="" class="portal-menu-team-logo" width="16" height="16"> ` : ''}${esc(teamB.name)}</a>
      <a class="portal-subnav-btn" href="/?tab=times&amp;season=COPA_JUNGE_7">Todos os times</a>
    </nav>

    ${matchResult ? `<section class="cj7-official-match-result" aria-labelledby="cj7-official-result-title">
      <div class="cj7-official-match-result-head"><div><span class="portal-kicker">Resultado da série</span><h2 id="cj7-official-result-title">${resultScore.teamA}–${resultScore.teamB}</h2></div><span class="cj7-fixture-state is-completed">Concluída</span></div>
      <ol class="cj7-team-map-scores" aria-label="Resultados por mapa">${matchResult.maps.map(map => `<li><span>${esc(map.name)}</span><strong>${map.teamAScore}–${map.teamBScore}</strong></li>`).join('')}</ol>
      <a class="btn-secondary cj7-match-room-link" href="${esc(matchResult.faceitUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir sala FACEIT: ${esc(teamA.name)} contra ${esc(teamB.name)}">Sala FACEIT <span aria-hidden="true">↗</span></a>
    </section>` : ''}

    <!-- 1. COMPARATIVO GERAL DAS EQUIPES -->
    <section class="cj7-team-analysis" aria-labelledby="matchup-head-title">
      <header class="cj7-team-section-head">
        <div>
          <span class="portal-kicker">Head-to-Head</span>
          <h2 id="matchup-head-title">Comparativo das Equipes</h2>
        </div>
        <span>Métricas históricas agregadas (1 ano)</span>
      </header>
      <div class="cj7-data-table" role="region" aria-label="Comparativo das equipes" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">Métrica Coletiva</th>
              <th scope="col" style="text-align:center;">${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="" class="cj7-fixture-team-logo" width="18" height="18"> ` : ''}${esc(teamA.name)}</th>
              <th scope="col" style="text-align:center;">Balanço</th>
              <th scope="col" style="text-align:center;">${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="" class="cj7-fixture-team-logo" width="18" height="18"> ` : ''}${esc(teamB.name)}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Power Ranking Oficial</th>
              <td style="text-align:center;"><strong>${teamA.pr.toLocaleString('pt-BR')} PR</strong></td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${teamA.pr > teamB.pr ? 'advantage-teamA' : teamB.pr > teamA.pr ? 'advantage-teamB' : 'advantage-equal'}">${teamA.pr > teamB.pr ? '+ ' + (teamA.pr - teamB.pr) + ' ' + esc(teamA.name) : teamB.pr > teamA.pr ? '+ ' + (teamB.pr - teamA.pr) + ' ' + esc(teamB.name) : 'Empate'}</span></td>
              <td style="text-align:center;"><strong>${teamB.pr.toLocaleString('pt-BR')} PR</strong></td>
            </tr>
            <tr>
              <th scope="row">Rating Médio do Elenco</th>
              <td style="text-align:center;">${number(a.rating)}</td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${(a.rating || 0) > (b.rating || 0) + 0.02 ? 'advantage-teamA' : (b.rating || 0) > (a.rating || 0) + 0.02 ? 'advantage-teamB' : 'advantage-equal'}">${(a.rating || 0) > (b.rating || 0) + 0.02 ? 'Vantagem ' + esc(teamA.name) : (b.rating || 0) > (a.rating || 0) + 0.02 ? 'Vantagem ' + esc(teamB.name) : 'Equilibrado'}</span></td>
              <td style="text-align:center;">${number(b.rating)}</td>
            </tr>
            <tr>
              <th scope="row">ADR Médio do Elenco</th>
              <td style="text-align:center;">${number(a.adr, 1)}</td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${(a.adr || 0) > (b.adr || 0) + 2 ? 'advantage-teamA' : (b.adr || 0) > (a.adr || 0) + 2 ? 'advantage-teamB' : 'advantage-equal'}">${(a.adr || 0) > (b.adr || 0) + 2 ? 'Vantagem ' + esc(teamA.name) : (b.adr || 0) > (a.adr || 0) + 2 ? 'Vantagem ' + esc(teamB.name) : 'Equilibrado'}</span></td>
              <td style="text-align:center;">${number(b.adr, 1)}</td>
            </tr>
            <tr>
              <th scope="row">Elo Médio FACEIT</th>
              <td style="text-align:center;">${count(a.elo)}</td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${(a.elo || 0) > (b.elo || 0) + 50 ? 'advantage-teamA' : (b.elo || 0) > (a.elo || 0) + 50 ? 'advantage-teamB' : 'advantage-equal'}">${(a.elo || 0) > (b.elo || 0) + 50 ? 'Vantagem ' + esc(teamA.name) : (b.elo || 0) > (a.elo || 0) + 50 ? 'Vantagem ' + esc(teamB.name) : 'Equilibrado'}</span></td>
              <td style="text-align:center;">${count(b.elo)}</td>
            </tr>
            <tr>
              <th scope="row">Duelos de Abertura (WR)</th>
              <td style="text-align:center;">${percent(a.openingRate)} <small>(${count(a.firstKills)}/${count(a.firstDeaths)})</small></td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${(a.openingRate || 0) > (b.openingRate || 0) + 3 ? 'advantage-teamA' : (b.openingRate || 0) > (a.openingRate || 0) + 3 ? 'advantage-teamB' : 'advantage-equal'}">${(a.openingRate || 0) > (b.openingRate || 0) + 3 ? 'Vantagem ' + esc(teamA.name) : (b.openingRate || 0) > (a.openingRate || 0) + 3 ? 'Vantagem ' + esc(teamB.name) : 'Equilibrado'}</span></td>
              <td style="text-align:center;">${percent(b.openingRate)} <small>(${count(b.firstKills)}/${count(b.firstDeaths)})</small></td>
            </tr>
            <tr>
              <th scope="row">Clutches Individuais Ganhos</th>
              <td style="text-align:center;">${count(a.clutches)} vitórias</td>
              <td style="text-align:center;"><span class="cj7-advantage-badge ${(a.clutches || 0) > (b.clutches || 0) ? 'advantage-teamA' : (b.clutches || 0) > (a.clutches || 0) ? 'advantage-teamB' : 'advantage-equal'}">${(a.clutches || 0) > (b.clutches || 0) ? 'Mais clutches ' + esc(teamA.name) : (b.clutches || 0) > (a.clutches || 0) ? 'Mais clutches ' + esc(teamB.name) : 'Equilibrado'}</span></td>
              <td style="text-align:center;">${count(b.clutches)} vitórias</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 2. RECOMENDAÇÃO DE BANIMENTOS E MAP POOL -->
    <section class="cj7-team-analysis" aria-labelledby="matchup-veto-title">
      <header class="cj7-team-section-head">
        <div>
          <span class="portal-kicker">Vetos &amp; Pick/Ban</span>
          <h2 id="matchup-veto-title">Recomendação de Banimentos e Escolhas</h2>
        </div>
        <span>Planejamento tático de vetos (MD2)</span>
      </header>

      <div class="cj7-veto-cards">
        <article class="cj7-veto-card">
          <h3>${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}Recomendações para ${esc(teamA.name)}</h3>
          <div class="cj7-veto-item cj7-veto-ban">
            <span class="cj7-veto-label">🚫 Banimento Prioritário (Permaban)</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${getMapIcon(vetoA.ban.name)}" alt="" class="cj7-map-pin" width="24" height="24" loading="lazy" style="object-fit:contain;">
              <span class="cj7-veto-map">${esc(vetoA.ban.name)}</span>
            </div>
            <p class="cj7-veto-reason">${esc(vetoA.banReason)}</p>
          </div>
          <div class="cj7-veto-item cj7-veto-pick">
            <span class="cj7-veto-label">⭐ Pick Recomendado</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${getMapIcon(vetoA.pick.name)}" alt="" class="cj7-map-pin" width="24" height="24" loading="lazy" style="object-fit:contain;">
              <span class="cj7-veto-map">${esc(vetoA.pick.name)}</span>
            </div>
            <p class="cj7-veto-reason">${esc(vetoA.pickReason)}</p>
          </div>
        </article>

        <article class="cj7-veto-card">
          <h3>${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}Recomendações para ${esc(teamB.name)}</h3>
          <div class="cj7-veto-item cj7-veto-ban">
            <span class="cj7-veto-label">🚫 Banimento Prioritário (Permaban)</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${getMapIcon(vetoB.ban.name)}" alt="" class="cj7-map-pin" width="24" height="24" loading="lazy" style="object-fit:contain;">
              <span class="cj7-veto-map">${esc(vetoB.ban.name)}</span>
            </div>
            <p class="cj7-veto-reason">${esc(vetoB.banReason)}</p>
          </div>
          <div class="cj7-veto-item cj7-veto-pick">
            <span class="cj7-veto-label">⭐ Pick Recomendado</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="${getMapIcon(vetoB.pick.name)}" alt="" class="cj7-map-pin" width="24" height="24" loading="lazy" style="object-fit:contain;">
              <span class="cj7-veto-map">${esc(vetoB.pick.name)}</span>
            </div>
            <p class="cj7-veto-reason">${esc(vetoB.pickReason)}</p>
          </div>
        </article>
      </div>

      <div class="cj7-data-table" role="region" aria-label="Comparativo do map pool dos dois times" tabindex="0">
        <table>
          <caption>Comparativo histórico agregado nos 7 mapas competitivos da CJ7.</caption>
          <thead>
            <tr>
              <th scope="col">Mapa</th>
              <th scope="col">${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="" class="cj7-fixture-team-logo" width="18" height="18"> ` : ''}${esc(teamA.name)} (WR / Rating)</th>
              <th scope="col" style="text-align:center;">Vantagem Teórica</th>
              <th scope="col">${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="" class="cj7-fixture-team-logo" width="18" height="18"> ` : ''}${esc(teamB.name)} (WR / Rating)</th>
              <th scope="col">Amostras Somadas</th>
            </tr>
          </thead>
          <tbody>
            ${analysis.maps.map(m => `
              <tr>
                <th scope="row" style="display:flex;align-items:center;gap:8px;"><img src="${getMapIcon(m.name)}" alt="" width="22" height="22" loading="lazy" style="object-fit:contain;vertical-align:middle;"> <strong>${esc(m.name)}</strong></th>
                <td>${percent(m.teamA.winRate)} · ${number(m.teamA.rating)}</td>
                <td style="text-align:center;"><span class="cj7-advantage-badge advantage-${m.advantage}">${m.advantage === 'teamA' ? 'Vantagem ' + esc(teamA.name) : m.advantage === 'teamB' ? 'Vantagem ' + esc(teamB.name) : 'Equilibrado'}</span></td>
                <td>${percent(m.teamB.winRate)} · ${number(m.teamB.rating)}</td>
                <td>${count(m.teamA.matches + m.teamB.matches)} jogos</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <!-- 3. ANÁLISE DE COMPOSIÇÃO DOS ELENCOS -->
    <section class="cj7-team-analysis" aria-labelledby="matchup-rosters-title">
      <header class="cj7-team-section-head">
        <div>
          <span class="portal-kicker">Arquétipos &amp; Elencos</span>
          <h2 id="matchup-rosters-title">Análise da Composição</h2>
        </div>
        <span>Distribuição de funções táticas dos elencos</span>
      </header>

      <div class="cj7-roster-compare">
        <div class="cj7-roster-column">
          <h3>${teamA.logo ? `<img src="${esc(teamA.logo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}${esc(teamA.name)}</h3>
          <ul class="cj7-roster-players">
            ${rosterA.map(p => `
              <li>
                <strong>Pote ${esc(p.pot)}: ${esc(p.nickname)}</strong>
                <span>${esc(p.scout?.playstyle?.archetype || 'Flex')}</span>
              </li>
            `).join('')}
          </ul>
          ${bulletList(a.insights)}
        </div>

        <div class="cj7-roster-column">
          <h3>${teamB.logo ? `<img src="${esc(teamB.logo)}" alt="" class="cj7-fixture-team-logo" width="22" height="22"> ` : ''}${esc(teamB.name)}</h3>
          <ul class="cj7-roster-players">
            ${rosterB.map(p => `
              <li>
                <strong>Pote ${esc(p.pot)}: ${esc(p.nickname)}</strong>
                <span>${esc(p.scout?.playstyle?.archetype || 'Flex')}</span>
              </li>
            `).join('')}
          </ul>
          ${bulletList(b.insights)}
        </div>
      </div>
    </section>

    <!-- 4. RECOMENDAÇÕES TÁTICAS DE JOGO -->
    <section class="cj7-team-analysis" aria-labelledby="matchup-tactics-title">
      <header class="cj7-team-section-head">
        <div>
          <span class="portal-kicker">Plano de Partida</span>
          <h2 id="matchup-tactics-title">Recomendações de Jogo</h2>
        </div>
        <span>Diretrizes baseadas nas forças e fraquezas de cada elenco</span>
      </header>

      <div class="cj7-tactical-grid">
        <article class="cj7-tactical-card">
          <h3>Como o ${esc(teamA.name)} vence o confronto:</h3>
          <ul>
            ${analysis.adviceA.map(tip => `<li>${esc(tip)}</li>`).join('')}
          </ul>
        </article>

        <article class="cj7-tactical-card">
          <h3>Como o ${esc(teamB.name)} vence o confronto:</h3>
          <ul>
            ${analysis.adviceB.map(tip => `<li>${esc(tip)}</li>`).join('')}
          </ul>
        </article>
      </div>
    </section>

    <nav class="portal-subnav cj7-tools" aria-label="Ferramentas da CJ7">
      <span class="portal-nav-label portal-nav-label-tournament">CJ7</span>
      <a class="portal-subnav-btn" href="/?tab=pickem&amp;season=COPA_JUNGE_7">Pick’em CJ7</a>
      <a class="portal-subnav-btn" href="/scout?season=COPA_JUNGE_7">Scout e dossiê</a>
      <a class="portal-subnav-btn" href="/?tab=times&amp;season=COPA_JUNGE_7">Todos os times</a>
    </nav>`;

  const select = root.querySelector('#cj7-matchup-select');
  if (select) {
    select.addEventListener('change', event => {
      const matchId = event.target.value;
      if (matchId) {
        history.pushState(null, '', `/confronto/${matchId}?season=COPA_JUNGE_7`);
        const nextMatch = allMatches.find(m => m.id === matchId);
        if (nextMatch) {
          window.CJPortalLoading?.start('Atualizando confronto...');
          root.style.opacity = '0.6';
          root.setAttribute('aria-busy', 'true');
          setTimeout(() => {
            const nextTeamA = allTeams.find(t => t.id === nextMatch.home);
            const nextTeamB = allTeams.find(t => t.id === nextMatch.away);
            renderMatchup(nextMatch, nextTeamA, getRoster(nextTeamA.name), nextTeamB, getRoster(nextTeamB.name), allMatches, allTeams, getRoster);
            root.style.opacity = '1';
            root.removeAttribute('aria-busy');
            window.CJPortalLoading?.stop();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }, 120);
        }
      }
    });
  }
}

async function load() {
  const pathParts = location.pathname.split('/').filter(Boolean);
  const query = new URLSearchParams(location.search);
  const matchQuery = query.get('match') || query.get('confronto');

  let activeMatch = null;
  if (matchQuery) {
    activeMatch = CJ7_GROUP_MATCHES.find(m => m.id === matchQuery);
  }
  if (!activeMatch && pathParts.includes('confronto')) {
    const candidate = pathParts[pathParts.length - 1];
    activeMatch = CJ7_GROUP_MATCHES.find(m => m.id === candidate);
    if (!activeMatch) {
      const home = query.get('home');
      const away = query.get('away');
      if (home && away) {
        activeMatch = CJ7_GROUP_MATCHES.find(m => (m.home === home && m.away === away) || (m.home === away && m.away === home));
      }
    }
    if (!activeMatch && candidate === 'confronto') {
      activeMatch = CJ7_GROUP_MATCHES[0];
    }
  }
  if (!activeMatch) {
    const candidate = pathParts[pathParts.length - 1];
    activeMatch = CJ7_GROUP_MATCHES.find(m => m.id === candidate);
    if (!activeMatch && candidate && candidate.includes('-vs-')) {
      const [t1, t2] = candidate.split('-vs-');
      const team1 = CJ7_TEAMS.find(t => t.id === t1 || t.name.toLowerCase().replace(/\s+/g, '-') === t1.toLowerCase() || t.captain?.toLowerCase() === t1.toLowerCase());
      const team2 = CJ7_TEAMS.find(t => t.id === t2 || t.name.toLowerCase().replace(/\s+/g, '-') === t2.toLowerCase() || t.captain?.toLowerCase() === t2.toLowerCase());
      if (team1 && team2) {
        activeMatch = CJ7_GROUP_MATCHES.find(m => (m.home === team1.id && m.away === team2.id) || (m.home === team2.id && m.away === team1.id));
      } else {
        activeMatch = CJ7_GROUP_MATCHES.find(m => (m.home === t1 && m.away === t2) || (m.home === t2 && m.away === t1));
      }
    }
  }

  window.CJPortalLoading?.start('Carregando dossiê da equipe...');
  try {
    const [fantasyResponse,scoutResponse] = await Promise.all([fetch('/data/fantasy-cj7-v3.json'),fetch('/scout-cj7.json')]);
    if (!fantasyResponse.ok || !scoutResponse.ok) throw new Error('Não foi possível carregar os dados dos elencos.');
    const [fantasy,scout] = await Promise.all([fantasyResponse.json(),scoutResponse.json()]);

    const statsByName = new Map(scout.participants.map(item => [normalize(item.name),item]));
    const getRoster = target => {
      const targetTeam = typeof target === 'string'
        ? (CJ7_TEAMS.find(t => t.id === target || t.name.toLowerCase() === target.toLowerCase() || t.captain?.toLowerCase() === target.toLowerCase()) || { name: target, captain: target, id: target })
        : target;
      const validNames = [targetTeam.name, targetTeam.captain, targetTeam.id].filter(Boolean);
      return (fantasy.players || [])
        .filter(p => validNames.includes(p.real_team) || validNames.includes(p.captain) || validNames.includes(p.draft_team))
        .sort((a,b) => a.pot - b.pot)
        .map(player => {
          const raw = statsByName.get(normalize(player.nickname));
          const period = raw?.statsByTimeframe?.['1y'];
          return { ...player, scout: raw && { ...raw, ...period, matchProvenance: raw.provenanceByTimeframe?.['1y'] || raw.matchProvenance } };
        });
    };

    if (activeMatch) {
      const teamA = CJ7_TEAMS.find(t => t.id === activeMatch.home);
      const teamB = CJ7_TEAMS.find(t => t.id === activeMatch.away);
      if (!teamA || !teamB) throw new Error('Times do confronto não encontrados.');
      renderMatchup(activeMatch, teamA, getRoster(teamA), teamB, getRoster(teamB), CJ7_GROUP_MATCHES, CJ7_TEAMS, getRoster);
      return;
    }

    const slug = pathParts[pathParts.length - 1];
    if (!slug || slug === 'index' || slug === 'index.html' || slug === 'times') {
      location.replace('/?tab=times&season=COPA_JUNGE_7');
      return;
    }
    const cleanSlug = slug.replace(/^time-/i, '');
    const team = CJ7_TEAMS.find(item =>
      item.id === slug ||
      item.id === cleanSlug ||
      item.name.toLowerCase().replace(/\s+/g, '-') === slug.toLowerCase() ||
      item.name.toLowerCase().replace(/\s+/g, '-') === cleanSlug.toLowerCase() ||
      item.captain?.toLowerCase() === slug.toLowerCase() ||
      item.captain?.toLowerCase() === cleanSlug.toLowerCase()
    );
    if (!team) {
      root.innerHTML = `<section class="pickem-empty" role="alert"><h1>Time não encontrado</h1><p>Confira o nome do time ou confronto na lista oficial da CJ7.</p><a href="/?tab=times&amp;season=COPA_JUNGE_7">Voltar aos Times CJ7</a></section>`;
      return;
    }
    renderTeam(team, fantasy.players || [], scout);
  } catch (error) {
    root.innerHTML = `<section class="pickem-empty" role="alert"><h1>Dados indisponíveis</h1><p>${esc(error.message || 'Tente atualizar a página.')}</p><a href="/?tab=times&amp;season=COPA_JUNGE_7">Voltar aos Times CJ7</a></section>`;
  } finally {
    window.CJPortalLoading?.stop();
    const page = document.getElementById('cj7-team-page');
    if (page) page.removeAttribute('aria-busy');
  }
}

void load();
