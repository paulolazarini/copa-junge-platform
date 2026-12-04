import {getSupabaseConfig, isPublicSupabaseApiKey, readSession, sessionFetch} from './auth-session.js';

const endpoint = config => `${config.url.replace(/\/$/, '')}/functions/v1/support-ticket`;

export class SupportError extends Error {
  constructor(status, code, message, field, slotId, retryAfter) {
    super(message);
    this.name = 'SupportError';
    this.status = status;
    this.code = code;
    this.field = field;
    this.slotId = slotId;
    this.retryAfter = retryAfter;
  }
}

export async function supportRequest(action, body, capability, options = {}) {
  const config = getSupabaseConfig(options.config);
  if (!config.url || !isPublicSupabaseApiKey(config.publishableKey)) {
    throw new SupportError(503, 'support_unavailable', 'O suporte está indisponível. Tente novamente mais tarde.');
  }
  const session = readSession();
  const headers = {
    apikey: config.publishableKey,
    'Content-Type': 'application/json',
    'X-Support-Token': capability,
  };
  if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  const fetcher = options.fetch || sessionFetch;
  let response;
  try {
    response = await fetcher(endpoint(config), {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: JSON.stringify({...body, action}),
      signal: options.signal,
    });
  } catch {
    throw new SupportError(503, 'support_network_error', 'Não foi possível conectar. Confira sua conexão e tente novamente.');
  }
  let result;
  try { result = await response.json(); } catch { result = null; }
  if (!response.ok) {
    throw new SupportError(response.status, result?.code || 'support_request_failed', result?.message || 'Não foi possível enviar. Tente novamente.', result?.field, result?.slot_id, Number(result?.retry_after) || 0);
  }
  if (!result || typeof result !== 'object') throw new SupportError(503, 'invalid_support_response', 'Resposta inválida do suporte. Tente novamente.');
  return result;
}

export async function uploadSupportFile(url, file, options = {}) {
  let response;
  try {
    response = await (options.fetch || fetch)(url, {
      method: 'PUT',
      headers: {'Content-Type': file.type || 'application/octet-stream'},
      body: file,
      cache: 'no-store',
      signal: options.signal,
    });
  } catch {
    throw new SupportError(503, 'support_upload_network_error', 'O envio do arquivo foi interrompido. Tente novamente.');
  }
  if (!response.ok) throw new SupportError(response.status, 'support_upload_failed', 'Não foi possível enviar este arquivo. Tente novamente.');
}
