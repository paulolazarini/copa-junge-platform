// Conta · lógica pura portada 1:1 de modules/account.js (mensagens, metadata do perfil, callback de auth).
export const FACEIT_QUERY_KEYS = ['faceit_status', 'faceit_error', 'nick', 'conflict_nick', 'reason', 'msg'];

/** checkFaceitUrlParams: retorna {message, tone} ou null. */
export function faceitParamMessage(query) {
  const status = query.get('faceit_status'), error = query.get('faceit_error'), nick = query.get('nick');
  const conflictNick = query.get('conflict_nick'), reason = query.get('reason'), msg = query.get('msg');
  const d = v => (v ? `: ${v}` : '');
  if (status === 'linked') return {message: nick ? `Conta FACEIT @${nick} vinculada com sucesso!` : 'Conta FACEIT vinculada com sucesso!', tone: 'success'};
  if (status === 'cancelled') return {message: `Vinculação com a FACEIT cancelada${reason ? ` (${reason})` : ''}.`, tone: 'info'};
  if (!error) return null;
  const e = message => ({message, tone: 'error'});
  if (error === 'already_linked') return e(conflictNick
    ? `A conta FACEIT @${conflictNick} já está vinculada a outro usuário do portal. Se você acredita que isso é um engano, entre em contato com a organização pelo /suporte.`
    : 'Esta conta FACEIT já está vinculada a outro usuário do portal. Se você acredita que isso é um engano, entre em contato com a organização pelo /suporte.');
  if (error === 'player_banned') return e(reason ? `Esta conta FACEIT possui um banimento ativo (${reason}) e não pode ser vinculada.` : 'Esta conta FACEIT possui um banimento ativo por trapaça ou suspensão vigente e não pode ser vinculada.');
  if (error === 'missing_code_or_state') return e('Falha na autorização FACEIT: parâmetros obrigatórios ausentes (missing_code_or_state). Tente novamente.');
  if (error === 'invalid_cookie') return e('Sessão de vinculação expirada ou inválida (invalid_cookie). Inicie o processo novamente.');
  if (error === 'invalid_state') return e(`Validação de segurança anti-CSRF falhou (invalid_state${reason ? ` (${reason})` : ''}). Tente novamente.`);
  if (error === 'token_exchange_failed') return e(`Erro ao trocar código de autorização com a FACEIT (token_exchange_failed${d(msg)}). Tente novamente.`);
  if (error === 'userinfo_failed') return e(`Erro ao obter dados de perfil na FACEIT (userinfo_failed${d(msg)}). Tente novamente.`);
  if (error === 'store_unavailable') return e(`Serviço de persistência FACEIT temporariamente indisponível (store_unavailable${d(msg)}). Tente novamente em instantes.`);
  if (error === 'misconfigured') return e(`Configuração do servidor FACEIT incompleta (misconfigured${d(msg)}). Entre em contato com o suporte.`);
  return e(`Falha na vinculação da conta FACEIT (${error}${msg || reason ? ` (${msg || reason})` : ''}). Tente novamente.`);
}

export function otpErrorMessage(error) {
  if (error.message === 'rate') return 'Muitas tentativas. Aguarde o intervalo antes de tentar novamente.';
  if (error.message === 'captcha') return 'A verificação de segurança não foi concluída. Tente novamente mais tarde.';
  if (error.message === 'network') return 'Não foi possível confirmar a operação por um problema de conexão. O código pode ter sido consumido; se necessário, solicite outro após o intervalo.';
  if (error.message === 'email') return 'Informe um e-mail válido.';
  if (error.message === 'otp-format') return 'Digite ou cole o código numérico completo do e-mail (de 6 a 10 dígitos).';
  return 'Código inválido, expirado ou já usado. Confira o e-mail e use o código de recuperação mais recente.';
}

export function profileErrorMessage(error) {
  return error.message === 'steam-url' ? 'Use um link público steamcommunity.com/id/… ou /profiles/….'
    : error.message === 'copa-username' ? 'Use de 2 a 24 letras, números, ponto, traço ou sublinhado.'
    : error.message === 'steam-username' ? 'O nome público da Steam deve ter até 64 caracteres e não pode conter controles.'
    : error.message === 'network' ? 'Sem conexão com o Supabase. Tente novamente.'
    : 'Não foi possível salvar o perfil. Confira sua sessão e tente novamente.';
}

export function safeSteamAvatar(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.endsWith('.steamstatic.com') ? u.href : ''; } catch { return ''; }
}
export function safeFaceitAvatar(value) {
  try { const u = new URL(value); const h = u.hostname; return u.protocol === 'https:' && !u.username && !u.password && (h.endsWith('faceit-cdn.net') || h.endsWith('faceit.com')) ? u.href : ''; } catch { return ''; }
}

/** Precisa consultar a edge function steam-profile? (saveProfile) */
export const needsSteamLookup = (steamUrl, old) => Boolean(steamUrl && (steamUrl !== (old.steam_profile_url || '') || !safeSteamAvatar(old.steam_avatar_url)));

/** Metadata final enviada em PUT /auth/v1/user {data} (saveProfile). */
export function buildProfileMetadata(old, {username, steamUsername, steamUrl}, steam) {
  const sameSteam = steamUrl === (old.steam_profile_url || '');
  const metadata = {...old, username};
  if (steamUsername) metadata.steam_username = steamUsername; else delete metadata.steam_username;
  if (!steamUrl) { delete metadata.steam_profile_url; delete metadata.steam_id; delete metadata.steam_avatar_url; }
  else {
    metadata.steam_profile_url = steam?.steam_profile_url || steamUrl;
    if (steam) Object.assign(metadata, steam);
    else if (!sameSteam) { delete metadata.steam_id; delete metadata.steam_avatar_url; }
  }
  return metadata;
}

/** acceptAuthHash: analisa o callback; nunca faz rede. */
export function parseAuthCallback(hash, search) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const token = params.get('access_token'), type = params.get('type');
  const callbackError = params.has('error') || params.has('error_code');
  const query = new URLSearchParams(search);
  const unsupportedCode = query.has('code') || query.has('token_hash');
  const callback = Boolean(unsupportedCode || token || callbackError || ['refresh_token', 'type', 'token_hash', 'code'].some(k => params.has(k)));
  if (!callback) return {callback: false};
  for (const k of ['code', 'token_hash', 'access_token', 'refresh_token', 'error', 'error_code', 'error_description']) query.delete(k);
  if (type === 'recovery') query.set('recovery', '1');
  const cleanQuery = query.size ? `?${query.toString()}` : '';
  const valid = !callbackError && Boolean(token) && ['recovery', 'email_change', 'signup', 'magiclink'].includes(type);
  const expiresIn = Number(params.get('expires_in') || 3600);
  return {callback: true, valid, cleanQuery, type, token, refresh_token: params.get('refresh_token'), expiresIn: Number.isFinite(expiresIn) ? expiresIn : 3600};
}

export const describeMarketing = row => (row?.marketing_email
  ? `Ativado${row.marketing_email_consent_at ? ` desde ${new Date(row.marketing_email_consent_at).toLocaleDateString('pt-BR', {timeZone: 'America/Sao_Paulo'})}` : ''}. Você pode desativar quando quiser.`
  : 'Desativado. Ative para receber novidades e lembretes de rodada.');
