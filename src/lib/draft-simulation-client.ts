import { DEFAULT_SUPABASE_CONFIG, readPortalSession, type PortalSession } from "@/components/portal/portal-session";
import { isValidSimulation, simulationIdToToken } from "../../modules/cj7-draft.mjs";

export interface DraftSimulation {
  id: string;
  version: "cj7-v1" | "cj7-v2" | "cj7-v3" | "cj7-v4";
  mode: "pr" | "manual";
  initial_order: number[];
  picks: Array<{ team: number; player: number }>;
}

const REQUEST_TIMEOUT_MS = 12_000;
const SELECT = "id,version,mode,initial_order,picks";

function publicSimulation(value: DraftSimulation): DraftSimulation {
  return {
    id: value.id,
    version: value.version,
    mode: value.mode,
    initial_order: [...value.initial_order],
    picks: value.picks.map(({ team, player }) => ({ team, player })),
  };
}

function sameSimulation(left: DraftSimulation, right: DraftSimulation): boolean {
  return left.id === right.id
    && left.version === right.version
    && left.mode === right.mode
    && JSON.stringify(left.initial_order) === JSON.stringify(right.initial_order)
    && JSON.stringify(left.picks) === JSON.stringify(right.picks);
}

async function requestJson(
  endpoint: string,
  init: RequestInit,
  signal: AbortSignal | undefined,
  request: typeof fetch,
): Promise<unknown> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, REQUEST_TIMEOUT_MS);
  try {
    if (controller.signal.aborted) throw new Error("aborted");
    const response = await request(`${DEFAULT_SUPABASE_CONFIG.url}/rest/v1/${endpoint}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: DEFAULT_SUPABASE_CONFIG.publishableKey,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    if (!response.ok) throw new Error("request failed");
    return await response.json();
  } catch {
    throw new Error("Draft request failed");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export async function saveSimulation(
  simulation: unknown,
  session: PortalSession | null = readPortalSession(),
  signal?: AbortSignal,
  request: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<DraftSimulation> {
  if (!isValidSimulation(simulation)) throw new Error("Invalid draft simulation");
  const payload = publicSimulation(simulation as DraftSimulation);
  const authenticated = Boolean(session?.access_token && session.user?.id);
  const body = authenticated ? { ...payload, user_id: session!.user!.id } : payload;
  const response = await requestJson("cj7_simulations?on_conflict=id", {
    method: "POST",
    headers: {
      Prefer: "resolution=ignore-duplicates,return=representation",
      ...(authenticated ? { Authorization: `Bearer ${session!.access_token}` } : {}),
    },
    body: JSON.stringify(body),
  }, signal, request);
  if (!Array.isArray(response) || response.length > 1) throw new Error("Invalid draft response");
  if (response.length === 0) return payload;
  const stored = response[0];
  if (!isValidSimulation(stored) || !sameSimulation(stored as DraftSimulation, payload)) throw new Error("Invalid draft response");
  return publicSimulation(stored as DraftSimulation);
}

export async function loadSimulation(
  id: string,
  signal?: AbortSignal,
  request: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<DraftSimulation> {
  try { simulationIdToToken(id); } catch { throw new Error("Invalid simulation ID"); }
  const response = await requestJson(`cj7_simulations?id=eq.${id}&select=${SELECT}&limit=1`, {
    method: "GET",
  }, signal, request);
  if (!Array.isArray(response) || response.length !== 1) throw new Error("Invalid draft response");
  const simulation = response[0];
  if (!isValidSimulation(simulation) || simulation.id !== id) throw new Error("Invalid draft response");
  return publicSimulation(simulation as DraftSimulation);
}
