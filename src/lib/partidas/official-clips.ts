type Clip = Record<string, unknown> & { id: string; clipUrl: string; matchId: string };
type Selection = { status: "ready" | "empty" | "error"; clips: Clip[] };

const trustedUrl = (value: unknown) => {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" && (url.hostname === "allstar.gg" || url.hostname.endsWith(".allstar.gg"));
  } catch { return false; }
};

export function selectOfficialClips(response: unknown, officialRoomIds: ReadonlySet<string>): Selection {
  if (!response || typeof response !== "object") return { status: "error", clips: [] };
  const value = response as Record<string, unknown>;
  const payload = value.data && typeof value.data === "object" ? value.data as Record<string, unknown> : null;
  if ([value.source, value.provenance, payload?.source, payload?.provenance].includes("mock_fallback")) return { status: "error", clips: [] };
  const trustedSource = value.source === "network" || (value.source === "cache" && value.cachedSource === "network");
  if (!trustedSource || value.season !== "COPA_JUNGE_7" || !Array.isArray(value.matches)) return { status: "error", clips: [] };

  const clips: Clip[] = [];
  for (const entry of value.matches) {
    if (!entry || typeof entry !== "object") return { status: "error", clips: [] };
    const match = entry as Record<string, unknown>;
    if (!officialRoomIds.has(String(match.matchId))) continue;
    if (!Array.isArray(match.clips)) return { status: "error", clips: [] };
    for (const item of match.clips) {
      if (!item || typeof item !== "object") return { status: "error", clips: [] };
      const clip = item as Record<string, unknown>;
      if (typeof clip.id !== "string" || !clip.id || !trustedUrl(clip.clipUrl)) return { status: "error", clips: [] };
      clips.push({ ...clip, id: clip.id, clipUrl: String(clip.clipUrl), matchId: String(match.matchId) });
    }
  }
  return { status: clips.length ? "ready" : "empty", clips };
}
