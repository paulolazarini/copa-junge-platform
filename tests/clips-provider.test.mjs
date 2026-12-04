import assert from "node:assert/strict";
import test from "node:test";
import { clipEmbed, hasLocalVideo } from "../src/lib/clips/embed.ts";

const driveUrl = "https://drive.google.com/file/d/DRIVE123/preview";
const youtubeUrl = /^https:\/\/www\.youtube-nocookie\.com\/embed\/YT123456789\?/;

test("destaque de mapa prefere YouTube quando os dois provedores existem", () => {
  const clip = { isMapHighlight: true, youtubeVideoId: "YT123456789", driveFileId: "DRIVE123" };
  assert.match(clipEmbed(clip), youtubeUrl);
  assert.equal(clipEmbed(clip), "https://www.youtube-nocookie.com/embed/YT123456789?autoplay=1&rel=0&modestbranding=1");
});

test("destaque de mapa marca type map_highlight e usa YouTube", () => {
  const clip = { type: "map_highlight", videoId: "YT123456789", driveFileId: "DRIVE123", startSeconds: 42 };
  assert.equal(clipEmbed(clip), "https://www.youtube-nocookie.com/embed/YT123456789?autoplay=1&rel=0&modestbranding=1&start=42");
});

test("destaque de mapa cai no Drive quando não há YouTube", () => {
  const clip = { useCase: "MAP_HIGHLIGHT", driveFileId: "DRIVE123", startSeconds: 10 };
  assert.equal(clipEmbed(clip), `${driveUrl}?t=10`);
});

test("clipe individual prefere Drive quando os dois provedores existem", () => {
  const clip = { youtubeVideoId: "YT123456789", driveFileId: "DRIVE123", useCase: "3K" };
  assert.equal(clipEmbed(clip), driveUrl);
});

test("clipe individual cai no YouTube quando não há Drive", () => {
  const clip = { youtubeVideoId: "YT123456789", startTime: 12, endTime: 30, useCase: "4K" };
  assert.equal(clipEmbed(clip), "https://www.youtube-nocookie.com/embed/YT123456789?autoplay=1&rel=0&modestbranding=1&start=12&end=30");
});

test("link do YouTube no clipUrl segue a mesma preferência por tipo", () => {
  const url = "https://www.youtube.com/watch?v=YT123456789&t=15";
  assert.match(clipEmbed({ clipUrl: url, isMapHighlight: true }), youtubeUrl);
  assert.match(clipEmbed({ clipUrl: url, driveFileId: "DRIVE123" }), /^https:\/\/drive\.google\.com/);
});

test("arquivo local só aparece sem provedor externo", () => {
  const local = { localVideoUrl: "/api/video/abc", clipUrl: "/api/video/abc" };
  assert.equal(hasLocalVideo(local), true);
  assert.equal(clipEmbed(local), "/api/video/abc?autoplay=true");
  assert.equal(hasLocalVideo({ ...local, isMapHighlight: true }), true);
  assert.equal(hasLocalVideo({ ...local, youtubeVideoId: "YT123456789" }), false);
  assert.equal(hasLocalVideo({ ...local, driveFileId: "DRIVE123" }), false);
});

test("link do YouTube no clipUrl impede o player local", () => {
  const clip = { localVideoUrl: "/api/video/abc", clipUrl: "https://youtu.be/YT123456789" };
  assert.equal(hasLocalVideo(clip), false);
  assert.match(clipEmbed(clip), youtubeUrl);
});
