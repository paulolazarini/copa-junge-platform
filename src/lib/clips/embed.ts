/**
 * Escolha do provedor de vídeo por tipo de clipe.
 *
 * Regra do produto: melhores momentos (destaque de mapa) preferem YouTube;
 * clipes individuais preferem Google Drive. O outro provedor entra como
 * fallback, e o arquivo local fica por último porque `/api/video/*` não
 * existe no deploy.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Clip = Record<string, any>;

export const isMapHighlightClip = (c: Clip) =>
  Boolean(c.isMapHighlight || c.useCase === "MAP_HIGHLIGHT" || c.type === "map_highlight");

const startSeconds = (c: Clip) => {
  const n = Number(c.startTime ?? c.startSeconds ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

const endSeconds = (c: Clip, start: number) => {
  const raw = c.endTime ?? c.endSeconds;
  if (raw != null) {
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.ceil(n);
  }
  const len = Number(c.clipLength);
  return Math.ceil(start + (Number.isFinite(len) && len > 0 ? len : 25));
};

const youtubeFromUrl = (c: Clip) => {
  const m = String(c.clipUrl || "").match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return m ? m[1] : "";
};

const urlStart = (c: Clip) => {
  const m = String(c.clipUrl || "").match(/[?&]t=(\d+)/);
  return m ? Number(m[1]) : 0;
};

export function youtubeEmbed(c: Clip): string {
  const vid = String(c.youtubeVideoId || c.videoId || youtubeFromUrl(c) || "");
  if (!vid) return "";
  const start = startSeconds(c) || urlStart(c);
  const params = "autoplay=1&rel=0&modestbranding=1";
  if (isMapHighlightClip(c)) {
    return `https://www.youtube-nocookie.com/embed/${vid}?${params}${start > 0 ? `&start=${start}` : ""}`;
  }
  const end = endSeconds(c, start);
  return `https://www.youtube-nocookie.com/embed/${vid}?${params}&start=${start}${end > start ? `&end=${end}` : ""}`;
}

export function driveEmbed(c: Clip): string {
  const id = String(c.driveFileId || "");
  if (!id) return "";
  const start = startSeconds(c);
  return `https://drive.google.com/file/d/${id}/preview${start > 0 ? `?t=${start}` : ""}`;
}

function otherEmbed(c: Clip): string {
  const url = String(c.clipUrl || "");
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/")) {
    let u = url;
    if (!u.includes("autoplay=true")) u += (u.includes("?") ? "&" : "?") + "autoplay=true";
    return u;
  }
  if (c.id && /^[a-f0-9]{24}$/i.test(String(c.id))) {
    return `https://allstar.gg/iframe?clip=${c.id}&known=false&platform=COPAJUNGE&autoplay=true`;
  }
  return "";
}

export function clipEmbed(c: Clip): string {
  const youtube = youtubeEmbed(c);
  const drive = driveEmbed(c);
  return isMapHighlightClip(c)
    ? youtube || drive || otherEmbed(c)
    : drive || youtube || otherEmbed(c);
}

/**
 * Só usa o player nativo quando não há Drive nem YouTube (ID ou link):
 * sem provedor externo, `localVideoUrl` sozinho vira <video> preto (404).
 */
export const hasLocalVideo = (c: Clip) =>
  !c.driveFileId &&
  !(c.youtubeVideoId || c.videoId) &&
  !youtubeFromUrl(c) &&
  Boolean(c.localVideoUrl || (c.clipUrl && (c.clipUrl.endsWith(".mp4") || c.clipUrl.includes("/api/video/"))));
