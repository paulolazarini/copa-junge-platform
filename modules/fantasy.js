import {loadPitchRoundScores,renderPitchRoundScore} from './fantasy-pitch-round-score.mjs';
import {createFantasyMount} from './fantasy-mount.mjs';
import { renderFantasyScoreSummary } from './fantasy-score-summary.mjs';
import './auth-modal.js';
import { loadFantasyClient, loadFantasySeasons, readSession } from '../services/fantasy.js';
import { initializePortalHeader } from './portal-header.js';
import { shareModel, shareText, drawShareCard, downloadCard, canvasToPdfBlob, downloadPdf } from './fantasy-share.js';
import { initializeFantasyAdmin } from './fantasy-admin.js';
import { fantasyRoundLocked, replaceFantasyHtml, roundStatusMessage, updateMarketTeams, getMarketPlayerStatus, getTeamLogo, formatTeamDisplay, getInitials, getAvatarGradient } from './fantasy-view.js';
import { fantasyDeadlineState, hasFantasyCountdownTargets } from './fantasy-countdown.mjs';

const $ = id => document.getElementById(id);
const fantasyRoot = $('fantasy-main');
const isFantasyMounted = () => Boolean(fantasyRoot?.isConnected && $('fantasy-main')===fantasyRoot);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = value => Number(value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const when = value => value ? new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value))+' (Brasília)' : 'Horário a confirmar';
const statuses = {ABERTA:'Mercado aberto',FECHADA:'Mercado fechado',EM_APURACAO:'Em apuração',FINALIZADA:'Finalizada'};
const areas = ['time','mercado','rodadas','ranking','jogadores','populares','regras'];
let client, state, busy = false, syncAt = 0, serverAt = 0, activeArea, shareBlob, pdfBlob, card, requestVersion = 0, marketWasOpen = false, expirationRefreshKey = '';
let pendingAction = null;
let scoreSummary = null;
let pitchScores = null;
const isPublicArea = () => ['ranking','jogadores','populares'].includes(activeArea || new URL(location.href).searchParams.get('area'));

function fantasyPlayerAvatar(player) {
  const localPhoto = globalThis.CJ7PlayerPhotos?.getCJ7PlayerPhotoSources?.(player);
  if (localPhoto) return localPhoto;
  const src = player.avatar && /^https:\/\/distribution\.faceit-cdn\.net\//.test(player.avatar)
    ? player.avatar
    : '/assets/icons/user.svg';
  return {src, srcSet:'', originalSrc:src};
}

function feedback(message, error = false) {
  if (!isFantasyMounted()) return;
  const el = $('fantasy-feedback');
  if (!el) return;
  if (busy) {
    el.innerHTML = `<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> <span>${esc(message)}</span>`;
  } else {
    el.textContent = message;
  }
  el.dataset.error = String(error);
}

function serverNow() { return serverAt + performance.now()-syncAt; }
function isOpen() { return Boolean(state?.current_round?.status==='ABERTA' && serverNow()<Date.parse(state.current_round.deadline)); }
if (isFantasyMounted()) window.CJ7AuthSubmit = async ({mode,email,password,signupMetadata = {}}) => {
  if (!client) client=await loadFantasyClient();
  if (mode==='signup') {
    const result=await client.signup(email,password,new URL('/',location.origin).href,signupMetadata);
    if (!result.access_token) return {message:'Conta criada com sucesso! Verifique seu email para confirmar a conta e entrar.',tone:'success'};
  } else await client.login(email,password);
  return {authenticated:true};
};
if (isFantasyMounted() && !isPublicArea() && !readSession()?.access_token) window.openAuthModal('login');
function setArea(area, writeUrl = true) {
  if (!isFantasyMounted()) return;
  activeArea=areas.includes(area)?area:'time';
  $('fantasy-statusbar')?.toggleAttribute('hidden',isPublicArea());
  for (const id of ['fantasy-refresh','fantasy-feedback','fantasy-deadline']) { const el=$(id); if (el) el.hidden=isPublicArea(); }
  for (const value of areas) { const el=$('fantasy-'+value); if (el) el.hidden=value!==activeArea; }
  document.querySelectorAll('[data-fantasy-area]').forEach(link => {
    if (link.dataset.fantasyArea===activeArea) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    const url=new URL(location.href); url.searchParams.set('area',link.dataset.fantasyArea); link.href=url.pathname+url.search;
  });
  const drawerOpen=$('fantasy-drawer-open');
  if (drawerOpen) drawerOpen.hidden=!state?.team || !['time','mercado'].includes(activeArea);
  if (writeUrl) { const url=new URL(location.href); url.searchParams.set('area',activeArea); history.replaceState(null,'',url); }
  window.dispatchEvent(new CustomEvent('cj7:fantasy-area',{detail:{area:activeArea}}));
}

function wallet(team) {
  const pastucas=value=>`<span class="fantasy-currency"><img src="/assets/pastuca.png" alt="" aria-hidden="true"><span>${number(value)}</span></span>`;
  return `<dl class="fantasy-wallet"><div><dt>Saldo disponível</dt><dd>${pastucas(team.balance)}</dd></div><div><dt>Elenco</dt><dd>${pastucas(team.roster_value)}</dd></div><div><dt>Patrimônio</dt><dd>${pastucas(team.patrimony)}</dd></div></dl>`;
}

let teamViewMode = 'pitch';

function teamSkeletonHtml() {
  return `
    <div class="fantasy-team-profile-bar is-skeleton">
      <div class="fantasy-profile-badge-row">
        <div class="hud-skeleton" style="width:48px; height:48px; border-radius:50%;"></div>
        <div class="hud-skeleton" style="width:140px; height:24px; border-radius:6px;"></div>
      </div>
      <dl class="fantasy-wallet">
        <div><dt>Saldo disponível</dt><dd><span class="hud-skeleton" style="display:inline-block; width:80px; height:28px; border-radius:4px;"></span></dd></div>
        <div><dt>Elenco</dt><dd><span class="hud-skeleton" style="display:inline-block; width:80px; height:28px; border-radius:4px;"></span></dd></div>
        <div><dt>Patrimônio</dt><dd><span class="hud-skeleton" style="display:inline-block; width:80px; height:28px; border-radius:4px;"></span></dd></div>
      </dl>
    </div>
    <div class="fantasy-soccer-pitch is-skeleton" aria-busy="true" aria-label="Carregando campo tático">
      <span class="fantasy-pitch-watermark">Copa Junge 7</span>
      <span class="fantasy-pitch-watermark-right">Formação 1-2-2</span>
      <div class="fantasy-pitch-line-mid" aria-hidden="true"></div>
      <div class="fantasy-pitch-circle-center" aria-hidden="true"></div>
      <div class="fantasy-pitch-box-top" aria-hidden="true"></div>
      <div class="fantasy-pitch-arc-top" aria-hidden="true"></div>
      <div class="fantasy-pitch-box-bottom" aria-hidden="true"></div>
      <div class="fantasy-pitch-arc-bottom" aria-hidden="true"></div>
      <div class="fantasy-pitch-row fantasy-pitch-row-attack">
        <div class="fantasy-pitch-node is-skeleton"><div class="hud-skeleton" style="width:68px; height:68px; border-radius:50%; margin:0 auto;"></div><div class="fantasy-pitch-info" style="align-items:center; gap:6px; padding:10px;"><div class="hud-skeleton" style="width:70px; height:14px; border-radius:4px;"></div><div class="hud-skeleton" style="width:50px; height:12px; border-radius:4px;"></div></div></div>
        <div class="fantasy-pitch-node is-skeleton"><div class="hud-skeleton" style="width:68px; height:68px; border-radius:50%; margin:0 auto;"></div><div class="fantasy-pitch-info" style="align-items:center; gap:6px; padding:10px;"><div class="hud-skeleton" style="width:70px; height:14px; border-radius:4px;"></div><div class="hud-skeleton" style="width:50px; height:12px; border-radius:4px;"></div></div></div>
      </div>
      <div class="fantasy-pitch-row fantasy-pitch-row-mid">
        <div class="fantasy-pitch-node is-skeleton"><div class="hud-skeleton" style="width:68px; height:68px; border-radius:50%; margin:0 auto;"></div><div class="fantasy-pitch-info" style="align-items:center; gap:6px; padding:10px;"><div class="hud-skeleton" style="width:70px; height:14px; border-radius:4px;"></div><div class="hud-skeleton" style="width:50px; height:12px; border-radius:4px;"></div></div></div>
        <div class="fantasy-pitch-node is-skeleton"><div class="hud-skeleton" style="width:68px; height:68px; border-radius:50%; margin:0 auto;"></div><div class="fantasy-pitch-info" style="align-items:center; gap:6px; padding:10px;"><div class="hud-skeleton" style="width:70px; height:14px; border-radius:4px;"></div><div class="hud-skeleton" style="width:50px; height:12px; border-radius:4px;"></div></div></div>
      </div>
      <div class="fantasy-pitch-row fantasy-pitch-row-def">
        <div class="fantasy-pitch-node is-skeleton"><div class="hud-skeleton" style="width:68px; height:68px; border-radius:50%; margin:0 auto;"></div><div class="fantasy-pitch-info" style="align-items:center; gap:6px; padding:10px;"><div class="hud-skeleton" style="width:70px; height:14px; border-radius:4px;"></div><div class="hud-skeleton" style="width:50px; height:12px; border-radius:4px;"></div></div></div>
      </div>
    </div>
  `;
}

function renderPitchNode(idx, posLabel, roster, open) {
  const owned = roster[idx], player = state.players?.find(p => p.player_key === owned?.player_key);
  if (!owned || !player) {
    return `
      <div class="fantasy-pitch-node fantasy-pitch-slot is-empty">
        <div class="fantasy-pitch-avatar-wrap empty-wrap">
          <button type="button" class="fantasy-pitch-btn-empty" data-action="goto-market" ${!open?'disabled':''} aria-label="Escalar atleta para ${posLabel}">
            <span class="fantasy-pitch-plus" aria-hidden="true">+</span>
          </button>
        </div>
        <div class="fantasy-pitch-info empty-info">
          <strong class="fantasy-pitch-name">Vaga Aberta</strong>
          <span class="fantasy-pitch-pos-label">${posLabel}</span>
          ${open ? `<button type="button" class="fantasy-btn-pitch-market" data-action="goto-market">Escalar</button>` : `<span class="fantasy-empty-locked">Fechado</span>`}
        </div>
      </div>
    `;
  }
  const avatar = fantasyPlayerAvatar(player);
  const teamLogo = getTeamLogo(player.real_team);
  const isCaptainLoading = Boolean(pendingAction && pendingAction.type === 'captain' && pendingAction.playerId === player.player_key);
  const isSellLoading = Boolean(pendingAction && pendingAction.type === 'sell' && pendingAction.playerId === player.player_key);

  return `
    <div class="fantasy-pitch-node ${owned.is_captain ? 'is-captain' : ''}">
      <div class="fantasy-pitch-avatar-wrap">
        <img class="fantasy-pitch-avatar" src="${esc(avatar.src)}" ${avatar.srcSet?`srcset="${esc(avatar.srcSet)}" sizes="(max-width: 480px) 46px, (max-width: 960px) 52px, 68px"`:''} alt="${esc(player.nickname)}" width="68" height="68" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/assets/icons/user.svg'">
        ${owned.is_captain ? `
          <div class="fantasy-pitch-armband" title="Faixa de Capitão: pontuação em dobro">
            <span class="fantasy-pitch-armband-letter">C</span>
            <span>CAPITÃO</span>
          </div>
          <div class="fantasy-pitch-captain-ribbon">👑 2X</div>
        ` : ''}
      </div>
      <div class="fantasy-pitch-info">
        <strong class="fantasy-pitch-name" title="${esc(player.nickname)}">${esc(player.nickname)}</strong>
        <div class="fantasy-pitch-team" title="${esc(formatTeamDisplay(player.real_team))}">
          ${teamLogo ? `<img class="fantasy-team-mini-logo" src="${esc(teamLogo)}" alt="" width="14" height="14">` : ''}
          <span class="fantasy-pitch-team-name">${esc(formatTeamDisplay(player.real_team))}</span>
        </div>
        ${renderPitchRoundScore(pitchScores,{...player,is_captain:owned.is_captain},state.current_round?.number)}
        <div class="fantasy-pitch-price">
          <img class="fantasy-pastuca-coin" src="/assets/pastuca.png" alt="" width="14" height="14">
          <strong>${number(player.price)}</strong>
          <span class="badge-pot-${Number(player.pot)} fantasy-pitch-pot">P${Number(player.pot)}</span>
        </div>
        <div class="fantasy-pitch-actions">
          <button type="button" class="fantasy-btn-pitch-captain ${owned.is_captain ? 'is-active' : ''} ${isCaptainLoading ? 'is-loading' : ''}" data-action="captain" data-player="${esc(player.player_key)}" aria-pressed="${Boolean(owned.is_captain)}" ${!open||busy?'disabled':''} ${isCaptainLoading?'aria-busy="true"':''} title="${owned.is_captain ? 'Capitão 2x ativo' : 'Definir como capitão 2x'}">
            ${isCaptainLoading ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Capitão…' : (owned.is_captain ? '★ Capitão 2x' : '☆ Capitão')}
          </button>
          <button type="button" class="fantasy-btn-pitch-sell ${isSellLoading ? 'is-loading' : ''}" data-action="sell" data-player="${esc(player.player_key)}" ${!open||busy?'disabled':''} ${isSellLoading?'aria-busy="true"':''} aria-label="Vender ${esc(player.nickname)}" title="Vender">
            ${isSellLoading ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Vendendo…' : 'Vender'}
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderListCard(i, roster, open) {
  const owned = roster[i], player = state.players?.find(p => p.player_key === owned?.player_key);
  if (!owned || !player) {
    return `
      <li class="fantasy-pick-card is-empty">
        <div class="fantasy-empty-slot">
          <span class="fantasy-empty-slot-num">VAGA ${i+1}</span>
          <div class="fantasy-empty-desc">
            <strong>Escolha um atleta</strong>
            <small>Vaga aberta no seu time titular</small>
          </div>
          ${open ? `<button type="button" class="fantasy-btn-slot-market" data-action="goto-market">Explorar Mercado</button>` : `<span class="fantasy-empty-locked">Mercado fechado</span>`}
        </div>
      </li>
    `;
  }
  const avatar = fantasyPlayerAvatar(player);
  const teamLogo = getTeamLogo(player.real_team);
  const isCaptainLoading = Boolean(pendingAction && pendingAction.type === 'captain' && pendingAction.playerId === player.player_key);
  const isSellLoading = Boolean(pendingAction && pendingAction.type === 'sell' && pendingAction.playerId === player.player_key);

  return `
    <li class="fantasy-pick-card ${owned.is_captain ? 'is-captain' : ''}">
      <div class="fantasy-pick-head">
        <div class="fantasy-pick-avatar-wrap">
          <img class="fantasy-pick-avatar" src="${esc(avatar.src)}" ${avatar.srcSet?`srcset="${esc(avatar.srcSet)}" sizes="46px"`:''} alt="${esc(player.nickname)}" width="46" height="46" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/assets/icons/user.svg'">
          ${owned.is_captain ? `
            <div class="fantasy-armband-strip" title="Faixa de Capitão: pontuação em dobro">
              <span class="fantasy-armband-c">C</span>
              <span>CAP</span>
            </div>
          ` : ''}
          <span class="badge-pot-${Number(player.pot)} fantasy-pick-pot">P${Number(player.pot)}</span>
        </div>
        <div class="fantasy-pick-identity">
          <div class="fantasy-pick-name-line">
            <strong class="fantasy-pick-name" title="${esc(player.nickname)}">${esc(player.nickname)}</strong>
            ${owned.is_captain ? '<span class="fantasy-captain-badge">👑 <span class="badge-cap-full">CAPITÃO </span>2X</span>' : ''}
          </div>
          <div class="fantasy-pick-team-line" title="${esc(formatTeamDisplay(player.real_team))}">
            ${teamLogo ? `<img class="fantasy-team-mini-logo" src="${esc(teamLogo)}" alt="" width="14" height="14">` : ''}
            <span class="fantasy-pick-team-name">${esc(formatTeamDisplay(player.real_team))}</span>
          </div>
        </div>
        <div class="fantasy-pick-cost">
          <div class="fantasy-pick-price-row">
            <img class="fantasy-pastuca-coin" src="/assets/pastuca.png" alt="" width="14" height="14">
            <strong>${number(player.price)}</strong>
          </div>
          <small>pastucas</small>
        </div>
      </div>
      <div class="fantasy-pick-footer">
        <div class="fantasy-pick-stats">
          <span>Rating: <strong>${number(player.rating)}</strong></span>
          <span>PR: <strong>${number(player.pr)}</strong></span>
        </div>
        <div class="fantasy-roster-actions">
          <button type="button" class="fantasy-btn-captain ${owned.is_captain ? 'is-active' : ''} ${isCaptainLoading ? 'is-loading' : ''}" data-action="captain" data-player="${esc(player.player_key)}" aria-pressed="${Boolean(owned.is_captain)}" ${!open||busy?'disabled':''} ${isCaptainLoading?'aria-busy="true"':''}>
            ${isCaptainLoading ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Capitão…' : (owned.is_captain ? '★ Capitão 2x' : '☆ Ser capitão')}
          </button>
          <button type="button" class="fantasy-btn-sell ${isSellLoading ? 'is-loading' : ''}" data-action="sell" data-player="${esc(player.player_key)}" ${!open||busy?'disabled':''} ${isSellLoading?'aria-busy="true"':''} aria-label="Vender ${esc(player.nickname)}">
            ${isSellLoading ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Vendendo…' : 'Vender'}
          </button>
        </div>
      </div>
    </li>
  `;
}

function rosterHtml(target = 'team') {
  if (!state?.team) return '<p>Entre e crie seu time para escalar.</p>';
  const roster = state.roster || [], open = isOpen();
  const valid = roster.length === 5 && roster.filter(p => p.is_captain).length === 1;
  const sessionUser = readSession()?.user;
  const userAvatar = sessionUser?.user_metadata?.steam_avatar_url;
  const userInitials = getInitials(state.team.username);

  const profileBar = `
    <div class="fantasy-team-profile-bar">
      <div class="fantasy-profile-badge-row">
        ${userAvatar ? `<img class="fantasy-user-profile-img" src="${esc(userAvatar)}" alt="${esc(state.team.username)}" width="48" height="48" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'fantasy-user-initials-badge',style:'background:${getAvatarGradient(state.team.username)}',textContent:'${userInitials}'}))">` : `<span class="fantasy-user-initials-badge" style="background:${getAvatarGradient(state.team.username)}">${userInitials}</span>`}
        <h3 class="fantasy-team-title">@${esc(state.team.username)}</h3>
      </div>
      ${wallet(state.team)}
    </div>
  `;

  const statusBar = `
    <div class="fantasy-roster-status-bar ${valid ? 'is-valid' : 'is-incomplete'}">
      <span>${valid ? '✓ Escalação válida: cinco jogadores e um capitão definido' : '⚠ Escalação incompleta: vale zero nesta rodada (necessário 5 atletas e 1 capitão)'}</span>
    </div>
  `;

  const footer = `
    <div class="fantasy-roster-footer">
      <p>O capitão dobra a pontuação homologada que fizer na rodada.</p>
      <button type="button" class="fantasy-btn-share-main" data-action="share" ${busy||(!open&&!state.snapshot)||(!valid&&open)?'disabled':''}>
        Compartilhar escalação
      </button>
      ${!open ? '<p class="fantasy-closed-note">Mercado fechado. Sua escalação oficial congelada está registrada em Rodadas.</p>' : ''}
    </div>
  `;

  // For Mercado sidebar or mobile drawer: compact card list view
  if (target === 'sidebar') {
    return `
      ${profileBar}
      ${statusBar}
      <ol class="fantasy-roster-list">
        ${Array.from({length:5}, (_, i) => renderListCard(i, roster, open)).join('')}
      </ol>
      ${footer}
    `;
  }

  // For Main "Meu Time" Tab: Pitch / List toggle and full tactical pitch
  const pitchHtml = `
    <div class="fantasy-soccer-pitch fantasy-own-pitch" role="region" aria-label="Campo tático do meu time">
      <span class="fantasy-pitch-watermark">Copa Junge 7</span>
      <span class="fantasy-pitch-watermark-right">Formação 1-2-2</span>
      <div class="fantasy-pitch-line-mid" aria-hidden="true"></div>
      <div class="fantasy-pitch-circle-center" aria-hidden="true"></div>
      <div class="fantasy-pitch-box-top" aria-hidden="true"></div>
      <div class="fantasy-pitch-arc-top" aria-hidden="true"></div>
      <div class="fantasy-pitch-box-bottom" aria-hidden="true"></div>
      <div class="fantasy-pitch-arc-bottom" aria-hidden="true"></div>

      <!-- Linha 1: Ataque (Topo) -->
      <div class="fantasy-pitch-row fantasy-pitch-row-attack">
        ${renderPitchNode(3, 'Atacante', roster, open)}
        ${renderPitchNode(4, 'Pivô / AWP', roster, open)}
      </div>

      <!-- Linha 2: Meio-campo / Alas (Centro) -->
      <div class="fantasy-pitch-row fantasy-pitch-row-mid">
        ${renderPitchNode(1, 'Ala Esquerda', roster, open)}
        ${renderPitchNode(2, 'Ala Direita', roster, open)}
      </div>

      <!-- Linha 3: Defesa / Fixo (Base) -->
      <div class="fantasy-pitch-row fantasy-pitch-row-def">
        ${renderPitchNode(0, 'Defesa / Fixo', roster, open)}
      </div>
    </div>
  `;

  const listHtml = `
    <ol class="fantasy-roster-list">
      ${Array.from({length:5}, (_, i) => renderListCard(i, roster, open)).join('')}
    </ol>
  `;

  return `
    ${profileBar}
    ${renderFantasyScoreSummary(scoreSummary,state.current_round?.number)}
    ${statusBar}
    <div class="fantasy-pitch-header-row">
      <div>
        <span class="portal-kicker">Formação 1-2-2 · CJ7</span>
        <h4 class="fantasy-pitch-section-title">Escalação Tática do Esquadrão</h4>
      </div>
      <div class="fantasy-view-switcher" role="group" aria-label="Modo de visualização da escalação">
        <button type="button" class="fantasy-view-btn ${teamViewMode === 'pitch' ? 'is-active' : ''}" data-action="set-view" data-view="pitch" aria-pressed="${teamViewMode === 'pitch'}">
          🏟️ Campo Tático
        </button>
        <button type="button" class="fantasy-view-btn ${teamViewMode === 'list' ? 'is-active' : ''}" data-action="set-view" data-view="list" aria-pressed="${teamViewMode === 'list'}">
          📋 Lista Detalhada
        </button>
      </div>
    </div>
    ${teamViewMode === 'pitch' ? pitchHtml : listHtml}
    ${footer}
  `;
}

function renderTeam() {
  if (!isFantasyMounted()) return;
  if (!state && busy) {
    replaceFantasyHtml($('fantasy-team'), teamSkeletonHtml());
    return;
  }
  replaceFantasyHtml($('fantasy-team'), state?.team ? rosterHtml('team') : '');
  replaceFantasyHtml($('fantasy-roster'), state?.team ? rosterHtml('sidebar') : '');
  replaceFantasyHtml($('fantasy-drawer-roster'), state?.team ? rosterHtml('sidebar') : '');
  const entry=$('fantasy-entry');
  if (state?.team) { replaceFantasyHtml(entry,''); return; }
  if (!client) { replaceFantasyHtml(entry,'<p class="fantasy-empty">Não foi possível conectar à Pastola. Leia as regras e tente atualizar quando o ambiente estiver disponível.</p>'); return; }
  if (!readSession()?.access_token) { replaceFantasyHtml(entry,'<p>Entre com sua conta Copa Junge para criar um time com 90 pastucas.</p><button type="button" data-action="login" class="fantasy-primary">Entrar na Conta</button>'); return; }
  const isCreating = Boolean(pendingAction && pendingAction.type === 'create');
  if (!replaceFantasyHtml(entry,`<p>Escolha um username público único. Sua conta começa com 90 pastucas. Se a rodada já fechou, você participa da próxima.</p><form id="fantasy-create" class="fantasy-create"><label>Username público<input name="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_-]+" autocomplete="nickname" aria-describedby="fantasy-username-help" ${busy?'disabled':''}></label><button type="submit" class="fantasy-primary ${isCreating?'is-loading':''}" ${busy?'disabled':''}>${isCreating?'<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Criando meu time…':'Criar meu time'}</button><p id="fantasy-username-help">3 a 24 letras, números, hífen ou sublinhado. Maiúsculas e minúsculas contam como o mesmo username.</p></form>`)) return;
  $('fantasy-create').addEventListener('submit',event => { event.preventDefault(); void mutate('fantasy_create_team',{p_username:new FormData(event.target).get('username')}); });
}

function renderMarket() {
  if (!isFantasyMounted()) return;
  updateMarketTeams($('market-team'),state?.players || []);
  const players=(state?.players || []).filter(player => {
    const search=$('market-search').value.toLocaleLowerCase('pt-BR');
    return player.nickname.toLocaleLowerCase('pt-BR').includes(search) && (!$('market-team').value||player.real_team===$('market-team').value) && (!$('market-pot').value||String(player.pot)===$('market-pot').value) && (!$('market-price').value||Number(player.price)<=Number($('market-price').value));
  });
  const sort=$('market-sort').value, key=sort.replace('-',''), direction=sort.startsWith('-')?-1:1;
  players.sort((a,b) => direction*(key==='nickname'?a.nickname.localeCompare(b.nickname,'pt-BR'):Number(a[key])-Number(b[key])));
  $('market-summary').textContent=state?`${players.length} jogadores · ${isOpen()?'Compras e vendas salvas no servidor':'Mercado fechado'}`:'Mercado indisponível. Os preços serão carregados do servidor.';
  if (!players.length) { replaceFantasyHtml($('fantasy-market'),'<p class="fantasy-empty">Nenhum jogador disponível para estes filtros.</p>'); return; }
  replaceFantasyHtml($('fantasy-market'),`<table class="fantasy-table"><caption>Mercado CJ7 · valores em pastucas</caption><thead><tr><th>Jogador / time</th><th>Pote</th><th class="num">Preço</th><th class="num">Variação</th><th class="num">Rating</th><th class="num">PR</th><th class="num">Manutenção</th><th>Confronto</th><th>Ação</th></tr></thead><tbody>${players.map(player => {
    const status = getMarketPlayerStatus({
      team: state?.team,
      roster: state?.roster,
      player,
      isOpen: isOpen(),
      busy
    });
    const avatar=fantasyPlayerAvatar(player);
    const teamLogo=getTeamLogo(player.real_team);
    const oppLogo=getTeamLogo(player.opponent);
    const isTargetLoading = Boolean(pendingAction && pendingAction.playerId === player.player_key);
    const isBuyLoading = isTargetLoading && pendingAction.type === 'buy';
    const isSellLoading = isTargetLoading && pendingAction.type === 'sell';
    const btnLabel = isBuyLoading
      ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Comprando…'
      : isSellLoading
      ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Vendendo…'
      : (status.owned ? 'Vender' : 'Comprar');
    const btnClass = (isBuyLoading || isSellLoading) ? 'is-loading' : '';

    return `<tr><td class="player"><div class="fantasy-player-cell"><div class="fantasy-player-avatar-wrap"><img class="fantasy-avatar" src="${esc(avatar.src)}" ${avatar.srcSet?`srcset="${esc(avatar.srcSet)}" sizes="36px"`:''} width="36" height="36" alt="" loading="lazy" decoding="async"><span class="badge-pot-${Number(player.pot)} fantasy-pot-indicator">${Number(player.pot)}</span></div><div class="fantasy-player-info"><span class="fantasy-player-name"><strong>${esc(player.nickname)}</strong></span><span class="fantasy-player-team">${teamLogo?`<img class="fantasy-team-mini-logo" src="${esc(teamLogo)}" alt="" width="14" height="14">`:''}<small>${esc(formatTeamDisplay(player.real_team))}${!status.isEligible?' · Eliminado':''}</small></span></div></div></td><td><span class="badge-pot-${Number(player.pot)}">${Number(player.pot)}</span></td><td class="num">${number(player.price)}</td><td class="num">${number(player.variation||0)}</td><td class="num">${number(player.rating)}</td><td class="num">${number(player.pr)}</td><td class="num">${number(player.maintenance)}</td><td><span class="fantasy-opp-cell">${oppLogo?`<img class="fantasy-team-mini-logo" src="${esc(oppLogo)}" alt="" width="14" height="14">`:''}<span>${esc(player.opponent ? formatTeamDisplay(player.opponent) : 'A confirmar')}</span></span></td><td><button data-action="${status.owned?'sell':'buy'}" data-player="${esc(player.player_key)}" class="${btnClass}" aria-label="${status.owned?'Vender':'Comprar'} ${esc(player.nickname)}" title="${esc(status.reason)}" ${(status.disabled||busy)?'disabled':''} ${(isBuyLoading||isSellLoading)?'aria-busy="true"':''}>${btnLabel}</button></td></tr>`;
  }).join('')}</tbody></table>`);
}

function renderRounds() {
  if (!isFantasyMounted()) return;
  const rounds=state?.rounds || [];
  replaceFantasyHtml($('fantasy-rounds'),rounds.length?rounds.map(round => {
    const snapshots=(state.snapshots || []).filter(s => Number(s.round_number)===Number(round.number));
    const scores=(state.scores || []).filter(s => Number(s.round_number)===Number(round.number));
    const prices=(state.prices || []).filter(p => Number(p.round_number)===Number(round.number));
    const locked=fantasyRoundLocked(round), statusMessage=roundStatusMessage(round.status);
    return `<article class="fantasy-round"><h3>Rodada ${Number(round.number)} · ${esc(statuses[round.status]||round.status)}</h3><p>Fechamento: ${when(round.deadline)} · Versão ${Number(round.version||1)}${round.version>1?' · Resultado corrigido':''}</p>${statusMessage?`<p>${statusMessage}</p>`:''}${round.status==='FINALIZADA'?`<p>Resultado homologado.</p><ul>${scores.map(s => `<li>${esc(s.username)} · ${number(s.points)} pontos · ${number(s.patrimony)} pastucas</li>`).join('') || '<li>Ainda não há participantes pontuados nesta rodada.</li>'}</ul>`:''}${locked?`<details><summary class="cj-disclosure">Escalações oficiais após o fechamento</summary>${snapshots.length?snapshots.map(s => `<p><strong>${esc(s.username)}</strong></p><ul>${s.players.map(p => {
      const tLogo = getTeamLogo(p.real_team);
      return `<li>${tLogo?`<img class="fantasy-team-mini-logo" src="${esc(tLogo)}" alt="" width="14" height="14"> `:''}${esc(p.nickname)} · ${esc(formatTeamDisplay(p.real_team))}${p.is_captain?' · <strong>Capitão 2x</strong>':''}</li>`;
    }).join('')}</ul>`).join(''):'<p>Nenhuma escalação válida publicada.</p>'}</details>`:'<p>Escalações alheias ocultas antes do lock.</p>'}${prices.length?`<details><summary class="cj-disclosure">Preços e variações homologados</summary><ul>${prices.map(p => `<li>${esc(p.nickname)} · ${number(p.price)} pastucas · Variação ${number(p.variation)}</li>`).join('')}</ul></details>`:''}${(state.popularity||[]).filter(p => Number(p.round_number)===Number(round.number)).length?`<details><summary class="cj-disclosure">Popularidade após o lock</summary><ul>${state.popularity.filter(p => Number(p.round_number)===Number(round.number)).map(p => `<li>${esc(p.nickname)} · ${number(p.selected_percent)}% das escalações · ${number(p.captain_percent)}% dos capitães</li>`).join('')}</ul></details>`:''}</article>`;
  }).join(''):'<p class="fantasy-empty">Rodadas ainda não disponíveis. O calendário oficial será carregado do servidor.</p>');
}

let countdownTimer = null;
function stopCountdown() { if (countdownTimer!==null) { clearInterval(countdownTimer); countdownTimer=null; } }
function countdown() {
  if (!isFantasyMounted()) { stopCountdown(); return; }
  if (isPublicArea()) return;
  // Targets can be absent briefly between renders; skip the tick instead of throwing.
  if (!hasFantasyCountdownTargets(document) || !$('fantasy-deadline') || !$('fantasy-round-deadline')) return;
  const round=state?.current_round;
  const open=isOpen();
  if (marketWasOpen!==open) { marketWasOpen=open; renderTeam(); renderMarket(); }
  const deadlineState=fantasyDeadlineState(round,serverNow());
  $('fantasy-deadline').dataset.state=deadlineState.kind;
  $('fantasy-round-label').textContent=round?`Rodada ${round.number} · ${statuses[round.status]||round.status}`:'Aguardando rodada';
  $('fantasy-deadline-title').textContent=deadlineState.title;
  $('fantasy-countdown-label').textContent=deadlineState.counterLabel;
  $('fantasy-countdown').textContent=deadlineState.countdown;
  $('fantasy-deadline-note').textContent=deadlineState.detail;
  $('fantasy-countdown-timer').setAttribute('aria-label',deadlineState.accessibleLabel);
  const deadline=$('fantasy-round-deadline');
  deadline.textContent=round?.deadline?when(round.deadline):'Horário oficial ainda indisponível';
  if (round?.deadline) deadline.dateTime=round.deadline;
  else deadline.removeAttribute('datetime');
  if (deadlineState.kind==='expired') {
    const key=`${round.number}:${round.deadline}`;
    if (expirationRefreshKey!==key) {
      expirationRefreshKey=key;
      void loadState('Atualizando rodada expirada…').catch(error => feedback(error.message,true));
    }
  }
}

function render() {
  if (!isFantasyMounted()) return;
  $('fantasy-wallet-indicator').hidden=!state?.team;
  if (state?.team) $('fantasy-wallet-value').textContent=number(state.team.balance);
  const refreshBtn = $('fantasy-refresh');
  if (refreshBtn) {
    const isRefreshing = Boolean(pendingAction && pendingAction.type === 'refresh');
    refreshBtn.classList.toggle('is-loading', isRefreshing);
    refreshBtn.disabled = busy;
    refreshBtn.setAttribute('aria-busy', String(isRefreshing));
    refreshBtn.innerHTML = isRefreshing
      ? '<span class="hud-spinner hud-spinner--sm" aria-hidden="true"></span> Atualizando…'
      : 'Atualizar';
  }
  renderTeam(); renderMarket(); renderRounds(); countdown();
  $('auth-nav-btn').style.display=readSession()?.access_token?'none':'';
  $('user-nav-chip').style.display=readSession()?.access_token?'inline-flex':'none';
  $('user-nav-email').textContent=state?.team?.username || 'Conta';
  $('fantasy-admin').hidden=!state?.is_admin;
  setArea(activeArea || new URL(location.href).searchParams.get('area') || 'time');
}

async function loadState(label = 'Carregando a Pastola…') {
  if (!isFantasyMounted() || isPublicArea()) return null;
  const version=++requestVersion;
  window.CJPortalLoading?.start(label);
  try {
    if (!client) client=await loadFantasyClient();
    if (readSession()?.refresh_token) {
      try { await client.refreshSession(); } catch {}
    }
    const token=readSession()?.access_token;
    const next=await client.rpc('fantasy_state');
    const nextSummary=next?.team ? await client.rpc('fantasy_my_score_summary',{p_round:next.current_round?.number ?? null}).catch(() => null) : null;
    if (!isFantasyMounted() || version!==requestVersion || token!==readSession()?.access_token) return null;
    state=next; scoreSummary=nextSummary; pitchScores=null;
    serverAt=Date.parse(state.server_now); syncAt=performance.now();
    if (!Number.isFinite(serverAt)) throw new Error('Horário autoritativo indisponível.');
    render(); feedback('Dados atualizados pelo servidor.');
    if(next?.team)void loadPitchRoundScores(next.current_round?.number).then(scores=>{
      if(isFantasyMounted()&&version===requestVersion&&token===readSession()?.access_token&&state.current_round?.number===scores?.round){pitchScores=scores;renderTeam();}
    }).catch(()=>{});
    initializeFantasyAdmin($('fantasy-admin'),client,state,loadState,feedback);
    return state;
  } finally {
    window.CJPortalLoading?.stop();
  }
}

async function mutate(name,args) {
  if (!isFantasyMounted()||busy||!client) return;
  busy=true;
  if (name === 'fantasy_trade') {
    pendingAction = { type: args.p_action, playerId: args.p_player };
  } else if (name === 'fantasy_captain') {
    pendingAction = { type: 'captain', playerId: args.p_player };
  } else if (name === 'fantasy_create_team') {
    pendingAction = { type: 'create' };
  }
  render();
  feedback(name==='fantasy_trade'?'Processando transferência no mercado…':'Salvando no servidor…');
  window.CJPortalLoading?.start(name==='fantasy_trade'?'Atualizando elenco...':'Salvando alterações...');
  try {
    await client.rpc(name,args);
    await loadState('Atualizando seu esquadrão…');
    feedback('Alteração salva no servidor.');
  }
  catch(error) { feedback(error.message,true); }
  finally {
    busy=false;
    pendingAction=null;
    window.CJPortalLoading?.stop();
    render();
  }
}

async function openShare() {
  if (!isFantasyMounted()) return;
  const shareBtn = document.querySelector('[data-action="share"]');
  if (shareBtn) shareBtn.classList.add('is-loading');
  const overlay = $('fantasy-share-overlay');
  if (overlay) overlay.hidden = false;
  $('fantasy-share-download').disabled=true;
  $('fantasy-share-pdf').disabled=true;
  $('fantasy-share-native').disabled=true;
  $('fantasy-share-message').textContent='Gerando imagem e PDF…';
  $('fantasy-share').showModal();

  try {
    const loaded=await loadState('Carregando dados para compartilhamento…');
    if (!isFantasyMounted()) return;
    if (!loaded) throw new Error('Atualização em andamento. Tente compartilhar novamente.');
    state.userAvatar = readSession()?.user?.user_metadata?.steam_avatar_url || null;
    card=shareModel(state);
    shareBlob=null;
    pdfBlob=null;
    const image=await drawShareCard($('fantasy-share-canvas'),card);
    if (!isFantasyMounted()) return;
    shareBlob=image;
    try {
      pdfBlob = canvasToPdfBlob($('fantasy-share-canvas'), { title: `Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7 · Escalação · Rodada ${card.round} - @${card.username}` });
    } catch {}
    $('fantasy-share-download').disabled=false;
    $('fantasy-share-pdf').disabled=false;
    $('fantasy-share-native').disabled=false;
    $('fantasy-share-message').textContent='PNG 1080 × 1350 e PDF prontos.';
  } catch(error) {
    if (!isFantasyMounted()) return;
    if ($('fantasy-share').open) $('fantasy-share-message').textContent=error.message;
    else feedback(error.message,true);
  } finally {
    if (overlay) overlay.hidden = true;
    if (shareBtn) shareBtn.classList.remove('is-loading');
  }
}

if (isFantasyMounted()) {
document.querySelectorAll('[data-fantasy-area]').forEach(link => link.addEventListener('click',event => { if (event.ctrlKey||event.metaKey||event.shiftKey) return; event.preventDefault(); setArea(link.dataset.fantasyArea); if (!isPublicArea() && !state) void loadState().catch(error => feedback(error.message,true)); }));
window.addEventListener('popstate',() => setArea(new URL(location.href).searchParams.get('area'),false));
$('fantasy-filters').addEventListener('input',renderMarket);
$('fantasy-filters').addEventListener('change',event => { if (event.target instanceof HTMLSelectElement) renderMarket(); });
$('fantasy-filters').addEventListener('submit',event => event.preventDefault());
$('fantasy-refresh').addEventListener('click', async () => {
  pendingAction = { type: 'refresh' };
  busy = true;
  render();
  try {
    await loadState('Atualizando dados da Pastola…');
  } catch(error) {
    feedback(error.message, true);
  } finally {
    busy = false;
    pendingAction = null;
    render();
  }
});


document.addEventListener('click',event => {
  if (!isFantasyMounted()) return;
  const button=event.target.closest('button'); if (!button) return;
  if (button.hasAttribute('data-close-dialog')) { button.closest('dialog').close(); return; }
  const action=button.dataset.action, player=button.dataset.player;
  if (action==='set-view') { teamViewMode = button.dataset.view || 'pitch'; renderTeam(); return; }
  if (action==='login') window.openAuthModal('login');
  if (action==='goto-market') setArea('mercado');
  if (['buy','sell'].includes(action)) void mutate('fantasy_trade',{p_player:player,p_action:action});
  if (action==='captain') void mutate('fantasy_captain',{p_player:player});
  if (action==='share') void openShare();
});

window.logoutSupabase=async () => {
  requestVersion++; state=null; render();
  try { await client?.logout(); } catch(error) { feedback(error.message,true); }
  finally { state=null; render(); }
  try { await loadState(); } catch(error) { feedback(error.message,true); }
};
window.addEventListener('cj7:session-ended',() => { requestVersion++; state=null; render(); });
window.addEventListener('cj7:account-updated',() => { void loadState().catch(error => feedback(error.message,true)); });
$('fantasy-drawer-open').addEventListener('click',() => $('fantasy-drawer').showModal());
document.addEventListener('error',event => {
  const t = event.target;
  if (t?.classList?.contains('fantasy-avatar') || t?.classList?.contains('fantasy-pitch-avatar') || t?.classList?.contains('fantasy-pick-avatar')) {
    if (t.getAttribute('src')!=='/assets/icons/user.svg') {
      t.src='/assets/icons/user.svg';
    }
  }
},true);

window.addEventListener('storage',event => {
  if (event.key!=='cj7_supabase_auth_session' && event.key!==null) return;
  requestVersion++; state=null; render();
  void loadState().catch(error => feedback(error.message,true));
});

$('fantasy-share-download').addEventListener('click',() => { if (isFantasyMounted()&&shareBlob&&card) downloadCard(shareBlob,card.round,card.username); });
$('fantasy-share-pdf').addEventListener('click',() => {
  if (!isFantasyMounted()||!card) return;
  if (!pdfBlob) {
    try { pdfBlob = canvasToPdfBlob($('fantasy-share-canvas')); }
    catch { $('fantasy-share-message').textContent='Não foi possível gerar o PDF. Use Baixar PNG.'; return; }
  }
  downloadPdf(pdfBlob,card.round,card.username);
  $('fantasy-share-message').textContent='PDF baixado com sucesso.';
});

$('fantasy-share-native').addEventListener('click',async () => {
  if (!isFantasyMounted()||!shareBlob||!card) return;
  try {
    const file=new File([shareBlob],`pastola-cj7-rodada-${card.round}.png`,{type:'image/png'});
    if (navigator.canShare?.({files:[file]})) await navigator.share({files:[file],title:'Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7'});
    else if (navigator.share) await navigator.share({files:[file],title:'Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7'});
    else { downloadCard(shareBlob,card.round,card.username); $('fantasy-share-message').textContent='Menu nativo indisponível. A imagem foi baixada.'; }
  } catch(error) { if (isFantasyMounted()&&error.name!=='AbortError') $('fantasy-share-message').textContent='Compartilhamento indisponível. Use Baixar PNG.'; }
});

}

const fantasySeasons = await loadFantasySeasons(location.origin);
await initializePortalHeader(fantasySeasons);
if (isFantasyMounted()) {
if ($('portal-season').disabled) $('portal-season').replaceChildren(new Option('Temporadas indisponíveis'));
const requestedArea=new URL(location.href).searchParams.get('area');
if (requestedArea) setArea(requestedArea);
try { await loadState(); }
catch(error) { feedback(error.message,true); render(); }
if (isFantasyMounted()) {
const mount=createFantasyMount(document);
countdownTimer=mount.interval(countdown,1000);
mount.onDispose(stopCountdown);
mount.interval(() => { if (client&&!busy&&!document.hidden) void loadState().catch(error => feedback(error.message,true)); },60000);
mount.on(window,'pageshow',()=>{countdown();if(client&&!busy&&!document.hidden)void loadState().catch(error=>feedback(error.message,true));});

}

}
