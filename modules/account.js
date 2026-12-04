import {createPasswordRecoveryClient, normalizeRecoveryEmail, RECOVERY_RESEND_SECONDS} from '../services/password-recovery.mjs';
import {AUTH_SESSION_KEY as AUTH_KEY, readSession, refreshSession} from '../services/auth-session.js';
import {normalizeCopaJungeUsername, normalizeSteamProfileUrl, normalizeSteamUsername} from '../services/steam-signup-profile.mjs';
const $ = id => document.getElementById(id);
const config = window.CJ7SupabaseConfig;
const projectUrl = (() => {
  try {
    const url = new URL(config?.url);
    if (url.protocol !== 'https:' || !config?.publishableKey || config.publishableKey.startsWith('sb_secret_')) return '';
    return url.origin;
  } catch { return ''; }
})();

let session = readSession();
let currentUser = null;
let currentUserFaceitProfile = null;
let recoveryReady = false;
let recoveryClient;
let otpBusy = false;
let otpAttempt = 0;
let resendAt = 0;
let verifyAt = 0;
let resendTimer;
const getRecoveryClient = () => recoveryClient ||= createPasswordRecoveryClient(config);

function safeFaceitAvatarUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    const isFaceit = host.endsWith('faceit-cdn.net') || host.endsWith('faceit.com');
    return url.protocol === 'https:' && !url.username && !url.password && isFaceit ? url.href : '';
  } catch { return ''; }
}

function renderFaceitSection(profile) {
  currentUserFaceitProfile = profile;
  const unlinkedCard = $('faceit-unlinked-card');
  const linkedCard = $('faceit-linked-card');
  const statusBadge = $('faceit-status-badge');
  const statusText = $('faceit-status-text');

  if (!unlinkedCard || !linkedCard) return;

  if (profile && profile.faceit_player_id) {
    unlinkedCard.hidden = true;
    linkedCard.hidden = false;

    if (statusBadge && statusText) {
      statusBadge.style.borderColor = 'rgba(16,185,129,0.3)';
      statusBadge.style.background = 'rgba(16,185,129,0.1)';
      statusBadge.style.color = 'var(--status-success)';
      statusText.textContent = 'Vinculado';
    }

    const nick = profile.faceit_nickname || '';
    if ($('faceit-nick-preview')) {
      $('faceit-nick-preview').textContent = nick ? `@${nick}` : 'Jogador FACEIT';
    }

    const profileLink = $('faceit-profile-link');
    if (profileLink) {
      profileLink.href = nick ? `https://www.faceit.com/en/players/${encodeURIComponent(nick)}` : '#';
      profileLink.hidden = !nick;
    }

    const faceitAvatar = $('faceit-avatar');
    const faceitFallback = $('faceit-avatar-fallback');
    const avatarUrl = safeFaceitAvatarUrl(profile.faceit_avatar_url);

    if (faceitAvatar && avatarUrl) {
      faceitAvatar.src = avatarUrl;
      faceitAvatar.hidden = false;
      if (faceitFallback) faceitFallback.hidden = true;
    } else if (faceitAvatar) {
      faceitAvatar.hidden = true;
      if (faceitFallback) faceitFallback.hidden = false;
    }

    const linkedDate = $('faceit-linked-date');
    if (linkedDate) {
      if (profile.linked_at) {
        try {
          const d = new Date(profile.linked_at);
          linkedDate.textContent = `Vinculado em ${d.toLocaleDateString('pt-BR')}`;
        } catch {
          linkedDate.textContent = 'Conta vinculada';
        }
      } else {
        linkedDate.textContent = 'Conta vinculada';
      }
    }

    // Fallback de avatar no perfil geral (se Steam não tiver foto)
    const mainAvatar = $('profile-avatar');
    const mainFallback = $('profile-avatar-fallback');
    if (mainAvatar && mainAvatar.hidden && avatarUrl) {
      mainAvatar.src = avatarUrl;
      mainAvatar.hidden = false;
      if (mainFallback) mainFallback.hidden = true;
    }
  } else {
    unlinkedCard.hidden = false;
    linkedCard.hidden = true;

    if (statusBadge && statusText) {
      statusBadge.style.borderColor = 'rgba(255,85,0,0.3)';
      statusBadge.style.background = 'rgba(255,85,0,0.08)';
      statusBadge.style.color = 'var(--color-faceit-orange)';
      statusText.textContent = 'Não vinculado';
    }
  }
}

async function loadFaceitProfile() {
  if (!session?.access_token) return null;
  try {
    const res = await fetch('/api/faceit/connect/status', {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      renderFaceitSection(null);
      return null;
    }
    const data = await res.json();
    const profile = data?.linked ? data.profile : null;
    renderFaceitSection(profile);
    return profile;
  } catch {
    renderFaceitSection(null);
    return null;
  }
}

async function handleFaceitLink() {
  if (!session?.access_token) {
    window.CJ7RequireLogin?.(() => { session = readSession(); void handleFaceitLink(); });
    return;
  }
  const btn = $('btn-link-faceit');
  if (btn) btn.disabled = true;
  setMessage('faceit-message', 'Iniciando conexão segura com a FACEIT…');

  try {
    const res = await fetch('/api/faceit/connect/start?format=json', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        Accept: 'application/json',
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.url) {
      throw new Error(data?.message || 'Falha ao iniciar autenticação');
    }
    window.location.href = data.url;
  } catch (err) {
    if (btn) btn.disabled = false;
    setMessage('faceit-message', 'Não foi possível conectar à FACEIT. Tente novamente mais tarde.', 'error');
  }
}

async function handleFaceitUnlink() {
  if (!session?.access_token) return;
  const dialog = $('faceit-unlink-dialog');
  const confirmBtn = $('btn-confirm-unlink');
  if (confirmBtn) confirmBtn.disabled = true;

  try {
    const res = await fetch('/api/faceit/connect/unlink', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        Accept: 'application/json',
      },
    });
    const data = await res.json().catch(() => null);

    if (dialog && typeof dialog.close === 'function') dialog.close();

    if (!res.ok) {
      if (res.status === 409 || data?.error === 'ACTIVE_CHAMPIONSHIP_LOCK') {
        const msg =
          data?.message ||
          'Não é possível desvincular a conta FACEIT enquanto estiver escalado em campeonato em andamento. Saia da equipe ou contate a administração.';
        setMessage('faceit-message', msg, 'error');
        return;
      }
      throw new Error(data?.message || 'Falha ao desvincular conta');
    }

    currentUserFaceitProfile = null;
    renderFaceitSection(null);
    setMessage('faceit-message', 'Conta FACEIT desvinculada com sucesso.');
  } catch (err) {
    if (dialog && typeof dialog.close === 'function') dialog.close();
    setMessage('faceit-message', 'Erro ao desvincular a conta FACEIT. Tente novamente.', 'error');
  } finally {
    if (confirmBtn) confirmBtn.disabled = false;
  }
}

function checkFaceitUrlParams() {
  const query = new URLSearchParams(location.search);
  let handled = false;
  const status = query.get('faceit_status');
  const error = query.get('faceit_error');
  const nick = query.get('nick');
  const conflictNick = query.get('conflict_nick');
  const reason = query.get('reason');
  const msg = query.get('msg');

  if (status === 'linked') {
    handled = true;
    const msgSuccess = nick ? `Conta FACEIT @${nick} vinculada com sucesso!` : 'Conta FACEIT vinculada com sucesso!';
    setMessage('faceit-message', msgSuccess, 'success');
  } else if (status === 'cancelled') {
    handled = true;
    const detail = reason ? ` (${reason})` : '';
    setMessage('faceit-message', `Vinculação com a FACEIT cancelada${detail}.`, 'info');
  } else if (error) {
    handled = true;
    if (error === 'already_linked') {
      const msgError = conflictNick
        ? `A conta FACEIT @${conflictNick} já está vinculada a outro usuário do portal. Se você acredita que isso é um engano, entre em contato com a organização pelo /suporte.`
        : 'Esta conta FACEIT já está vinculada a outro usuário do portal. Se você acredita que isso é um engano, entre em contato com a organização pelo /suporte.';
      setMessage('faceit-message', msgError, 'error');
    } else if (error === 'player_banned') {
      const msgError = reason
        ? `Esta conta FACEIT possui um banimento ativo (${reason}) e não pode ser vinculada.`
        : 'Esta conta FACEIT possui um banimento ativo por trapaça ou suspensão vigente e não pode ser vinculada.';
      setMessage('faceit-message', msgError, 'error');
    } else if (error === 'missing_code_or_state') {
      setMessage('faceit-message', 'Falha na autorização FACEIT: parâmetros obrigatórios ausentes (missing_code_or_state). Tente novamente.', 'error');
    } else if (error === 'invalid_cookie') {
      setMessage('faceit-message', 'Sessão de vinculação expirada ou inválida (invalid_cookie). Inicie o processo novamente.', 'error');
    } else if (error === 'invalid_state') {
      const detail = reason ? ` (${reason})` : '';
      setMessage('faceit-message', `Validação de segurança anti-CSRF falhou (invalid_state${detail}). Tente novamente.`, 'error');
    } else if (error === 'token_exchange_failed') {
      const detail = msg ? `: ${msg}` : '';
      setMessage('faceit-message', `Erro ao trocar código de autorização com a FACEIT (token_exchange_failed${detail}). Tente novamente.`, 'error');
    } else if (error === 'userinfo_failed') {
      const detail = msg ? `: ${msg}` : '';
      setMessage('faceit-message', `Erro ao obter dados de perfil na FACEIT (userinfo_failed${detail}). Tente novamente.`, 'error');
    } else if (error === 'store_unavailable') {
      const detail = msg ? `: ${msg}` : '';
      setMessage('faceit-message', `Serviço de persistência FACEIT temporariamente indisponível (store_unavailable${detail}). Tente novamente em instantes.`, 'error');
    } else if (error === 'misconfigured') {
      const detail = msg ? `: ${msg}` : '';
      setMessage('faceit-message', `Configuração do servidor FACEIT incompleta (misconfigured${detail}). Entre em contato com o suporte.`, 'error');
    } else {
      const detail = msg || reason ? ` (${msg || reason})` : '';
      setMessage('faceit-message', `Falha na vinculação da conta FACEIT (${error}${detail}). Tente novamente.`, 'error');
    }
  }

  if (handled) {
    for (const key of ['faceit_status', 'faceit_error', 'nick', 'conflict_nick', 'reason', 'msg']) {
      query.delete(key);
    }
    const cleanUrl = `${location.pathname}${query.size ? '?' + query.toString() : ''}`;
    history.replaceState(null, '', cleanUrl);
  }
}

function persistSession(user, updates = {}) {
  session = { ...session, ...updates, user: { id: user.id, email: user.email, user_metadata: user.user_metadata || {} } };
  try { localStorage.setItem(AUTH_KEY, JSON.stringify(session)); } catch {}
  window.dispatchEvent(new Event('cj7:account-updated'));
}

function removeSession() {
  session = null;
  try { localStorage.removeItem(AUTH_KEY); } catch {}
  window.dispatchEvent(new Event('cj7:account-updated'));
}

async function authRequest(path, { method = 'GET', body, token = session?.access_token } = {}) {
  if (!projectUrl || !token) throw new Error('session');
  let response;
  try {
    response = await fetch(`${projectUrl}${path}`, {
      method,
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10000),
    });
  } catch { throw new Error('network'); }

  if (!response.ok) {
    if (!readSession()?.access_token) throw new Error('session');
    const error = new Error('request');
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

function setMessage(id, message, tone = 'success') {
  const element = $(id);
  if (!element) return;
  element.textContent = message;
  element.dataset.tone = tone;
  element.hidden = !message;
}

function setBusy(form, busy) {
  form.setAttribute('aria-busy', String(busy));
  form.querySelectorAll('button[type="submit"]').forEach(button => {
    button.disabled = busy;
    if (busy) button.dataset.label = button.textContent;
    else if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; }
  });
}

function safeAvatarUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.endsWith('.steamstatic.com') ? url.href : '';
  } catch { return ''; }
}

function renderProfile(user) {
  currentUser = user;
  persistSession(user);
  const metadata = user.user_metadata || {};
  const username = String(metadata.username || '').trim();
  const emailHandle = String(user.email?.split('@')[0] || '').trim();
  const displayHandle = username || emailHandle;
  let avatarUrl = safeAvatarUrl(metadata.steam_avatar_url);
  if (!avatarUrl && currentUserFaceitProfile?.faceit_avatar_url) {
    avatarUrl = safeFaceitAvatarUrl(currentUserFaceitProfile.faceit_avatar_url);
  }
  let steamUrl = '';
  try { steamUrl = normalizeSteamProfileUrl(metadata.steam_profile_url || ''); } catch {}
  $('profile-email').textContent = user.email || 'E-mail indisponível';
  $('profile-username').value = username;
  $('steam-username').value = String(metadata.steam_username || '').trim();
  $('profile-username-preview').textContent = displayHandle ? `@${displayHandle}` : 'Username ainda não definido';
  $('steam-url').value = steamUrl;
  $('profile-avatar').hidden = !avatarUrl;
  $('profile-avatar').src = avatarUrl;
  $('profile-avatar-fallback').hidden = Boolean(avatarUrl);
  $('profile-avatar').alt = displayHandle ? `Foto de perfil de ${displayHandle}` : 'Foto de perfil Copa Junge';
  $('steam-profile-link').hidden = !steamUrl;
  $('steam-profile-link').href = steamUrl || '#';
  $('account-loading').hidden = true;
  $('account-gate').hidden = true;
  $('account-recovery').hidden = true;
  $('account-content').hidden = false;
  document.title = displayHandle ? `@${displayHandle} · Minha conta Copa Junge` : 'Minha conta · Copa Junge';
  void loadFaceitProfile();
}

function showGate() {
  $('account-loading').hidden = true;
  $('account-gate').hidden = false;
  $('account-gate').querySelector('.account-gate-copy').hidden = false;
  $('reset-request-form').hidden = false;
  $('recovery-otp-form').hidden = true;
  $('account-recovery').hidden = true;
  $('account-content').hidden = true;
  if (new URLSearchParams(location.search).has('forgot')) $('reset-email').focus();
}

function showLoadingError() {
  $('account-loading').textContent = 'Não foi possível validar sua sessão. Atualize a página para tentar novamente.';
}

async function loadUser() {
  if (!session?.access_token) return null;
  if (session.expires_at && session.expires_at < Date.now() + 30000 && session.refresh_token) {
    try {
      await refreshSession();
      session = readSession();
    } catch {}
  }
  const loadingSession = session;
  const user = await authRequest('/auth/v1/user');
  if (session !== loadingSession) throw new Error('session');
  persistSession(user);
  return user;
}

function showOtp() {
  showGate();
  $('account-gate').querySelector('.account-gate-copy').hidden = true;
  $('reset-request-form').hidden = true;
  $('recovery-otp-form').hidden = false;
  $('recovery-otp-email').value = $('reset-email').value.trim();
  $('recovery-otp-code').value = '';
  setMessage('recovery-otp-message', '');
  $('recovery-otp-code').disabled = false;
  $('recovery-otp-code').focus();
  updateResendCooldown();
}

function updateResendCooldown() {
  clearTimeout(resendTimer);
  const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
  const verifyRemaining = Math.max(0, Math.ceil((verifyAt - Date.now()) / 1000));
  $('recovery-otp-submit').disabled = otpBusy || verifyRemaining > 0;
  $('recovery-otp-resend').disabled = otpBusy || remaining > 0;
  $('reset-send').disabled = otpBusy || remaining > 0;
  // Announce once instead of reading a changing counter every second.
  setMessage('recovery-otp-cooldown', verifyRemaining ? 'Aguarde o intervalo para verificar outro código. O botão será liberado automaticamente.' : remaining ? 'Aguarde o intervalo de reenvio. O botão será liberado automaticamente.' : '');
  const next = Math.min(...[remaining, verifyRemaining].filter(seconds => seconds > 0));
  if (Number.isFinite(next)) resendTimer = setTimeout(updateResendCooldown, next * 1000);
}

function setOtpBusy(busy) {
  otpBusy = busy;
  setBusy($('reset-request-form'), busy);
  setBusy($('recovery-otp-form'), busy);
  for (const id of ['reset-email', 'recovery-otp-email', 'recovery-otp-code', 'recovery-otp-back', 'recovery-otp-open']) $(id).disabled = busy;
  updateResendCooldown();
}

function otpErrorMessage(error) {
  if (error.message === 'rate') return 'Muitas tentativas. Aguarde o intervalo antes de tentar novamente.';
  if (error.message === 'captcha') return 'A verificação de segurança não foi concluída. Tente novamente mais tarde.';
  if (error.message === 'network') return 'Não foi possível confirmar a operação por um problema de conexão. O código pode ter sido consumido; se necessário, solicite outro após o intervalo.';
  if (error.message === 'email') return 'Informe um e-mail válido.';
  if (error.message === 'otp-format') return 'Digite ou cole o código numérico completo do e-mail (de 6 a 10 dígitos).';
  return 'Código inválido, expirado ou já usado. Confira o e-mail e use o código de recuperação mais recente.';
}

async function sendResetEmail(event, resend = false) {
  event.preventDefault();
  if (otpBusy || Date.now() < resendAt) return;
  const messageId = resend ? 'recovery-otp-message' : 'reset-request-message';
  let email;
  try { email = normalizeRecoveryEmail($(resend ? 'recovery-otp-email' : 'reset-email').value); }
  catch (error) { setMessage(messageId, otpErrorMessage(error), 'error'); return; }
  const attempt = ++otpAttempt;
  setMessage(messageId, 'Solicitando recuperação…');
  setOtpBusy(true);
  // A timeout may still have sent the email: never automatically retry.
  resendAt = Date.now() + RECOVERY_RESEND_SECONDS * 1000;
  try {
    await getRecoveryClient().send(email, location.origin);
    if (attempt !== otpAttempt) return;
    $('reset-email').value = email;
    showOtp();
    setMessage('recovery-otp-message', 'Se houver uma conta para esse e-mail, a recuperação chegará em breve. Se o e-mail trouxer um link, ele também continua funcionando.');
  } catch (error) {
    if (attempt !== otpAttempt) return;
    if (error.retryAfter) resendAt = Date.now() + error.retryAfter * 1000;
    setMessage(messageId, error.message === 'request' ? 'Não foi possível solicitar a recuperação agora. Aguarde e tente novamente.' : otpErrorMessage(error), 'error');
  } finally { setOtpBusy(false); }
}

async function verifyRecoveryCode(event) {
  event.preventDefault();
  if (otpBusy || Date.now() < verifyAt) return;
  const attempt = ++otpAttempt;
  const before = readSession();
  const email = $('recovery-otp-email').value;
  const code = $('recovery-otp-code').value;
  $('recovery-otp-code').value = '';
  setMessage('recovery-otp-message', 'Verificando código…');
  setOtpBusy(true);
  try {
    const verified = await getRecoveryClient().verify(email, code);
    if (attempt !== otpAttempt) return;
    const latest = readSession();
    if (latest?.user?.id !== before?.user?.id || Boolean(latest?.recovery_pending) !== Boolean(before?.recovery_pending)) {
      setMessage('recovery-otp-message', 'Sua sessão mudou durante a verificação. Use um novo código de recuperação.', 'error');
      return;
    }
    session = verified;
    persistSession(verified.user);
    $('recovery-otp-form').reset();
    showRecovery();
  } catch (error) {
    if (attempt !== otpAttempt) return;
    if (error.retryAfter) {
      verifyAt = Date.now() + error.retryAfter * 1000;
      resendAt = Math.max(resendAt, verifyAt);
    }
    setMessage('recovery-otp-message', otpErrorMessage(error), 'error');
    $('recovery-otp-code').focus();
  } finally { setOtpBusy(false); }
}

async function resolveSteamProfile(profileUrl) {
  if (!projectUrl || !session?.access_token) throw new Error('steam');
  const response = await fetch(`${projectUrl}/functions/v1/steam-profile`, {
    method: 'POST',
    headers: {
      apikey: config.publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ steam_url: profileUrl }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('steam');
  const data = await response.json();
  const avatarUrl = safeAvatarUrl(data.avatar_url);
  if (!/^\d{17}$/.test(data.steam_id || '') || !avatarUrl) throw new Error('steam');
  return { steam_id: data.steam_id, steam_avatar_url: avatarUrl, steam_profile_url: data.profile_url || profileUrl };
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  setMessage('profile-message', '');
  setBusy(form, true);
  try {
    const username = normalizeCopaJungeUsername($('profile-username').value);
    const steamUsername = normalizeSteamUsername($('steam-username').value);
    const steamUrl = normalizeSteamProfileUrl($('steam-url').value);
    const oldMetadata = currentUser.user_metadata || {};
    const sameSteam = steamUrl === (oldMetadata.steam_profile_url || '');
    let steam = null;
    let steamUnavailable = false;
    if (steamUrl && (!sameSteam || !safeAvatarUrl(oldMetadata.steam_avatar_url))) {
      try { steam = await resolveSteamProfile(steamUrl); } catch { steamUnavailable = true; }
    }
    const metadata = { ...oldMetadata, username };
    if (steamUsername) metadata.steam_username = steamUsername;
    else delete metadata.steam_username;
    if (!steamUrl) {
      delete metadata.steam_profile_url;
      delete metadata.steam_id;
      delete metadata.steam_avatar_url;
    } else {
      metadata.steam_profile_url = steam?.steam_profile_url || steamUrl;
      if (steam) Object.assign(metadata, steam);
      else if (!sameSteam) {
        delete metadata.steam_id;
        delete metadata.steam_avatar_url;
      }
    }
    const user = await authRequest('/auth/v1/user', { method: 'PUT', body: { data: metadata } });
    renderProfile(user);
    setMessage('profile-message', steamUnavailable
      ? 'Username e link salvos. Não conseguimos carregar a foto da Steam; tente de novo em instantes.'
      : 'Perfil atualizado.', steamUnavailable ? 'warning' : 'success');
  } catch (error) {
    const message = error.message === 'steam-url'
      ? 'Use um link público steamcommunity.com/id/… ou /profiles/….'
      : error.message === 'copa-username'
        ? 'Use de 2 a 24 letras, números, ponto, traço ou sublinhado.'
        : error.message === 'steam-username'
          ? 'O nome público da Steam deve ter até 64 caracteres e não pode conter controles.'
          : error.message === 'network'
          ? 'Sem conexão com o Supabase. Tente novamente.'
          : 'Não foi possível salvar o perfil. Confira sua sessão e tente novamente.';
    setMessage('profile-message', message, 'error');
  } finally { setBusy(form, false); }
}

async function reauthenticate(password) {
  const response = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: config.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: currentUser.email, password }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('credentials');
  const data = await response.json();
  persistSession(data.user || currentUser, {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 3600) * 1000,
  });
}

async function changeEmail(event) {
  event.preventDefault();
  const form = event.currentTarget;
  setMessage('email-message', '');
  setBusy(form, true);
  try {
    await reauthenticate($('email-current-password').value);
    const redirect = new URL('/conta', location.origin).href;
    await authRequest(`/auth/v1/user?redirect_to=${encodeURIComponent(redirect)}`, {
      method: 'PUT', body: { email: $('new-email').value.trim() },
    });
    setMessage('email-message', 'Enviamos as confirmações necessárias. O e-mail atual continua ativo até concluir a troca.');
    form.reset();
  } catch {
    setMessage('email-message', 'Não foi possível alterar o e-mail. Confira sua senha atual e tente novamente.', 'error');
  } finally { setBusy(form, false); }
}

async function changePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  setMessage('password-message', '');
  if ($('password-new').value !== $('password-confirm').value) {
    setMessage('password-message', 'As senhas novas não coincidem.', 'error');
    return;
  }
  setBusy(form, true);
  try {
    await reauthenticate($('password-current').value);
    const user = await authRequest('/auth/v1/user', { method: 'PUT', body: { password: $('password-new').value } });
    renderProfile(user);
    setMessage('password-message', 'Senha atualizada.');
    form.reset();
  } catch {
    setMessage('password-message', 'Não foi possível alterar a senha. Confira a senha atual e os requisitos da nova senha.', 'error');
  } finally { setBusy(form, false); }
}

async function resetPassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!recoveryReady || form.getAttribute('aria-busy') === 'true') return;
  setMessage('recovery-message', '');
  if ($('recovery-password').value.length < 6) {
    setMessage('recovery-message', 'Use pelo menos 6 caracteres na nova senha.', 'error');
    $('recovery-password').focus();
    return;
  }
  if ($('recovery-password').value !== $('recovery-confirm').value) {
    setMessage('recovery-message', 'As senhas novas não coincidem.', 'error');
    return;
  }
  const activeSession = readSession();
  if (!activeSession?.recovery_pending || activeSession.user?.id !== session?.user?.id) {
    recoveryReady = false;
    form.reset();
    showGate();
    setMessage('account-gate-message', 'Sua sessão de recuperação terminou. Solicite um novo link.', 'error');
    return;
  }
  session = activeSession;
  const requestSession = session;
  setBusy(form, true);
  try {
    const user = await authRequest('/auth/v1/user', { method: 'PUT', body: { password: $('recovery-password').value } });
    const latestSession = readSession();
    if (session !== requestSession || latestSession?.user?.id !== user.id || !latestSession?.recovery_pending) return;
    session = latestSession;
    recoveryReady = false;
    session.recovery_pending = false;
    form.reset();
    history.replaceState(null, '', location.pathname);
    renderProfile(user);
    setMessage('password-message', 'Senha atualizada.');
    $('password-message').setAttribute('tabindex', '-1');
    $('password-message').focus();
  } catch (error) {
    if (session !== requestSession) return;
    if (error.message === 'session' || error.status === 401 || error.status === 403) {
      recoveryReady = false;
      form.reset();
      showGate();
      setMessage('account-gate-message', 'Sua sessão de recuperação expirou. Solicite um novo link.', 'error');
      return;
    }
    setMessage('recovery-message', 'Não foi possível atualizar a senha. Verifique o link e os requisitos da nova senha.', 'error');
    $('account-recovery').hidden = false;
    $('account-content').hidden = true;
  } finally { setBusy(form, false); }
}

function showRecovery() {
  recoveryReady = true;
  $('account-loading').hidden = true;
  $('account-recovery').hidden = false;
  $('account-gate').hidden = true;
  $('account-content').hidden = true;
  $('recovery-password').focus();
}

async function acceptAuthHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get('access_token');
  const type = params.get('type');
  const callbackError = params.has('error') || params.has('error_code');
  const query = new URLSearchParams(location.search);
  const unsupportedCode = query.has('code') || query.has('token_hash');
  const callback = unsupportedCode || token || callbackError || ['refresh_token', 'type', 'token_hash', 'code'].some(key => params.has(key));
  if (!callback) return false;
  // Remove credentials even on invalid/expired callbacks, before any request.
  for (const key of ['code', 'token_hash', 'access_token', 'refresh_token', 'error', 'error_code', 'error_description']) query.delete(key);
  if (type === 'recovery') query.set('recovery', '1');
  history.replaceState(null, '', `${location.pathname}${query.size ? '?' + query.toString() : ''}`);
  if (callbackError || !token || !['recovery', 'email_change', 'signup', 'magiclink'].includes(type)) {
    showGate();
    setMessage('account-gate-message', 'Este link é inválido, expirou ou já foi usado. Solicite um novo link.', 'error');
    return true;
  }
  const previousSession = session;
  const expiresIn = Number(params.get('expires_in') || 3600);
  session = {
    access_token: token,
    refresh_token: params.get('refresh_token'),
    expires_at: Date.now() + (Number.isFinite(expiresIn) ? expiresIn : 3600) * 1000,
    recovery_pending: type === 'recovery',
    user: null,
  };
  const callbackSession = session;
  const storedBefore = readSession();
  function callbackStillCurrent() {
    if (session !== callbackSession) return false;
    const latest = readSession();
    if (latest?.user?.id === storedBefore?.user?.id && Boolean(latest?.recovery_pending) === Boolean(storedBefore?.recovery_pending)) return true;
    session = latest;
    showGate();
    setMessage('account-gate-message', 'Sua sessão mudou durante a recuperação. Solicite um novo link.', 'error');
    return false;
  }
  try {
    const user = await authRequest('/auth/v1/user', { token });
    if (!callbackStillCurrent()) return true;
    persistSession(user);
    if (type === 'recovery') showRecovery();
    else {
      renderProfile(user);
      setMessage('profile-message', type === 'email_change' ? 'E-mail confirmado.' : 'Conta confirmada.');
    }
    return true;
  } catch (error) {
    if (!callbackStillCurrent()) return true;
    session = previousSession;
    showGate();
    setMessage('account-gate-message', error.message === 'network'
      ? 'Não foi possível validar o link por um problema de conexão. Solicite um novo link e tente novamente.'
      : 'Este link é inválido, expirou ou já foi usado. Solicite um novo link.', 'error');
    return true;
  }
}

async function signOut() {
  try { await authRequest('/auth/v1/logout', { method: 'POST', body: {} }); } catch {}
  removeSession();
  currentUser = null;
  showGate();
}

async function initialize() {
  $('reset-request-form').addEventListener('submit', event => void sendResetEmail(event));
  $('recovery-otp-form').addEventListener('submit', verifyRecoveryCode);
  $('recovery-otp-resend').addEventListener('click', event => void sendResetEmail(event, true));
  $('recovery-otp-open').addEventListener('click', showOtp);
  $('recovery-otp-back').addEventListener('click', () => {
    otpAttempt++;
    $('recovery-otp-form').reset();
    showGate();
    $('reset-email').focus();
  });
  $('profile-form').addEventListener('submit', saveProfile);
  $('email-form').addEventListener('submit', changeEmail);
  $('password-form').addEventListener('submit', changePassword);
  $('recovery-form').addEventListener('submit', resetPassword);
  $('account-signout').addEventListener('click', signOut);

  // CJ-007: Event listeners para vinculação e desvinculação FACEIT
  $('btn-link-faceit')?.addEventListener('click', handleFaceitLink);
  $('btn-unlink-faceit')?.addEventListener('click', () => $('faceit-unlink-dialog')?.showModal());
  $('btn-cancel-unlink')?.addEventListener('click', () => $('faceit-unlink-dialog')?.close());
  $('btn-confirm-unlink')?.addEventListener('click', handleFaceitUnlink);
  checkFaceitUrlParams();
  if (!await acceptAuthHash()) {
    if (session?.recovery_pending) {
      try { await loadUser(); showRecovery(); }
      catch {
        showGate();
        setMessage('account-gate-message', 'Não foi possível validar a recuperação. Solicite um novo link.', 'error');
      }
    } else if (new URLSearchParams(location.search).has('recovery')) {
      showGate();
      setMessage('account-gate-message', 'Não encontramos uma sessão de recuperação válida. Solicite um novo link.', 'error');
    } else if (new URLSearchParams(location.search).has('forgot')) showGate();
    else if (!session?.access_token) {
      showGate();
      // Padrão do site: sem sessão, abre o modal "Entrar na Conta" (antes: redirect para /?auth=true).
      window.CJ7RequireLogin?.();
    }
    else {
      try { renderProfile(await loadUser()); }
      catch {
        if (!session?.access_token) showGate();
        else showLoadingError();
      }
    }
  }
}

// Login feito pelo modal compartilhado: carrega a conta sem recarregar a página.
window.addEventListener('cj7:account-updated', async () => {
  if (currentUser) return;
  const latest = readSession();
  if (!latest?.access_token || latest.recovery_pending) return;
  session = latest;
  try { renderProfile(await loadUser()); } catch { showLoadingError(); }
});

window.addEventListener('cj7:session-ended', () => {
  otpAttempt++;
  $('recovery-otp-form').reset();
  session = null;
  currentUser = null;
  recoveryReady = false;
  $('recovery-form').reset();
  showGate();
});

void initialize();
