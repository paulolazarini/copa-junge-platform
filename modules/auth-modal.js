import { createAuthSignupMetadata } from '../services/steam-signup-profile.mjs';
import { readSession } from '../services/auth-session.js';

// Modal "Entrar na Conta" (o mesmo do Pastola) é o padrão do site para qualquer
// ação ou página que exige login. Use requireLogin(callback): se já houver
// sessão o callback roda na hora; senão o modal abre e o callback roda após o
// login. Páginas sem handler próprio usam o login padrão (services/fantasy.js).
const pendingAfterLogin = [];

const AUTH_MODAL_MARKUP = `<dialog id="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title" tabindex="-1" style="box-sizing:border-box;max-width:440px;width:calc(100% - 32px);max-height:calc(100dvh - 24px);overflow-y:auto;border-radius:16px;background:var(--bg-surface,#13131A);color:var(--text-primary,#FFFFFF);border:1px solid var(--border-default,#2D2D3D);padding:28px;box-shadow:0 24px 60px rgba(0,0,0,.75), 0 0 35px rgba(255,85,0,.1);margin:auto;outline:none;backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px)">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px">
    <div><h2 id="auth-title" style="font-family:var(--font-display,'Bebas Neue',Impact,sans-serif);font-size:28px;font-weight:400;margin:0;letter-spacing:.5px;text-transform:uppercase">Entrar na Conta</h2><div id="auth-subtitle" style="font-size:12px;color:var(--text-secondary,#9CA3AF);margin-top:4px">Entre para salvar seus picks e simulações.</div></div>
    <form method="dialog"><button type="submit" aria-label="Fechar" style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:8px;background:rgba(255,255,255,.05);border:1px solid var(--border-default,#2D2D3D);color:var(--text-secondary,#9CA3AF);font-size:16px;cursor:pointer;transition:all .15s ease">✕</button></form>
  </div>
  <div class="auth-mode-switch" role="tablist" aria-label="Modo de autenticação" style="display:flex;padding:3px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-default,#2D2D3D);border-radius:10px;margin-bottom:18px;gap:4px">
    <button id="auth-tab-login" type="button" role="tab" aria-selected="true" style="flex:1;min-height:36px;border:0;border-radius:7px;background:var(--action-orange-bg,#D44400);color:#FFFFFF;font-size:12px;font-weight:700;cursor:pointer;transition:all .2s ease">Entrar</button>
    <button id="auth-tab-signup" type="button" role="tab" aria-selected="false" style="flex:1;min-height:36px;border:0;border-radius:7px;background:transparent;color:var(--text-secondary,#9CA3AF);font-size:12px;font-weight:700;cursor:pointer;transition:all .2s ease">Cadastrar</button>
  </div>
  <form id="auth-form" style="display:flex;flex-direction:column;gap:14px">
    <div style="display:flex;flex-direction:column;gap:5px"><label for="auth-email" style="font-size:11px;font-weight:700;color:var(--text-secondary,#9CA3AF);letter-spacing:.06em;text-transform:uppercase">E-mail</label><input type="email" id="auth-email" name="email" class="input" required autocomplete="username" placeholder="seu@email.com" style="width:100%;height:44px;min-height:44px;padding:0 14px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-light,#3D3D4D);border-radius:8px;color:var(--text-primary,#FFFFFF);font-size:14px"></div>
    <div style="display:flex;flex-direction:column;gap:5px"><label for="auth-password" style="font-size:11px;font-weight:700;color:var(--text-secondary,#9CA3AF);letter-spacing:.06em;text-transform:uppercase">Senha</label><input type="password" id="auth-password" name="password" class="input" required minlength="6" autocomplete="current-password" placeholder="Mínimo 6 caracteres" style="width:100%;height:44px;min-height:44px;padding:0 14px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-light,#3D3D4D);border-radius:8px;color:var(--text-primary,#FFFFFF);font-size:14px"></div>
    <div id="auth-signup-fields" hidden style="flex-direction:column;gap:12px;padding:14px;border:1px solid var(--border-default,#2D2D3D);border-radius:10px;background:rgba(255,255,255,.025)">
      <div style="display:flex;flex-direction:column;gap:5px"><label for="auth-copa-username" style="font-size:11px;font-weight:700;color:var(--text-secondary,#9CA3AF);letter-spacing:.06em;text-transform:uppercase">Username Copa Junge</label><input type="text" id="auth-copa-username" name="username" class="input" minlength="2" maxlength="24" autocomplete="nickname" placeholder="Seu nome no site" aria-describedby="auth-copa-username-help" required style="width:100%;height:44px;min-height:44px;padding:0 14px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-light,#3D3D4D);border-radius:8px;color:var(--text-primary,#FFFFFF);font-size:14px"><small id="auth-copa-username-help" style="font-size:11px;line-height:1.45;color:var(--text-secondary,#9CA3AF)">De 2 a 24 letras, números, ponto, traço ou sublinhado. Esse nome aparece no seu perfil e nos palpites.</small></div>
      <div style="display:flex;flex-direction:column;gap:5px"><label for="auth-steam-username" style="font-size:11px;font-weight:700;color:var(--text-secondary,#9CA3AF);letter-spacing:.06em;text-transform:uppercase">Nome público na Steam <span style="font-weight:400;text-transform:none;letter-spacing:0">(opcional)</span></label><input type="text" id="auth-steam-username" name="steam_username" class="input" maxlength="128" autocomplete="nickname" placeholder="Como aparece no seu perfil Steam" aria-describedby="auth-steam-username-help" style="width:100%;height:44px;min-height:44px;padding:0 14px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-light,#3D3D4D);border-radius:8px;color:var(--text-primary,#FFFFFF);font-size:14px"><small id="auth-steam-username-help" style="font-size:11px;line-height:1.45;color:var(--text-secondary,#9CA3AF)">Esse campo não altera seu username Copa Junge.</small></div>
      <div style="display:flex;flex-direction:column;gap:5px"><label for="auth-steam-url" style="font-size:11px;font-weight:700;color:var(--text-secondary,#9CA3AF);letter-spacing:.06em;text-transform:uppercase">Link público do perfil Steam <span style="font-weight:400;text-transform:none;letter-spacing:0">(opcional)</span></label><input type="text" id="auth-steam-url" name="steam_profile_url" class="input" inputmode="url" maxlength="300" autocomplete="url" placeholder="steamcommunity.com/id/seu-perfil" aria-describedby="auth-steam-url-help" style="width:100%;height:44px;min-height:44px;padding:0 14px;background:var(--bg-canvas,#0A0A0F);border:1px solid var(--border-light,#3D3D4D);border-radius:8px;color:var(--text-primary,#FFFFFF);font-size:14px"><small id="auth-steam-url-help" style="font-size:11px;line-height:1.45;color:var(--text-secondary,#9CA3AF)">Aceitamos /id/… ou /profiles/…. O link é autodeclarado e não comprova controle da conta.</small></div>
      <label for="auth-marketing-email" style="display:flex;align-items:flex-start;gap:10px;min-height:44px;cursor:pointer;font-size:13px;line-height:1.45;color:var(--text-primary,#FFFFFF)"><input type="checkbox" id="auth-marketing-email" name="marketing_email_opt_in" value="1" style="width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:#D44400"><span>Quero receber e-mails do Copa Junge (novidades e lembretes de rodada)<small style="display:block;font-size:11px;color:var(--text-secondary,#9CA3AF)">Opcional. Você pode mudar isso depois em Minha conta.</small></span></label>
    </div>
    <a href="/conta?forgot=1" id="auth-forgot-link" style="align-self:flex-end;color:var(--color-hud-cyan,#0EA5E9);font-size:12px;text-decoration:none;font-weight:600">Esqueceu sua senha?</a>
    <button type="submit" id="auth-submit-btn" style="display:inline-flex;align-items:center;justify-content:center;height:48px;min-height:48px;background:var(--action-orange-bg,#D44400);color:#FFFFFF;border:0;border-radius:8px;font-size:14px;font-weight:700;margin-top:6px;cursor:pointer;transition:transform .15s ease, background-color .15s ease;box-shadow:0 0 16px rgba(255,85,0,.25)">Entrar</button>
    <div id="auth-msg" role="status" aria-live="polite" style="padding:10px 14px;border-radius:8px;font-size:12px;margin-top:4px;display:none"></div>
    <div style="font-size:12px;color:var(--text-secondary,#9CA3AF);text-align:center;margin-top:6px"><span id="auth-toggle-label">Não tem conta?</span> <button id="auth-toggle-link" type="button" style="background:none;border:0;padding:0;color:var(--color-faceit-orange,#FF5500);text-decoration:underline;cursor:pointer;font:inherit;font-weight:700;margin-left:4px">Cadastre-se</button></div>
  </form>
</dialog>`;

let authMode = 'login';
let authReturnFocus = null;

const AUTH_FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function isVisible(element) {
  return element instanceof HTMLElement && !element.hidden && element.getClientRects().length > 0;
}

function authFocusables() {
  const dialog = document.getElementById('auth-dialog');
  return dialog ? [...dialog.querySelectorAll(AUTH_FOCUSABLE)].filter(isVisible) : [];
}

function trapAuthFocus(event) {
  const dialog = document.getElementById('auth-dialog');
  if (!dialog?.open || event.key !== 'Tab') return;
  const focusable = authFocusables();
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus({preventScroll:true});
    return;
  }
  const index = focusable.indexOf(document.activeElement);
  if (event.shiftKey && index <= 0) {
    event.preventDefault();
    focusable.at(-1).focus({preventScroll:true});
  } else if (!event.shiftKey && (index < 0 || index === focusable.length - 1)) {
    event.preventDefault();
    focusable[0].focus({preventScroll:true});
  }
}

function focusAuthInitial() {
  const email = document.getElementById('auth-email');
  if (isVisible(email)) email.focus({preventScroll:true});
}

function restoreAuthFocus() {
  if (document.getElementById('auth-dialog')?.open) return;
  const candidates = [authReturnFocus, ...document.querySelectorAll('[data-auth-open]'), ...document.querySelectorAll('#auth-nav-btn')];
  authReturnFocus = null;
  candidates.find(isVisible)?.focus({preventScroll:true});
}

function setAuthMessage(message, tone = 'error') {
  const box = document.getElementById('auth-msg');
  if (!box) return;
  const styles = tone === 'success'
    ? ['rgba(16,185,129,.12)','var(--color-success,#10B981)','1px solid rgba(16,185,129,.35)']
    : tone === 'pending'
      ? ['rgba(255,85,0,.12)','var(--color-faceit-orange,#FF5500)','1px solid rgba(255,85,0,.35)']
      : ['rgba(239,68,68,.12)','var(--status-danger,#EF4444)','1px solid rgba(239,68,68,.35)'];
  box.style.display = message ? 'block' : 'none';
  box.style.background = styles[0];
  box.style.color = styles[1];
  box.style.border = styles[2];
  box.textContent = message;
}

function setAuthMode(mode) {
  authMode = mode === 'signup' ? 'signup' : 'login';
  const isLogin = authMode === 'login';
  document.getElementById('auth-title').textContent = isLogin ? 'Entrar na Conta' : 'Criar Nova Conta';
  document.getElementById('auth-subtitle').textContent = isLogin ? 'Entre para salvar seus picks e simulações.' : 'Escolha seu username Copa Junge para criar a conta.';
  document.getElementById('auth-submit-btn').textContent = isLogin ? 'Entrar' : 'Cadastrar';
  document.getElementById('auth-toggle-label').textContent = isLogin ? 'Não tem conta?' : 'Já tem conta?';
  document.getElementById('auth-toggle-link').textContent = isLogin ? 'Cadastre-se' : 'Entrar';
  const tabLogin = document.getElementById('auth-tab-login');
  const tabSignup = document.getElementById('auth-tab-signup');
  if (tabLogin && tabSignup) {
    tabLogin.setAttribute('aria-selected', isLogin ? 'true' : 'false');
    tabLogin.style.background = isLogin ? 'var(--action-orange-bg,#D44400)' : 'transparent';
    tabLogin.style.color = isLogin ? '#FFFFFF' : 'var(--text-secondary,#9CA3AF)';
    tabSignup.setAttribute('aria-selected', !isLogin ? 'true' : 'false');
    tabSignup.style.background = !isLogin ? 'var(--action-orange-bg,#D44400)' : 'transparent';
    tabSignup.style.color = !isLogin ? '#FFFFFF' : 'var(--text-secondary,#9CA3AF)';
  }
  const forgotLink = document.getElementById('auth-forgot-link');
  if (forgotLink) forgotLink.style.display = isLogin ? 'inline' : 'none';
  const signupFields = document.getElementById('auth-signup-fields');
  if (signupFields) {
    signupFields.hidden = isLogin;
    signupFields.style.display = isLogin ? 'none' : 'flex';
  }
  const usernameInput = document.getElementById('auth-copa-username');
  if (usernameInput) usernameInput.required = !isLogin;
  const passwordInput = document.getElementById('auth-password');
  if (passwordInput) passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
  setAuthMessage('');
}

export function openAuthModal(mode = 'login') {
  setAuthMode(mode);
  const dialog = document.getElementById('auth-dialog');
  if (dialog && !dialog.open) {
    authReturnFocus = document.activeElement?.matches?.(AUTH_FOCUSABLE) && isVisible(document.activeElement) ? document.activeElement : null;
    dialog.showModal();
    document.addEventListener('keydown', trapAuthFocus, true);
  }
  queueMicrotask(focusAuthInitial);
}

export function isLoggedIn() {
  try { return Boolean(readSession()?.access_token); } catch { return false; }
}

export function requireLogin(onAuthenticated, mode = 'login') {
  if (isLoggedIn()) {
    if (typeof onAuthenticated === 'function') onAuthenticated();
    return true;
  }
  if (typeof onAuthenticated === 'function') pendingAfterLogin.push(onAuthenticated);
  openAuthModal(mode);
  return false;
}

async function defaultAuthSubmit({mode, email, password, signupMetadata = {}}) {
  const {loadFantasyClient} = await import('../services/fantasy.js');
  const client = await loadFantasyClient();
  if (mode === 'signup') {
    const result = await client.signup(email, password, new URL('/', window.location.origin).href, signupMetadata);
    if (!result?.access_token) return {message: 'Conta criada com sucesso! Verifique seu email para confirmar a conta e entrar.', tone: 'success'};
  } else {
    await client.login(email, password);
  }
  return {authenticated: true};
}

function runPendingAfterLogin() {
  const callbacks = pendingAfterLogin.splice(0);
  for (const callback of callbacks) {
    try { callback(); } catch (error) { console.error('[auth-modal] ação pós-login falhou', error); }
  }
}

export function closeAuthModal() {
  const dialog = document.getElementById('auth-dialog');
  if (dialog?.open) dialog.close();
}

// Guard: módulo também é importado em testes Node (sem DOM) via portal-header.js.
if (typeof document !== 'undefined') {
if (!document.getElementById('auth-dialog')) document.body.insertAdjacentHTML('beforeend', AUTH_MODAL_MARKUP);
if (!document.getElementById('auth-modal-focus-style')) {
  const style = document.createElement('style');
  style.id = 'auth-modal-focus-style';
  style.textContent = `
    #auth-dialog::backdrop{background:rgba(5,5,10,.75);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
    #auth-dialog input{box-sizing:border-box}
    #auth-dialog :focus-visible{outline:2px solid var(--color-faceit-orange,#FF5500);outline-offset:2px;border-radius:8px}
    #auth-submit-btn:hover{background:var(--action-orange-hover,#BF3F00)!important}
    #auth-submit-btn:active{background:var(--action-orange-active,#AA3800)!important}
    #auth-submit-btn:disabled{background:var(--action-orange-disabled,#71341C)!important;cursor:not-allowed}
    @media (max-width:679px){#auth-dialog{max-width:100%!important;width:100%!important;margin:auto 0 0 0!important;border-radius:20px 20px 0 0!important;border-bottom:0!important;padding:12px 20px calc(24px + env(safe-area-inset-bottom))!important;max-height:92dvh!important}#auth-dialog::before{content:'';display:block;width:40px;height:4px;border-radius:2px;background:#3D3D4D;margin:0 auto 14px}#auth-dialog[open]{animation:cjDrawerUp .22s cubic-bezier(.2,0,0,1)}#auth-dialog input{font-size:16px!important}}
    @keyframes cjDrawerUp{from{transform:translateY(100%)}to{transform:none}}
    @media (prefers-reduced-motion:reduce){#auth-dialog[open]{animation:none}}
    #auth-submit-btn:active{transform:scale(0.98)!important}
  `;
  document.head.append(style);
}

const authDialog = document.getElementById('auth-dialog');
if (!authDialog.dataset.cjAuthBound) {
authDialog.dataset.cjAuthBound = 'true';
authDialog.addEventListener('close', () => {
  document.removeEventListener('keydown', trapAuthFocus, true);
  if (!isLoggedIn()) pendingAfterLogin.length = 0;
  requestAnimationFrame(restoreAuthFocus);
});
authDialog.querySelector('#auth-tab-login')?.addEventListener('click', () => setAuthMode('login'));
authDialog.querySelector('#auth-tab-signup')?.addEventListener('click', () => setAuthMode('signup'));
authDialog.querySelector('#auth-toggle-link').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'signup' : 'login'));
authDialog.querySelector('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = document.getElementById('auth-submit-btn');
  if (submit.disabled) return;
  const values = new FormData(form);
  const handler = typeof window.CJ7AuthSubmit === 'function' ? window.CJ7AuthSubmit : defaultAuthSubmit;
  let signupMetadata = {};
  if (authMode === 'signup') {
    try {
      signupMetadata = createAuthSignupMetadata(values.get('username'), values.get('steam_username'), values.get('steam_profile_url'));
      // Consentimento de e-mails (desmarcado por padrão) vai no user_metadata do signUp; um trigger no banco
      // copia para public.user_email_preferences mesmo com confirmação de e-mail pendente.
      signupMetadata = {...signupMetadata, marketing_email_opt_in: values.get('marketing_email_opt_in') === '1', marketing_email_consent_version: 'cj-email-v1'};
    } catch (error) {
      const message = error.message === 'copa-username'
        ? 'Use de 2 a 24 letras, números, ponto, traço ou sublinhado para o username Copa Junge.'
        : error.message === 'steam-username'
          ? 'O nome público da Steam deve ter até 64 caracteres e não pode conter controles.'
          : 'Use steamcommunity.com/id/… ou steamcommunity.com/profiles/….';
      setAuthMessage(message);
      const fieldId = error.message === 'copa-username' ? 'auth-copa-username'
        : error.message === 'steam-username' ? 'auth-steam-username' : 'auth-steam-url';
      document.getElementById(fieldId).focus();
      return;
    }
  }
  submit.disabled = true;
  setAuthMessage('Processando autenticação…','pending');
  try {
    const result = await handler({mode:authMode,email:values.get('email').trim(),password:values.get('password'),signupMetadata});
    if (result?.authenticated) {
      form.reset();
      closeAuthModal();
      window.dispatchEvent(new Event('cj7:account-updated'));
      runPendingAfterLogin();
    } else if (result?.message) setAuthMessage(result.message,result.tone);
    else setAuthMessage('Não foi possível concluir a autenticação.');
  } catch (error) {
    setAuthMessage(error.message || 'Erro ao conectar.');
  } finally { submit.disabled = false; }
});
}

window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.CJ7RequireLogin = requireLogin;
document.addEventListener('click', event => {
  const trigger = event.target.closest?.('[data-auth-open]');
  if (!trigger) return;
  event.preventDefault();
  openAuthModal(trigger.dataset.authOpen === 'signup' ? 'signup' : 'login');
});
if (new URLSearchParams(location.search).get('auth') === 'true') openAuthModal('login');
}
