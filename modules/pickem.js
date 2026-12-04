import './auth-modal.js';
import {isAdminSession, verifyAdminSession} from './admin-access.js';
import {
  CJ7_GROUP_MATCHES, CJ7_PICKEM_DEADLINE, CJ7_PLAYOFF_PICKEM_DEADLINE, CJ7_PLAYOFFS, CJ7_ROUND_LABELS, CJ7_TEAMS,
  emptyPickem, getGroupTieBlocks, groupTieResolutionSummary, groupResultName, isGroupStageComplete, isValidPlayoffSeeds, normalizePickem, officialSemifinals,
  projectStandings, projectedFinal, projectedSemifinals, setGroupTieOrder, teamName, teamLogo, teamCaptain,
  validateGroupPicks, validateGroupTieOrders, validatePlayoffPicks,
  getRoundDeadline, isRoundLocked, isGroupTieOrderLocked,
} from './pickem-core.mjs';
import {
  clearPendingGroupTieOrder, createPickemClient, persistPendingGroupTieOrder, readPendingGroupTieOrder, readPickemSession,
} from '../services/pickem.js';
import {generatePickemPdfBlob} from './pickem-pdf.js';
import {pickemResultFeedback, rankPickemEntries} from './pickem-results.mjs';
import {validateOfficialGroupStandings, resolveOfficialGroupStandings} from './pickem-official-standings.mjs';
import {renderIconHTML} from './icons.js';

let picks = emptyPickem();
let savedEntry = null;
let currentUserId = '';
let loadedUserId = '';
let loadingUserId = '';
let publicEntries = null;
let publicLoading = false;
let publicLoaded = false;
let settings = null;
let settingsLoaded = false;
let settingsLoading = false;
let client = null;
let clientError = '';
let formError = '';
let groupTieOrderPending = false;
let groupTieOrderDraftStored = false;
let saving = false;
let authPromptShown = false;
let events = null;
let countdownTimer = null;
let activeStage = 'group';
let activeView = 'mine';
let stageSelectedByUser = false;
let verifiedAdminUserId = '';
let verifyingAdminUserId = '';
let adminSeedError = '';
let adminSeedMessage = '';
let adminSeedDraft = [];

let fantasyRounds = null;
let fantasyRoundsLoaded = false;
async function ensureFantasyRounds() {
  if (fantasyRoundsLoaded) return fantasyRounds;
  try {
    const { loadFantasyPublicStats } = await import('../services/fantasy-public.js');
    const data = await loadFantasyPublicStats();
    if (Array.isArray(data?.rounds)) fantasyRounds = data.rounds;
  } catch {} finally {
    fantasyRoundsLoaded = true;
  }
  return fantasyRounds;
}
const isAllGroupLocked = () => [1,2,3,4,5].every(r => isRoundLocked(r, fantasyRounds));
const nextOpenRound = () => [1,2,3,4,5].find(r => !isRoundLocked(r, fantasyRounds)) || null;

const LOCK_TIME = Date.parse(CJ7_PICKEM_DEADLINE);
const PLAYOFF_RELEASE_NOT_BEFORE = Date.parse(CJ7_GROUP_MATCHES[CJ7_GROUP_MATCHES.length-1].scheduledAt);
const sessionUser = () => readPickemSession()?.user || null;
const isLocked = () => isAllGroupLocked();
let previousGroupLockState = isLocked();
const playoffSeeds = () => isValidPlayoffSeeds(settings?.playoff_seeds) ? settings.playoff_seeds : null;
const isPlayoffsReleased = () => isLocked() && Boolean(playoffSeeds());
const playoffLockTime = () => Date.parse(settings?.playoff_pick_deadline || CJ7_PLAYOFF_PICKEM_DEADLINE);
const isPlayoffsLocked = () => !isPlayoffsReleased() || Date.now() >= playoffLockTime();
const isActiveStageLocked = () => activeStage === 'group' ? isLocked() : isPlayoffsLocked();
const username = user => String(user?.user_metadata?.username || user?.email?.split('@')[0] || 'Conta').trim();
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const team = id => CJ7_TEAMS.find(item => item.id === id);
const dateTime = value => new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));

function getClient() {
  if (!client) client = createPickemClient(window.CJ7SupabaseConfig);
  return client;
}

function restorePickemWithPendingTieOrder(userId, savedPicks) {
  const normalized = normalizePickem(savedPicks,playoffSeeds());
  if (isGroupTieOrderLocked(fantasyRounds)) {
    clearPendingGroupTieOrder(userId);
    return {picks:normalized,pending:false,draftStored:false};
  }
  const pendingOrder = readPendingGroupTieOrder(userId);
  const restored = normalizePickem({
    ...normalized,
    groupTieOrder:[...normalized.groupTieOrder,...pendingOrder],
  },playoffSeeds());
  const pending = JSON.stringify(restored.groupTieOrder) !== JSON.stringify(normalized.groupTieOrder);
  if (pending) {
    const stored = persistPendingGroupTieOrder(userId,restored.groupTieOrder);
    return {picks:restored,pending:true,draftStored:stored};
  }
  clearPendingGroupTieOrder(userId);
  return {picks:normalized,pending:false,draftStored:false};
}

function reconcileGroupLockTransition() {
  const locked = isGroupTieOrderLocked(fantasyRounds);
  if (locked && !previousGroupLockState) {
    const restored = restorePickemWithPendingTieOrder(currentUserId,savedEntry?.picks || emptyPickem());
    picks = restored.picks;
    groupTieOrderPending = restored.pending;
    groupTieOrderDraftStored = restored.draftStored;
  }
  previousGroupLockState = locked;
}

function pendingTieOrderMessage() {
  if (!groupTieOrderPending || isGroupTieOrderLocked(fantasyRounds)) return '';
  if (groupTieOrderDraftStored) return 'A fase de grupos foi salva. A ordem manual está guardada somente neste navegador; depois da atualização do servidor, salve novamente antes do prazo.';
  return 'A fase de grupos foi salva, mas a ordem manual ficou somente nesta tela e não foi guardada neste navegador. Mantenha a aba aberta e tente novamente depois da atualização do servidor.';
}

function countdownMarkup() {
  const isPlayoffs = activeStage === 'playoffs';
  const playoffOpen = Date.now() < playoffLockTime();
  const openRound = nextOpenRound();
  const allLocked = !openRound;
  const deadlineIso = isPlayoffs
    ? (playoffOpen ? (settings?.playoff_pick_deadline || CJ7_PLAYOFF_PICKEM_DEADLINE) : null)
    : (openRound ? getRoundDeadline(openRound, fantasyRounds) : (playoffOpen ? (settings?.playoff_pick_deadline || CJ7_PLAYOFF_PICKEM_DEADLINE) : CJ7_PICKEM_DEADLINE));
  const roundLabel = isPlayoffs
    ? (playoffOpen ? 'Palpites dos Playoffs Abertos' : 'Pick’ems bloqueados')
    : (openRound ? `Rodada ${openRound} fecha em breve` : (playoffOpen ? 'Fase de grupos encerrada · Playoffs abertos!' : 'Pick’ems bloqueados'));
  const countdownLabel = isPlayoffs
    ? (playoffOpen ? 'Bloqueio dos Playoffs em' : 'Prazo encerrado')
    : (openRound ? `Bloqueio da R${openRound} em` : (playoffOpen ? 'Playoffs em' : 'Prazo encerrado'));
  const subLabel = isPlayoffs || (allLocked && playoffOpen)
    ? '30 minutos antes do primeiro confronto dos playoffs'
    : '30 minutos antes do primeiro jogo da rodada';

  return `<aside class="pickem-deadline" aria-label="Prazo do Pick’em">
    <div class="pickem-deadline-copy"><span class="portal-kicker">Fechamento das escolhas</span><strong>${roundLabel}</strong>
      ${deadlineIso ? `<time datetime="${deadlineIso}">${dateTime(deadlineIso)}</time>` : ''}
      <small>${subLabel}</small>
    </div>
    <div class="pickem-countdown" data-pickem-countdown aria-label="Tempo restante até o bloqueio"><span class="portal-kicker">${countdownLabel}</span><strong>${deadlineIso ? countdownText(deadlineIso) : '00d 00h 00m 00s'}</strong></div>
  </aside>`;
}

function countdownText(targetIso) {
  const openRound = nextOpenRound();
  const isPlayoffs = activeStage === 'playoffs';
  const playoffOpen = Date.now() < playoffLockTime();
  const targetTime = targetIso ? Date.parse(targetIso) : (isPlayoffs && playoffOpen ? playoffLockTime() : (openRound ? Date.parse(getRoundDeadline(openRound, fantasyRounds)) : 0));
  if (!targetTime || targetTime <= Date.now()) return '00d 00h 00m 00s';
  const seconds = Math.max(0, Math.floor((targetTime - Date.now()) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = seconds % 60;
  return `${String(days).padStart(2,'0')}d ${String(hours).padStart(2,'0')}h ${String(minutes).padStart(2,'0')}m ${String(remainder).padStart(2,'0')}s`;
}

function updateCountdown(container) {
  const counter = container.querySelector('[data-pickem-countdown] strong');
  if (isLocked()) {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = null;
    if (counter && counter.textContent !== '00d 00h 00m 00s') renderInto(container);
    return;
  }
  if (counter) counter.textContent = countdownText();
}

function startCountdown(container) {
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = isLocked() ? null : setInterval(() => updateCountdown(container), 1000);
}

function standingsMarkup() {
  const complete = isGroupStageComplete(picks);
  const tieLocked = isGroupTieOrderLocked(fantasyRounds);
  const tieOptions = {autoResolveTies:tieLocked};
  const tieSummary = groupTieResolutionSummary(picks,tieOptions);
  const tieBlocks = tieSummary.blocks;
  const tieMarkup = complete && tieBlocks.length
    ? tieLocked
      ? tieSummary.automaticCount
        ? '<div class="pickem-tie-orders" role="status"><h4>Desempates definitivos</h4><p>Empates sem ordem manual salva foram resolvidos pela ordem alfabética dos nomes dos times. Ordens manuais já salvas foram mantidas.</p></div>'
        : '<div class="pickem-tie-orders" role="status"><h4>Desempates definitivos</h4><p>As ordens manuais já salvas foram mantidas.</p></div>'
      : `<div class="pickem-tie-orders"><h4>Desempates da sua projeção</h4><p>Ordene cada bloco empatado. Essa preferência vale apenas para seu Pick’em e seu bracket previsto.</p>${tieBlocks.map(tieOrderMarkup).join('')}</div>`
    : complete ? '<p>Sem empate em pontos na sua projeção.</p>' : '<p>Complete os 15 resultados para ordenar os empates e fechar a classificação projetada.</p>';
  return `<section class="pickem-standings pickem-panel" aria-labelledby="pickem-standings-title">
    <header><div><span class="portal-kicker">Classificação projetada</span><h3 id="pickem-standings-title">Quem avança?</h3></div><span>4 vagas</span></header>
    <ol>${projectStandings(picks,tieOptions).map((item,index) => {
      const pending = item.tieStatus === 'pending';
      const automatic = item.tieStatus === 'automatic';
      const qualifying = index < 4 && !pending;
      const position = pending ? '—' : `${index+1}º`;
      const status = pending ? `Empate em ${item.points} pts · ordem manual pendente` : automatic ? `Empate em ${item.points} pts · ordem automática` : qualifying ? 'Zona de classificação' : 'Fora dos playoffs';
      return `<li class="${qualifying ? 'is-qualifying' : ''} ${pending ? 'is-tied-pending' : ''}"><b>${position}</b><span>${item.logo ? `<img src="${esc(item.logo)}" alt="" class="pickem-standings-logo" width="20" height="20"> ` : ''}<strong>${esc(item.name)}</strong><small>${esc(status)}</small></span><span class="pickem-win-count">${item.points}<small>PTS</small></span></li>`;
    }).join('')}</ol>
    ${tieMarkup}
    <p>Cada mapa vencido vale 1 ponto (2–0: 2/0; 1–1: 1/1). Critérios oficiais: confronto direto, saldo de rounds (RD), Facadas/Zews e sorteio. A ordem manual ou automática afeta apenas esta projeção, não a classificação oficial.</p>
  </section>`;
}

function tieOrderMarkup(block) {
  const disabled = saving || loadingUserId === sessionUser()?.id || isGroupTieOrderLocked(fantasyRounds);
  return `<section class="pickem-tie-order" aria-label="Empate com ${block.points} pontos">
    <header><strong>Empate em ${block.points} pontos</strong><span>${block.teamIds.length} times</span></header>
    <ol>${block.order.map((id,index) => {
      const name = teamName(id);
      return `<li><span><b>${index+1}º</b>${teamLogo(id) ? `<img src="${esc(teamLogo(id))}" alt="" class="pickem-standings-logo" width="20" height="20"> ` : ''}<strong>${esc(name)}</strong></span><div role="group" aria-label="Ordenar ${esc(name)} no empate de ${block.points} pontos"><button type="button" data-tie-order-move="${esc(id)}" data-tie-points="${block.points}" data-tie-direction="up" aria-label="Subir ${esc(name)} na ordem do empate de ${block.points} pontos" ${disabled || index === 0 ? 'disabled' : ''}>↑ Subir</button><button type="button" data-tie-order-move="${esc(id)}" data-tie-points="${block.points}" data-tie-direction="down" aria-label="Descer ${esc(name)} na ordem do empate de ${block.points} pontos" ${disabled || index === block.order.length-1 ? 'disabled' : ''}>↓ Descer</button></div></li>`;
    }).join('')}</ol>
    <small>${block.ordered ? 'Ordem manual salva na sua previsão.' : 'A ordem provisória usa apenas nome até você ajustar este empate.'}</small>
  </section>`;
}

function projectedBracketMarkup() {
  if (!isGroupStageComplete(picks)) {
    return '<section class="pickem-projected-bracket pickem-panel" role="status"><h3>Bracket previsto</h3><p>Complete os 15 resultados para projetar as semifinais.</p></section>';
  }
  const tieOptions = {autoResolveTies:isGroupTieOrderLocked(fantasyRounds)};
  const pending = validateGroupTieOrders(picks,tieOptions);
  if (pending.length) {
    return `<section class="pickem-projected-bracket pickem-panel" role="status"><h3>Bracket previsto</h3><p>Ordene ${pending.length} empate(s) acima para definir as posições do seu bracket.</p></section>`;
  }
  const semis = projectedSemifinals(picks,tieOptions);
  return `<section class="pickem-projected-bracket pickem-panel" aria-labelledby="pickem-projected-bracket-title">
    <header><div><span class="portal-kicker">Projeção do seu Pick’em</span><h3 id="pickem-projected-bracket-title">Semifinais previstas</h3></div></header>
    <div>${semis.map(match => `<article><strong>${esc(match.label)}</strong><span>${esc(teamName(match.home))} <i>×</i> ${esc(teamName(match.away))}</span></article>`).join('')}</div>
    <p>Os confrontos refletem os resultados e desempates desta previsão. Empates sem ordem manual salva até o prazo usam a ordem automática alfabética; ordens manuais persistidas são mantidas. A chave oficial será publicada pela organização.</p>
  </section>`;
}

function resultFeedback(type, fixture, chosen) {
  return pickemResultFeedback({type,fixture,chosen,registry:globalThis.CJ7MatchResults});
}

function resultFeedbackMarkup(feedback, id) {
  return `<div id="${esc(id)}" class="pickem-result-feedback"><strong>${esc(feedback.label)}</strong>${feedback.detail ? `<span>${esc(feedback.detail)}</span>` : ''}</div>`;
}

function groupMatchMarkup(match) {
  const chosen = picks.group[match.id];
  const feedback = resultFeedback('group',match,chosen);
  const feedbackId = `pickem-result-own-${match.id}`;
  const matchLocked = isRoundLocked(match.round, fantasyRounds);
  const disabled = saving || loadingUserId === sessionUser()?.id || matchLocked;
  const home = team(match.home), away = team(match.away);
  return `<article class="pickem-match pickem-panel pickem-result-${feedback.state}" aria-describedby="${feedbackId}">
    <div class="pickem-match-meta"><span>CONFRONTO ${match.id.split('-')[1]}</span><time datetime="${match.scheduledAt}">${dateTime(match.scheduledAt)}</time>${matchLocked ? '<span class="pickem-round-badge is-locked">Encerrado</span>' : ''}</div>
    <div class="pickem-match-duel">
      <div class="pickem-duel-team is-home">
        ${home?.logo ? `<img src="${esc(home.logo)}" alt="${esc(home.name)}" class="pickem-duel-logo" width="26" height="26" loading="lazy">` : ''}
        <span class="pickem-duel-name">${esc(home?.name || '—')}</span>
      </div>
      <span class="pickem-duel-vs">VS</span>
      <div class="pickem-duel-team is-away">
        <span class="pickem-duel-name">${esc(away?.name || '—')}</span>
        ${away?.logo ? `<img src="${esc(away.logo)}" alt="${esc(away.name)}" class="pickem-duel-logo" width="26" height="26" loading="lazy">` : ''}
      </div>
    </div>
    <h3>Qual será o resultado?</h3>
    <div class="pickem-options pickem-group-options" role="group" aria-label="Resultado: ${esc(home.name)}, empate ou ${esc(away.name)}">
      ${[home,{id:'draw',name:'Empate'},away].map(option => `<button type="button" data-pick-type="group" data-pick-id="${match.id}" data-team-id="${option.id}" aria-pressed="${chosen === option.id}" ${disabled ? 'disabled' : ''}>${option.logo ? `<img src="${esc(option.logo)}" alt="" class="pickem-team-logo" width="20" height="20"> ` : ''}<span>${esc(option.name)}</span><small>${option.id === 'draw' ? '1–1' : '2–0'}${chosen === option.id ? ' · Selecionado' : ''}</small></button>`).join('')}
    </div>
    ${resultFeedbackMarkup(feedback,feedbackId)}
  </article>`;
}

function groupRoundsMarkup() {
  return CJ7_ROUND_LABELS.map((label,index) => {
    const round = index + 1;
    const matches = CJ7_GROUP_MATCHES.filter(match => match.round === round);
    const roundLocked = isRoundLocked(round, fantasyRounds);
    const roundBadge = roundLocked
      ? '<span class="pickem-round-badge is-locked">Rodada encerrada</span>'
      : '<span class="pickem-round-badge is-open">Palpites abertos</span>';
    return `<section class="pickem-round" aria-labelledby="pickem-round-${round}">
      <header class="pickem-round-heading"><h3 id="pickem-round-${round}">Rodada ${round}</h3><span>${esc(label)}</span>${roundBadge}</header>
      <div class="pickem-group-grid">${matches.map(groupMatchMarkup).join('')}</div>
    </section>`;
  }).join('');
}

function playoffMatchMarkup(match, scheduled) {
  const chosen = picks.playoffs[match.id];
  const feedback = resultFeedback('playoff',match,chosen);
  const feedbackId = `pickem-result-own-${match.id}`;
  const disabled = saving || loadingUserId === sessionUser()?.id || isPlayoffsLocked();
  const homeLogo = teamLogo(match.home), awayLogo = teamLogo(match.away);
  return `<article class="pickem-match pickem-panel pickem-playoff-match" aria-describedby="${feedbackId}">
    <div class="pickem-match-meta"><span>${esc(scheduled.label)}</span><time datetime="${scheduled.date}T${scheduled.time}:00-03:00">${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(`${scheduled.date}T${scheduled.time}:00-03:00`))}</time></div>
    <div class="pickem-match-duel">
      <div class="pickem-duel-team is-home">
        ${homeLogo ? `<img src="${esc(homeLogo)}" alt="${esc(teamName(match.home))}" class="pickem-duel-logo" width="26" height="26" loading="lazy">` : ''}
        <span class="pickem-duel-name">${esc(teamName(match.home))}</span>
      </div>
      <span class="pickem-duel-vs">VS</span>
      <div class="pickem-duel-team is-away">
        <span class="pickem-duel-name">${esc(teamName(match.away))}</span>
        ${awayLogo ? `<img src="${esc(awayLogo)}" alt="${esc(teamName(match.away))}" class="pickem-duel-logo" width="26" height="26" loading="lazy">` : ''}
      </div>
    </div>
    <h3>${esc(match.label)}</h3>
    <div class="pickem-options" role="group" aria-label="Vencedor: ${esc(teamName(match.home))} ou ${esc(teamName(match.away))}">
      ${[match.home,match.away].map(id => `<button type="button" data-pick-type="playoff" data-pick-id="${match.id}" data-team-id="${id}" aria-pressed="${chosen === id}" ${disabled ? 'disabled' : ''}>${teamLogo(id) ? `<img src="${esc(teamLogo(id))}" alt="" class="pickem-team-logo" width="20" height="20"> ` : ''}<span>${esc(teamName(id))}</span><small>${chosen === id ? 'Selecionado' : 'Escolher vencedor'}</small></button>`).join('')}
    </div>
    ${resultFeedbackMarkup(feedback,feedbackId)}
  </article>`;
}

function finalMarkup(final) {
  const chosen = picks.playoffs.champion;
  const feedback = resultFeedback('champion',final,chosen);
  const feedbackId = 'pickem-result-own-champion';
  const disabled = saving || loadingUserId === sessionUser()?.id || isPlayoffsLocked();
  const scheduled = CJ7_PLAYOFFS.find(match => match.id === 'final');
  return `<article class="pickem-match pickem-panel pickem-final-match" aria-describedby="${feedbackId}">
    <div class="pickem-match-meta"><span>FINAL CJ7</span><time datetime="${scheduled.date}T${scheduled.time}:00-03:00">${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(`${scheduled.date}T${scheduled.time}:00-03:00`))}</time></div>
    <h3>Finalistas previstos</h3><div class="pickem-bracket-finalists" aria-live="polite"><span>${final?.home ? (teamLogo(final.home) ? `<img src="${esc(teamLogo(final.home))}" alt="" class="pickem-team-logo" width="20" height="20"> ` : '') + esc(teamName(final.home)) : ''}</span><span>${final?.away ? (teamLogo(final.away) ? `<img src="${esc(teamLogo(final.away))}" alt="" class="pickem-team-logo" width="20" height="20"> ` : '') + esc(teamName(final.away)) : ''}</span></div>
    ${final ? `<h3>Quem será o campeão?</h3><div class="pickem-options" role="group" aria-label="Escolher campeão da CJ7">
      ${[final.home,final.away].map(id => `<button type="button" data-pick-type="champion" data-team-id="${id}" aria-pressed="${chosen === id}" ${disabled ? 'disabled' : ''}>${teamLogo(id) ? `<img src="${esc(teamLogo(id))}" alt="" class="pickem-team-logo" width="20" height="20"> ` : ''}<span>${esc(teamName(id))}</span><small>${chosen === id ? 'Campeão escolhido' : 'Escolher campeão'}</small></button>`).join('')}
    </div>` : '<p>Escolha os dois vencedores das semifinais para liberar a escolha do campeão.</p>'}
    ${resultFeedbackMarkup(feedback,feedbackId)}
  </article>`;
}

function bracketMarkup(semis, final) {
  if (!playoffSeeds()) return `<div class="pickem-bracket-locked" role="status"><strong>Playoffs ainda não liberados</strong><span>A etapa abre depois que a fase de grupos terminar e a organização confirmar os quatro classificados.</span></div>`;
  return `<div class="pickem-bracket" role="group" aria-label="Bracket dos playoffs da CJ7">
    <section class="pickem-bracket-round" aria-label="Semifinais">
      <span class="pickem-bracket-round-title">SEMIFINAIS · 29 NOV</span>
      <div class="pickem-bracket-semifinals">${semis.map((match,index) => playoffMatchMarkup(match,CJ7_PLAYOFFS[index])).join('')}</div>
    </section>
    <span class="pickem-bracket-connector" aria-hidden="true">›</span>
    <section class="pickem-bracket-round pickem-bracket-final-round" aria-label="Final">
      <span class="pickem-bracket-round-title">FINAL · 06 DEZ</span>
      ${finalMarkup(final)}
    </section>
  </div>`;
}

function stageNavigationMarkup() {
  const playoffUnavailable = !isPlayoffsReleased();
  return `<nav class="pickem-stage-tabs" aria-label="Etapas do Pick’em">
    <button type="button" data-pickem-stage="group" ${activeStage === 'group' ? 'aria-current="step"' : ''} class="${activeStage === 'group' ? 'is-active' : ''}"><span>1</span><strong>Fase de grupos</strong><small>${isLocked() ? 'Palpites encerrados' : 'Palpites abertos'}</small></button>
    <button type="button" data-pickem-stage="playoffs" ${activeStage === 'playoffs' ? 'aria-current="step"' : ''} class="${activeStage === 'playoffs' ? 'is-active' : ''}" ${playoffUnavailable ? 'disabled aria-describedby="pickem-playoffs-lock-note"' : ''}><span>2</span><strong>Playoffs</strong><small>${playoffUnavailable ? 'Aguardando classificados' : Date.now() >= playoffLockTime() ? 'Fechada' : 'Liberada'}</small></button>
  </nav>`;
}

function playoffSeedsMarkup() {
  const seeds = playoffSeeds();
  if (!seeds) return `<div class="pickem-bracket-locked" id="pickem-playoffs-lock-note" role="status"><strong>Playoffs aguardam os classificados oficiais</strong><span>Assim que a fase de grupos terminar, a organização publicará os quatro times e a segunda etapa será liberada.</span></div>`;
  return `<section class="pickem-official-seeds" aria-label="Times classificados oficialmente"><span class="portal-kicker">Classificados oficiais</span><ol>${seeds.map((id,index) => `<li><strong>${index+1}º</strong><span>${teamLogo(id) ? `<img src="${esc(teamLogo(id))}" alt="" class="pickem-standings-logo" width="20" height="20"> ` : ''}${esc(teamName(id))}</span></li>`).join('')}</ol></section>`;
}

function adminSeedsMarkup() {
  if (verifiedAdminUserId !== sessionUser()?.id) return '';
  const seeds = playoffSeeds();
  const standings = resolveOfficialGroupStandings(settings);
  const supported = settings?.group_standings_supported === true;
  const selected = Array.from({length:6},(_,index) => !supported && index >= 4 ? '' : adminSeedDraft[index] ?? standings?.[index] ?? seeds?.[index] ?? '');
  const canPublish = Date.now() >= PLAYOFF_RELEASE_NOT_BEFORE;
  return `<section class="pickem-admin-seeds pickem-panel" aria-labelledby="pickem-admin-seeds-title"><span class="portal-kicker">Administração</span><h3 id="pickem-admin-seeds-title">Classificação oficial</h3>
    ${standings ? `<p>Classificação publicada: ${standings.map((id,index) => `${index+1}º ${esc(teamName(id))}`).join(' · ')}</p>` : seeds ? `<p>Quatro classificados publicados: ${seeds.map((id,index) => `${index+1}º ${esc(teamName(id))}`).join(' · ')}. 5º e 6º ainda não foram publicados.</p>` : `<p>Confirme o fim dos grupos e a ordem oficial dos times. Publicação disponível após ${dateTime(CJ7_GROUP_MATCHES[CJ7_GROUP_MATCHES.length-1].scheduledAt)}.</p>`}
    <p>1º a 4º: classificados aos playoffs. 5º e 6º: classificação final da fase de grupos.</p>
    ${!supported ? '<p id="pickem-standings-unavailable" class="pickem-save-status">A publicação de 5º e 6º ainda não está disponível neste servidor. Somente os quatro classificados podem ser publicados.</p>' : ''}
    <div class="pickem-seed-fields">${[1,2,3,4,5,6].map(rank => `<label>${rank}º colocado<select class="input" data-pickem-seed="${rank}" ${saving || (!supported && rank > 4) ? 'disabled' : ''} ${!supported && rank > 4 ? 'aria-describedby="pickem-standings-unavailable"' : ''}><option value="">Selecionar time</option>${CJ7_TEAMS.map(item => `<option value="${item.id}" ${selected[rank-1] === item.id ? 'selected' : ''} ${selected.includes(item.id) && selected[rank-1] !== item.id ? 'disabled' : ''}>${esc(item.name)}</option>`).join('')}</select></label>`).join('')}</div>
    <button type="button" class="btn btn-secondary" data-pickem-publish-seeds ${saving || !canPublish ? 'disabled' : ''}>${saving ? 'Publicando…' : supported ? 'Publicar classificação completa' : 'Publicar quatro classificados'}</button>
    <p class="pickem-save-status ${adminSeedError ? 'is-error' : ''}" role="status" aria-live="polite">${esc(adminSeedError || adminSeedMessage)}</p>
  </section>`;
}

function ownFormMarkup() {
  const tieLocked = isGroupTieOrderLocked(fantasyRounds);
  const tieOptions = {autoResolveTies:tieLocked};
  const standings = projectStandings(picks,tieOptions);
  const semis = officialSemifinals(playoffSeeds());
  const final = projectedFinal(picks);
  const savedPicks = savedEntry ? normalizePickem(savedEntry.picks,playoffSeeds()) : null;
  const stageIsGroup = activeStage === 'group';
  const groupMatchErrors = validateGroupPicks(picks,{fantasyRounds,filterOpenRounds:true});
  const tieOrderErrors = validateGroupTieOrders(picks,tieOptions);
  const errors = stageIsGroup ? [...groupMatchErrors,...tieOrderErrors] : validatePlayoffPicks(picks,playoffSeeds());
  const complete = stageIsGroup ? errors.length === 0 : errors.length === 0;
  const stageLocked = isActiveStageLocked();
  const saveMessage = formError || clientError || pendingTieOrderMessage() || (loadingUserId === currentUserId ? 'Carregando seus picks salvos…' : stageLocked ? 'Esta etapa está fechada para novas alterações.' : savedEntry ? `Último salvamento: ${dateTime(savedEntry.updated_at)}.` : complete ? 'Etapa completa e pronta para salvar.' : stageIsGroup ? groupMatchErrors.length ? `Faltam ${groupMatchErrors.length} resultados de jogos abertos.` : `Ordene ${tieOrderErrors.length} empate(s) para fechar sua projeção.` : 'Escolha os vencedores das semifinais e o campeão.');
  const groupShare = savedPicks && !validateGroupPicks(savedPicks,{fantasyRounds,filterOpenRounds:true}).length && !validateGroupTieOrders(savedPicks,tieOptions).length ? shareMarkup('group',savedPicks) : '';
  const playoffShare = savedPicks && isPlayoffsReleased() && !validatePlayoffPicks(savedPicks,playoffSeeds()).length ? shareMarkup('playoffs',savedPicks) : '';
  const projectionReady = isGroupStageComplete(picks) && !tieOrderErrors.length;
  const groupFormHint = errors.length
    ? stageLocked ? 'Etapa fechada.' : groupMatchErrors.length ? `Faltam ${groupMatchErrors.length} palpites da fase de grupos.` : `Defina a ordem manual de ${tieOrderErrors.length} empate(s).`
    : stageLocked ? 'Suas escolhas desta etapa estão congeladas.' : 'Etapa completa. Salve para registrar suas escolhas.';
  return `<div class="pickem-layout">
    <div class="pickem-content">
      ${stageNavigationMarkup()}
      ${stageIsGroup ? `<section class="pickem-stage" aria-labelledby="pickem-groups-title">
        <header class="pickem-stage-heading"><div><span class="portal-kicker">15 partidas · 5 rodadas · MD2</span><h2 id="pickem-groups-title">Fase de grupos</h2><p>Escolha vitória ou empate por confronto. Cada mapa vencido vale 1 ponto: 2–0 dá 2/0; 1–1 dá 1 ponto para cada time.</p></div><span class="pickem-progress">${Object.values(picks.group).filter(Boolean).length}/15</span></header>
        <div class="pickem-rounds">${groupRoundsMarkup()}</div>
      </section>${standingsMarkup()}${projectedBracketMarkup()}` : `<section class="pickem-stage" aria-labelledby="pickem-playoffs-title">
        <header class="pickem-stage-heading"><div><span class="portal-kicker">29 nov · 06 dez</span><h2 id="pickem-playoffs-title">Bracket dos playoffs</h2><p>Os classificados são oficiais. Escolha os dois semifinalistas e o campeão.</p></div><span class="pickem-progress">${(picks.playoffs.semifinal1 ? 1 : 0)+(picks.playoffs.semifinal2 ? 1 : 0)+(picks.playoffs.champion ? 1 : 0)}/3</span></header>
        ${playoffSeedsMarkup()}${bracketMarkup(semis,final)}
      </section>`}${adminSeedsMarkup()}
    </div>
    <aside class="pickem-sidebar">
      <section class="pickem-save-panel pickem-panel" aria-labelledby="pickem-save-title">
        <span class="portal-kicker">Sua previsão</span><h2 id="pickem-save-title">${stageLocked ? 'Etapa encerrada' : 'Pronto para salvar?'}</h2>
        <p>O Pick’em fica vinculado a <strong>@${esc(username(sessionUser()))}</strong>. Cada etapa é salva separadamente.</p>
        ${stageIsGroup ? projectionReady ? `<div class="pickem-qualifiers"><strong>Semifinalistas previstos</strong><ol>${standings.slice(0,4).map((item,index) => `<li><span>${index+1}º</span>${item.logo ? `<img src="${esc(item.logo)}" alt="" class="pickem-standings-logo" width="16" height="16"> ` : ''}${esc(item.name)}</li>`).join('')}</ol></div>` : `<div class="pickem-qualifiers"><strong>Classificação em construção</strong><p>${isGroupStageComplete(picks) ? 'Ordene os empates para fechar as posições.' : 'Complete os 15 resultados para calcular o bracket.'}</p></div>` : playoffSeeds() ? `<div class="pickem-qualifiers"><strong>Classificados oficiais</strong><ol>${playoffSeeds().map((id,index) => `<li><span>${index+1}º</span>${teamLogo(id) ? `<img src="${esc(teamLogo(id))}" alt="" class="pickem-standings-logo" width="16" height="16"> ` : ''}${esc(teamName(id))}</li>`).join('')}</ol></div>` : ''}
        ${errors.length ? `<p class="pickem-form-hint">${stageIsGroup ? groupFormHint : stageLocked ? 'Etapa fechada.' : `Faltam ${errors.length} escolhas para completar esta etapa.`}</p>` : `<p class="pickem-form-hint is-success">${stageLocked ? 'Suas escolhas desta etapa estão congeladas.' : 'Etapa completa. Salve para registrar suas escolhas.'}</p>`}
        <button type="button" class="btn btn-primary pickem-save-button ${saving ? 'is-loading' : ''}" data-pickem-save ${saving ? 'aria-busy="true"' : ''} ${!complete || !client || saving || loadingUserId === currentUserId || stageLocked ? 'disabled' : ''}>${saving ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Salvando palpites…' : savedEntry ? `Salvar ${stageIsGroup ? 'fase de grupos' : 'playoffs'}` : 'Salvar etapa'}</button>
        <p class="pickem-save-status ${clientError || formError || (groupTieOrderPending && !isLocked()) ? 'is-error' : ''}" role="status" aria-live="polite">${esc(saveMessage)}</p>
        ${groupShare}${playoffShare}
      </section>
      <p class="pickem-source-note">Dados e horários conforme a tabela oficial. O desempate manual controla sua projeção enquanto os picks estão abertos; após o prazo, empates sem ordem manual salva usam a ordenação automática alfabética. A classificação oficial segue número de vitórias, confronto direto, RD, Facadas/Zews e sorteio.</p>
    </aside>
  </div>`;
}

const shareImageCache = new Map();

function resolveAssetUrl(src) {
  if (!src) return '';
  if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:')) return src;
  if (typeof window !== 'undefined' && window.location?.origin) {
    try { return new URL(src, window.location.origin).href; } catch (_) {}
  }
  return src;
}

function preloadImage(src) {
  const url = resolveAssetUrl(src);
  if (!url) return Promise.resolve(null);
  if (shareImageCache.has(url)) return Promise.resolve(shareImageCache.get(url));
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { shareImageCache.set(url, img); resolve(img); };
    img.onerror = () => { shareImageCache.set(url, null); resolve(null); };
    img.src = url;
  });
}

async function preloadShareAssets() {
  const user = sessionUser();
  const avatarUrl = user?.user_metadata?.steam_avatar_url || user?.user_metadata?.avatar_url || null;
  const urls = [
    '/assets/CJL-logo-color-s1.png',
    '/assets/knives/1st.png',
    ...CJ7_TEAMS.map(t => t.logo).filter(Boolean),
    ...(avatarUrl ? [avatarUrl] : [])
  ];
  await Promise.all(urls.map(preloadImage));
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try { await document.fonts.ready; } catch (_) {}
  }
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const r = typeof radius === 'number' ? radius : Array.isArray(radius) ? (radius[0] || 0) : 8;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawTeamLogo(ctx, teamId, x, y, size) {
  const t = team(teamId);
  const src = t?.logo ? resolveAssetUrl(t.logo) : null;
  const img = src ? shareImageCache.get(src) : null;
  const radius = Math.max(4, Math.round(size * 0.18));

  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#161624';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (img && img.naturalWidth) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, radius);
    ctx.clip();
    const pad = Math.max(2, Math.round(size * 0.08));
    ctx.drawImage(img, x + pad, y + pad, size - (pad * 2), size - (pad * 2));
    ctx.restore();
  } else {
    ctx.fillStyle = '#FF5500';
    ctx.font = `700 ${Math.round(size * 0.42)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = (t?.name || teamId || '??').split(' ').map(w => w[0]).slice(0, 2).join('');
    ctx.fillText(initials, x + size / 2, y + size / 2);
  }
  ctx.restore();
}

function drawImg(ctx, src, x, y, width, height, radius = 0) {
  const img = shareImageCache.get(src);
  if (!img || !img.naturalWidth) return false;
  ctx.save();
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, width, height, radius);
    ctx.clip();
  }
  ctx.drawImage(img, x, y, width, height);
  ctx.restore();
  return true;
}

async function canvasToPdfBlob(canvas) {
  const jpegBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!jpegBlob) throw new Error('Não foi possível gerar dados de imagem para o PDF.');
  const jpegBuffer = new Uint8Array(await jpegBlob.arrayBuffer());

  const width = canvas.width;
  const height = canvas.height;

  const ptWidth = 595.28;
  const margin = 16;
  const maxW = ptWidth - (margin * 2);
  const ratio = maxW / width;
  const imgW = width * ratio;
  const imgH = height * ratio;
  const ptHeight = imgH + (margin * 2);
  const imgX = margin;
  const imgY = margin;

  const contentStream = `q\n${imgW.toFixed(2)} 0 0 ${imgH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm\n/Im1 Do\nQ\n`;
  const enc = new TextEncoder();
  const contentBytes = enc.encode(contentStream);

  const header = enc.encode("%PDF-1.4\n");
  const offsets = [];
  const parts = [];
  let currentOffset = header.length;
  parts.push(header);

  function addObj(str, extraBytes) {
    offsets.push(currentOffset);
    const headBytes = enc.encode(str);
    const totalLen = headBytes.length + (extraBytes ? extraBytes.length : 0);
    currentOffset += totalLen;
    parts.push(headBytes);
    if (extraBytes) parts.push(extraBytes);
  }

  addObj("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  addObj("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  addObj(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptWidth.toFixed(2)} ${ptHeight.toFixed(2)}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

  const imgHeader = `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBuffer.length} >>\nstream\n`;
  const imgFooter = enc.encode("\nendstream\nendobj\n");
  const fullImgHeader = enc.encode(imgHeader);
  offsets.push(currentOffset);
  currentOffset += fullImgHeader.length + jpegBuffer.length + imgFooter.length;
  parts.push(fullImgHeader, jpegBuffer, imgFooter);

  addObj(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`, enc.encode(contentStream + "endstream\nendobj\n"));

  const startXref = currentOffset;
  let xref = `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 0; i < offsets.length; i++) {
    xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  xref += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  parts.push(enc.encode(xref));

  return new Blob(parts, { type: 'application/pdf' });
}

function shareMarkup(stage, value) {
  const isGroup = stage === 'group';
  const ofStage = isGroup ? 'da fase de grupos' : 'dos playoffs';
  const title = isGroup ? 'Fase de grupos' : 'Playoffs';
  const height = isGroup ? 1380 : 1080;
  return `<section class="pickem-share-panel" aria-labelledby="pickem-share-${stage}-title">
    <span class="portal-kicker">Pick’em salvo</span>
    <h3 id="pickem-share-${stage}-title">${title}</h3>
    <canvas data-pickem-canvas="${stage}" width="1080" height="${height}" role="img" aria-label="Imagem do Pick’em ${ofStage} da CJ7 de @${esc(username(sessionUser()))}" aria-describedby="pickem-share-alt-${stage}"></canvas>
    <div class="pickem-share-actions">
      <button type="button" data-pickem-share="${stage}" aria-label="Compartilhar picks ${ofStage}">Compartilhar</button>
      <button type="button" data-pickem-download="${stage}" aria-label="Baixar PNG ${ofStage}">Baixar PNG</button>
      <button type="button" data-pickem-pdf="${stage}" aria-label="Baixar PDF ${ofStage}">Baixar PDF</button>
    </div>
    <p data-pickem-share-status="${stage}" role="status" aria-live="polite"></p>
    <p id="pickem-share-alt-${stage}" class="sr-only" data-pickem-share-alt="${stage}">${esc(shareText(stage, value))}</p>
  </section>`;
}

function shareText(stage, value) {
  if (stage === 'group') {
    const standings = projectStandings(value,{autoResolveTies:isLocked()}).map((item, index) => `${index + 1}º ${item.name} · ${item.points} pts`);
    const matches = CJ7_GROUP_MATCHES.map(match => `R${match.round}: ${teamName(match.home)} x ${teamName(match.away)} — ${groupResultName(value.group[match.id])}`);
    return [`Pick’em CJ7 · Fase de grupos · @${username(sessionUser())}`, 'Classificação projetada:', ...standings, ...matches].join('\n');
  }
  const seeds = playoffSeeds() || [];
  const semifinals = officialSemifinals(seeds).map(match => `${match.label}: ${teamName(match.home)} x ${teamName(match.away)} — ${teamName(value.playoffs[match.id])}`);
  return [`Pick’em CJ7 · Playoffs · @${username(sessionUser())}`, `Classificados: ${seeds.map((id, index) => `${index + 1}º ${teamName(id)}`).join(' · ')}`, ...semifinals, `Final: ${teamName(projectedFinal(value)?.home)} x ${teamName(projectedFinal(value)?.away)}`, `Campeão: ${teamName(value.playoffs.champion)}`].join('\n');
}

async function drawShareImage(canvas, stage, value) {
  await preloadShareAssets();
  const isGroup = stage === 'group';
  canvas.width = 1080;
  canvas.height = isGroup ? 1380 : 1080;
  const ctx = canvas.getContext('2d');
  const width = canvas.width, height = canvas.height;

  // Background Canvas
  ctx.fillStyle = '#0A0A0F';
  ctx.fillRect(0, 0, width, height);

  // Outer container card
  const pad = 36;
  const innerW = width - (pad * 2);
  const innerH = height - (pad * 2);
  ctx.save();
  drawRoundedRect(ctx, pad, pad, innerW, innerH, 16);
  ctx.fillStyle = '#12121A';
  ctx.fill();
  ctx.strokeStyle = '#232332';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Top accent bar
  ctx.save();
  drawRoundedRect(ctx, pad, pad, innerW, 10, [16, 16, 0, 0]);
  ctx.fillStyle = '#FF5500';
  ctx.fill();
  ctx.restore();

  // Header: Left (Logo & Titles & Stage Badge)
  const cjlDrawn = drawImg(ctx, '/assets/CJL-logo-color-s1.png', 72, 64, 80, 80);
  if (!cjlDrawn) {
    ctx.save();
    drawRoundedRect(ctx, 72, 64, 80, 80, 12);
    ctx.fillStyle = '#FF5500';
    ctx.fill();
    ctx.fillStyle = '#0A0A0F';
    ctx.font = '800 34px "Bebas Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CJ7', 112, 104);
    ctx.restore();
  }

  // Brand Titles
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Bebas Neue", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('COPA JUNGE', 172, 100);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('PICK’EM CJ7', 172, 126);

  // Stage Pill Badge below title
  const stagePillText = isGroup ? '● FASE DE GRUPOS · MD2' : '● PLAYOFFS · ELIMINAÇÃO';
  ctx.save();
  drawRoundedRect(ctx, 172, 138, 224, 28, 6);
  ctx.fillStyle = 'rgba(255, 85, 0, 0.12)';
  ctx.fill();
  ctx.strokeStyle = '#FF5500';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#FF5500';
  ctx.font = '800 11px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stagePillText, 284, 152);
  ctx.restore();

  // Header: Right (User Profile Area: Avatar Icon + Username)
  const user = sessionUser();
  const userHandle = username(user);
  const avatarUrl = user?.user_metadata?.steam_avatar_url || user?.user_metadata?.avatar_url || null;
  const pCenterX = 948;
  const pCenterY = 96;
  const pRadius = 34;

  const avatarImg = avatarUrl ? (shareImageCache.get(resolveAssetUrl(avatarUrl)) || null) : null;

  if (avatarImg && typeof ctx.drawImage === 'function') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pCenterX, pCenterY, pRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatarImg, pCenterX - pRadius, pCenterY - pRadius, pRadius * 2, pRadius * 2);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(pCenterX, pCenterY, pRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pCenterX, pCenterY, pRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#1F1F2E';
    ctx.fill();
    ctx.strokeStyle = '#FF5500';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 24px "Bebas Neue", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = (userHandle || 'CJ').slice(0, 2).toUpperCase();
    ctx.fillText(initials, pCenterX, pCenterY);
    ctx.restore();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`@${userHandle}`, pCenterX, 154);
  ctx.textAlign = 'left';

  // Divider below header
  ctx.fillStyle = '#232334';
  ctx.fillRect(72, 192, 936, 1);

  if (isGroup) {
    // SECTION 1: Classificação Projetada
    ctx.fillStyle = '#FF5500';
    ctx.font = '700 26px "Bebas Neue", sans-serif';
    ctx.fillText('CLASSIFICAÇÃO PROJETADA', 72, 228);

    const cpWidth = ctx.measureText('CLASSIFICAÇÃO PROJETADA').width;
    const cpBadgeX = 72 + cpWidth + 18;
    const cpBadgeW = 195;
    const cpBadgeH = 22;
    const cpBadgeY = 212;

    ctx.save();
    drawRoundedRect(ctx, cpBadgeX, cpBadgeY, cpBadgeW, cpBadgeH, 4);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#10B981';
    ctx.font = '800 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TOP 4 AVANÇAM AOS PLAYOFFS', cpBadgeX + (cpBadgeW / 2), cpBadgeY + (cpBadgeH / 2));
    ctx.restore();

    const standings = projectStandings(value,{autoResolveTies:isLocked()});
    standings.forEach((item, index) => {
      const isQual = index < 4;
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = col === 0 ? 72 : 552;
      const y = 246 + (row * 62);
      const cardW = 456;
      const cardH = 54;

      ctx.save();
      drawRoundedRect(ctx, x, y, cardW, cardH, 8);
      ctx.fillStyle = isQual ? '#171B26' : '#14141E';
      ctx.fill();
      ctx.strokeStyle = isQual ? '#203328' : '#222230';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Left qualify stripe
      ctx.beginPath();
      drawRoundedRect(ctx, x, y, 4, cardH, [8, 0, 0, 8]);
      ctx.fillStyle = isQual ? '#10B981' : '#333344';
      ctx.fill();
      ctx.restore();

      // Rank text
      ctx.fillStyle = isQual ? '#10B981' : '#71717A';
      ctx.font = '800 17px Inter, sans-serif';
      ctx.fillText(`${index + 1}º`, x + 16, y + 33);

      // Team Logo
      drawTeamLogo(ctx, item.id, x + 50, y + 9, 36);

      // Team Name
      ctx.fillStyle = isQual ? '#FFFFFF' : '#8E8EA0';
      ctx.font = '700 17px Inter, sans-serif';
      ctx.fillText(item.name, x + 98, y + 34, 235);

      // Points Badge
      ctx.fillStyle = isQual ? '#FF5500' : '#71717A';
      ctx.font = '700 24px "Bebas Neue", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${item.points} PTS`, x + cardW - 16, y + 35);
      ctx.textAlign = 'left';
    });

    // Divider below standings
    ctx.fillStyle = '#232334';
    ctx.fillRect(72, 442, 936, 1);

    // SECTION 2: Confrontos das 5 Rodadas
    ctx.fillStyle = '#FF5500';
    ctx.font = '700 26px "Bebas Neue", sans-serif';
    ctx.fillText('PALPITES DAS RODADAS', 72, 476);

    ctx.fillStyle = '#71717A';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('15 CONFRONTOS · TURNO ÚNICO · MD2', 1008, 474);
    ctx.textAlign = 'left';

    const roundYStarts = [496, 642, 788, 934, 1080];
    for (let r = 1; r <= 5; r++) {
      const roundMatches = CJ7_GROUP_MATCHES.filter(m => m.round === r);
      const roundY = roundYStarts[r - 1];

      // Round Header
      ctx.fillStyle = '#0EA5E9';
      ctx.font = '800 12px Inter, sans-serif';
      ctx.fillText(`RODADA ${r}`, 72, roundY + 12);

      ctx.fillStyle = '#3F3F52';
      ctx.fillText('•', 148, roundY + 12);

      ctx.fillStyle = '#8E8EA0';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillText(CJ7_ROUND_LABELS[r - 1], 162, roundY + 12);

      // 3 Matches in round
      roundMatches.forEach((match, mIdx) => {
        const cardX = 72 + (mIdx * 320);
        const cardY = roundY + 22;
        const cardW = 296;
        const cardH = 104;
        const chosen = value?.group?.[match.id];

        ctx.save();
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 8);
        ctx.fillStyle = '#161622';
        ctx.fill();
        ctx.strokeStyle = '#262638';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        // Team 1 (Home)
        const homeIsWinner = chosen === match.home;
        drawTeamLogo(ctx, match.home, cardX + 10, cardY + 12, 28);
        ctx.fillStyle = homeIsWinner ? '#FFFFFF' : '#8E8EA0';
        ctx.font = '700 12px Inter, sans-serif';
        ctx.fillText(teamName(match.home), cardX + 44, cardY + 30, 94);

        // "VS" badge
        ctx.fillStyle = '#4A4A60';
        ctx.font = '800 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VS', cardX + 148, cardY + 30);
        ctx.textAlign = 'left';

        // Team 2 (Away)
        const awayIsWinner = chosen === match.away;
        ctx.fillStyle = awayIsWinner ? '#FFFFFF' : '#8E8EA0';
        ctx.font = '700 12px Inter, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(teamName(match.away), cardX + cardW - 44, cardY + 30, 94);
        ctx.textAlign = 'left';
        drawTeamLogo(ctx, match.away, cardX + cardW - 38, cardY + 12, 28);

        // Result Pill
        const pillX = cardX + 10;
        const pillY = cardY + 54;
        const pillW = cardW - 20;
        const pillH = 38;

        ctx.save();
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
        if (homeIsWinner) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
          ctx.fill();
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 1;
          ctx.stroke();
          drawTeamLogo(ctx, match.home, pillX + 8, pillY + 7, 24);
          ctx.fillStyle = '#10B981';
          ctx.font = '800 11px Inter, sans-serif';
          ctx.fillText(`Vitória ${teamName(match.home)} (2–0)`, pillX + 38, pillY + 23, pillW - 46);
        } else if (awayIsWinner) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
          ctx.fill();
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 1;
          ctx.stroke();
          drawTeamLogo(ctx, match.away, pillX + 8, pillY + 7, 24);
          ctx.fillStyle = '#10B981';
          ctx.font = '800 11px Inter, sans-serif';
          ctx.fillText(`Vitória ${teamName(match.away)} (2–0)`, pillX + 38, pillY + 23, pillW - 46);
        } else if (chosen === 'draw') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
          ctx.fill();
          ctx.strokeStyle = '#0EA5E9';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#0EA5E9';
          ctx.font = '800 11px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('EMPATE (1–1) · 1 PT CADA', pillX + (pillW / 2), pillY + 23);
          ctx.textAlign = 'left';
        } else {
          ctx.fillStyle = '#1E1E2C';
          ctx.fill();
          ctx.fillStyle = '#717188';
          ctx.font = '600 12px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Sem palpite', pillX + (pillW / 2), pillY + 24);
          ctx.textAlign = 'left';
        }
        ctx.restore();
      });
    }

    // Footer
    ctx.fillStyle = '#232334';
    ctx.fillRect(72, 1270, 936, 1);

    ctx.fillStyle = '#717188';
    ctx.font = '500 14px Inter, sans-serif';
    ctx.fillText('copajunge.games · Liga Competitiva Copa Junge', 72, 1312);

    ctx.fillStyle = '#0EA5E9';
    ctx.font = '700 14px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Copa Junge 7 · Pick’em Oficial Registrado', 1008, 1312);
    ctx.textAlign = 'left';
    return;
  }

  // PLAYOFFS STAGE
  const seeds = playoffSeeds() || [];
  const semis = officialSemifinals(seeds);
  const final = projectedFinal(value);

  // SECTION 1: Classificados Oficiais (Top 4)
  ctx.fillStyle = '#FF5500';
  ctx.font = '700 26px "Bebas Neue", sans-serif';
  ctx.fillText('CLASSIFICADOS OFICIAIS', 72, 228);

  ctx.fillStyle = '#71717A';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('TOP 4 DA FASE DE GRUPOS DISPUTAM O TÍTULO', 270, 226);

  seeds.forEach((id, index) => {
    const cardX = 72 + (index * 242);
    const cardY = 246;
    const cardW = 224;
    const cardH = 64;

    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 8);
    ctx.fillStyle = '#171B26';
    ctx.fill();
    ctx.strokeStyle = '#203328';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    drawRoundedRect(ctx, cardX, cardY, 4, cardH, [8, 0, 0, 8]);
    ctx.fillStyle = '#10B981';
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#10B981';
    ctx.font = '800 16px Inter, sans-serif';
    ctx.fillText(`${index + 1}º`, cardX + 14, cardY + 38);

    drawTeamLogo(ctx, id, cardX + 46, cardY + 12, 40);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px Inter, sans-serif';
    ctx.fillText(teamName(id), cardX + 96, cardY + 32, 120);

    ctx.fillStyle = '#717188';
    ctx.font = '500 12px Inter, sans-serif';
    ctx.fillText(teamCaptain(id) ? `Cap: ${teamCaptain(id)}` : 'Oficial', cardX + 96, cardY + 50, 120);
  });

  // Divider
  ctx.fillStyle = '#232334';
  ctx.fillRect(72, 332, 936, 1);

  // SECTION 2: Bracket
  ctx.fillStyle = '#FF5500';
  ctx.font = '700 26px "Bebas Neue", sans-serif';
  ctx.fillText('BRACKET DOS PLAYOFFS', 72, 366);

  ctx.fillStyle = '#71717A';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('SEMIFINAIS E GRANDE FINAL (MD3)', 272, 364);

  // Semifinal Cards
  semis.forEach((match, index) => {
    const cardX = 72;
    const cardY = index === 0 ? 386 : 632;
    const cardW = 420;
    const cardH = 224;
    const winner = value?.playoffs?.[match.id];

    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 12);
    ctx.fillStyle = '#161624';
    ctx.fill();
    ctx.strokeStyle = '#26263A';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Top Header
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '700 13px Inter, sans-serif';
    ctx.fillText(`${match.label.toUpperCase()} · 29 NOV · ${index === 0 ? '19:00' : '21:00'}`, cardX + 18, cardY + 28);

    // MD3 badge
    ctx.save();
    drawRoundedRect(ctx, cardX + cardW - 54, cardY + 14, 38, 20, 4);
    ctx.fillStyle = '#222234';
    ctx.fill();
    ctx.fillStyle = '#8E8EA0';
    ctx.font = '800 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MD3', cardX + cardW - 35, cardY + 28);
    ctx.textAlign = 'left';
    ctx.restore();

    // Team Home Row
    const homeWon = winner === match.home;
    ctx.save();
    drawRoundedRect(ctx, cardX + 14, cardY + 44, cardW - 28, 48, 6);
    ctx.fillStyle = homeWon ? 'rgba(16, 185, 129, 0.12)' : '#191928';
    ctx.fill();
    if (homeWon) {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    drawTeamLogo(ctx, match.home, cardX + 22, cardY + 52, 32);
    ctx.fillStyle = homeWon ? '#FFFFFF' : '#888899';
    ctx.font = '700 16px Inter, sans-serif';
    ctx.fillText(teamName(match.home), cardX + 64, cardY + 74, 260);

    // Team Away Row
    const awayWon = winner === match.away;
    ctx.save();
    drawRoundedRect(ctx, cardX + 14, cardY + 100, cardW - 28, 48, 6);
    ctx.fillStyle = awayWon ? 'rgba(16, 185, 129, 0.12)' : '#191928';
    ctx.fill();
    if (awayWon) {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    drawTeamLogo(ctx, match.away, cardX + 22, cardY + 108, 32);
    ctx.fillStyle = awayWon ? '#FFFFFF' : '#888899';
    ctx.font = '700 16px Inter, sans-serif';
    ctx.fillText(teamName(match.away), cardX + 64, cardY + 130, 260);

    // Advance Badge
    const pillX = cardX + 14, pillY = cardY + 158, pillW = cardW - 28, pillH = 50;
    ctx.save();
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
    ctx.fill();
    ctx.strokeStyle = '#0EA5E9';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    if (winner) {
      drawTeamLogo(ctx, winner, pillX + 14, pillY + 10, 30);
      ctx.fillStyle = '#0EA5E9';
      ctx.font = '800 15px Inter, sans-serif';
      ctx.fillText(`AVANÇA À FINAL › ${teamName(winner)}`, pillX + 54, pillY + 31, pillW - 64);
    } else {
      ctx.fillStyle = '#717188';
      ctx.font = '600 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Aguardando palpite do finalista', pillX + (pillW / 2), pillY + 31);
      ctx.textAlign = 'left';
    }
  });

  // Connecting Bracket Lines
  ctx.save();
  ctx.strokeStyle = '#FF5500';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  // Semi 1 connector
  ctx.moveTo(492, 498);
  ctx.lineTo(520, 498);
  ctx.lineTo(520, 470);
  ctx.lineTo(544, 470);
  // Semi 2 connector
  ctx.moveTo(492, 744);
  ctx.lineTo(520, 744);
  ctx.lineTo(520, 470);
  ctx.stroke();
  ctx.restore();

  // Grand Final Card
  const finalCardX = 544, finalCardY = 386, finalCardW = 464, finalCardH = 172;
  ctx.save();
  drawRoundedRect(ctx, finalCardX, finalCardY, finalCardW, finalCardH, 12);
  ctx.fillStyle = '#1A1A28';
  ctx.fill();
  ctx.strokeStyle = '#383850';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#FF5500';
  ctx.font = '700 20px "Bebas Neue", sans-serif';
  ctx.fillText('GRANDE FINAL CJ7 · 06 DEZ · 21:00', finalCardX + 18, finalCardY + 28);

  ctx.save();
  drawRoundedRect(ctx, finalCardX + finalCardW - 54, finalCardY + 14, 38, 20, 4);
  ctx.fillStyle = 'rgba(255, 85, 0, 0.15)';
  ctx.fill();
  ctx.fillStyle = '#FF5500';
  ctx.font = '800 11px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MD3', finalCardX + finalCardW - 35, finalCardY + 28);
  ctx.textAlign = 'left';
  ctx.restore();

  // Matchup Teams
  if (final?.home) drawTeamLogo(ctx, final.home, finalCardX + 24, finalCardY + 54, 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px Inter, sans-serif';
  ctx.fillText(teamName(final?.home), finalCardX + 78, finalCardY + 82, 130);

  ctx.fillStyle = '#4A4A60';
  ctx.font = '800 14px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VS', finalCardX + (finalCardW / 2), finalCardY + 82);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(teamName(final?.away), finalCardX + finalCardW - 78, finalCardY + 82, 130);
  ctx.textAlign = 'left';
  if (final?.away) drawTeamLogo(ctx, final.away, finalCardX + finalCardW - 68, finalCardY + 54, 44);

  ctx.fillStyle = '#717188';
  ctx.font = '500 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Disputa decisiva pelo troféu máximo da CJ7', finalCardX + (finalCardW / 2), finalCardY + 140);
  ctx.textAlign = 'left';

  // Champion Spotlight Card
  const champX = 544, champY = 574, champW = 464, champH = 282;

  // Glow
  ctx.save();
  const radGrad = ctx.createRadialGradient(champX + champW / 2, champY + champH / 2, 20, champX + champW / 2, champY + champH / 2, 240);
  radGrad.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
  radGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(champX - 30, champY - 30, champW + 60, champH + 60);
  ctx.restore();

  // Champ Card Box
  ctx.save();
  drawRoundedRect(ctx, champX, champY, champW, champH, 14);
  ctx.fillStyle = '#1E1810';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Top Title
  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 24px "Bebas Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏆 CAMPEÃO DA COPA JUNGE 7', champX + (champW / 2), champY + 36);

  // Trophy Image + Champion Team Logo
  const champTeamId = value?.playoffs?.champion;
  drawImg(ctx, '/assets/knives/1st.png', champX + (champW / 2) - 86, champY + 58, 68, 68);
  if (champTeamId) {
    drawTeamLogo(ctx, champTeamId, champX + (champW / 2) + 18, champY + 54, 76);
  }

  // Champion Name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 44px "Bebas Neue", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(teamName(champTeamId), champX + (champW / 2), champY + 182);

  // Official seal
  ctx.save();
  drawRoundedRect(ctx, champX + 90, champY + 212, champW - 180, 36, 8);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.15)';
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#F59E0B';
  ctx.font = '800 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ PALPITE REGISTRADO ★', champX + (champW / 2), champY + 230);
  ctx.restore();
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#232334';
  ctx.fillRect(72, 970, 936, 1);

  ctx.fillStyle = '#717188';
  ctx.font = '500 14px Inter, sans-serif';
  ctx.fillText('copajunge.games · Liga Competitiva Copa Junge', 72, 1012);

  ctx.fillStyle = '#0EA5E9';
  ctx.font = '700 14px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Copa Junge 7 · Pick’em Oficial Registrado', 1008, 1012);
  ctx.textAlign = 'left';
}

async function loadMine(userId, container) {
  if (!userId || loadedUserId === userId) return;
  loadingUserId = userId;
  window.CJPortalLoading?.start('Carregando seus palpites salvos…');
  try {
    const service = getClient();
    clientError = '';
    const entry = await service.loadMine();
    if (currentUserId !== userId) return;
    savedEntry = entry || null;
    const restored = restorePickemWithPendingTieOrder(userId,entry?.picks || emptyPickem());
    picks = restored.picks;
    groupTieOrderPending = restored.pending;
    groupTieOrderDraftStored = restored.draftStored;
  } catch (error) {
    if (currentUserId === userId) clientError = error.message || 'Não foi possível carregar seu Pick’em.';
  } finally {
    if (loadingUserId === userId) loadingUserId = '';
    window.CJPortalLoading?.stop();
    if (currentUserId === userId) {
      loadedUserId = userId;
      if (container.isConnected) {
        renderInto(container);
        applyPendingAnonPick(container);
      }
    }
  }
}

async function loadSettings(container) {
  if (settingsLoading) return;
  settingsLoading = true;
  window.CJPortalLoading?.start('Sincronizando prazos do Pick’em…');
  try {
    settings = await getClient().loadSettings();
    settingsLoaded = true;
    clientError = '';
    if (savedEntry) {
      const restored = restorePickemWithPendingTieOrder(currentUserId,savedEntry.picks);
      picks = restored.picks;
      groupTieOrderPending = restored.pending;
      groupTieOrderDraftStored = restored.draftStored;
    }
    if (!stageSelectedByUser) activeStage = isPlayoffsReleased() ? 'playoffs' : 'group';
  } catch (error) {
    settingsLoaded = true;
    clientError = error.message || 'Não foi possível carregar a etapa atual do Pick’em.';
  } finally {
    settingsLoading = false;
    window.CJPortalLoading?.stop();
    if (container.isConnected) renderInto(container);
  }
}

function verifyAdmin(container) {
  const user = sessionUser();
  if (!isAdminSession(readPickemSession()) || !user?.id || verifiedAdminUserId === user.id || verifyingAdminUserId === user.id) return;
  verifyingAdminUserId = user.id;
  void verifyAdminSession(readPickemSession()).then(valid => {
    if (valid) verifiedAdminUserId = user.id;
  }).finally(() => {
    verifyingAdminUserId = '';
    if (container.isConnected) renderInto(container);
  });
}

async function loadPublic(container) {
  if (publicLoaded || publicLoading) return;
  publicLoading = true;
  try {
    publicEntries = await getClient().loadPublic();
    publicLoaded = true;
    clientError = '';
  } catch (error) {
    publicLoaded = true;
    clientError = error.message || 'Não foi possível carregar a tabela pública.';
  } finally {
    publicLoading = false;
    if (container.isConnected) renderInto(container);
  }
}

function entryDetailsMarkup(value, prefix) {
  const safe = normalizePickem(value,playoffSeeds());
  const rounds = Array.from({length:5},(_,index) => {
    const fixtures = CJ7_GROUP_MATCHES.filter(match => match.round === index+1);
    return `<section><h4>Rodada ${index+1}</h4><ul>${fixtures.map(match => {
      const feedback = resultFeedback('group',match,safe.group[match.id]);
      const feedbackId = `pickem-result-${prefix}-${match.id}`;
      return `<li class="pickem-entry-result-row pickem-result-${feedback.state}" aria-describedby="${feedbackId}"><span>${teamLogo(match.home) ? `<img src="${esc(teamLogo(match.home))}" alt="" class="pickem-standings-logo" width="16" height="16"> ` : ''}${esc(teamName(match.home))} × ${esc(teamName(match.away))}${teamLogo(match.away) ? ` <img src="${esc(teamLogo(match.away))}" alt="" class="pickem-standings-logo" width="16" height="16">` : ''}</span><strong>${esc(groupResultName(safe.group[match.id]))}</strong>${resultFeedbackMarkup(feedback,feedbackId)}</li>`;
    }).join('')}</ul></section>`;
  }).join('');
  const semis = officialSemifinals(playoffSeeds());
  const final = projectedFinal(safe);
  const playoffRows = semis.map(match => {
    const feedbackId = `pickem-result-${prefix}-${match.id}`;
    return `<div aria-describedby="${feedbackId}"><p><span>${teamLogo(match.home) ? `<img src="${esc(teamLogo(match.home))}" alt="" class="pickem-standings-logo" width="16" height="16"> ` : ''}${esc(teamName(match.home))} × ${esc(teamName(match.away))}</span><strong>→ ${esc(teamName(safe.playoffs[match.id]))}</strong></p>${resultFeedbackMarkup(resultFeedback('playoff',match,safe.playoffs[match.id]),feedbackId)}</div>`;
  }).join('');
  const championId = `pickem-result-${prefix}-champion`;
  return `<div class="pickem-entry-details"><div class="pickem-entry-group-grid">${rounds}</div><section class="pickem-entry-bracket"><h4>Playoffs</h4>${semis.length ? `${playoffRows}<div aria-describedby="${championId}"><p><span>Final: ${esc(teamName(final?.home))} × ${esc(teamName(final?.away))}</span><strong>· Campeão: ${esc(teamName(safe.playoffs.champion))}</strong></p>${resultFeedbackMarkup(resultFeedback('champion',final,safe.playoffs.champion),championId)}</div>` : '<p>Etapa aguardando os classificados oficiais.</p>'}</section></div>`;
}

function publicTableMarkup() {
  const entries = rankPickemEntries(publicEntries || [],globalThis.CJ7MatchResults);
  if (publicLoading) return `<p class="pickem-save-status" role="status">Carregando os Pick’ems publicados…</p>`;
  if (!entries.length) return `<div class="pickem-empty"><strong>Nenhum Pick’em publicado ainda.</strong><p>As previsões aparecem aqui após o bloqueio do prazo.</p></div>`;
  return `<div class="pickem-public-table-wrap"><table class="pickem-public-table"><thead><tr><th>Participante</th><th>Acertos</th><th>Classificados previstos</th><th>Campeão previsto</th><th>Previsão completa</th></tr></thead><tbody>${entries.map((entry,index) => {
    const safe = normalizePickem(entry.picks,playoffSeeds());
    const qualified = isGroupStageComplete(safe)
      ? projectStandings(safe,{autoResolveTies:isLocked()}).slice(0,4).map(item => item.name).join(' · ')
      : '—';
    return `<tr><td><strong>#${index+1} @${esc(entry.username)}</strong><small>Salvo ${dateTime(entry.updated_at)}</small></td><td class="pickem-correct-count">${entry.correctCount}</td><td>${esc(qualified)}</td><td class="pickem-public-champion">${esc(teamName(safe.playoffs.champion))}</td><td><details><summary>Ver todos os picks</summary>${entryDetailsMarkup(safe,`public-${index}`)}</details></td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function publicMarkup() {
  return `<section class="pickem-public" aria-labelledby="pickem-public-title">
    <header class="pickem-stage-heading"><div><span class="portal-kicker">CJ7 · picks públicos</span><h2 id="pickem-public-title">Ranking</h2><p>1 acerto por confronto correto · até 3 por rodada e 15 na fase de grupos.</p><p>Confrontos homologados apenas · acertos não são pontos. Posições de 1º a 6º não entram nesta coluna; sua pontuação permanece inalterada.</p><p>Os picks dos playoffs ficam ocultos enquanto essa etapa estiver aberta.</p></div>${isLocked() ? '<span class="pickem-locked-badge">PALPITES DE GRUPOS ENCERRADOS</span>' : '<span class="pickem-locked-badge">FASE DE GRUPOS EM ANDAMENTO</span>'}</header>
    ${clientError ? `<p class="pickem-save-status is-error" role="status">${esc(clientError)}</p>` : ''}${publicTableMarkup()}
  </section>`;
}

function loggedOutMarkup() {
  const playoffStage = activeStage === 'playoffs';
  // Redesign: conteúdo público visível sem login; tocar num time ou salvar abre o modal "Entrar na Conta"
  // e o pick é aplicado depois do login (pendingAnonPick).
  return `<div class="pickem-login-context" role="note"><span>Entre para salvar ${playoffStage ? 'seus picks dos playoffs' : 'seus picks da fase de grupos'}.</span><span class="pickem-login-context-actions"><button type="button" class="btn btn-primary" data-pickem-auth="login">Entrar</button><button type="button" class="btn btn-secondary" data-pickem-auth="signup">Criar conta</button></span></div>${ownFormMarkup()}`;
}

function pageMarkup() {
  const user = sessionUser();
  const isSyncing = settingsLoading || Boolean(loadingUserId);
  const syncBanner = isSyncing
    ? `<div class="hud-loading-banner" role="status" aria-live="polite"><span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> <span>Sincronizando seus palpites salvos e prazos oficiais…</span></div>`
    : '';

  return `<div class="pickem-root">
    ${syncBanner}
    <nav class="portal-breadcrumb" aria-label="Breadcrumb"><a class="breadcrumb-item" href="/?tab=cj7&amp;season=COPA_JUNGE_7">Copa Junge 7</a><span class="breadcrumb-separator" aria-hidden="true">/</span><span class="breadcrumb-current" aria-current="page">Pick’ems</span></nav>
    <header class="pickem-page-heading"><div><span class="portal-kicker">Copa Junge · edição 07</span><h1 class="font-display">${renderIconHTML('list-checks')}PICK’EM CJ7</h1><p>Faça seus palpites em duas etapas independentes.</p></div>${isLocked() ? '<span class="pickem-locked-badge">PALPITES DE GRUPOS ENCERRADOS</span>' : ''}</header>
    <nav class="pickem-view-tabs" aria-label="Visualização do Pick’em">
      <button type="button" data-pickem-view="mine" aria-pressed="${activeView === 'mine'}" aria-controls="pickem-view-panel">Meus palpites</button>
      <button type="button" data-pickem-view="ranking" aria-pressed="${activeView === 'ranking'}" aria-controls="pickem-view-panel">Ranking</button>
    </nav>
    <div id="pickem-view-panel">${activeView === 'ranking'
      ? publicMarkup()
      : `${countdownMarkup()}${user ? ownFormMarkup() : loggedOutMarkup()}`}</div>
  </div>`;
}


function renderInto(container) {
  if (!container) return;
  if (!fantasyRoundsLoaded) {
    ensureFantasyRounds().then(() => {
      renderInto(container);
    });
  }
  if (events) events.abort();
  events = new AbortController();
  const user = sessionUser();
  const userId = user?.id || '';
  if (userId && currentUserId !== userId) {
    currentUserId = userId;
    loadedUserId = '';
    loadingUserId = '';
    savedEntry = null;
    picks = emptyPickem();
    groupTieOrderPending = false;
    groupTieOrderDraftStored = false;
    adminSeedDraft = [];
  }
  if (userId) authPromptShown = false;
  if (!userId) {
    currentUserId = '';
    verifiedAdminUserId = '';
    loadedUserId = '';
    savedEntry = null;
    picks = emptyPickem();
    groupTieOrderPending = false;
    groupTieOrderDraftStored = false;
    adminSeedDraft = [];
  }
  reconcileGroupLockTransition();
  if (settingsLoaded && !stageSelectedByUser) activeStage = isPlayoffsReleased() ? 'playoffs' : 'group';
  const shouldLoadSettings = !settingsLoaded && !settingsLoading;
  const shouldLoadMine = settingsLoaded && userId && loadedUserId !== userId && loadingUserId !== userId;
  if (shouldLoadMine) loadingUserId = userId;
  try { client = getClient(); clientError = ''; }
  catch (error) { clientError = error.message || 'Pick’em indisponível.'; }
  const focusedView = container.contains(document.activeElement) ? document.activeElement?.dataset?.pickemView : null;
  container.innerHTML = pageMarkup();
  if (['mine','ranking'].includes(focusedView)) container.querySelector(`[data-pickem-view="${focusedView}"]`)?.focus();
  container.setAttribute('aria-label','Pick’em da Copa Junge 7');

  const authRequired = (!isLocked() && activeStage === 'group') || (activeStage === 'playoffs' && isPlayoffsReleased());
  // Redesign: sem abrir o modal sozinho; o modal abre ao tocar num time/salvar (requireLoginFor).
  void authRequired;
  if (shouldLoadSettings) void loadSettings(container);
  if (shouldLoadMine) void loadMine(userId,container);
  if (isAdminSession(readPickemSession())) verifyAdmin(container);
  if ((isLocked() || activeView === 'ranking') && !publicLoaded && !publicLoading) void loadPublic(container);
  if (savedEntry) {
    const savedPicks = normalizePickem(savedEntry.picks,playoffSeeds());
    container.querySelectorAll('[data-pickem-canvas]').forEach(canvas => drawShareImage(canvas,canvas.dataset.pickemCanvas,savedPicks));
  }

  container.addEventListener('click',event => handleClick(event,container),{signal:events.signal});
  container.addEventListener('change',event => {
    const seed = event.target.closest('[data-pickem-seed]');
    if (seed) {
      adminSeedDraft[Number(seed.dataset.pickemSeed)-1] = seed.value;
      const selects = [...container.querySelectorAll('[data-pickem-seed]')];
      const selected = selects.map(select => select.value).filter(Boolean);
      selects.forEach(select => [...select.options].forEach(option => {
        option.disabled = Boolean(option.value && option.value !== select.value && selected.includes(option.value));
      }));
    }
  },{signal:events.signal});
  startCountdown(container);
}

let pendingAnonPick = null;

function requireLoginFor(container, pending) {
  pendingAnonPick = pending;
  const ask = window.CJ7RequireLogin;
  if (typeof ask === 'function') ask(() => { if (container.isConnected) renderInto(container); });
  else window.openAuthModal?.('login');
}

function applyPendingAnonPick(container) {
  if (!pendingAnonPick || !sessionUser()) return;
  const pending = pendingAnonPick;
  pendingAnonPick = null;
  const selector = pending.pickId ? `[data-pick-id="${pending.pickId}"][data-team-id="${pending.teamId}"]` : `[data-pick-type="${pending.pickType}"][data-team-id="${pending.teamId}"]`;
  const target = container.querySelector(selector);
  if (target && !target.disabled) target.click();
}

async function handleClick(event,container) {
  const button = event.target.closest('button');
  if (!button) return;
  if (!sessionUser() && (button.dataset.pickType || button.hasAttribute('data-pickem-save'))) {
    const {pickType, pickId, teamId} = button.dataset;
    requireLoginFor(container, pickType ? {pickType, pickId, teamId} : null);
    return;
  }
  if (['mine','ranking'].includes(button.dataset.pickemView)) {
    activeView = button.dataset.pickemView;
    if (activeView === 'ranking' && !publicLoaded && !publicLoading) void loadPublic(container);
    renderInto(container);
    container.querySelector(`[data-pickem-view="${activeView}"]`)?.focus();
    return;
  }
  if (button.dataset.pickemAuth) {
    window.openAuthModal?.(button.dataset.pickemAuth);
    return;
  }
  if (button.dataset.pickemStage) {
    if (button.disabled || (button.dataset.pickemStage === 'playoffs' && !isPlayoffsReleased())) return;
    activeStage = button.dataset.pickemStage;
    stageSelectedByUser = true;
    formError = '';
    renderInto(container);
    return;
  }
  if (button.hasAttribute('data-pickem-publish-seeds')) {
    await publishPlayoffSeeds(container);
    return;
  }
  if (button.hasAttribute('data-pickem-save')) {
    await savePickem(container);
    return;
  }
  if (button.hasAttribute('data-pickem-download')) {
    await shareImage(container, 'png', button.dataset.pickemDownload);
    return;
  }
  if (button.hasAttribute('data-pickem-share')) {
    await shareImage(container, 'share', button.dataset.pickemShare);
    return;
  }
  if (button.hasAttribute('data-pickem-pdf')) {
    await shareImage(container, 'pdf', button.dataset.pickemPdf);
    return;
  }
  if (button.hasAttribute('data-tie-order-move')) {
    if (isGroupTieOrderLocked(fantasyRounds)) { renderInto(container); return; }
    const teamId = button.dataset.tieOrderMove;
    const points = Number(button.dataset.tiePoints);
    const direction = button.dataset.tieDirection === 'up' ? -1 : 1;
    const block = getGroupTieBlocks(picks).find(item => item.points === points);
    if (!block) { renderInto(container); return; }
    const order = block.order.slice();
    const current = order.indexOf(teamId);
    const next = current + direction;
    if (current < 0 || next < 0 || next >= order.length) return;
    [order[current],order[next]] = [order[next],order[current]];
    if (!setGroupTieOrder(picks,points,order)) return;
    picks = normalizePickem(picks,playoffSeeds());
    if (groupTieOrderPending && activeStage === 'group') {
      if (picks.groupTieOrder.length) groupTieOrderDraftStored = persistPendingGroupTieOrder(currentUserId,picks.groupTieOrder);
      else {
        clearPendingGroupTieOrder(currentUserId);
        groupTieOrderPending = false;
        groupTieOrderDraftStored = false;
      }
    }
    formError = '';
    renderInto(container);
    container.querySelector(`[data-tie-order-move="${teamId}"][data-tie-points="${points}"][data-tie-direction="${button.dataset.tieDirection}"]`)?.focus();
    return;
  }
  const pickType = button.dataset.pickType, pickId = button.dataset.pickId, teamId = button.dataset.teamId;
  if (!pickType) return;
  if (pickType === 'group') {
    const match = CJ7_GROUP_MATCHES.find(m => m.id === pickId);
    if (match && isRoundLocked(match.round, fantasyRounds)) { renderInto(container); return; }
    picks.group[pickId] = teamId;
  }
  if (pickType === 'playoff') {
    if (isPlayoffsLocked()) { renderInto(container); return; }
    picks.playoffs[pickId] = teamId;
  }
  if (pickType === 'champion') {
    if (isPlayoffsLocked()) { renderInto(container); return; }
    picks.playoffs.champion = teamId;
  }
  picks = normalizePickem(picks,playoffSeeds());
  if (groupTieOrderPending && pickType === 'group') {
    if (picks.groupTieOrder.length) groupTieOrderDraftStored = persistPendingGroupTieOrder(currentUserId,picks.groupTieOrder);
    else {
      clearPendingGroupTieOrder(currentUserId);
      groupTieOrderPending = false;
      groupTieOrderDraftStored = false;
    }
  }
  formError = '';
  renderInto(container);
  const selector = pickId ? `[data-pick-id="${pickId}"][data-team-id="${teamId}"]` : `[data-pick-type="${pickType}"][data-team-id="${teamId}"]`;
  container.querySelector(selector)?.focus();
}

async function savePickem(container) {
  const stage = activeStage;
  const isLockedGroup = isAllGroupLocked();
  const errors = stage === 'group'
    ? [...validateGroupPicks(picks,{fantasyRounds,filterOpenRounds:true}),...validateGroupTieOrders(picks,{autoResolveTies:isGroupTieOrderLocked(fantasyRounds)})]
    : validatePlayoffPicks(picks,playoffSeeds());
  if (saving || (stage === 'group' ? isLockedGroup : isPlayoffsLocked()) || errors.length) return;
  const stagePicks = stage === 'group' ? {group:picks.group,groupTieOrder:picks.groupTieOrder} : {playoffs:picks.playoffs};
  saving = true;
  formError = '';
  window.CJPortalLoading?.start('Salvando seus palpites no servidor…');
  renderInto(container);
  try {
    const result = await getClient().save(stage,stagePicks);
    savedEntry = result?.entry;
    if (Array.isArray(savedEntry)) savedEntry = savedEntry[0];
    if (!savedEntry?.updated_at) savedEntry = {...savedEntry,username:username(sessionUser()),picks,updated_at:new Date().toISOString()};
    if (stage === 'group' && result?.groupTieOrderSaved === false && stagePicks.groupTieOrder.length) {
      groupTieOrderPending = true;
      groupTieOrderDraftStored = persistPendingGroupTieOrder(currentUserId,stagePicks.groupTieOrder);
      picks = normalizePickem({...(savedEntry.picks || stagePicks),groupTieOrder:stagePicks.groupTieOrder},playoffSeeds());
    } else {
      if (stage === 'group') {
        clearPendingGroupTieOrder(currentUserId);
        groupTieOrderPending = false;
        groupTieOrderDraftStored = false;
      }
      const restored = restorePickemWithPendingTieOrder(currentUserId,savedEntry.picks || picks);
      picks = restored.picks;
      groupTieOrderPending = restored.pending;
      groupTieOrderDraftStored = restored.draftStored;
    }
    loadedUserId = currentUserId;
  } catch (error) {
    if (stage === 'group' && error.groupTieOrderCompatibilityFallback && stagePicks.groupTieOrder.length) {
      groupTieOrderPending = true;
      groupTieOrderDraftStored = persistPendingGroupTieOrder(currentUserId,stagePicks.groupTieOrder);
      formError = `${error.message || 'Não foi possível salvar esta etapa.'} ${groupTieOrderDraftStored ? 'O desempate foi preservado neste navegador; os palpites do grupo não foram salvos.' : 'O desempate não pôde ser preservado neste navegador; os palpites do grupo não foram salvos.'}`;
    } else {
      formError = error.message || 'Não foi possível salvar esta etapa.';
    }
  } finally {
    saving = false;
    window.CJPortalLoading?.stop();
    renderInto(container);
  }
}

async function publishPlayoffSeeds(container) {
  if (Date.now() < PLAYOFF_RELEASE_NOT_BEFORE) {
    adminSeedError = 'A publicação ficará disponível após o último jogo previsto da fase de grupos.';
    renderInto(container);
    return;
  }
  const supported = settings?.group_standings_supported === true;
  const positions = supported ? [1,2,3,4,5,6] : [1,2,3,4];
  const seeds = positions.map(rank => container.querySelector(`[data-pickem-seed="${rank}"]`)?.value || '');
  if (supported ? !validateOfficialGroupStandings(seeds) : !isValidPlayoffSeeds(seeds)) {
    adminSeedError = supported ? 'Escolha seis times diferentes e válidos na ordem oficial.' : 'Escolha quatro times diferentes e válidos.';
    renderInto(container);
    return;
  }
  if (!await verifyAdminSession(readPickemSession())) {
    adminSeedError = 'Sessão administrativa inválida. Entre novamente com a conta autorizada.';
    renderInto(container);
    return;
  }
  adminSeedError = '';
  adminSeedMessage = '';
  saving = true;
  renderInto(container);
  try {
    settings = await getClient()[supported ? 'setGroupStandings' : 'setPlayoffSeeds'](seeds);
    settingsLoaded = true;
    adminSeedDraft = seeds;
    const restored = restorePickemWithPendingTieOrder(currentUserId,savedEntry?.picks || picks);
    picks = restored.picks;
    groupTieOrderPending = restored.pending;
    groupTieOrderDraftStored = restored.draftStored;
    activeStage = 'playoffs';
    stageSelectedByUser = true;
    adminSeedMessage = supported ? 'As seis posições oficiais foram publicadas. Os quatro primeiros estão classificados aos playoffs.' : 'Quatro classificados publicados. 5º e 6º não foram salvos neste servidor.';
  } catch (error) {
    adminSeedError = error.message || 'Não foi possível publicar os classificados.';
  } finally {
    saving = false;
    renderInto(container);
  }
}

async function shareImage(container, mode, stage) {
  if (stage !== 'group' && stage !== 'playoffs') return;
  const panel = container.querySelector(`[data-pickem-canvas="${stage}"]`)?.closest('.pickem-share-panel');
  const status = panel?.querySelector(`[data-pickem-share-status="${stage}"]`);
  const canvas = panel?.querySelector(`[data-pickem-canvas="${stage}"]`);
  if (!canvas || !savedEntry) return;

  const triggerSelector = mode === 'pdf' ? `[data-pickem-pdf="${stage}"]` : mode === 'share' ? `[data-pickem-share="${stage}"]` : `[data-pickem-download="${stage}"]`;
  const triggerBtn = panel?.querySelector(triggerSelector);
  const originalHtml = triggerBtn?.innerHTML;
  if (triggerBtn) {
    triggerBtn.classList.add('is-loading');
    triggerBtn.disabled = true;
    triggerBtn.setAttribute('aria-busy', 'true');
    const loadingText = mode === 'pdf' ? 'Preparando PDF…' : mode === 'share' ? 'Compartilhando…' : 'Gerando PNG…';
    triggerBtn.innerHTML = `<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> ${loadingText}`;
  }
  window.CJPortalLoading?.start(mode === 'pdf' ? 'Gerando dossiê PDF…' : 'Gerando imagem do Pick’em…');

  try {
    if (status) status.textContent = mode === 'pdf' ? 'Gerando PDF…' : 'Preparando imagem…';
    const savedPicks = normalizePickem(savedEntry.picks, playoffSeeds());
    await drawShareImage(canvas, stage, savedPicks);

    const stageLabel = stage === 'group' ? 'fase de grupos' : 'playoffs';
    const userHandle = username(sessionUser());
    const baseName = `pickem-cj7-${stage === 'group' ? 'grupos' : 'playoffs'}-${userHandle}`;

    if (mode === 'pdf') {
      try {
        if (status) status.textContent = 'Iniciando geração do dossiê em PDF…';
        const pdfBlob = await generatePickemPdfBlob(
          stage,
          savedPicks,
          playoffSeeds(),
          userHandle,
          (current, total, msg) => {
            if (status) status.textContent = `${msg} (${current}/${total})`;
          }
        );
        const fileName = `${baseName}-dossie.pdf`;
        const url = URL.createObjectURL(pdfBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        if (status) status.textContent = 'PDF do Dossiê baixado com sucesso.';
        return;
      } catch (err) {
        if (status) status.textContent = 'Erro ao gerar PDF: ' + (err.message || 'tente novamente.');
        return;
      }
    }

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      if (status) status.textContent = 'Não foi possível gerar a imagem.';
      return;
    }
    const fileName = `${baseName}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });

    if (mode === 'share' && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      try {
        await navigator.share({
          files: [file],
          title: `Pick’em CJ7 · ${stageLabel} de @${userHandle}`,
          text: `Confira meus palpites da ${stageLabel} na Copa Junge 7!`
        });
        if (status) status.textContent = 'Compartilhado com sucesso.';
        return;
      } catch (error) {
        if (error.name === 'AbortError') {
          if (status) status.textContent = '';
          return;
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    if (status) status.textContent = mode === 'share' ? 'Imagem baixada para compartilhar.' : 'PNG baixado com sucesso.';
  } finally {
    if (triggerBtn) {
      triggerBtn.classList.remove('is-loading');
      triggerBtn.disabled = false;
      triggerBtn.removeAttribute('aria-busy');
      if (originalHtml) triggerBtn.innerHTML = originalHtml;
    }
    window.CJPortalLoading?.stop();
  }
}


window.Pickem = {renderInto};
