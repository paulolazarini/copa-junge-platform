// /conta: (1) "Alterar e-mail ou senha" recolhido por padrão; (2) toggle "Receber e-mails do Copa Junge".
// A preferência fica em public.user_email_preferences (RLS: o usuário só lê/altera a própria linha).
// A escolha do cadastro vai em user_metadata.marketing_email_opt_in; um trigger copia no signUp e,
// se a linha ainda não existir (ex.: conta anterior à migration), sincronizamos aqui no primeiro acesso.
import {readSession, sessionFetch, getSupabaseConfig} from '../services/auth-session.js';

const $ = id => document.getElementById(id);

function initDisclosure() {
  const toggle = $('security-toggle'), panel = $('security-panel');
  if (!toggle || !panel || toggle.dataset.bound) return;
  toggle.dataset.bound = '1';
  const set = open => {
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    toggle.querySelector('span').textContent = open ? 'Ocultar alteração de e-mail e senha' : 'Alterar e-mail ou senha';
  };
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    set(open);
    if (open) panel.querySelector('input')?.focus();
  });
  // Mensagens de retorno dos formulários (ex.: link de confirmação de e-mail) reabrem o painel.
  if (/[?&](email_change|security)=/.test(location.search)) set(true);
}

function createClient() {
  const config = getSupabaseConfig();
  const session = () => readSession(globalThis.localStorage, {refresh: false});
  async function call(path, init = {}) {
    const s = session();
    if (!s?.access_token || !s.user?.id) throw Object.assign(new Error('Entre com sua conta.'), {code: 'auth'});
    return sessionFetch(`${config.url}${path}`, {
      cache: 'no-store',
      ...init,
      headers: {'Content-Type': 'application/json', apikey: config.publishableKey, Authorization: `Bearer ${s.access_token}`, ...(init.headers || {})},
      signal: AbortSignal.timeout(10000),
    }, undefined, {config});
  }
  return {
    userId: () => session()?.user?.id || null,
    signupChoice: () => session()?.user?.user_metadata?.marketing_email_opt_in === true,
    async get() {
      const id = session()?.user?.id;
      const res = await call(`/rest/v1/user_email_preferences?select=marketing_email,marketing_email_consent_at&user_id=eq.${encodeURIComponent(id)}`);
      if (res.status === 404) throw Object.assign(new Error('missing-table'), {code: 'missing'});
      if (!res.ok) throw new Error('load');
      const rows = await res.json();
      return rows[0] || null;
    },
    async set(enabled, source = 'account') {
      const id = session()?.user?.id;
      const res = await call('/rest/v1/user_email_preferences?on_conflict=user_id', {
        method: 'POST',
        headers: {Prefer: 'resolution=merge-duplicates,return=representation'},
        body: JSON.stringify({user_id: id, marketing_email: enabled, marketing_email_consent_version: enabled ? 'cj-email-v1' : null, marketing_email_source: source}),
      });
      if (res.status === 404) throw Object.assign(new Error('missing-table'), {code: 'missing'});
      if (!res.ok) throw new Error('save');
      const rows = await res.json();
      return rows[0];
    },
  };
}

function initToggle() {
  const toggle = $('marketing-email-toggle'), status = $('marketing-email-status');
  if (!toggle || !status || toggle.dataset.bound) return;
  toggle.dataset.bound = '1';
  const client = createClient();
  let epoch = 0, busy = false, owner = null;
  const render = (on, text, enabled = true) => {
    toggle.setAttribute('aria-checked', String(on));
    toggle.disabled = !enabled;
    status.textContent = text;
  };
  const describe = row => row?.marketing_email
    ? `Ativado${row.marketing_email_consent_at ? ` desde ${new Date(row.marketing_email_consent_at).toLocaleDateString('pt-BR', {timeZone: 'America/Sao_Paulo'})}` : ''}. Você pode desativar quando quiser.`
    : 'Desativado. Ative para receber novidades e lembretes de rodada.';
  async function load() {
    const token = ++epoch;
    owner = client.userId();
    if (!owner) { render(false, 'Entre na sua conta para gerenciar esta preferência.', false); return; }
    render(toggle.getAttribute('aria-checked') === 'true', 'Consultando preferência…', false);
    try {
      let row = await client.get();
      if (token !== epoch) return;
      if (!row) {
        // Primeiro acesso: aplica a escolha feita no cadastro (user_metadata) de forma idempotente.
        row = await client.set(client.signupChoice(), 'signup');
        if (token !== epoch) return;
      }
      render(Boolean(row?.marketing_email), describe(row));
    } catch (error) {
      if (token !== epoch) return;
      render(false, error.code === 'missing'
        ? 'Preferência indisponível no momento (atualização do banco pendente).'
        : 'Não conseguimos carregar. Verifique sua conexão e tente de novo.', false);
    }
  }
  toggle.addEventListener('click', async () => {
    if (busy || toggle.disabled || client.userId() !== owner) return;
    const next = toggle.getAttribute('aria-checked') !== 'true';
    const token = ++epoch;
    busy = true;
    render(next, 'Salvando…', false);
    try {
      const row = await client.set(next);
      if (token !== epoch) return;
      render(Boolean(row?.marketing_email), next ? 'Preferência salva: você vai receber e-mails do Copa Junge.' : 'Preferência salva: e-mails do Copa Junge desativados.');
    } catch {
      if (token !== epoch) return;
      render(!next, 'Não salvamos sua preferência. Tente de novo.');
    } finally { busy = false; }
  });
  const changed = () => { if (client.userId() !== owner) void load(); };
  window.addEventListener('cj7:account-updated', () => void load());
  window.addEventListener('storage', changed);
  void load();
}

function boot() { initDisclosure(); initToggle(); }
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();
}
