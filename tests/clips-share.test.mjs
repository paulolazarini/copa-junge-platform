import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { clipSharePath, clipShareUrl, findSharedClip, listSharedClipIds } from "../src/lib/clips/share.ts";

const history = JSON.parse(readFileSync(new URL("../data/copa-junge-history.json", import.meta.url)));

test("link do clipe aponta para a página do player", () => {
  assert.equal(clipSharePath("6060c0a4993fb413"), "/c/6060c0a4993fb413");
  assert.equal(clipShareUrl("r2-3-map0"), "https://www.copajunge.games/c/r2-3-map0");
});

test("encontra jogada individual e destaque pelo id", () => {
  const play = findSharedClip(history, "6060c0a4993fb413");
  assert.equal(play.driveFileId, "111mFDx9XwbMQZq4f9e9FqtsaK5gMjFWB");
  assert.equal(play.isMapHighlight, false);
  assert.equal(play.youtubeVideoId, "");

  const highlight = findSharedClip(history, "r2-3-map0");
  assert.equal(highlight.isMapHighlight, true);
  assert.equal(highlight.youtubeVideoId, "");
  assert.equal(highlight.driveFileId, "12wHv6TdlDYXKmw9odP5OFarp8pUnnUzl");
  assert.match(String(highlight.clipTitle), /SEMXOCAH vs PINA/);
});

test("id ausente não devolve outro clipe", () => {
  assert.equal(findSharedClip(history, ""), null);
  assert.equal(findSharedClip(history, "nao-existe"), null);
});

test("a lista de links cobre jogadas e melhores momentos", () => {
  const ids = listSharedClipIds(history);
  assert.ok(ids.includes("6060c0a4993fb413"));
  assert.ok(ids.includes("r2-3-map0"));
  assert.equal(new Set(ids).size, ids.length);
});
