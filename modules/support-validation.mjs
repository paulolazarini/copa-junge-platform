/** Pure support-ticket contract: no DOM, network, or secrets. */

export const SUPPORT_MAX_DESCRIPTION = 5000;
export const SUPPORT_MIN_DESCRIPTION = 10;
export const SUPPORT_MAX_FILES = 5;
export const SUPPORT_MAX_FILE_BYTES = 10_000_000;
export const SUPPORT_MAX_EMAIL = 254;
export const SUPPORT_MAX_PAGE_URL = 2048;
export const SUPPORT_MAX_USER_AGENT = 1024;
export const SUPPORT_MAX_DISPLAY_NAME = 180;
export const SUPPORT_JSON_BODY_LIMIT = 64 * 1024;
export const SUPPORT_BUCKET = 'support-evidence';
export const SUPPORT_TICKET_STATUSES = Object.freeze([
  'novo', 'investigando', 'correcao_proposta', 'resolvido',
]);

export const SUPPORT_ALLOWED_EXACT_MIMES = Object.freeze([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'text/plain',
]);

export const SUPPORT_CREATE_KEYS = Object.freeze([
  'action', 'description', 'contact_email', 'page_url', 'user_agent', 'files',
]);

export const SUPPORT_VERIFY_KEYS = Object.freeze(['action', 'submission_id', 'slot_id']);
export const SUPPORT_COMPLETE_KEYS = Object.freeze(['action', 'submission_id']);

export function codePointLength(value) {
  if (typeof value !== 'string') return 0;
  return [...value].length;
}

export function normalizeDescription(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, field: 'description', code: 'invalid_description', message: 'Descrição inválida.' };
  }
  const description = raw.trim();
  const length = codePointLength(description);
  if (length < SUPPORT_MIN_DESCRIPTION) {
    return {
      ok: false,
      field: 'description',
      code: 'description_too_short',
      message: `Descreva o problema com pelo menos ${SUPPORT_MIN_DESCRIPTION} caracteres.`,
    };
  }
  if (length > SUPPORT_MAX_DESCRIPTION) {
    return {
      ok: false,
      field: 'description',
      code: 'description_too_long',
      message: `A descrição pode ter no máximo ${SUPPORT_MAX_DESCRIPTION} caracteres.`,
    };
  }
  return { ok: true, description, length };
}

export function normalizeContactEmail(raw) {
  if (raw == null || raw === '') return { ok: true, contact_email: null };
  if (typeof raw !== 'string') {
    return { ok: false, field: 'contact_email', code: 'invalid_contact_email', message: 'E-mail de contato inválido.' };
  }
  if (/[\r\n]/.test(raw)) {
    return { ok: false, field: 'contact_email', code: 'invalid_contact_email', message: 'E-mail de contato inválido.' };
  }
  const contact_email = raw.trim();
  if (!contact_email) return { ok: true, contact_email: null };
  if (contact_email.length > SUPPORT_MAX_EMAIL) {
    return { ok: false, field: 'contact_email', code: 'invalid_contact_email', message: 'E-mail de contato inválido.' };
  }
  // Practical contact shape only; never used for authorization.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact_email)) {
    return { ok: false, field: 'contact_email', code: 'invalid_contact_email', message: 'Informe um e-mail válido ou deixe em branco.' };
  }
  return { ok: true, contact_email };
}

export function normalizePageUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, field: 'page_url', code: 'invalid_page_url', message: 'URL da página inválida.' };
  }
  let url;
  try { url = new URL(raw.trim()); } catch {
    return { ok: false, field: 'page_url', code: 'invalid_page_url', message: 'URL da página inválida.' };
  }
  if (!/^https?:$/i.test(url.protocol) || url.username || url.password || url.search || url.hash) {
    return { ok: false, field: 'page_url', code: 'invalid_page_url', message: 'URL da página inválida.' };
  }
  const page_url = `${url.origin}${url.pathname}`;
  if (page_url.length > SUPPORT_MAX_PAGE_URL) {
    return { ok: false, field: 'page_url', code: 'invalid_page_url', message: 'URL da página inválida.' };
  }
  return { ok: true, page_url };
}

export function capturePageUrl(locationLike = globalThis.location) {
  if (!locationLike?.origin || typeof locationLike.pathname !== 'string') return null;
  return normalizePageUrl(`${locationLike.origin}${locationLike.pathname}`).page_url || null;
}

export function normalizeUserAgent(raw) {
  if (raw == null) return { ok: true, user_agent: null };
  if (typeof raw !== 'string') {
    return { ok: false, field: 'user_agent', code: 'invalid_user_agent', message: 'User-Agent inválido.' };
  }
  const user_agent = raw.replace(/[\r\n]+/g, ' ').trim().slice(0, SUPPORT_MAX_USER_AGENT);
  return { ok: true, user_agent: user_agent || null };
}

export function isAllowedMime(mime) {
  if (typeof mime !== 'string' || !mime) return false;
  const normalized = mime.trim().toLowerCase();
  if (normalized.startsWith('image/')) return true;
  return SUPPORT_ALLOWED_EXACT_MIMES.includes(normalized);
}

export function sanitizeDisplayName(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[\\/]+/g, '_')
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, SUPPORT_MAX_DISPLAY_NAME);
}

export function validateFileDescriptor(file, index = 0) {
  if (!file || typeof file !== 'object' || Array.isArray(file)) {
    return { ok: false, field: 'files', code: 'invalid_file', message: 'Arquivo inválido.', slot_index: index };
  }
  const name = sanitizeDisplayName(file.name);
  if (!name) {
    return { ok: false, field: 'files', code: 'invalid_file_name', message: 'Nome de arquivo inválido.', slot_index: index };
  }
  const mime = typeof file.mime === 'string' ? file.mime.trim().toLowerCase() : '';
  if (!isAllowedMime(mime)) {
    return {
      ok: false,
      field: 'files',
      code: 'unsupported_media_type',
      message: 'Tipo de arquivo não permitido. Use imagem, PDF, texto, MP4, WebM ou QuickTime.',
      slot_index: index,
    };
  }
  const size = file.size;
  if (!Number.isInteger(size) || size < 1) {
    return {
      ok: false,
      field: 'files',
      code: 'invalid_file_size',
      message: 'Arquivo vazio ou tamanho inválido.',
      slot_index: index,
    };
  }
  if (size > SUPPORT_MAX_FILE_BYTES) {
    return {
      ok: false,
      field: 'files',
      code: 'file_too_large',
      message: `Cada arquivo pode ter no máximo ${SUPPORT_MAX_FILE_BYTES} bytes (10 MB).`,
      slot_index: index,
    };
  }
  return { ok: true, file: { name, mime, size } };
}

export function validateFilesManifest(files) {
  if (files == null) return { ok: true, files: [] };
  if (!Array.isArray(files)) {
    return { ok: false, field: 'files', code: 'invalid_files', message: 'Lista de arquivos inválida.' };
  }
  if (files.length > SUPPORT_MAX_FILES) {
    return {
      ok: false,
      field: 'files',
      code: 'too_many_files',
      message: `Envie no máximo ${SUPPORT_MAX_FILES} arquivos.`,
    };
  }
  const normalized = [];
  for (let i = 0; i < files.length; i++) {
    const result = validateFileDescriptor(files[i], i);
    if (!result.ok) return result;
    normalized.push(result.file);
  }
  return { ok: true, files: normalized };
}

export function assertStrictObjectKeys(body, allowedKeys) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'invalid_json', message: 'JSON inválido.' };
  }
  for (const key of Object.keys(body)) {
    if (!allowedKeys.includes(key)) {
      return { ok: false, code: 'unexpected_field', message: 'Campo não permitido.', field: key };
    }
  }
  return { ok: true };
}

export function normalizeCreatePayload(input) {
  // Allow callers to omit action; Edge asserts it separately.
  const allowed = new Set([...SUPPORT_CREATE_KEYS]);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, code: 'invalid_json', message: 'JSON inválido.' };
  }
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) {
      return { ok: false, code: 'unexpected_field', message: 'Campo não permitido.', field: key };
    }
  }
  for (const banned of ['user_id', 'status', 'triage_notes', 'attachments', 'path', 'bucket', 'submission_id']) {
    if (Object.prototype.hasOwnProperty.call(input, banned)) {
      return { ok: false, code: 'unexpected_field', message: 'Campo não permitido.', field: banned };
    }
  }

  const description = normalizeDescription(input.description);
  if (!description.ok) return description;
  const contact = normalizeContactEmail(input.contact_email);
  if (!contact.ok) return contact;
  const page = normalizePageUrl(input.page_url);
  if (!page.ok) return page;
  const ua = normalizeUserAgent(input.user_agent);
  if (!ua.ok) return ua;
  const files = validateFilesManifest(input.files);
  if (!files.ok) return files;

  return {
    ok: true,
    payload: {
      description: description.description,
      contact_email: contact.contact_email,
      page_url: page.page_url,
      user_agent: ua.user_agent,
      files: files.files,
    },
  };
}

export function ticketReferenceFromId(id) {
  if (typeof id !== 'string') return null;
  const hex = id.replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  return `CJ-${hex.slice(0, 12).toUpperCase()}`;
}

export function buildRequestDigestSource(payload) {
  return JSON.stringify({
    description: payload.description,
    contact_email: payload.contact_email,
    page_url: payload.page_url,
    user_agent: payload.user_agent,
    files: payload.files,
  });
}

export async function sha256Hex(bytesOrString, cryptoImpl = globalThis.crypto) {
  const data = typeof bytesOrString === 'string'
    ? new TextEncoder().encode(bytesOrString)
    : bytesOrString;
  const digest = await cryptoImpl.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function publicError(status, code, message, extra = {}) {
  const body = { code, message };
  if (extra.field) body.field = extra.field;
  if (extra.slot_id) body.slot_id = extra.slot_id;
  if (extra.retry_after != null) body.retry_after = extra.retry_after;
  return { status, body };
}
