import assert from "node:assert/strict";
import test from "node:test";
import { loadCjClipsCatalog, mergeCatalogIntoHistory, resetCjClipsCache } from "../modules/cj-clips.mjs";

function history() {
  return {
    editions: {
      cj7: {
        matches: [{
          id: "r1-1",
          faceitRoomId: "room-1",
          clips: [{
            id: "old",
            videoId: "YTOLDVID11",
            youtubeVideoId: "YTOLDVID11",
            localVideoUrl: "/api/video/old",
            startTime: 10,
            endTime: 20,
            startSeconds: 10,
            endSeconds: 20,
            useCase: "3K",
            killCount: 3,
            eventType: "3K",
            map: "de_nuke",
          }, {
            id: "stay",
            videoId: "YTSTAYVID11",
            clipTitle: "fica",
          }],
          mapHighlights: [{
            id: "r1-1-map0",
            videoId: "YTHIGHLIGHT",
            title: "Melhores",
            startSeconds: 840,
          }],
        }],
      },
    },
  };
}

const catalog = {
  schemaVersion: 1,
  clips: [
    {
      id: "old",
      siteMatchId: "r1-1",
      driveFileId: "DRIVEOLD",
      map: "de_anubis",
      eventType: "9K",
      updatedAt: "2026-10-27T00:00:00.000Z",
    },
    {
      id: "new",
      siteMatchId: "r1-1",
      driveFileId: "DRIVENEW",
      round: 4,
      eventType: "4K",
      killCount: 4,
      nickname: "Cissuu",
      clipTitle: "4K R4 - Cissuu",
      map: "de_anubis",
      updatedAt: "2026-10-27T00:00:00.000Z",
    },
    { id: "ghost", siteMatchId: "nao-existe", driveFileId: "DRIVEGHOST" },
  ],
  mapHighlights: [
    {
      id: "r1-1-map0",
      siteMatchId: "r1-1",
      youtubeVideoId: "YTHIGHLIGHT",
      youtubeUrl: "https://www.youtube.com/watch?v=YTHIGHLIGHT",
      driveFileId: "DRIVEHL",
      title: "Melhores Momentos",
      updatedAt: "2026-10-27T00:00:00.000Z",
    },
    { id: "r9-map0", siteMatchId: "sumiu", youtubeVideoId: "YTNOMATCH11" },
  ],
};

test("clipe novo entra na partida e o desconhecido fica de fora", () => {
  const data = mergeCatalogIntoHistory(history(), catalog);
  const clips = data.editions.cj7.matches[0].clips;
  assert.deepEqual(clips.map((clip) => clip.id), ["old", "stay", "new"]);
  const created = clips.find((clip) => clip.id === "new");
  assert.equal(created.matchId, "r1-1");
  assert.equal(created.faceitRoomId, "room-1");
  assert.equal(created.useCase, "INDIVIDUAL_CLIP");
  assert.equal(created.isMapHighlight, false);
  assert.equal(created.driveFileId, "DRIVENEW");
  assert.equal(created.videoUrl, "https://drive.google.com/file/d/DRIVENEW/view");
});

test("YouTube vira Drive sem apagar o fallback nem o clipe ausente", () => {
  const clips = mergeCatalogIntoHistory(history(), catalog).editions.cj7.matches[0].clips;
  const old = clips.find((clip) => clip.id === "old");
  assert.equal(old.driveFileId, "DRIVEOLD");
  assert.equal(old.videoProvider, "drive");
  assert.equal(old.startTime, 0);
  assert.equal(old.endTime, 0);
  assert.equal(old.localVideoUrl, undefined);
  assert.equal(old.youtubeVideoId, "YTOLDVID11");
  assert.equal(old.map, "de_nuke");
  assert.equal(old.useCase, "3K");
  assert.equal(old.eventType, "3K");
  assert.equal(clips.find((clip) => clip.id === "stay").clipTitle, "fica");
});

test("destaque mantém YouTube e o Drive só como fallback", () => {
  const hl = mergeCatalogIntoHistory(history(), catalog).editions.cj7.matches[0].mapHighlights[0];
  assert.equal(hl.videoId, "YTHIGHLIGHT");
  assert.equal(hl.videoProvider, "youtube");
  assert.equal(hl.driveFileId, "DRIVEHL");
  assert.equal(hl.startSeconds, 840);
  assert.equal(hl.videoUrl, "https://www.youtube.com/watch?v=YTHIGHLIGHT");
});

test("schemaVersion desconhecida e merge repetido não mudam o resultado", () => {
  const once = mergeCatalogIntoHistory(history(), catalog);
  const twice = mergeCatalogIntoHistory(structuredClone(once), catalog);
  assert.deepEqual(twice, once);
  const blocked = history();
  const snapshot = structuredClone(blocked);
  assert.equal(mergeCatalogIntoHistory(blocked, { schemaVersion: 2, clips: catalog.clips }), blocked);
  assert.deepEqual(blocked, snapshot);
});

function jsonResponse(body, status = 200) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  };
}

test("proxy 204 desliga o overlay e não chama o catálogo direto", async () => {
  resetCjClipsCache();
  const calls = [];
  const data = await loadCjClipsCatalog({
    useProxy: true,
    now: () => 1_000,
    fetchImpl: async (url) => {
      calls.push(url);
      return { status: 204, ok: false, json: async () => ({}) };
    },
  });
  assert.equal(data, null);
  assert.deepEqual(calls, ["/api/clips-catalog"]);
});

test("proxy 502 cai no catálogo direto; schema 2 e rede viram null", async () => {
  resetCjClipsCache();
  const calls = [];
  const data = await loadCjClipsCatalog({
    useProxy: true,
    now: () => 5_000,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.startsWith("/api/")) return jsonResponse({ error: "down" }, 502);
      return jsonResponse(catalog);
    },
  });
  assert.equal(data.schemaVersion, 1);
  assert.equal(calls.length, 2);

  resetCjClipsCache();
  const rejected = await loadCjClipsCatalog({
    useProxy: false,
    now: () => 9_000,
    fetchImpl: async () => jsonResponse({ schemaVersion: 2, clips: [] }),
  });
  assert.equal(rejected, null);

  resetCjClipsCache();
  const offline = await loadCjClipsCatalog({
    useProxy: false,
    now: () => 20_000,
    fetchImpl: async () => { throw new Error("offline"); },
  });
  assert.equal(offline, null);
});
