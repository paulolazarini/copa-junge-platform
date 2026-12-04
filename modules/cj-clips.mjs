/**
 * Overlay do catálogo CJ Clips (schemaVersion 1) sobre o histórico local.
 * Falha do catálogo devolve null e não apaga nada. O player em
 * src/lib/clips/embed.ts continua dono da precedência.
 */
export const CJ_CLIPS_CATALOG_URL = "https://clips.copajunge.games/api/public/catalog?season=COPA_JUNGE_7";
export const CJ_CLIPS_PROXY_URL = "/api/clips-catalog";

const CACHE_MS = 300_000;
const NEGATIVE_MS = 60_000;
let cache = { at: 0, data: null, negativeUntil: 0 };

export function resetCjClipsCache() {
  cache = { at: 0, data: null, negativeUntil: 0 };
}

function driveUrls(fileId, clip) {
  return {
    driveUrl: clip.driveUrl || `https://drive.google.com/file/d/${fileId}/view`,
    drivePreviewUrl: clip.drivePreviewUrl || `https://drive.google.com/file/d/${fileId}/preview`,
  };
}

function applyClip(match, clip) {
  const fileId = clip?.driveFileId;
  if (!clip?.id || !fileId) return;
  const clips = match.clips || (match.clips = []);
  const existing = clips.find((item) => item.id === clip.id);
  const urls = driveUrls(fileId, clip);
  const next = {
    ...(existing || {}),
    id: clip.id,
    matchId: existing?.matchId || match.id,
    faceitRoomId: existing?.faceitRoomId || match.faceitRoomId,
    round: existing?.round ?? clip.round,
    eventType: existing?.eventType || clip.eventType,
    killCount: existing?.killCount ?? clip.killCount,
    nickname: existing?.nickname || clip.nickname,
    playerId: existing?.playerId || clip.playerId,
    map: existing?.map || clip.map,
    mapDisplayName: existing?.mapDisplayName,
    clipTitle: existing?.clipTitle || clip.clipTitle,
    clipLength: clip.clipLength ?? existing?.clipLength,
    useCase: existing?.useCase || "INDIVIDUAL_CLIP",
    isMapHighlight: false,
    driveFileId: fileId,
    driveUrl: urls.driveUrl,
    drivePreviewUrl: urls.drivePreviewUrl,
    thumbUrl: clip.thumbUrl || existing?.thumbUrl,
    videoUrl: urls.driveUrl,
    clipUrl: urls.driveUrl,
    videoProvider: "drive",
    publishedVia: "drive",
    startSeconds: 0,
    startTime: 0,
    endSeconds: 0,
    endTime: 0,
    catalogSyncedAt: clip.updatedAt || clip.publishedAt || existing?.catalogSyncedAt,
  };
  delete next.localVideoUrl;
  if (existing) {
    Object.assign(existing, next);
    delete existing.localVideoUrl;
  } else {
    clips.push(next);
  }
}

function applyHighlight(match, hl) {
  if (!hl?.id) return;
  const list = match.mapHighlights || (match.mapHighlights = []);
  const existing = list.find((item) => item.id === hl.id);
  const youtubeId = hl.youtubeVideoId || existing?.youtubeVideoId || existing?.videoId || "";
  const driveId = hl.driveFileId || existing?.driveFileId || "";
  const urls = driveId ? driveUrls(driveId, hl) : { driveUrl: existing?.driveUrl, drivePreviewUrl: existing?.drivePreviewUrl };
  const youtubeUrl = hl.youtubeUrl || existing?.videoUrl;
  const next = {
    ...(existing || {}),
    id: hl.id,
    mapIndex: hl.mapIndex ?? existing?.mapIndex,
    mapName: existing?.mapName || hl.map,
    name: existing?.name,
    title: hl.title || existing?.title,
    clipsCount: hl.clipsCount ?? existing?.clipsCount,
    scoreA: hl.scoreA ?? existing?.scoreA,
    scoreB: hl.scoreB ?? existing?.scoreB,
    thumbUrl: hl.thumbUrl || existing?.thumbUrl,
    videoId: youtubeId || existing?.videoId,
    youtubeVideoId: youtubeId || existing?.youtubeVideoId,
    videoUrl: youtubeId ? (youtubeUrl || existing?.videoUrl) : (urls.driveUrl || existing?.videoUrl),
    videoProvider: youtubeId ? "youtube" : (driveId ? "drive" : existing?.videoProvider),
    catalogSyncedAt: hl.updatedAt || hl.publishedAt || existing?.catalogSyncedAt,
  };
  if (driveId) {
    next.driveFileId = driveId;
    next.driveUrl = urls.driveUrl;
    next.drivePreviewUrl = urls.drivePreviewUrl;
  }
  if (existing) Object.assign(existing, next);
  else list.push(next);
}

export function mergeCatalogIntoHistory(history, catalog) {
  if (!history || !catalog || catalog.schemaVersion !== 1) return history;
  const matches = history?.editions?.cj7?.matches || [];
  const bySiteId = new Map(matches.map((match) => [String(match.id), match]));
  for (const clip of catalog.clips || []) {
    const match = bySiteId.get(String(clip.siteMatchId));
    if (match) applyClip(match, clip);
  }
  for (const hl of catalog.mapHighlights || []) {
    const match = bySiteId.get(String(hl.siteMatchId));
    if (match) applyHighlight(match, hl);
  }
  return history;
}

async function readCatalog(res) {
  if (!res || res.status === 204 || !res.ok) return null;
  const data = await res.json();
  return data?.schemaVersion === 1 ? data : null;
}

export async function loadCjClipsCatalog({
  maxAgeMs = CACHE_MS,
  timeoutMs = 3000,
  fetchImpl = fetch,
  now = Date.now,
  useProxy = typeof globalThis.window !== "undefined",
  proxyUrl = CJ_CLIPS_PROXY_URL,
  directUrl = CJ_CLIPS_CATALOG_URL,
} = {}) {
  const at = now();
  if (cache.data && at - cache.at < maxAgeMs) return cache.data;
  if (!cache.data && cache.negativeUntil > at) return null;
  const pull = async (url) => {
    const res = await fetchImpl(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res;
  };
  try {
    if (useProxy) {
      const proxied = await pull(proxyUrl);
      if (proxied.status === 204) {
        cache = { at: 0, data: null, negativeUntil: at + NEGATIVE_MS };
        return null;
      }
      const fromProxy = await readCatalog(proxied);
      if (fromProxy) {
        cache = { at, data: fromProxy, negativeUntil: 0 };
        return fromProxy;
      }
    }
    const direct = await readCatalog(await pull(directUrl));
    if (!direct) {
      cache = { at: 0, data: null, negativeUntil: at + NEGATIVE_MS };
      return null;
    }
    cache = { at, data: direct, negativeUntil: 0 };
    return direct;
  } catch {
    cache = { at: 0, data: null, negativeUntil: at + NEGATIVE_MS };
    return null;
  }
}
