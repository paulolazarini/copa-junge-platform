import { DEFAULT_SUPABASE_CONFIG, type PortalSession } from "@/components/portal/portal-session";
import { validateCommunityStats } from "../../modules/cj7-community-stats.mjs";

export type CommunityMode = "all" | "pr" | "manual";

export async function loadCommunityStats(mode: CommunityMode, session: PortalSession | null, signal?: AbortSignal) {
  const body: { p_mode: CommunityMode; p_user_id?: string } = { p_mode: mode };
  if (session?.user?.id) body.p_user_id = session.user.id;
  const response = await fetch(`${DEFAULT_SUPABASE_CONFIG.url}/rest/v1/rpc/cj7_stats`, {
    method: "POST",
    signal,
    headers: {
      apikey: DEFAULT_SUPABASE_CONFIG.publishableKey,
      "Content-Type": "application/json",
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Database request failed (${response.status})`);
  return validateCommunityStats(await response.json());
}

