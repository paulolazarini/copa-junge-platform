import './auth-modal.js';
import {loadFantasyClient} from '../services/fantasy.js';

let authClient;
let authModalHistoryEntry = false;
let authModalHistoryClosePending = false;
let authModalReopenPending = false;

if (window.history.state?.cjAuthModal === true) {
  window.history.replaceState({...window.history.state, cjAuthModal: false}, '', window.location.href);
}

window.CJ7AuthSubmit = async ({mode, email, password, signupMetadata = {}}) => {
  if (!authClient) authClient = await loadFantasyClient();

  if (mode === 'signup') {
    const redirectUrl = new URL('/', window.location.origin).href;
    const result = await authClient.signup(email, password, redirectUrl, signupMetadata);
    if (!result.access_token) {
      return {
        message: 'Conta criada com sucesso! Verifique seu email para confirmar a conta e entrar.',
        tone: 'success',
      };
    }
  } else {
    await authClient.login(email, password);
  }

  return {authenticated: true};
};

function openPlayerAuthModal() {
  const dialog = document.getElementById('auth-dialog');
  if (dialog?.open) return;
  if (authModalHistoryClosePending) {
    authModalReopenPending = true;
    return;
  }
  window.history.pushState({...window.history.state, cjAuthModal: true}, '', window.location.href);
  authModalHistoryEntry = true;
  window.openAuthModal?.('login');
}

document.getElementById('auth-nav-btn')?.addEventListener('click', openPlayerAuthModal);

document.getElementById('auth-dialog')?.addEventListener('close', () => {
  if (!authModalHistoryEntry) return;
  authModalHistoryEntry = false;
  authModalHistoryClosePending = true;
  window.history.back();
});

window.addEventListener('popstate', event => {
  const shouldBeOpen = event.state?.cjAuthModal === true;
  authModalHistoryClosePending = false;
  if (authModalReopenPending) {
    authModalReopenPending = false;
    authModalHistoryEntry = false;
    openPlayerAuthModal();
    return;
  }
  authModalHistoryEntry = shouldBeOpen;
  const dialog = document.getElementById('auth-dialog');
  if (shouldBeOpen && !dialog?.open) window.openAuthModal?.('login');
  else if (!shouldBeOpen && dialog?.open) window.closeAuthModal?.();
});
