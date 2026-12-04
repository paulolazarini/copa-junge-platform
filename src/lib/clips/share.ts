/**
 * Link público de um clipe: /c/<id> abre o player no site.
 * O objeto devolvido segue o mesmo formato que Partidas e a sala de partida
 * já passam para clipEmbed.
 */
export const CLIP_SITE_ORIGIN = "https://www.copajunge.games";

export type SharedClip = Record<string, unknown>;

const TEAM_NAMES: Record<string, string> = {
  lbasqueira: "PINA",
  jubalecsttv: "NATUS VINTCHERE",
  imb4: "SEMXOCAH",
  iagolas: "GNUS GLADIATORS",
  umone1: "LUMINOIA",
  daftzera: "REFLUXO",
};

const teamName = (value: unknown) => {
  const raw = String(value || "");
  return TEAM_NAMES[raw.toLowerCase()] || raw;
};

export function clipSharePath(id: string) {
  return `/c/${encodeURIComponent(id)}`;
}

export function clipShareUrl(id: string, origin = CLIP_SITE_ORIGIN) {
  return `${origin.replace(/\/$/, "")}${clipSharePath(id)}`;
}

export function clipShareTitle(clip: SharedClip) {
  const title = String(clip.clipTitle || "").trim();
  if (title) return title;
  if (clip.isMapHighlight) return "Melhores momentos";
  const who = String(clip.nickname || "Jogador");
  const event = String(clip.eventType || "Jogada");
  return `${event} · ${who}`;
}

function mapThumb(map: unknown) {
  const raw = String(map || "de_anubis");
  const key = raw.toLowerCase().startsWith("de_") ? raw.toLowerCase() : `de_${raw.toLowerCase()}`;
  return `/assets/maps/bgs/${key}.jpg`;
}

function normalizeHighlight(hl: SharedClip, match: SharedClip): SharedClip {
  const videoId = String(hl.videoId || "");
  return {
    id: hl.id,
    matchId: match.id || match.faceitRoomId || "",
    clipTitle: hl.title,
    thumbUrl: hl.thumbUrl || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : mapThumb(hl.mapName)),
    clipUrl: hl.videoUrl,
    youtubeVideoId: videoId,
    driveFileId: hl.driveFileId,
    startSeconds: hl.startSeconds,
    startTime: hl.startSeconds,
    nickname: `${teamName(match.teamA)} vs ${teamName(match.teamB)}`,
    clipsCount: hl.clipsCount,
    useCase: "MAP_HIGHLIGHT",
    isMapHighlight: true,
    map: hl.mapName,
  };
}

function normalizeIndividual(ic: SharedClip, match: SharedClip): SharedClip {
  const videoId = String(ic.videoId || ic.youtubeVideoId || "");
  return {
    id: ic.id,
    matchId: match.faceitRoomId || match.id || "",
    clipTitle: ic.clipTitle || `${ic.eventType || "Destaque"} R${ic.round} - ${ic.nickname || ic.player}`,
    thumbUrl: ic.thumbUrl || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : mapThumb(ic.map)),
    clipUrl: ic.videoUrl || ic.clipUrl,
    localVideoUrl: ic.localVideoUrl,
    youtubeVideoId: videoId,
    driveFileId: ic.driveFileId,
    nickname: ic.nickname || ic.player,
    playerId: ic.playerId,
    killCount: ic.killCount || ic.kills,
    round: ic.round,
    startTime: ic.startTime,
    startSeconds: ic.startSeconds,
    endTime: ic.endTime,
    endSeconds: ic.endSeconds,
    clipLength: ic.clipLength,
    useCase: ic.useCase || ic.eventType || "INDIVIDUAL_CLIP",
    eventType: ic.eventType || (ic.killCount ? `${ic.killCount}K` : undefined),
    isMapHighlight: false,
    map: ic.map,
  };
}

type History = { editions?: Record<string, { matches?: SharedClip[] }> };

function eachClip(history: History, visit: (clip: SharedClip) => void) {
  for (const edition of Object.values(history?.editions || {})) {
    for (const match of edition?.matches || []) {
      for (const hl of (match.mapHighlights as SharedClip[] | undefined) || []) visit(normalizeHighlight(hl, match));
      for (const ic of (match.clips as SharedClip[] | undefined) || []) visit(normalizeIndividual(ic, match));
    }
  }
}

export function findSharedClip(history: History, id: string): SharedClip | null {
  const want = String(id || "");
  if (!want) return null;
  let found: SharedClip | null = null;
  eachClip(history, (clip) => {
    if (!found && clip.id === want) found = clip;
  });
  return found;
}

export function listSharedClipIds(history: History): string[] {
  const ids: string[] = [];
  eachClip(history, (clip) => {
    if (typeof clip.id === "string" && clip.id) ids.push(clip.id);
  });
  return ids;
}
