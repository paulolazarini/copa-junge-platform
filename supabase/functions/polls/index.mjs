import {
  createPollsHttpHandler,
  createSupabasePollsStore,
  DEFAULT_HUD_KEY_SHA256,
} from '../../../services/cj7-polls.mjs';

export function createEdgePollsHandler(options = {}) {
  const env = globalThis.Deno?.env;
  const supabaseUrl = options.supabaseUrl || env?.get?.('SUPABASE_URL') || 'https://ofutztjbepyurgcvhegn.supabase.co';
  const supabaseKey =
    options.supabaseKey ||
    env?.get?.('SUPABASE_SERVICE_ROLE_KEY') ||
    env?.get?.('SUPABASE_ANON_KEY') ||
    '';

  const store = options.store || createSupabasePollsStore({
    supabaseUrl,
    supabaseKey,
  });

  return createPollsHttpHandler({
    store,
    ...options,
  });
}

if (globalThis.Deno?.serve) {
  globalThis.Deno.serve(createEdgePollsHandler());
}
