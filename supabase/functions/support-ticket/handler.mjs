import {
  SUPPORT_BUCKET, SUPPORT_COMPLETE_KEYS, SUPPORT_CREATE_KEYS, SUPPORT_JSON_BODY_LIMIT,
  SUPPORT_VERIFY_KEYS, assertStrictObjectKeys, buildRequestDigestSource, normalizeCreatePayload,
  publicError, sha256Hex,
} from '../../../modules/support-validation.mjs';
import {detectSupportContent} from '../../../modules/support-content-detect.mjs';
import {resolveSupportRuntime, supportAdminHeaders} from '../_shared/support-admin.mjs';

const json = (status, body, headers = {}) => Response.json(body, {status, headers: {'Cache-Control': 'no-store', ...headers}});
const fail = (status, code, message, extra) => publicError(status, code, message, extra).body;
const rpcFailure = (status, result, fallback, cors) => {
  const retry = Number(result?.retry_after) || 0;
  return json(status, fail(status, result?.code || 'support_unavailable', result?.message || fallback, {
    field: result?.field, slot_id: result?.slot_id, ...(retry ? {retry_after: retry} : {}),
  }), {...cors, ...(retry ? {'Retry-After': String(retry)} : {})});
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const encodedPath = path => path.split('/').map(encodeURIComponent).join('/');

function storageInfo(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const size = Number(raw.size);
  const mime = String(raw.content_type ?? raw.contentType ?? '').split(';', 1)[0].trim().toLowerCase();
  const versionValue = raw.version ?? raw.last_modified ?? raw.lastModified;
  const version = typeof versionValue === 'string' || typeof versionValue === 'number' ? String(versionValue) : '';
  if (!Number.isSafeInteger(size) || size < 1 || !mime || !version) return null;
  return {size, mime, version};
}

async function readJson(request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > SUPPORT_JSON_BODY_LIMIT) return {error: {status: 413, body: fail(413, 'body_too_large', 'A solicitação excede o limite permitido.')}};
  if (!request.body) return {error: {status: 400, body: fail(400, 'invalid_json', 'JSON inválido.')}};
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > SUPPORT_JSON_BODY_LIMIT) {
        await reader.cancel();
        return {error: {status: 413, body: fail(413, 'body_too_large', 'A solicitação excede o limite permitido.')}};
      }
      chunks.push(value);
    }
  } catch { return {error: {status: 400, body: fail(400, 'invalid_json', 'JSON inválido.')}}; }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return {value: JSON.parse(new TextDecoder().decode(bytes))}; }
  catch { return {error: {status: 400, body: fail(400, 'invalid_json', 'JSON inválido.')}}; }
}

function makeStorage(config, requestFetch) {
  const headers = supportAdminHeaders(config);
  const base = `${config.url}/storage/v1`;
  return {
    async signedUpload(path, mime) {
      const response = await requestFetch(`${base}/object/upload/sign/${SUPPORT_BUCKET}/${encodedPath(path)}`, {
        method: 'POST', headers: {...headers, 'Content-Type': 'application/json'}, body: '{}', signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error('storage_sign_failed');
      const data = await response.json();
      if (typeof data?.url !== 'string' || !data.url.startsWith('/object/upload/sign/') || typeof data.token !== 'string' || !data.token) throw new Error('storage_sign_failed');
      const url = new URL(`${base}${data.url}`);
      const expectedPath = `/storage/v1/object/upload/sign/${SUPPORT_BUCKET}/${encodedPath(path)}`;
      if (url.origin !== new URL(config.url).origin || url.pathname !== expectedPath || url.hash
        || [...url.searchParams.keys()].length !== 1 || url.searchParams.get('token') !== data.token) throw new Error('storage_sign_failed');
      return url.href;
    },
    async info(path) {
      const response = await requestFetch(`${base}/object/info/${SUPPORT_BUCKET}/${encodedPath(path)}`, {headers, signal: AbortSignal.timeout(12000)});
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('storage_info_failed');
      return storageInfo(await response.json());
    },
    async bytes(path) {
      const response = await requestFetch(`${base}/object/authenticated/${SUPPORT_BUCKET}/${encodedPath(path)}`, {headers, signal: AbortSignal.timeout(20000)});
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('storage_download_failed');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > 10_000_000) return null;
      return {bytes, mime: response.headers.get('Content-Type')?.split(';', 1)[0]?.toLowerCase() || ''};
    },
    async remove(paths) {
      if (!paths.length) return true;
      const response = await requestFetch(`${base}/object/${SUPPORT_BUCKET}`, {
        method: 'DELETE', headers: {...headers, 'Content-Type': 'application/json'}, body: JSON.stringify({prefixes: paths}), signal: AbortSignal.timeout(20000),
      });
      return response.ok;
    },
  };
}

function requestPrincipal(request, config, requestFetch, publicKey) {
  const authorization = request.headers.get('Authorization');
  if (!authorization) return Promise.resolve({ok: true, userId: null});
  const bearer = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!bearer || bearer[1] === publicKey) {
    return Promise.resolve({ok: false});
  }
  return requestFetch(`${config.url}/auth/v1/user`, {
    headers: {apikey: publicKey, Authorization: authorization}, signal: AbortSignal.timeout(8000),
  }).then(async response => {
    if (!response.ok) return {ok: false};
    const user = await response.json();
    return typeof user.id === 'string' && UUID.test(user.id) ? {ok: true, userId: user.id} : {ok: false};
  }).catch(() => ({ok: false}));
}

function originAllowed(origin, env) {
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.origin !== origin) return false;
    if (parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) return true;
    const exact = ['https://www.copajunge.games', 'https://copajunge.games', ...String(env('SUPPORT_ALLOWED_ORIGINS') || '').split(',').map(value => value.trim()).filter(Boolean)];
    return exact.includes(origin);
  } catch { return false; }
}

async function rpc(config, name, args, requestFetch) {
  const response = await requestFetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: supportAdminHeaders(config, {'Content-Type': 'application/json'}),
    body: JSON.stringify(args), signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('support_database_unavailable');
  return response.json();
}

export function createSupportTicketHandler({env = name => globalThis.Deno?.env.get(name), fetch: requestFetch = globalThis.fetch, now = () => new Date()} = {}) {
  return async request => {
    const origin = request.headers.get('Origin') || '';
    if (!originAllowed(origin, env)) return json(403, fail(403, 'origin_not_allowed', 'Origem não permitida.'));
    const cors = origin ? {'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'apikey,authorization,content-type,x-support-token', 'Access-Control-Expose-Headers': 'Retry-After'} : {};
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (request.method !== 'POST') return json(405, fail(405, 'method_not_allowed', 'Método não permitido.'), cors);
    const config = resolveSupportRuntime(env);
    if (!config) return json(503, fail(503, 'support_unavailable', 'O suporte está indisponível. Tente novamente mais tarde.'), cors);
    const publicKey = request.headers.get('apikey');
    if (!config.publicKeys.has(publicKey)) return json(401, fail(401, 'invalid_api_key', 'Não foi possível validar esta solicitação.'), cors);
    const action = (await readJson(request));
    if (action.error) return json(action.error.status, action.error.body, cors);
    const input = action.value;
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.action !== 'string') return json(400, fail(400, 'invalid_json', 'JSON inválido.'), cors);
    const allowedKeys = input.action === 'create' ? SUPPORT_CREATE_KEYS : input.action === 'verify' ? SUPPORT_VERIFY_KEYS : input.action === 'complete' ? SUPPORT_COMPLETE_KEYS : [];
    if (!allowedKeys.length) return json(400, fail(400, 'invalid_action', 'Ação inválida.'), cors);
    const keys = assertStrictObjectKeys(input, allowedKeys);
    if (!keys.ok) return json(400, fail(400, keys.code, keys.message, {field: keys.field}), cors);
    const token = request.headers.get('X-Support-Token');
    if (!/^[A-Za-z0-9_-]{43}$/.test(token || '')) return json(403, fail(403, 'invalid_capability', 'Não foi possível validar este envio.'), cors);
    try {
      const principal = await requestPrincipal(request, config, requestFetch, publicKey);
      if (!principal.ok) return json(401, fail(401, 'invalid_session', 'Sua sessão não é válida. Atualize a página e tente novamente.'), cors);
      const capabilityHash = await sha256Hex(token);
      const storage = makeStorage(config, requestFetch);
      if (input.action === 'create') {
        const normalized = normalizeCreatePayload(input);
        if (!normalized.ok) return json(normalized.code === 'unsupported_media_type' ? 415 : normalized.code === 'file_too_large' ? 413 : 422, normalized, cors);
        const digest = await sha256Hex(buildRequestDigestSource(normalized.payload));
        const result = await rpc(config, 'support_reserve_submission', {
          p_capability_hash: capabilityHash, p_request_digest: digest, p_user_id: principal.userId,
          p_payload: {description: normalized.payload.description, contact_email: normalized.payload.contact_email, page_url: normalized.payload.page_url, user_agent: normalized.payload.user_agent},
          p_files: normalized.payload.files,
        }, requestFetch);
        if (!result?.ok) {
          const status = result?.code === 'rate_limited' ? 429 : result?.code === 'principal_changed' ? 403 : result?.code === 'payload_changed' ? 409 : result?.code === 'expired' ? 410 : 503;
          return rpcFailure(status, result, 'Não foi possível iniciar o envio.', cors);
        }
        if (result.state === 'completed') return json(200, {submission_id: result.id, ticket_id: result.id, reference: result.reference}, cors);
        const slots = [];
        for (const slot of result.slots || []) {
          if (slot.verified) { slots.push({slot_id: slot.id, verified: true}); continue; }
          const path = `${result.id}/${slot.id}`;
          slots.push({slot_id: slot.id, upload_url: await storage.signedUpload(path)});
        }
        return json(200, {submission_id: result.id, expires_at: result.expires_at, slots}, cors);
      }

      if (typeof input.submission_id !== 'string' || !UUID.test(input.submission_id)) return json(400, fail(400, 'invalid_submission', 'Envio inválido.'), cors);
      if (input.action === 'verify') {
        if (typeof input.slot_id !== 'string' || !UUID.test(input.slot_id)) return json(400, fail(400, 'invalid_slot', 'Arquivo inválido.'), cors);
        const reservation = await rpc(config, 'support_get_submission', {p_id: input.submission_id, p_capability_hash: capabilityHash}, requestFetch);
        if (!reservation?.ok) return rpcFailure(reservation?.status || 403, reservation, 'Não foi possível validar este envio.', cors);
        if (reservation.user_id !== principal.userId) return json(403, fail(403, 'principal_changed', 'A conta mudou durante o envio. Reinicie o envio para continuar.'), cors);
        const slot = (reservation.slots || []).find(item => item.id === input.slot_id);
        if (!slot) return json(409, fail(409, 'invalid_slot', 'Este arquivo não pertence ao envio.'), cors);
        const path = `${reservation.id}/${slot.id}`;
        const info = await storage.info(path);
        if (!info) return json(409, fail(409, 'file_missing', 'Envie este arquivo para continuar.', {field: 'files', slot_id: slot.id}), cors);
        const {size, mime, version} = info;
        const file = size === slot.size && size <= 10_000_000 && mime === slot.mime ? await storage.bytes(path) : null;
        if (!info || !file || size !== slot.size || file.bytes.length !== slot.size || mime !== slot.mime || file.mime !== slot.mime || !detectSupportContent(file.bytes, slot.mime)) {
          return json(422, fail(422, 'invalid_file_content', 'O formato deste arquivo não confere. Remova o arquivo e escolha outro.', {field: 'files', slot_id: slot.id}), cors);
        }
        const verified = await rpc(config, 'support_mark_attachment_verified', {p_id: reservation.id, p_capability_hash: capabilityHash, p_slot_id: slot.id, p_version: version, p_size: size, p_mime: mime}, requestFetch);
        if (!verified?.ok) return rpcFailure(verified?.status || 409, verified, 'Não foi possível confirmar este arquivo. Tente novamente.', cors);
        return json(200, {slot_id: slot.id, verified: true}, cors);
      }
      const reservation = await rpc(config, 'support_get_submission', {p_id: input.submission_id, p_capability_hash: capabilityHash}, requestFetch);
      if (reservation?.state === 'completed') {
        const completed = await rpc(config, 'support_complete_submission', {p_id: input.submission_id, p_capability_hash: capabilityHash, p_user_id: principal.userId}, requestFetch);
        if (completed?.ok !== true || !completed.id || !completed.reference) {
          const status = Number.isInteger(completed?.status) && completed.status >= 400 && completed.status <= 599
            ? completed.status : completed?.code === 'principal_changed' ? 403 : 503;
          return rpcFailure(status, completed, 'Não foi possível concluir o envio. Tente novamente.', cors);
        }
        return json(200, {ticket_id: completed.id, reference: completed.reference}, cors);
      }
      if (!reservation?.ok) return rpcFailure(reservation?.status || 403, reservation, 'Não foi possível validar este envio.', cors);
      if (reservation.user_id !== principal.userId) return json(403, fail(403, 'principal_changed', 'A conta mudou durante o envio. Reinicie o envio para continuar.'), cors);
      const slots = reservation.slots || [];
      if (slots.some(slot => !slot.verified)) return json(409, fail(409, 'missing_files', 'Envie e confirme todos os arquivos antes de concluir.'), cors);
      for (const slot of slots) {
        const info = await storage.info(`${reservation.id}/${slot.id}`);
        if (!info || info.size !== slot.size || info.mime !== slot.mime || info.version !== slot.version) return json(409, fail(409, 'file_changed', 'Um arquivo mudou durante o envio. Reinicie esse arquivo para continuar.', {field: 'files', slot_id: slot.id}), cors);
      }
      const completed = await rpc(config, 'support_complete_submission', {p_id: input.submission_id, p_capability_hash: capabilityHash, p_user_id: principal.userId}, requestFetch);
      if (!completed?.ok) {
        const status = completed?.status || (completed?.code === 'missing_files' ? 409 : 503);
        return rpcFailure(status, completed, 'Não foi possível concluir o envio. Tente novamente.', cors);
      }
      return json(200, {ticket_id: completed.id, reference: completed.reference}, cors);
    } catch {
      return json(503, fail(503, 'support_unavailable', 'O suporte está indisponível. Seus dados continuam no formulário; tente novamente.'), cors);
    }
  };
}
