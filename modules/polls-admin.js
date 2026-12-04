import {DEFAULT_HUD_KEY_SHA256} from '../services/cj7-polls.mjs';

const SUPABASE_URL = 'https://ofutztjbepyurgcvhegn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0';

function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateBr(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function renderPollsListRows(polls = []) {
  if (!Array.isArray(polls) || polls.length === 0) {
    return `
      <tr>
        <td colspan="6" style="text-align:center; padding:28px; color:var(--text-secondary);">
          Nenhuma enquete encontrada para o filtro selecionado.
        </td>
      </tr>
    `;
  }

  return polls.map(poll => {
    const isClosed = poll.status === 'closed';
    const typeLabel = poll.type === 'ptw' ? 'PTW' : poll.type === 'mvp' ? 'MVP' : 'Custom';
    const statusLabel = isClosed ? 'Encerrada' : 'Aberta';
    const statusColor = isClosed ? 'var(--danger)' : 'var(--success)';
    const shortPath = `/v/${encodeURIComponent(poll.pollId)}`;

    return `
      <tr data-poll-row="${escapeHtml(poll.pollId)}">
        <td>
          <div style="font-weight:700; color:#FFF;">${escapeHtml(poll.title)}</div>
          <div style="font-size:11px; color:var(--text-secondary); margin-top:2px;">
            ID: <code>${escapeHtml(poll.pollId)}</code> · Criada em ${escapeHtml(formatDateBr(poll.createdAt))}
          </div>
        </td>
        <td>
          <span class="admin-badge" style="font-size:10px;">${escapeHtml(typeLabel)}</span>
        </td>
        <td>
          <span style="font-size:11px; font-weight:700; color:${statusColor}; text-transform:uppercase;">
            ${escapeHtml(statusLabel)}
          </span>
        </td>
        <td style="font-variant-numeric:tabular-nums; font-weight:700;">
          ${Number(poll.totalVotes || 0)}
        </td>
        <td>
          <a href="${shortPath}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan); font-size:12px; text-decoration:none;">
            /v/${escapeHtml(poll.pollId)} ↗
          </a>
        </td>
        <td style="text-align:right;">
          <div style="display:inline-flex; gap:8px; align-items:center;">
            <button type="button" class="pot-filter-chip" data-action="filter-poll-participants" data-poll-id="${escapeHtml(poll.pollId)}">
              Ver Eleitores
            </button>
            ${!isClosed
              ? `<button type="button" class="btn-action-del" data-action="close-poll" data-poll-id="${escapeHtml(poll.pollId)}">Encerrar</button>`
              : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

export function renderUserParticipationRows(userParticipation = []) {
  if (!Array.isArray(userParticipation) || userParticipation.length === 0) {
    return `
      <tr>
        <td colspan="6" style="text-align:center; padding:28px; color:var(--text-secondary);">
          Nenhum voto registrado para o recorte selecionado.
        </td>
      </tr>
    `;
  }

  return userParticipation.map(user => {
    const votesListHtml = Array.isArray(user.votes)
      ? user.votes.map(v => {
          const badge = v.pollType === 'ptw' ? 'PTW' : 'MVP';
          return `<span style="display:inline-block; background:var(--card); border:1px solid var(--border); border-radius:6px; padding:3px 8px; margin:2px; font-size:11px;">
            <strong>[${escapeHtml(badge)}]</strong> ${escapeHtml(v.pollTitle)}: <span style="color:var(--orange);">${escapeHtml(v.optionLabel)}</span>
          </span>`;
        }).join(' ')
      : '—';

    return `
      <tr data-user-participation-row="${escapeHtml(user.userId)}">
        <td>
          <div style="font-weight:700; color:#FFF;">${escapeHtml(user.nickname)}</div>
          <div style="font-size:11px; color:var(--text-secondary);">
            ${user.steamId ? `Steam: ${escapeHtml(user.steamId)}` : `Conta: ${escapeHtml(user.emailPrefix || user.userId)}`}
          </div>
        </td>
        <td style="text-align:right; font-variant-numeric:tabular-nums; font-weight:800; color:var(--orange);">
          ${Number(user.totalPollsVoted || 0)}
        </td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">
          ${Number(user.mvpVotes || 0)}
        </td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">
          ${Number(user.ptwVotes || 0)}
        </td>
        <td style="font-size:12px; color:var(--text-secondary); font-variant-numeric:tabular-nums;">
          ${escapeHtml(formatDateBr(user.lastVotedAt))}
        </td>
        <td>
          <div style="display:flex; flex-wrap:wrap; gap:4px;">${votesListHtml}</div>
        </td>
      </tr>
    `;
  }).join('');
}

export function initPollsAdmin({
  fetchImpl = globalThis.fetch,
  getApiKey = () => {
    const inputEl = typeof document !== 'undefined' ? document.getElementById('polls-admin-api-key') : null;
    return inputEl?.value?.trim() || DEFAULT_HUD_KEY_SHA256;
  },
} = {}) {
  if (typeof document === 'undefined') return null;

  const editionSelect = document.getElementById('polls-admin-edition-select');
  const pollSelect = document.getElementById('polls-admin-poll-select');
  const searchInput = document.getElementById('polls-admin-user-search');
  const refreshBtn = document.getElementById('polls-admin-refresh-btn');
  const pollsTbody = document.getElementById('polls-admin-list-tbody');
  const usersTbody = document.getElementById('polls-admin-users-tbody');
  const totalPollsCountEl = document.getElementById('polls-admin-total-polls');
  const totalVotesCountEl = document.getElementById('polls-admin-total-votes');
  const uniqueVotersCountEl = document.getElementById('polls-admin-unique-voters');
  const tabBadgeEl = document.getElementById('count-polls-badge');

  let cachedPolls = [];
  let cachedUserParticipation = [];

  async function fetchPollsList(edition) {
    const apiKey = getApiKey();
    const qs = edition && edition !== 'ALL' ? `?edition=${encodeURIComponent(edition)}` : '';
    try {
      const res = await fetchImpl(`/api/polls${qs}`, {
        method: 'GET',
        headers: {Accept: 'application/json', 'X-API-Key': apiKey},
      });
      const data = await res.json().catch(() => null);
      if (data?.success && Array.isArray(data.polls)) return data.polls;
    } catch {
      // Fallback to Supabase RPC
    }

    const rpcRes = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        p_edition: edition === 'ALL' ? null : edition,
        p_type: null,
        p_api_key: apiKey,
      }),
    });
    const rpcData = await rpcRes.json().catch(() => null);
    return Array.isArray(rpcData?.polls) ? rpcData.polls : [];
  }

  async function fetchParticipation(pollId, edition) {
    const apiKey = getApiKey();
    const cleanPollId = pollId && pollId !== 'all' ? pollId : null;
    const cleanEdition = edition && edition !== 'ALL' ? edition : null;
    const endpoint = cleanPollId
      ? `/api/polls/${encodeURIComponent(cleanPollId)}/participants`
      : '/api/polls/participants';
    const qs = cleanEdition ? `?edition=${encodeURIComponent(cleanEdition)}` : '';

    try {
      const res = await fetchImpl(`${endpoint}${qs}`, {
        method: 'GET',
        headers: {Accept: 'application/json', 'X-API-Key': apiKey},
      });
      const data = await res.json().catch(() => null);
      if (data?.success) return data;
    } catch {
      // Fallback to Supabase RPC
    }

    const rpcRes = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_participants`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        p_poll_id: cleanPollId,
        p_edition: cleanEdition,
        p_api_key: apiKey,
      }),
    });
    return (await rpcRes.json().catch(() => null)) || {userParticipation: [], totalVotesCast: 0, uniqueUsersCount: 0};
  }

  async function closePollById(pollId) {
    const apiKey = getApiKey();
    try {
      const res = await fetchImpl(`/api/polls/${encodeURIComponent(pollId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify({status: 'closed'}),
      });
      const data = await res.json().catch(() => null);
      if (data?.success) return data;
    } catch {
      // Fallback to Supabase RPC
    }

    const rpcRes = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_close`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        p_poll_id: pollId,
        p_payload: {status: 'closed'},
        p_api_key: apiKey,
      }),
    });
    return await rpcRes.json().catch(() => null);
  }

  function applyUserFilterAndRender() {
    if (!usersTbody) return;
    const query = (searchInput?.value || '').trim().toLocaleLowerCase('pt-BR');
    const filtered = query
      ? cachedUserParticipation.filter(u =>
          String(u.nickname || '').toLocaleLowerCase('pt-BR').includes(query) ||
          String(u.emailPrefix || '').toLocaleLowerCase('pt-BR').includes(query) ||
          String(u.steamId || '').toLocaleLowerCase('pt-BR').includes(query)
        )
      : cachedUserParticipation;
    usersTbody.innerHTML = renderUserParticipationRows(filtered);
  }

  async function refreshAll() {
    const edition = editionSelect?.value || 'COPA_JUNGE_7';
    const selectedPoll = pollSelect?.value || 'all';

    cachedPolls = await fetchPollsList(edition);
    if (pollsTbody) {
      pollsTbody.innerHTML = renderPollsListRows(cachedPolls);
    }
    if (totalPollsCountEl) totalPollsCountEl.textContent = String(cachedPolls.length);
    if (tabBadgeEl) tabBadgeEl.textContent = String(cachedPolls.length);

    if (pollSelect) {
      const previous = pollSelect.value || 'all';
      pollSelect.innerHTML = `<option value="all">Todas as enquetes (${cachedPolls.length})</option>` +
        cachedPolls.map(p => `<option value="${escapeHtml(p.pollId)}">[${escapeHtml(p.type.toUpperCase())}] ${escapeHtml(p.title)} (${p.totalVotes} votos)</option>`).join('');
      if ([...pollSelect.options].some(o => o.value === previous)) {
        pollSelect.value = previous;
      }
    }

    const partData = await fetchParticipation(selectedPoll, edition);
    cachedUserParticipation = Array.isArray(partData?.userParticipation) ? partData.userParticipation : [];
    if (totalVotesCountEl) totalVotesCountEl.textContent = String(partData?.totalVotesCast ?? 0);
    if (uniqueVotersCountEl) uniqueVotersCountEl.textContent = String(partData?.uniqueUsersCount ?? cachedUserParticipation.length);

    applyUserFilterAndRender();
  }

  editionSelect?.addEventListener('change', refreshAll);
  pollSelect?.addEventListener('change', refreshAll);
  searchInput?.addEventListener('input', applyUserFilterAndRender);
  refreshBtn?.addEventListener('click', refreshAll);

  pollsTbody?.addEventListener('click', async event => {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const pollId = btn.dataset.pollId;
    if (!pollId) return;

    if (action === 'filter-poll-participants' && pollSelect) {
      pollSelect.value = pollId;
      await refreshAll();
    } else if (action === 'close-poll') {
      await closePollById(pollId);
      await refreshAll();
    }
  });

  refreshAll();
  return {refreshAll};
}

if (typeof document !== 'undefined') {
  initPollsAdmin();
}
