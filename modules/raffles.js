/**
 * modules/raffles.js — Interface interativa do Sistema de Rifas da Comunidade (Copa Junge)
 */

import {readSession as sharedReadSession} from '../services/auth-session.js';
import {renderIconHTML} from './icons.js';
import {
  loadRafflesClient,
  formatCurrency,
  formatDrawDate,
  formatNumberLabel,
  buildWhatsAppShareUrl,
  calculateSalesProgress
} from '../services/cj7-raffles.mjs';
import './auth-modal.js';

let client;
try {
  client = await loadRafflesClient();
} catch (err) {
  console.warn('Raffles client fallback initialization:', err);
}

await import('./portal-header.js');

const readSession = () => sharedReadSession(globalThis.localStorage, {refresh: false});
const $ = id => document.getElementById(id);
const esc = str => String(str || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// State
let currentRaffleId = new URLSearchParams(location.search).get('id');
let currentFilter = 'active';
let currentViewMode = 'grid'; // 'grid' | 'whatsapp'
let filterOnlyFree = false;
let selectedNumbers = new Set();
let currentRaffleData = null;
let isSpinning = false;
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playTickSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.04);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.04);
  } catch {
    // Ignore audio failures
  }
}

function playFanfareSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.35);
    });
  } catch {
    // Ignore audio failures
  }
}

// Global Auth hooks
window.CJ7AuthSubmit = async ({mode, email, password, signupMetadata = {}}) => {
  const fantasyAuth = (await import('../services/fantasy.js')).createFantasyClient(globalThis.CJ7SupabaseConfig);
  if (mode === 'signup') {
    const result = await fantasyAuth.signup(email, password, location.href, signupMetadata);
    if (!result.access_token) return {message: 'Confirme seu email para entrar.', tone: 'success'};
  } else {
    await fantasyAuth.login(email, password);
  }
  return {authenticated: true};
};

function ensureAuth(afterLogin) {
  const session = readSession();
  if (session?.access_token) return true;
  window.CJ7RequireLogin(afterLogin);
  return false;
}

// Routing & View controller
export async function initRafflesApp() {
  bindGlobalEvents();
  const params = new URLSearchParams(location.search);
  const raffleId = params.get('id');
  if (raffleId) {
    await openRaffleDetail(raffleId);
  } else {
    await loadCatalog();
  }
}

function bindGlobalEvents() {
  // Tabs in catalog
  document.querySelectorAll('.raffles-tab-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      document.querySelectorAll('.raffles-tab-btn').forEach(b => b.removeAttribute('aria-current'));
      btn.setAttribute('aria-current', 'page');
      currentFilter = btn.dataset.filter || 'all';
      loadCatalog();
    });
  });

  // Create raffle button
  $('btn-create-raffle')?.addEventListener('click', () => {
    if (!ensureAuth(() => $('raffle-create-dialog')?.showModal())) return;
    $('raffle-create-dialog')?.showModal();
  });

  // Form create submit
  $('raffle-create-form')?.addEventListener('submit', handleCreateRaffleSubmit);

  // Close modals
  $('btn-close-create-dialog')?.addEventListener('click', () => $('raffle-create-dialog')?.close());
  $('btn-close-edit-dialog')?.addEventListener('click', () => $('raffle-edit-dialog')?.close());
  $('btn-close-manual-dialog')?.addEventListener('click', () => $('raffle-manual-dialog')?.close());
  $('btn-close-roulette-modal')?.addEventListener('click', () => {
    if (isSpinning) return;
    $('raffle-roulette-modal').hidden = true;
  });

  // Popstate
  window.addEventListener('popstate', () => {
    const id = new URLSearchParams(location.search).get('id');
    if (id) openRaffleDetail(id, false);
    else showCatalogView(false);
  });
}

// ----------------------------------------------------
// Catalog View
// ----------------------------------------------------
async function loadCatalog() {
  showCatalogView();
  const feedback = $('raffles-feedback');
  const grid = $('raffles-grid');
  if (feedback) feedback.textContent = 'Carregando rifas…';
  if (grid) grid.innerHTML = '';

  try {
    const raffles = await client.list(currentFilter);
    if (!raffles || raffles.length === 0) {
      if (feedback) feedback.textContent = 'Nenhuma rifa encontrada nesta categoria.';
      return;
    }
    if (feedback) feedback.textContent = '';
    renderCatalogGrid(raffles);
  } catch (err) {
    if (feedback) feedback.textContent = 'Erro ao carregar rifas: ' + (err.message || 'Falha de conexão.');
  }
}

function showCatalogView(pushState = true) {
  currentRaffleId = null;
  currentRaffleData = null;
  selectedNumbers.clear();
  updateFloatingBar();

  if ($('raffles-catalog-view')) $('raffles-catalog-view').hidden = false;
  if ($('raffle-detail-view')) $('raffle-detail-view').hidden = true;

  if (pushState && location.search.includes('id=')) {
    const url = new URL(location.href);
    url.searchParams.delete('id');
    history.pushState({}, '', url.pathname);
  }
}

function renderCatalogGrid(raffles) {
  const grid = $('raffles-grid');
  if (!grid) return;

  grid.innerHTML = raffles.map(r => {
    const progress = calculateSalesProgress(r.confirmed_count, r.total_numbers);
    const badgeText = r.status === 'active' ? 'Aberta' : r.status === 'finished' ? 'Finalizada' : 'Encerrada';
    const badgeClass = `status-${r.status}`;
    const priceText = r.price_per_number > 0 ? formatCurrency(r.price_per_number) : 'Grátis';
    const imageSrc = r.image_url || '/assets/CJL-logo-color-s1.png';

    return `
      <article class="raffle-card" data-raffle-id="${esc(r.id)}" tabindex="0" role="button" aria-label="Ver rifa ${esc(r.title)}">
        <div class="raffle-card-media">
          <img src="${esc(imageSrc)}" alt="" loading="lazy">
          <span class="raffle-card-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="raffle-card-body">
          <h2 class="raffle-card-title">${esc(r.title)}</h2>
          <p class="raffle-card-prize">🏆 ${esc(r.prize)}</p>
          ${r.cause ? `<p class="raffle-card-cause">${esc(r.cause)}</p>` : ''}
          <div class="raffle-progress-box">
            <div class="raffle-progress-meta">
              <span>${progress.text}</span>
              <strong>${progress.label}</strong>
            </div>
            <div class="raffle-progress-track">
              <div class="raffle-progress-fill" style="width: ${progress.percent}%"></div>
            </div>
          </div>
          <div class="raffle-card-footer">
            <span class="raffle-price-tag">${priceText}</span>
            <span class="raffle-card-creator">Criado por @${esc(r.creator_username)}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.raffle-card').forEach(card => {
    const open = () => openRaffleDetail(card.dataset.raffleId);
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

// ----------------------------------------------------
// Detail Dossier View
// ----------------------------------------------------
export async function openRaffleDetail(id, pushState = true) {
  currentRaffleId = id;
  selectedNumbers.clear();
  updateFloatingBar();

  if ($('raffles-catalog-view')) $('raffles-catalog-view').hidden = true;
  if ($('raffle-detail-view')) $('raffle-detail-view').hidden = false;

  if (pushState) {
    const url = new URL(location.href);
    url.searchParams.set('id', id);
    history.pushState({raffleId: id}, '', url.toString());
  }

  const detailRoot = $('raffle-detail-content');
  if (detailRoot) detailRoot.innerHTML = '<p class="raffles-loading">Carregando detalhes da rifa…</p>';

  try {
    const data = await client.get(id);
    if (!data) {
      if (detailRoot) detailRoot.innerHTML = '<p class="alert alert-danger">Rifa não encontrada.</p>';
      return;
    }
    currentRaffleData = data;
    renderRaffleDetail(data);
  } catch (err) {
    if (detailRoot) detailRoot.innerHTML = `<p class="alert alert-danger">Erro ao carregar: ${esc(err.message)}</p>`;
  }
}

function renderRaffleDetail(raffle) {
  const container = $('raffle-detail-content');
  if (!container) return;

  const session = readSession();
  const currentUserId = session?.user?.id;
  const isCreator = currentUserId && currentUserId === raffle.creator_id;
  const progress = calculateSalesProgress(raffle.confirmed_count, raffle.total_numbers);
  const priceText = raffle.price_per_number > 0 ? formatCurrency(raffle.price_per_number) : 'Grátis';
  const imageSrc = raffle.image_url || '/assets/CJL-logo-color-s1.png';

  // Check change_log
  let changeAlertHTML = '';
  if (raffle.change_log && raffle.change_log.length > 0) {
    const lastChange = raffle.change_log[raffle.change_log.length - 1];
    changeAlertHTML = `
      <div class="raffle-change-banner" role="alert">
        <strong>⚠️ Aviso de Alteração pelo Organizador:</strong>
        ${esc(lastChange.reason || 'Informações do sorteio foram atualizadas.')}
        (${formatDrawDate(lastChange.timestamp)})
      </div>
    `;
  }

  // Check winner celebration
  let winnerBannerHTML = '';
  if (raffle.status === 'finished' && raffle.winning_number) {
    winnerBannerHTML = `
      <div class="raffle-winner-banner" role="region" aria-label="Ganhador da Rifa">
        <span class="raffle-winner-crown">👑</span>
        <h2 class="raffle-winner-title">SORTEIO CONCLUÍDO!</h2>
        <div class="raffle-winner-number">NÚMERO ${formatNumberLabel(raffle.winning_number, raffle.total_numbers)}</div>
        <p class="raffle-winner-user">Ganhador: @${esc(raffle.winner_username || 'Participante')}</p>
        ${raffle.draw_result?.seed_proof ? `<p class="raffle-winner-audit">Hash de Auditoria: <code>${esc(raffle.draw_result.seed_proof)}</code></p>` : ''}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="raffle-detail-header">
      <a href="/rifas" class="raffle-back-link" id="raffle-back-to-catalog">← Voltar para todas as rifas</a>
      ${changeAlertHTML}
      ${winnerBannerHTML}
    </div>

    <!-- Hero section -->
    <div class="raffle-hero-grid">
      <div class="raffle-hero-media">
        <img src="${esc(imageSrc)}" alt="${esc(raffle.prize)}">
      </div>
      <div class="raffle-hero-info">
        <div class="raffle-hero-badges">
          <span class="raffle-card-badge status-${raffle.status}">${raffle.status === 'active' ? 'Aberta' : raffle.status === 'finished' ? 'Finalizada' : 'Encerrada'}</span>
          <span class="badge">📍 ${esc(raffle.draw_location)}</span>
        </div>
        <h1 class="raffle-hero-title">${esc(raffle.title)}</h1>
        <p class="raffle-hero-prize-tag">🏆 Prêmio: ${esc(raffle.prize)}</p>
        <p class="raffle-hero-desc">${esc(raffle.description)}</p>
        
        <div class="raffle-progress-box">
          <div class="raffle-progress-meta">
            <span><strong>${raffle.confirmed_count}</strong> confirmados • <strong>${raffle.reserved_count}</strong> aguardando PIX • <strong>${raffle.free_count}</strong> livres</span>
            <strong>${progress.label}</strong>
          </div>
          <div class="raffle-progress-track">
            <div class="raffle-progress-fill" style="width: ${progress.percent}%"></div>
          </div>
        </div>

        <div class="raffle-card-footer">
          <span class="raffle-price-tag">${priceText} / número</span>
          <span class="raffle-card-creator">Criado por @${esc(raffle.creator_username)} • Sorteio: ${formatDrawDate(raffle.draw_date)}</span>
        </div>

        <!-- PIX Box -->
        <div class="raffle-pix-box">
          <div class="raffle-pix-box-title">
            ${renderIconHTML('shield')}
            Pagamento via PIX Direto ao Organizador
          </div>
          <div class="raffle-pix-data">
            <div><strong>Chave PIX:</strong> <span id="raffle-pix-key">${esc(raffle.pix_key)}</span></div>
            <div><strong>Beneficiário:</strong> ${esc(raffle.pix_beneficiary_name)}</div>
            <div><strong>Envio do comprovante:</strong> ${esc(raffle.contact_info)}</div>
          </div>
          <div class="raffle-pix-actions">
            <button type="button" class="btn btn-secondary" id="btn-copy-pix">
              📋 Copiar Chave PIX
            </button>
            <a href="${esc(buildWhatsAppShareUrl(raffle, raffle.free_count))}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
              📲 Compartilhar no WhatsApp
            </a>
          </div>
          <span id="pix-copy-feedback" class="sr-only" role="status"></span>
        </div>
      </div>
    </div>

    <!-- Controls Bar -->
    <div class="raffle-view-controls">
      <div class="raffle-view-switcher" role="group" aria-label="Visualização dos números">
        <button type="button" class="raffle-view-toggle-btn" id="view-mode-grid" aria-pressed="${currentViewMode === 'grid'}">Grade</button>
        <button type="button" class="raffle-view-toggle-btn" id="view-mode-whatsapp" aria-pressed="${currentViewMode === 'whatsapp'}">Lista WhatsApp</button>
      </div>

      <label class="raffle-filter-free-label">
        <input type="checkbox" id="filter-only-free" ${filterOnlyFree ? 'checked' : ''}>
        <span>Apenas Livres</span>
      </label>
    </div>

    <!-- Numbers Container -->
    <div id="raffle-numbers-container"></div>

    <!-- Histórico público de sorteios (todas as rodadas, inclusive números livres) -->
    ${renderPublicDrawHistory(raffle)}

    <!-- Creator Panel if applicable -->
    ${isCreator ? renderCreatorPanel(raffle) : ''}
  `;

  // Bind back link
  $('raffle-back-to-catalog')?.addEventListener('click', e => {
    e.preventDefault();
    showCatalogView();
  });

  // Bind PIX copy
  $('btn-copy-pix')?.addEventListener('click', () => {
    const key = raffle.pix_key;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(key).then(() => {
        const btn = $('btn-copy-pix');
        if (btn) btn.textContent = '✅ Chave Copiada!';
        setTimeout(() => {
          if (btn) btn.textContent = '📋 Copiar Chave PIX';
        }, 2500);
      });
    }
  });

  // Bind view switchers
  $('view-mode-grid')?.addEventListener('click', () => {
    currentViewMode = 'grid';
    $('view-mode-grid')?.setAttribute('aria-pressed', 'true');
    $('view-mode-whatsapp')?.setAttribute('aria-pressed', 'false');
    renderNumbersDisplay(raffle);
  });

  $('view-mode-whatsapp')?.addEventListener('click', () => {
    currentViewMode = 'whatsapp';
    $('view-mode-whatsapp')?.setAttribute('aria-pressed', 'true');
    $('view-mode-grid')?.setAttribute('aria-pressed', 'false');
    renderNumbersDisplay(raffle);
  });

  $('filter-only-free')?.addEventListener('change', e => {
    filterOnlyFree = e.target.checked;
    renderNumbersDisplay(raffle);
  });

  // Bind creator actions
  if (isCreator) {
    bindCreatorEvents(raffle);
  }

  // Render initial numbers
  renderNumbersDisplay(raffle);
}

function renderNumbersDisplay(raffle) {
  const container = $('raffle-numbers-container');
  if (!container) return;

  const session = readSession();
  const currentUserId = session?.user?.id;
  const numbers = raffle.numbers || [];

  const filtered = filterOnlyFree ? numbers.filter(n => n.status === 'free' || selectedNumbers.has(n.number)) : numbers;

  if (currentViewMode === 'grid') {
    container.innerHTML = `
      <ul class="raffle-legend" aria-label="Legenda da grade">
        <li><span class="raffle-legend-swatch is-free" aria-hidden="true">□</span>Livre</li>
        <li><span class="raffle-legend-swatch is-reserved" aria-hidden="true">◐</span>Reservado</li>
        <li><span class="raffle-legend-swatch is-paid" aria-hidden="true">■</span>Confirmado</li>
        <li><span class="raffle-legend-swatch is-mine" aria-hidden="true">★</span>Seu</li>
      </ul>
      <div class="raffle-numbers-grid" role="group" aria-label="Grade de números da rifa">
        ${filtered.map(item => {
          let state = item.status;
          if (selectedNumbers.has(item.number)) state = 'selected';
          else if (item.status === 'reserved' && item.user_id && item.user_id === currentUserId) state = 'my-reserved';
          else if (raffle.status === 'finished' && raffle.winning_number === item.number) state = 'winner';

          const label = formatNumberLabel(item.number, raffle.total_numbers);
          const tooltip = item.status === 'free' ? 'Livre' : item.username ? `@${esc(item.username)}` : item.status;

          return `
            <button type="button" 
              class="raffle-num-cell status-${state}" 
              data-num="${item.number}" 
              data-status="${item.status}"
              title="${item.number} - ${tooltip}"
              aria-label="Número ${item.number}, ${tooltip}"
              ${item.status !== 'free' && !selectedNumbers.has(item.number) ? 'disabled' : ''}>
              ${label}
            </button>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.raffle-num-cell.status-free, .raffle-num-cell.status-selected').forEach(btn => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.num);
        toggleNumberSelection(num);
      });
    });

  } else {
    // Mode WhatsApp List
    container.innerHTML = `
      <div class="raffle-whatsapp-list" role="list">
        ${filtered.map(item => {
          const isSelected = selectedNumbers.has(item.number);
          let stateClass = `status-${item.status}`;
          let statusLabel = '[LIVRE] — Toque para escolher';

          if (isSelected) {
            stateClass = 'status-selected';
            statusLabel = 'SELECIONADO (Aguardando confirmação de reserva)';
          } else if (item.status === 'confirmed') {
            statusLabel = `@${esc(item.username || 'Participante')} (Confirmado)`;
          } else if (item.status === 'reserved') {
            statusLabel = `@${esc(item.username || 'Participante')} (Aguardando PIX)`;
          }

          if (raffle.status === 'finished' && raffle.winning_number === item.number) {
            statusLabel = `👑 GANHADOR: @${esc(item.username)}!`;
          }

          const label = formatNumberLabel(item.number, raffle.total_numbers);

          return `
            <div class="raffle-wa-item ${stateClass}" 
                 data-num="${item.number}" 
                 role="button" 
                 tabindex="${item.status === 'free' || isSelected ? '0' : '-1'}">
              <span><strong>${label}</strong> — ${statusLabel}</span>
              ${isSelected ? '<span class="badge">Selecionado</span>' : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('.raffle-wa-item.status-free, .raffle-wa-item.status-selected').forEach(item => {
      const toggle = () => toggleNumberSelection(Number(item.dataset.num));
      item.addEventListener('click', toggle);
      item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
    });
  }
}

function toggleNumberSelection(num) {
  if (selectedNumbers.has(num)) {
    selectedNumbers.delete(num);
  } else {
    selectedNumbers.add(num);
  }
  updateFloatingBar();
  renderNumbersDisplay(currentRaffleData);
}

function updateFloatingBar() {
  let bar = $('raffle-floating-bar');
  if (selectedNumbers.size === 0) {
    if (bar) bar.hidden = true;
    return;
  }

  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'raffle-floating-bar';
    bar.className = 'raffle-floating-bar shell';
    document.body.append(bar);
  }

  bar.hidden = false;
  const count = selectedNumbers.size;
  const price = currentRaffleData ? currentRaffleData.price_per_number : 0;
  const total = count * price;

  bar.innerHTML = `
    <div class="raffle-floating-info">
      <strong>${count} número${count > 1 ? 's' : ''} selecionado${count > 1 ? 's' : ''}</strong>
      <span>Total a pagar: ${formatCurrency(total)}</span>
    </div>
    <button type="button" class="btn btn-primary" id="btn-checkout-reserve">
      Reservar Números
    </button>
  `;

  $('btn-checkout-reserve')?.addEventListener('click', handleReserveSelectedNumbers);
}

async function handleReserveSelectedNumbers() {
  if (!ensureAuth(() => void handleReserveSelectedNumbers())) return;
  if (!currentRaffleData || selectedNumbers.size === 0) return;

  const btn = $('btn-checkout-reserve');
  if (btn) btn.disabled = true;

  try {
    const numbersArray = Array.from(selectedNumbers);
    await client.reserve(currentRaffleData.id, numbersArray);
    selectedNumbers.clear();
    updateFloatingBar();

    // Reload raffle
    await openRaffleDetail(currentRaffleData.id, false);

    // Scroll to PIX Box
    const pixBox = document.querySelector('.raffle-pix-box');
    if (pixBox) {
      pixBox.scrollIntoView({behavior: 'smooth'});
    }
  } catch (err) {
    alert('Erro ao reservar números: ' + (err.message || 'Tente novamente.'));
    if (btn) btn.disabled = false;
  }
}

// ----------------------------------------------------
// Creator Panel
// ----------------------------------------------------
function renderCreatorPanel(raffle) {
  const pendingNumbers = (raffle.numbers || []).filter(n => n.status === 'reserved');

  return `
    <section class="raffle-creator-panel" aria-label="Painel de Gestão do Organizador">
      <div class="raffle-creator-header">
        <h2>⚙️ Painel do Organizador</h2>
        <div class="raffle-creator-actions">
          <button type="button" class="btn btn-secondary" id="btn-open-manual-assign">
            + Lançar Manual (WhatsApp)
          </button>
          <button type="button" class="btn btn-secondary" id="btn-open-edit-raffle">
            Editar Rifa
          </button>
          <button type="button" class="btn btn-primary" id="btn-open-roulette" ${raffle.status === 'finished' ? '' : ''}>
            🎰 Sorteio Ao Vivo
          </button>
        </div>
      </div>

      <div>
        <h3>Gerenciar Reservas Pendentes (${pendingNumbers.length})</h3>
        ${pendingNumbers.length === 0 ? '<p>Nenhuma reserva pendente no momento.</p>' : `
          <div class="raffle-reservations-table-wrapper">
            <table class="raffle-reservations-table">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>Participante</th>
                  <th>Tipo</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                ${pendingNumbers.map(n => `
                  <tr>
                    <td><strong>${formatNumberLabel(n.number, raffle.total_numbers)}</strong></td>
                    <td>@${esc(n.username || 'Sem nick')}</td>
                    <td>${n.is_manual ? 'Manual (WhatsApp)' : 'Site'}</td>
                    <td>
                      <div class="raffle-reservations-actions">
                        <button type="button" class="btn btn-sm btn-primary btn-confirm-num" data-num="${n.number}">
                          Confirmar PIX
                        </button>
                        <button type="button" class="btn btn-sm btn-secondary btn-release-num" data-num="${n.number}">
                          Liberar
                        </button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </section>
  `;
}

function bindCreatorEvents(raffle) {
  $('btn-open-manual-assign')?.addEventListener('click', () => {
    $('raffle-manual-dialog')?.showModal();
  });

  $('raffle-manual-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const numbersInput = $('manual-numbers')?.value;
    const nick = $('manual-nick')?.value;
    const isPaid = $('manual-paid')?.checked;
    if (!numbersInput || !nick) return;

    const nums = numbersInput.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
    if (nums.length === 0) return;

    try {
      await client.manualAssign(raffle.id, nums, nick, isPaid);
      $('raffle-manual-dialog')?.close();
      $('raffle-manual-form').reset();
      await openRaffleDetail(raffle.id, false);
    } catch (err) {
      alert('Erro no lançamento manual: ' + err.message);
    }
  });

  // Edit raffle
  $('btn-open-edit-raffle')?.addEventListener('click', () => {
    $('edit-title').value = raffle.title || '';
    $('edit-prize').value = raffle.prize || '';
    $('edit-cause').value = raffle.cause || '';
    $('edit-description').value = raffle.description || '';
    $('edit-pix-key').value = raffle.pix_key || '';
    $('edit-pix-name').value = raffle.pix_beneficiary_name || '';
    $('edit-contact').value = raffle.contact_info || '';
    $('edit-location').value = raffle.draw_location || '';
    $('edit-total-numbers').value = raffle.total_numbers;
    $('raffle-edit-dialog')?.showModal();
  });

  $('raffle-edit-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
      title: $('edit-title')?.value,
      prize: $('edit-prize')?.value,
      cause: $('edit-cause')?.value,
      description: $('edit-description')?.value,
      pix_key: $('edit-pix-key')?.value,
      pix_beneficiary_name: $('edit-pix-name')?.value,
      contact_info: $('edit-contact')?.value,
      draw_location: $('edit-location')?.value,
      reason: $('edit-change-reason')?.value || 'Atualização pelo organizador'
    };
    try {
      await client.updateDetails(raffle.id, payload);
      $('raffle-edit-dialog')?.close();
      await openRaffleDetail(raffle.id, false);
    } catch (err) {
      alert('Erro ao salvar alterações: ' + err.message);
    }
  });

  // Confirm / Release table buttons
  document.querySelectorAll('.btn-confirm-num').forEach(btn => {
    btn.addEventListener('click', async () => {
      const num = Number(btn.dataset.num);
      try {
        await client.confirm(raffle.id, [num]);
        await openRaffleDetail(raffle.id, false);
      } catch (err) {
        alert('Erro ao confirmar: ' + err.message);
      }
    });
  });

  document.querySelectorAll('.btn-release-num').forEach(btn => {
    btn.addEventListener('click', async () => {
      const num = Number(btn.dataset.num);
      if (!confirm(`Deseja liberar o número ${num}?`)) return;
      try {
        await client.release(raffle.id, [num]);
        await openRaffleDetail(raffle.id, false);
      } catch (err) {
        alert('Erro ao liberar: ' + err.message);
      }
    });
  });

  // Open Fullscreen Roulette
  $('btn-open-roulette')?.addEventListener('click', () => {
    openRouletteModal(raffle);
  });
}

// ----------------------------------------------------
// Fullscreen Roulette (Discord Live Stage)
// ----------------------------------------------------
function openRouletteModal(raffle) {
  const modal = $('raffle-roulette-modal');
  if (!modal) return;
  modal.hidden = false;

  $('roulette-raffle-title').textContent = raffle.title;
  $('roulette-raffle-prize').textContent = `🏆 ${raffle.prize}`;
  $('roulette-outcome-title').textContent = 'Rolete Pronto';
  $('roulette-outcome-subtitle').textContent = 'Clique no botão abaixo para rodar o sorteio ao vivo';

  renderRouletteHistory(raffle.draw_history || []);

  const spinBtn = $('btn-spin-roulette');
  if (spinBtn) {
    spinBtn.disabled = false;
    spinBtn.textContent = 'GIRAR ROLETA 🎲';
    spinBtn.onclick = () => executeRouletteSpin(raffle);
  }

  // Pre-fill roulette track with sample numbers
  setupRouletteTrack(raffle);
}

function setupRouletteTrack(raffle) {
  const track = $('roulette-track');
  if (!track) return;
  track.style.transition = 'none';
  track.style.transform = 'translateX(0px)';

  // Build a sample strip
  const total = raffle.total_numbers;
  const numbersMap = new Map((raffle.numbers || []).map(n => [n.number, n]));

  let strip = [];
  for (let i = 0; i < 40; i++) {
    const num = (i % total) + 1;
    const info = numbersMap.get(num) || {status: 'free'};
    strip.push({num, info});
  }

  track.innerHTML = strip.map(s => `
    <div class="raffle-roulette-card ${s.info.status === 'free' ? 'card-free' : 'card-claimed'}">
      <div class="roulette-num">${formatNumberLabel(s.num, total)}</div>
      <div class="roulette-user">${s.info.username ? `@${esc(s.info.username)}` : '[LIVRE]'}</div>
    </div>
  `).join('');
}

async function executeRouletteSpin(raffle) {
  if (isSpinning) return;
  isSpinning = true;

  const spinBtn = $('btn-spin-roulette');
  if (spinBtn) spinBtn.disabled = true;

  const justificationInput = $('roulette-justification');
  const justification = justificationInput ? justificationInput.value.trim() : null;

  try {
    // 1. Call server RPC
    const result = await client.drawWinner(raffle.id, justification);
    const winningNum = result.winning_number;
    const outcome = result.outcome; // 'claimed' | 'unclaimed'

    // 2. Build the strip ending on winningNum
    const track = $('roulette-track');
    const windowEl = $('roulette-window');
    const total = raffle.total_numbers;
    const numbersMap = new Map((raffle.numbers || []).map(n => [n.number, n]));

    const cardWidth = 110;
    const windowWidth = windowEl.clientWidth || 800;
    const centerOffset = windowWidth / 2 - cardWidth / 2;

    const targetIndex = 50; // Land on index 50
    let strip = [];
    for (let i = 0; i <= targetIndex + 5; i++) {
      let num;
      if (i === targetIndex) {
        num = winningNum;
      } else {
        num = (Math.floor(Math.random() * total)) + 1;
      }
      const info = numbersMap.get(num) || {status: 'free'};
      strip.push({num, info});
    }

    track.innerHTML = strip.map(s => `
      <div class="raffle-roulette-card ${s.info.status === 'free' ? 'card-free' : 'card-claimed'}">
        <div class="roulette-num">${formatNumberLabel(s.num, total)}</div>
        <div class="roulette-user">${s.info.username ? `@${esc(s.info.username)}` : '[LIVRE]'}</div>
      </div>
    `).join('');

    const targetX = targetIndex * cardWidth - centerOffset;

    // Check reduced motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReducedMotion ? 0 : 6500;

    track.style.transition = 'none';
    track.style.transform = 'translateX(0px)';

    // Play tick sounds during spin
    if (!prefersReducedMotion) {
      let tickInterval = 60;
      let tickCount = 0;
      const maxTicks = 40;
      const ticker = () => {
        if (tickCount < maxTicks && isSpinning) {
          playTickSound();
          tickCount++;
          tickInterval += 15;
          setTimeout(ticker, tickInterval);
        }
      };
      setTimeout(ticker, 50);
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        track.style.transition = `transform ${duration}ms cubic-bezier(0.12, 0.8, 0.2, 1)`;
        track.style.transform = `translateX(-${targetX}px)`;
      });
    });

    // 3. Complete animation
    setTimeout(async () => {
      isSpinning = false;

      // REGRAS ESTRITAS DO PAULO:
      if (outcome === 'unclaimed') {
        // Número livre! A roleta NÃO gira de novo automaticamente.
        $('roulette-outcome-title').textContent = `NÚMERO ${winningNum} LIVRE — SEM GANHADOR`;
        $('roulette-outcome-subtitle').textContent = `Rodada ${result.round}: o número sorteado estava vago. Pronto para girar novamente.`;

        // Refresh draw history in modal
        const freshRaffle = await client.get(raffle.id);
        if (freshRaffle) renderRouletteHistory(freshRaffle.draw_history || []);

        if (spinBtn) {
          spinBtn.disabled = false;
          spinBtn.textContent = 'Sortear de novo 🎲';
          spinBtn.onclick = () => executeRouletteSpin(freshRaffle || raffle);
        }
      } else {
        // Vencedor contemplado!
        playFanfareSound();
        $('roulette-outcome-title').textContent = `🎉 NÚMERO ${winningNum} — GANHADOR: @${result.winner_username}!`;
        $('roulette-outcome-subtitle').textContent = `Parabéns! Sorteio homologado com sucesso na rodada ${result.round}.`;

        const freshRaffle = await client.get(raffle.id);
        if (freshRaffle) {
          renderRouletteHistory(freshRaffle.draw_history || []);
          renderRaffleDetail(freshRaffle);
        }

        if (spinBtn) {
          spinBtn.disabled = true;
          spinBtn.textContent = 'SORTEIO CONCLUÍDO 🏆';
        }
      }
    }, duration + 100);

  } catch (err) {
    isSpinning = false;
    alert('Erro ao realizar o sorteio: ' + (err.message || 'Falha no servidor.'));
    if (spinBtn) spinBtn.disabled = false;
  }
}

function renderPublicDrawHistory(raffle) {
  const history = raffle.draw_history || [];
  if (!history.length) return '';
  return `<section class="raffle-public-history" aria-labelledby="raffle-public-history-title" data-testid="raffle-draw-history">
      <h3 id="raffle-public-history-title">Histórico do sorteio</h3>
      <ol>${history.map(item => `<li><strong>Rodada ${item.round}</strong> · Nº ${formatNumberLabel(item.winning_number, raffle.total_numbers)} · ${item.outcome === 'claimed' ? `ganhador @${esc(item.participant_username)}` : 'número livre, sem ganhador'}${item.justification ? ` · <em>${esc(item.justification)}</em>` : ''} <small>${formatDrawDate(item.drawn_at)}</small></li>`).join('')}</ol>
    </section>`;
}

function renderRouletteHistory(history) {
  const container = $('roulette-history-list');
  if (!container) return;

  if (!history || history.length === 0) {
    container.innerHTML = '<p>Nenhum sorteio anterior registrado.</p>';
    return;
  }

  container.innerHTML = history.map(item => `
    <div class="raffle-history-item">
      <span><strong>Rodada ${item.round}:</strong> Nº ${item.winning_number} (${item.outcome === 'claimed' ? `Ganhador: @${esc(item.participant_username)}` : 'Livre - Sem Ganhador'})</span>
      <span>${formatDrawDate(item.drawn_at)}</span>
    </div>
  `).join('');
}

// ----------------------------------------------------
// Form Handlers
// ----------------------------------------------------
async function handleCreateRaffleSubmit(e) {
  e.preventDefault();
  if (!ensureAuth(() => $('raffle-create-form')?.requestSubmit())) return;

  const title = $('create-title')?.value.trim();
  const prize = $('create-prize')?.value.trim();
  const cause = $('create-cause')?.value.trim();
  const description = $('create-description')?.value.trim();
  const pixKey = $('create-pix-key')?.value.trim();
  const pixName = $('create-pix-name')?.value.trim();
  const contact = $('create-contact')?.value.trim();
  const locationText = $('create-location')?.value.trim();
  const price = parseFloat($('create-price')?.value);
  const total = parseInt($('create-total')?.value, 10);
  const drawDate = $('create-draw-date')?.value || null;
  const imageFile = $('create-image-file')?.files?.[0];

  const feedback = $('raffle-create-feedback');
  if (feedback) feedback.textContent = 'Criando rifa…';

  try {
    let imageUrl = null;
    const session = readSession();
    if (imageFile && session?.user?.id) {
      if (feedback) feedback.textContent = 'Enviando imagem do prêmio…';
      imageUrl = await client.uploadImage(imageFile, session.user.id);
    }

    const payload = {
      title,
      prize,
      cause: cause || null,
      description,
      pix_key: pixKey,
      pix_beneficiary_name: pixName,
      contact_info: contact,
      draw_location: locationText || 'Ao vivo no Discord',
      price_per_number: price,
      total_numbers: total,
      draw_date: drawDate ? new Date(drawDate).toISOString() : null,
      image_url: imageUrl
    };

    const newRaffle = await client.create(payload);
    $('raffle-create-dialog')?.close();
    $('raffle-create-form')?.reset();
    if (feedback) feedback.textContent = '';

    await openRaffleDetail(newRaffle.id);
  } catch (err) {
    if (feedback) feedback.textContent = 'Erro ao criar: ' + (err.message || 'Tente novamente.');
  }
}

// Bootstrap
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRafflesApp);
  } else {
    initRafflesApp();
  }
}
