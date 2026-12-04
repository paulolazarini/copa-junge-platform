import {parseUrl} from '../services/cj7-polls.mjs';

if (typeof document !== 'undefined') {
  import('./auth-modal.js');
}

const AUTH_STORAGE_KEY = 'cj7_supabase_auth_session';
const SUPABASE_URL = 'https://ofutztjbepyurgcvhegn.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0';

export function resolveCurrentPollId(locationObj = window.location) {
  const fromQuery = locationObj.search
    ? new URLSearchParams(locationObj.search).get('id') || new URLSearchParams(locationObj.search).get('pollId')
    : null;
  if (fromQuery) {
    const parsedQuery = parseUrl(fromQuery);
    if (parsedQuery) return parsedQuery;
  }
  return parseUrl(locationObj.href);
}

export function getStoredAuthSession(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    if (!storage) return null;
    const raw = storage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.access_token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildPollLoginRedirectUrl(pollId, locationObj = typeof window !== 'undefined' ? window.location : null) {
  const cleanId = parseUrl(pollId || '') || (locationObj ? resolveCurrentPollId(locationObj) : null);
  const returnPath = cleanId ? `/v/${encodeURIComponent(cleanId)}` : '/v';
  return `/?auth=true&returnTo=${encodeURIComponent(returnPath)}`;
}

export function ensurePollAuthenticatedSession({
  pollId = null,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  locationObj = typeof window !== 'undefined' ? window.location : null,
} = {}) {
  const effectivePollId = pollId || (locationObj ? resolveCurrentPollId(locationObj) : null);
  const session = getStoredAuthSession(storage);
  if (session?.access_token && session?.user?.id) {
    return {authenticated: true, redirected: false, redirectUrl: null, session};
  }
  if (!effectivePollId) {
    return {authenticated: false, redirected: false, redirectUrl: null, session: null};
  }
  const redirectUrl = buildPollLoginRedirectUrl(effectivePollId, locationObj);
  if (locationObj && typeof locationObj.replace === 'function') {
    locationObj.replace(redirectUrl);
  } else if (locationObj && typeof locationObj.assign === 'function') {
    locationObj.assign(redirectUrl);
  } else if (locationObj && 'href' in locationObj) {
    locationObj.href = redirectUrl;
  }
  return {authenticated: false, redirected: true, redirectUrl, session: null};
}

export function formatRemainingTime(deadlineIso, nowMs = Date.now()) {
  const targetMs = Date.parse(deadlineIso);
  if (!Number.isFinite(targetMs)) return 'Prazo indefinido';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec <= 0) return 'Votação encerrada';
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  if (hours > 0) {
    return `Encerra em ${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `Encerra em ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

async function fetchPollFromApiOrRpc(pollId, accessToken = null) {
  const headers = {Accept: 'application/json'};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    const res = await fetch(`/api/polls/${encodeURIComponent(pollId)}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    const body = await res.json().catch(() => null);
    if (body && typeof body.success === 'boolean') {
      return {status: res.status, body};
    }
  } catch {
    // Fallback to direct Supabase RPC below
  }

  const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_get`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({p_poll_id: pollId, p_api_key: null}),
  });
  const rpcBody = await rpcRes.json().catch(() => null);
  return {status: rpcBody?.httpStatus || rpcRes.status, body: rpcBody};
}

async function submitVoteToApiOrRpc(pollId, optionId, accessToken) {
  try {
    const res = await fetch(`/api/polls/${encodeURIComponent(pollId)}/vote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({optionId}),
    });
    const body = await res.json().catch(() => null);
    if (body && typeof body.success === 'boolean') {
      return {status: res.status, body};
    }
  } catch {
    // Fallback to direct Supabase RPC below
  }

  const rpcRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/cj7_polls_vote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({p_poll_id: pollId, p_option_id: optionId}),
  });
  const rpcBody = await rpcRes.json().catch(() => null);
  return {status: rpcBody?.httpStatus || rpcRes.status, body: rpcBody};
}

function initPollVotePage() {
  if (typeof document === 'undefined') return;

  const lookupSection = document.getElementById('poll-lookup-section');
  const lookupForm = document.getElementById('poll-lookup-form');
  const lookupInput = document.getElementById('poll-lookup-input');
  const mainSection = document.getElementById('poll-main-section');

  const typeBadge = document.getElementById('poll-type-badge');
  const statusBadge = document.getElementById('poll-status-badge');
  const countdownEl = document.getElementById('poll-countdown');
  const titleEl = document.getElementById('poll-title');
  const totalVotesEl = document.getElementById('poll-total-votes');
  const errorBanner = document.getElementById('poll-error-banner');
  const authBanner = document.getElementById('poll-auth-banner');
  const loginBtn = document.getElementById('poll-login-btn');
  const votedBanner = document.getElementById('poll-voted-banner');
  const votedDetail = document.getElementById('poll-voted-detail');
  const hiddenNotice = document.getElementById('poll-hidden-notice');
  const searchWrap = document.getElementById('poll-search-wrap');
  const searchInput = document.getElementById('poll-option-search');
  const optionsList = document.getElementById('poll-options-list');
  const submitBtn = document.getElementById('poll-submit-btn');

  let currentPollId = resolveCurrentPollId();
  let currentPoll = null;
  let selectedOptionId = null;
  let filterQuery = '';
  let countdownTimer = null;
  let isSubmitting = false;

  function showError(msg) {
    if (!errorBanner) return;
    if (!msg) {
      errorBanner.hidden = true;
      errorBanner.textContent = '';
      return;
    }
    errorBanner.textContent = msg;
    errorBanner.hidden = false;
  }

  function renderPoll() {
    if (!currentPoll) return;
    const session = getStoredAuthSession();
    const isAuthenticated = Boolean(session?.access_token);
    const isClosed = currentPoll.status === 'closed' || Date.now() >= Date.parse(currentPoll.deadlineAt);
    const myVoteOptionId = currentPoll.myVote?.optionId || null;

    const typeLabels = {
      mvp: 'MVP da Partida',
      ptw: 'Player of the Week (PTW)',
      custom: 'Enquete Oficial',
    };
    typeBadge.textContent = typeLabels[currentPoll.type] || 'Enquete Oficial';
    typeBadge.dataset.type = currentPoll.type || 'mvp';

    statusBadge.textContent = isClosed ? 'Encerrada' : 'Aberta';
    statusBadge.dataset.status = isClosed ? 'closed' : 'open';

    titleEl.textContent = currentPoll.title;
    const total = Number(currentPoll.totalVotes || 0);
    totalVotesEl.textContent = `${total} ${total === 1 ? 'voto' : 'votos'}`;

    countdownEl.textContent = isClosed
      ? 'Votação encerrada'
      : formatRemainingTime(currentPoll.deadlineAt);

    // Auth banner visibility
    authBanner.hidden = isAuthenticated || isClosed || Boolean(myVoteOptionId);

    // Voted confirmation banner
    if (myVoteOptionId) {
      const votedOpt = currentPoll.options.find(o => o.id === myVoteOptionId);
      votedDetail.textContent = votedOpt
        ? `Seu voto em "${votedOpt.label}" foi confirmado.`
        : 'Sua participação foi confirmada nesta enquete.';
      votedBanner.hidden = false;
    } else {
      votedBanner.hidden = true;
    }

    // Hidden results notice while open
    hiddenNotice.hidden = !currentPoll.resultsHidden;

    // Show filter search when poll has > 10 options (e.g. PTW ~40 options)
    searchWrap.hidden = currentPoll.options.length <= 10;

    // Render options in exact creation order (index: 0..N-1)
    optionsList.innerHTML = '';
    const normFilter = filterQuery.trim().toLocaleLowerCase('pt-BR');
    const orderedOptions = [...currentPoll.options].sort((a, b) => a.index - b.index);

    for (const opt of orderedOptions) {
      if (normFilter && !opt.label.toLocaleLowerCase('pt-BR').includes(normFilter)) {
        continue;
      }

      const isMyVote = myVoteOptionId === opt.id;
      const isSelected = selectedOptionId === opt.id;
      const isLeader = !currentPoll.resultsHidden && Array.isArray(currentPoll.leaderOptionIds) && currentPoll.leaderOptionIds.includes(opt.id);
      const canInteract = !isClosed && !myVoteOptionId && !isSubmitting;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = [
        'poll-option-btn',
        isSelected ? 'is-selected' : '',
        isMyVote ? 'is-my-vote' : '',
        isLeader ? 'is-leader' : '',
      ].filter(Boolean).join(' ');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(isSelected || isMyVote));
      btn.dataset.optionId = opt.id;
      btn.dataset.optionIndex = String(opt.index);
      btn.disabled = !canInteract;

      if (!currentPoll.resultsHidden && typeof opt.percentage === 'number') {
        const fill = document.createElement('span');
        fill.className = 'poll-option-fill';
        fill.style.width = `${Math.max(0, Math.min(100, opt.percentage))}%`;
        btn.appendChild(fill);
      }

      const left = document.createElement('span');
      left.className = 'poll-option-left';

      const radio = document.createElement('span');
      radio.className = 'poll-option-radio';
      radio.setAttribute('aria-hidden', 'true');

      const idxSpan = document.createElement('span');
      idxSpan.className = 'poll-option-index';
      idxSpan.textContent = `#${opt.index + 1}`;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'poll-option-label';
      labelSpan.textContent = opt.label;

      left.append(radio, idxSpan, labelSpan);

      const right = document.createElement('span');
      right.className = 'poll-option-right';

      if (isMyVote) {
        const myTag = document.createElement('span');
        myTag.className = 'poll-my-vote-tag';
        myTag.textContent = 'Seu voto';
        right.appendChild(myTag);
      }

      if (isLeader) {
        const leaderTag = document.createElement('span');
        leaderTag.className = 'poll-leader-tag';
        leaderTag.textContent = isClosed ? 'Vencedor' : 'Líder';
        right.appendChild(leaderTag);
      }

      if (!currentPoll.resultsHidden && opt.voteCount !== null && opt.percentage !== null) {
        const statsSpan = document.createElement('span');
        statsSpan.className = 'poll-option-stats';
        statsSpan.textContent = `${opt.percentage.toFixed(1)}% (${opt.voteCount})`;
        right.appendChild(statsSpan);
      }

      btn.append(left, right);

      btn.addEventListener('click', () => {
        if (!canInteract) return;
        selectedOptionId = opt.id;
        renderPoll();
      });

      optionsList.appendChild(btn);
    }

    if (isClosed) {
      submitBtn.hidden = true;
    } else if (myVoteOptionId) {
      submitBtn.hidden = false;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Voto já registrado';
    } else if (!isAuthenticated) {
      submitBtn.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Entrar na conta Copa Junge para votar';
    } else {
      submitBtn.hidden = false;
      submitBtn.disabled = !selectedOptionId || isSubmitting;
      submitBtn.textContent = isSubmitting ? 'Registrando voto…' : 'Confirmar Voto';
    }
  }

  async function loadPoll(pollId) {
    showError('');
    const session = getStoredAuthSession();
    const {body} = await fetchPollFromApiOrRpc(pollId, session?.access_token || null);
    if (!body?.success || !body?.poll) {
      titleEl.textContent = 'Enquete não encontrada';
      showError(body?.error?.message || 'Não foi possível localizar esta enquete.');
      submitBtn.hidden = true;
      return;
    }
    currentPoll = body.poll;
    if (currentPoll.myVote?.optionId) {
      selectedOptionId = currentPoll.myVote.optionId;
    }
    renderPoll();
  }

  function consumeAuthHashIfPresent() {
    try {
      const hash = window.location?.hash || '';
      if (!hash.includes('access_token=')) return;
      const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const expiresIn = Number(params.get('expires_in') || 3600);
      if (!accessToken) return;
      const parts = accessToken.split('.');
      if (parts.length < 2) return;
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (!payload?.sub) return;
      window.localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          user: {id: payload.sub, email: payload.email || '', user_metadata: payload.user_metadata || {}},
          access_token: accessToken,
          refresh_token: refreshToken,
          expires_at: Date.now() + expiresIn * 1000,
        })
      );
      window.history?.replaceState?.(null, '', window.location.pathname + window.location.search);
      window.dispatchEvent(new Event('cj7:account-updated'));
    } catch {
      // Ignore malformed hash
    }
  }

  window.CJ7AuthSubmit = async function submitPollAuth({mode, email, password, signupMetadata = {}}) {
    const redirectOrigin =
      window.location?.origin && !window.location.origin.includes('localhost')
        ? window.location.origin
        : 'https://www.copajunge.games';
    const targetPath = currentPollId ? `/v/${encodeURIComponent(currentPollId)}` : '/v';
    const redirectUrl = `${redirectOrigin}${targetPath}`;
    const endpoint =
      mode === 'signup'
        ? `${SUPABASE_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(redirectUrl)}`
        : `${SUPABASE_URL}/auth/v1/token?grant_type=password`;
    const reqBody = {email, password};
    if (mode === 'signup') {
      const username = String(signupMetadata.username || '').normalize('NFC').trim();
      if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(username)) {
        throw new Error('Use de 2 a 24 letras, números, ponto, traço ou sublinhado para o username Copa Junge.');
      }
      reqBody.options = {emailRedirectTo: redirectUrl, email_redirect_to: redirectUrl};
      reqBody.data = {
        username,
        ...(typeof signupMetadata.steam_username === 'string' ? {steam_username: signupMetadata.steam_username} : {}),
        ...(typeof signupMetadata.steam_profile_url === 'string' ? {steam_profile_url: signupMetadata.steam_profile_url} : {}),
      };
    }
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY},
      body: JSON.stringify(reqBody),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error_description || data.msg || data.message || 'Falha na autenticação');
    }
    if (mode === 'signup' && !data.access_token) {
      return {message: 'Conta criada com sucesso! Verifique seu email para confirmar a conta e entrar.', tone: 'success'};
    }
    const user = data.user || data;
    window.localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        user: {id: user.id, email: user.email, user_metadata: user.user_metadata || {}},
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      })
    );
    return {authenticated: true};
  };

  loginBtn?.addEventListener('click', () => {
    window.CJ7RequireLogin?.();
  });

  searchInput?.addEventListener('input', () => {
    filterQuery = searchInput.value || '';
    renderPoll();
  });

  submitBtn?.addEventListener('click', async () => {
    if (!currentPoll || isSubmitting) return;
    const session = getStoredAuthSession();
    if (!session?.access_token) {
      window.CJ7RequireLogin?.(() => submitBtn.click());
      return;
    }
    if (!selectedOptionId) {
      showError('Selecione uma opção antes de confirmar seu voto.');
      return;
    }

    isSubmitting = true;
    showError('');
    renderPoll();

    try {
      const {status, body} = await submitVoteToApiOrRpc(currentPoll.pollId, selectedOptionId, session.access_token);
      if (!body?.success) {
        if (status === 401 || body?.error?.code === 'AUTH_REQUIRED') {
          try {
            window.localStorage.removeItem(AUTH_STORAGE_KEY);
          } catch {}
          window.CJ7RequireLogin?.(() => submitBtn.click());
          return;
        }
        if (body?.error?.code === 'ALREADY_VOTED' && body?.myVote) {
          currentPoll.myVote = body.myVote;
          selectedOptionId = body.myVote.optionId;
        }
        showError(body?.error?.message || 'Não foi possível registrar seu voto.');
      } else {
        if (body.poll) {
          currentPoll = body.poll;
        }
        if (body.myVote) {
          currentPoll.myVote = body.myVote;
        }
      }
    } catch (err) {
      showError(err?.message || 'Erro de conexão ao registrar voto.');
    } finally {
      isSubmitting = false;
      renderPoll();
    }
  });

  window.addEventListener('cj7:account-updated', () => {
    if (currentPollId) {
      loadPoll(currentPollId);
    }
  });

  lookupForm?.addEventListener('submit', event => {
    event.preventDefault();
    const parsed = parseUrl(lookupInput?.value || '');
    if (!parsed) {
      showError('Informe um link ou código válido de enquete da Copa Junge (links do Strawpoll não são aceitos).');
      return;
    }
    window.location.href = `/v/${encodeURIComponent(parsed)}`;
  });

  consumeAuthHashIfPresent();

  if (!currentPollId) {
    lookupSection.hidden = false;
    mainSection.hidden = true;
    return;
  }

  // Sem sessão: a enquete carrega normalmente e o modal "Entrar na Conta" abre
  // (antes redirecionava para /?auth=true). Após o login, cj7:account-updated recarrega.
  if (!getStoredAuthSession()?.access_token) {
    import('./auth-modal.js').then(() => window.CJ7RequireLogin?.()).catch(() => {});
  }

  lookupSection.hidden = true;
  mainSection.hidden = false;
  loadPoll(currentPollId);

  countdownTimer = setInterval(() => {
    if (!currentPoll) return;
    const wasClosed = currentPoll.status === 'closed';
    const nowClosed = Date.now() >= Date.parse(currentPoll.deadlineAt);
    if (!wasClosed && nowClosed) {
      loadPoll(currentPoll.pollId);
    } else if (!wasClosed) {
      countdownEl.textContent = formatRemainingTime(currentPoll.deadlineAt);
    }
  }, 1000);

  window.addEventListener('beforeunload', () => {
    if (countdownTimer) clearInterval(countdownTimer);
  });
}

if (typeof document !== 'undefined') {
  initPollVotePage();
}
