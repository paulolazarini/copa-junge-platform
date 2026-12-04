import { buildBoard, overlayMaps } from "./aggregate.mjs";

export const SITESTATS_URL = "https://ofutztjbepyurgcvhegn.supabase.co";
export const SITESTATS_KEY = "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0";
export const CLOUDFLARE_PAGES_SEED = "https://clutch-board-cs2.pages.dev/seed.json";

function mergeRow(row) {
  const seed = row?.seed;
  if (!seed || typeof seed !== "object") return null;
  const details = row.details && typeof row.details === "object" ? row.details : {};
  return { ...seed, ...details, sourceFile: seed.sourceFile };
}

export async function loadBoardInBrowser(fetchImpl = globalThis.fetch) {
  let seedMaps = [];
  try {
    const bundled = await fetchImpl("/data/rating-leo-seed.json");
    if (bundled.ok) {
      const json = await bundled.json();
      seedMaps = Array.isArray(json) ? json : [];
    }
  } catch {
    seedMaps = [];
  }

  let remoteMaps = [];
  try {
    const response = await fetchImpl(
      `${SITESTATS_URL}/rest/v1/sitestats_maps?select=seed,details&order=updated_at.asc`,
      { headers: { apikey: SITESTATS_KEY, Authorization: `Bearer ${SITESTATS_KEY}`, Accept: "application/json" } },
    );
    if (response.ok) {
      const rows = await response.json();
      remoteMaps = Array.isArray(rows) ? rows.map(mergeRow).filter(Boolean) : [];
    }
  } catch {
    remoteMaps = [];
  }

  let liveCloudflareMaps = [];
  try {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
    const cfRes = await fetchImpl(CLOUDFLARE_PAGES_SEED, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (timeoutId) clearTimeout(timeoutId);
    if (cfRes.ok) {
      const json = await cfRes.json();
      liveCloudflareMaps = Array.isArray(json) ? json : [];
    }
  } catch {
    liveCloudflareMaps = [];
  }

  const mergedSeed = overlayMaps(seedMaps, liveCloudflareMaps);
  return buildBoard(overlayMaps(mergedSeed, remoteMaps));
}
