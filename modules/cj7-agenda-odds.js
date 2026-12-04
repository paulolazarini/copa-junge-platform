import {createPickemClient} from '../services/pickem.js';
import {CJ7_GROUP_MATCHES, CJ7_TEAMS} from './pickem-core.mjs';
import {calculateCommunityOdds} from './cj7-community-odds.mjs';

const teamsById = new Map(CJ7_TEAMS.map(team => [team.id,team]));
const percent = value => new Intl.NumberFormat('pt-BR',{style:'percent',minimumFractionDigits:1,maximumFractionDigits:1}).format(value);
const decimal = value => new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let voteRequest;

function loadGroupVotes() {
  if (!voteRequest) {
    try {
      voteRequest = createPickemClient(window.CJ7SupabaseConfig).loadPublicGroupVotes();
    } catch (error) {
      voteRequest = Promise.reject(error);
    }
  }
  return voteRequest;
}

function outcomeRow(visibleLabel, accessibleLabel, outcome) {
  const values = outcome.votes
    ? `<strong>${percent(outcome.share)}</strong><small>${decimal(outcome.decimalOdds)}</small>`
    : '<strong class="cj7-odds-no-votes">Sem votos</strong>';
  return `<li class="${outcome.votes ? '' : 'is-empty'}"><span class="sr-only">${esc(accessibleLabel)}</span><span class="cj7-odds-label" aria-hidden="true">${visibleLabel}</span>${values}</li>`;
}

function renderOdds(slot, result) {
  if (!result.totalVotes) {
    slot.innerHTML = '<p class="cj7-odds-state">Sem votos válidos neste confronto.</p>';
    return;
  }
  const match = CJ7_GROUP_MATCHES.find(item => item.id === result.matchId);
  if (!match) return;
  const homeName = teamsById.get(match.home)?.name || match.home;
  const awayName = teamsById.get(match.away)?.name || match.away;
  slot.innerHTML = `<span class="cj7-odds-votes">${result.totalVotes} ${result.totalVotes === 1 ? 'voto válido' : 'votos válidos'}</span><ul class="cj7-odds-list">${outcomeRow('Vitória',`Vitória de ${homeName}`,result.outcomes.home)}${outcomeRow('Empate','Empate',result.outcomes.draw)}${outcomeRow('Vitória',`Vitória de ${awayName}`,result.outcomes.away)}</ul>`;
}

function renderUnavailable(slot) {
  slot.innerHTML = '<p class="cj7-odds-state">Não foi possível confirmar a votação; odds indisponíveis.</p>';
}

async function updateContainer(container) {
  const slots = [...(container?.querySelectorAll?.('[data-cj7-odds]') || [])];
  if (!slots.length) return;
  try {
    const entries = await loadGroupVotes();
    const matches = slots.map(slot => CJ7_GROUP_MATCHES.find(match => match.id === slot.dataset.cj7Odds)).filter(Boolean);
    const results = calculateCommunityOdds(entries,matches);
    const byId = new Map(results.map(result => [result.matchId,result]));
    for (const slot of slots) {
      const result = byId.get(slot.dataset.cj7Odds);
      if (result) renderOdds(slot,result);
    }
  } catch {
    for (const slot of slots) renderUnavailable(slot);
  }
}

window.addEventListener('cj7:agenda-rendered',event => {
  void updateContainer(event.detail?.container);
});

document.querySelectorAll('.cj7-fixture-list').forEach(list => {
  if (list.querySelector('[data-cj7-odds]')) void updateContainer(list.closest('[data-cj7-agenda-root]') || list.parentElement);
});
