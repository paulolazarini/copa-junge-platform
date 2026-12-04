import assert from "node:assert/strict";
import test from "node:test";
import { selectOfficialClips } from "../src/lib/partidas/official-clips.ts";

const official = new Set(["1-official"]);
const clip = { id: "clip-1", clipUrl: "https://allstar.gg/iframe?clip=clip-1" };

test("accepts only network-backed clips attached to an official CJ7 FACEIT room", () => {
  const selected = selectOfficialClips({ source: "cache", cachedSource: "network", season: "COPA_JUNGE_7", matches: [
    { matchId: "1-foreign", clips: [clip] },
    { matchId: "1-official", clips: [clip] },
  ] }, official);
  assert.equal(selected.status, "ready");
  assert.deepEqual(selected.clips.map(({ id, matchId }) => ({ id, matchId })), [{ id: "clip-1", matchId: "1-official" }]);
});

test("fails closed for mock, wrong-season, malformed, or untrusted clip URLs", () => {
  for (const response of [
    { source: "mock_fallback", season: "COPA_JUNGE_7", matches: [] },
    { source: "network", data: { source: "mock_fallback" }, season: "COPA_JUNGE_7", matches: [] },
    { source: "network", provenance: "mock_fallback", season: "COPA_JUNGE_7", matches: [] },
    { source: "network", season: "COPA_JUNGE_6", matches: [] },
    { source: "network", season: "COPA_JUNGE_7", matches: [{ matchId: "1-official" }] },
    { source: "network", season: "COPA_JUNGE_7", matches: [{ matchId: "1-official", clips: [{ ...clip, clipUrl: "https://example.com/fake" }] }] },
  ]) assert.equal(selectOfficialClips(response, official).status, "error");
});

test("distinguishes a trusted empty response from an unavailable response", () => {
  assert.deepEqual(selectOfficialClips({ source: "network", season: "COPA_JUNGE_7", matches: [] }, official), { status: "empty", clips: [] });
});
