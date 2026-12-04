const equalSecret = async (left, right) => {
  if (!left || !right || left.length > 512 || right.length > 512) return false;
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(left)),
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(right)),
  ]);
  let mismatch = 0;
  const a = new Uint8Array(leftHash);
  const b = new Uint8Array(rightHash);
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
};

function response(status, body) {
  return Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});
}

export function createSupportCleanupHandler({env = name => globalThis.Deno?.env.get(name), fetch: requestFetch = globalThis.fetch, now = () => new Date()} = {}) {
  return async request => {
    const key = env('SUPPORT_CLEANUP_KEY');
    if (request.method !== 'POST' || !await equalSecret(request.headers.get('x-support-cleanup-key') || '', key || '')) return response(401, {code: 'unauthorized'});
    const config = resolveSupportAdmin(env);
    if (!config) return response(503, {code: 'cleanup_unavailable'});
    const {url} = config;
    const headers = supportAdminHeaders(config, {'Content-Type': 'application/json'});
    const rest = `${url}/rest/v1`;
    const storage = `${url}/storage/v1`;
    const time = now().toISOString();
    const get = async path => {
      const result = await requestFetch(`${rest}/${path}`, {headers, signal: AbortSignal.timeout(15000)});
      if (!result.ok) throw new Error('cleanup_query_failed');
      return result.json();
    };
    const patchRows = async (path, body) => {
      const result = await requestFetch(`${rest}/${path}`, {method: 'PATCH', headers: {...headers, Prefer: 'return=representation'}, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)});
      if (!result.ok) throw new Error('cleanup_update_failed');
      return result.json();
    };
    try {
      const candidates = await get(`support_submissions?state=in.(open,cleaning)&purge_after=lte.${encodeURIComponent(time)}&select=id,state,slots&order=purge_after.asc&limit=25`);
      let removed = 0;
      for (const row of candidates) {
        const id = encodeURIComponent(row.id);
        if (row.state === 'open') {
          const claimed = await patchRows(`support_submissions?id=eq.${id}&state=eq.open&purge_after=lte.${encodeURIComponent(time)}`, {state: 'cleaning'});
          if (!claimed.length) continue;
        }
        const ticket = await get(`support_tickets?id=eq.${id}&select=id`);
        if (ticket.length) {
          await patchRows(`support_submissions?id=eq.${id}&state=eq.cleaning`, {state: 'completed', slots: [], payload: null});
          continue;
        }
        const paths = (Array.isArray(row.slots) ? row.slots : [])
          .filter(slot => /^[0-9a-f-]{36}$/i.test(slot.id || ''))
          .map(slot => `${row.id}/${slot.id}`);
        if (paths.length) {
          const deletion = await requestFetch(`${storage}/object/support-evidence`, {
            method: 'DELETE', headers, body: JSON.stringify({prefixes: paths}), signal: AbortSignal.timeout(20000),
          });
          if (!deletion.ok) continue;
          const remaining = await Promise.all(paths.map(async path => {
            const info = await requestFetch(`${storage}/object/info/support-evidence/${path}`, {headers, signal: AbortSignal.timeout(12000)});
            return info.status === 404 ? 'absent' : info.ok ? 'present' : 'unknown';
          }));
          if (remaining.some(status => status !== 'absent')) continue;
        }
        await patchRows(`support_submissions?id=eq.${id}&state=eq.cleaning`, {state: 'expired', slots: [], payload: null});
        removed++;
      }
      const deleteExpired = await requestFetch(`${rest}/support_submissions?state=in.(completed,expired)&delete_after=lte.${encodeURIComponent(time)}`, {method: 'DELETE', headers, signal: AbortSignal.timeout(15000)});
      const deleteLimits = await requestFetch(`${rest}/support_rate_limits?expires_at=lte.${encodeURIComponent(time)}`, {method: 'DELETE', headers, signal: AbortSignal.timeout(15000)});
      if (!deleteExpired.ok || !deleteLimits.ok) throw new Error('cleanup_retention_failed');
      return response(200, {processed: candidates.length, removed});
    } catch {
      return response(503, {code: 'cleanup_failed'});
    }
  };
}

if (globalThis.Deno) Deno.serve(createSupportCleanupHandler());
import {resolveSupportAdmin, supportAdminHeaders} from '../_shared/support-admin.mjs';

