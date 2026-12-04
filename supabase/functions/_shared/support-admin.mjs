function dictionaryValues(raw) {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const value = JSON.parse(raw);
    if (!value || Array.isArray(value) || typeof value !== 'object') return [];
    return Object.values(value).filter(item => typeof item === 'string' && item.length > 0);
  } catch { return []; }
}

function jwtRole(value) {
  const parts = typeof value === 'string' ? value.split('.') : [];
  if (parts.length !== 3) return '';
  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))).role || '';
  } catch { return ''; }
}

export function resolveSupportAdmin(env) {
  const url = String(env('SUPABASE_URL') || '').replace(/\/$/, '');
  const secretDictionary = (() => {
    try { return JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); } catch { return {}; }
  })();
  const secretKeys = Object.values(secretDictionary).filter(value => typeof value === 'string' && value.length > 0);
  const legacyServiceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const adminKey = typeof secretDictionary.default === 'string' && secretDictionary.default
    ? {value: secretDictionary.default, kind: 'secret'}
    : secretKeys.length === 1 ? {value: secretKeys[0], kind: 'secret'}
      : env('SUPABASE_SECRET_KEY') ? {value: env('SUPABASE_SECRET_KEY'), kind: 'secret'}
        : jwtRole(legacyServiceKey) === 'service_role' ? {value: legacyServiceKey, kind: 'legacy'}
          : null;
  return url && adminKey ? {url, adminKey} : null;
}

export function resolveSupportRuntime(env) {
  const admin = resolveSupportAdmin(env);
  const publicKeys = new Set([
    ...dictionaryValues(env('SUPABASE_PUBLISHABLE_KEYS')),
    env('SUPABASE_PUBLISHABLE_KEY'),
    env('SUPABASE_ANON_KEY'),
  ].filter(value => typeof value === 'string' && value.length > 0));
  return admin && publicKeys.size ? {...admin, publicKeys} : null;
}

export function supportAdminHeaders(config, headers = {}) {
  const result = {apikey: config.adminKey.value, ...headers};
  if (config.adminKey.kind === 'legacy') result.Authorization = `Bearer ${config.adminKey.value}`;
  return result;
}
