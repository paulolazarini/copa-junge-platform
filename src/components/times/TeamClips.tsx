"use client";

import { useEffect, useState } from "react";
import { ClipCard } from "@/components/match/MatchRoom";
import type { Any } from "@/lib/legacy/runtime";
import { loadCjClipsCatalog, mergeCatalogIntoHistory } from "../../../modules/cj-clips.mjs";
import { normalizeNickname as normalize } from "../../../modules/cj7-team-analysis.mjs";
import resultsMod from "../../../modules/cj7-match-results.js";
import { CJ7_GROUP_MATCHES, teamName } from "../../../modules/pickem-core.mjs";

const Results = resultsMod as Any;
const same = (a: unknown, b: unknown) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const mapLabel = (v: unknown) => String(v || "").replace(/^de_/i, "").replace(/_/g, " ");
const niceMap = (v: unknown) => { const s = mapLabel(v); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""; };

export type TeamClipIndex = {
  status: "loading" | "ready" | "error";
  highlights: number;
  plays: number;
  byNick: Map<string, number>;
  hasByFixture: Map<string, boolean>;
  groups: { fixture: Any; highlights: Any[] }[];
  playsList: Any[];
};

const empty = (status: TeamClipIndex["status"]): TeamClipIndex => ({
  status, highlights: 0, plays: 0, byNick: new Map(), hasByFixture: new Map(), groups: [], playsList: [],
});

function historyMatch(matches: Any[], fixture: Any) {
  return matches.find((m) => m.id === fixture.id)
    || matches.find((m) => (same(m.teamA, fixture.home) && same(m.teamB, fixture.away)) || (same(m.teamA, fixture.away) && same(m.teamB, fixture.home)));
}

export function buildTeamClipIndex(history: Any, roster: Any[], teamId: string): TeamClipIndex {
  const matches = history?.editions?.cj7?.matches || [];
  const rosterNicks = new Set(roster.map((p) => normalize(p.nickname)));
  const byNick = new Map<string, number>();
  for (const nick of rosterNicks) byNick.set(nick, 0);
  const hasByFixture = new Map<string, boolean>();
  const groups: TeamClipIndex["groups"] = [];
  const playsList: Any[] = [];
  let highlights = 0;
  for (const fixture of CJ7_GROUP_MATCHES) {
    if (fixture.home !== teamId && fixture.away !== teamId) continue;
    const row = historyMatch(matches, fixture);
    const hls = (row?.mapHighlights || []).filter((hl: Any) => hl?.id);
    const clips = (row?.clips || []).filter((c: Any) => c?.id && !c.isMapHighlight && c.useCase !== "MAP_HIGHLIGHT" && c.type !== "map_highlight");
    if (hls.length) {
      highlights += hls.length;
      groups.push({ fixture, highlights: hls });
    }
    let rosterClips = 0;
    for (const clip of clips) {
      const nick = normalize(clip.nickname || clip.player);
      if (!rosterNicks.has(nick)) continue;
      rosterClips += 1;
      byNick.set(nick, (byNick.get(nick) || 0) + 1);
      playsList.push(clip);
    }
    hasByFixture.set(fixture.id, hls.length + rosterClips > 0);
  }
  const plays = playsList.length;
  return { status: "ready", highlights, plays, byNick, hasByFixture, groups, playsList };
}

export function useTeamClipIndex(roster: Any[], teamId: string): TeamClipIndex {
  const [index, setIndex] = useState<TeamClipIndex>(empty("loading"));
  const key = `${teamId}|${roster.map((p) => p.nickname).join("|")}`;
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/data/copa-junge-history.json");
        if (!res.ok) throw new Error(String(res.status));
        let history = await res.json();
        const catalog = await loadCjClipsCatalog();
        if (catalog) history = mergeCatalogIntoHistory(history, catalog);
        if (alive) setIndex(buildTeamClipIndex(history, roster, teamId));
      } catch {
        if (alive) setIndex(empty("error"));
      }
    })();
    return () => { alive = false; };
    // roster identity changes every render; the nick list is the stable key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return index;
}

function seriesLabel(team: Any, fixture: Any) {
  const opp = fixture.home === team.id ? fixture.away : fixture.home;
  const result = Results.resultForFixture(fixture);
  const score = result ? Results.seriesScore(result) : null;
  const mine = score ? (result.teamA === team.id ? score.teamA : score.teamB) : null;
  const theirs = score ? (result.teamA === team.id ? score.teamB : score.teamA) : null;
  const names = `${team.name} ${score ? `${mine}–${theirs}` : "×"} ${teamName(opp)}`;
  return `R${fixture.round} · ${names}`;
}

function playMeta(clip: Any) {
  const map = clip.mapDisplayName || niceMap(clip.map);
  return [map, clip.round ? `R${clip.round}` : ""].filter(Boolean).join(" · ");
}

function highlightCard(hl: Any): Any {
  const videoId = hl.youtubeVideoId || hl.videoId;
  return {
    ...hl,
    clipTitle: hl.title || hl.clipTitle || "Melhores momentos",
    thumbUrl: hl.thumbUrl || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : ""),
    isMapHighlight: true,
    useCase: "MAP_HIGHLIGHT",
  };
}

export function TeamClipsSection({ team, roster, index }: { team: Any; roster: Any[]; index: TeamClipIndex }) {
  const [player, setPlayer] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const q = new URLSearchParams(location.search).get("jogador");
      const hit = roster.find((p) => normalize(p.nickname) === normalize(q || ""));
      setPlayer(hit ? hit.nickname : null);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [roster]);

  const choose = (nick: string | null) => {
    setPlayer(nick);
    const url = new URL(location.href);
    if (nick) url.searchParams.set("jogador", nick);
    else url.searchParams.delete("jogador");
    url.hash = "";
    history.pushState(null, "", `${url.pathname}${url.search}`);
  };

  if (index.status === "loading") return null;
  if (index.status === "error") return null;
  const none = index.highlights + index.plays === 0;
  const selected = player ? normalize(player) : null;
  const visiblePlays = selected ? index.playsList.filter((c) => normalize(c.nickname || c.player) === selected) : index.playsList;

  return (
    <>
      {none ? <p className="text-[14px] text-[#D1D5DB]">Nenhum clipe publicado para este time.</p> : (
        <div className="flex flex-col gap-6">
          {index.groups.length > 0 && (
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-[14px] font-semibold text-white">Melhores momentos das partidas</h3>
                <p className="text-[12px] text-[#9CA3AF]">Compilação do mapa. Não é jogada de um jogador.</p>
              </div>
              {index.groups.map(({ fixture, highlights }) => (
                <div key={fixture.id} className="flex flex-col gap-2">
                  <p className="truncate text-[13px] text-[#9CA3AF]">{seriesLabel(team, fixture)}</p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {highlights.map((hl) => {
                      const card = highlightCard(hl);
                      const map = hl.name || niceMap(hl.mapName || hl.map);
                      return (
                        <ClipCard key={hl.id} c={card} href={`/c/${hl.id}`} plainBadge
                          person={<p className="mt-0.5 text-[12px] text-[#9CA3AF]">Mapa</p>}
                          meta={map || undefined} />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
          {index.plays > 0 && (
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-[14px] font-semibold text-white">Jogadas do elenco</h3>
                <p className="text-[12px] text-[#9CA3AF]">Cada card é uma jogada de um jogador.</p>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar jogadas por jogador">
                <button
                  type="button"
                  onClick={() => choose(null)}
                  className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EA5E9] ${
                    selected ? "bg-[#1F1F2E] text-[#D1D5DB] hover:text-white" : "bg-[var(--action-orange-bg,#D44400)] text-[#FFFFFF]"
                  }`}
                >
                  Todos {index.plays}
                </button>
                {roster.map((p) => {
                  const count = index.byNick.get(normalize(p.nickname)) || 0;
                  const on = selected === normalize(p.nickname);
                  return (
                    <button
                      key={p.nickname}
                      type="button"
                      onClick={() => choose(p.nickname)}
                      className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0EA5E9] ${
                        on ? "bg-[var(--action-orange-bg,#D44400)] text-[#FFFFFF]" : "bg-[#1F1F2E] text-[#D1D5DB] hover:text-white"
                      }`}
                    >
                      {p.nickname} {count}
                    </button>
                  );
                })}
              </div>
              {visiblePlays.length === 0 ? <p className="text-[14px] text-[#D1D5DB]">Nenhuma jogada de {player} publicada.</p> : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visiblePlays.map((clip) => {
                    const id = clip.playerId || clip.nickname;
                    return (
                      <ClipCard key={clip.id} c={clip} href={`/c/${clip.id}`} plainBadge meta={playMeta(clip) || undefined}
                        person={id ? (
                          <p className="mt-0.5 truncate text-[12px]"><a href={`/player?id=${encodeURIComponent(id)}`} className="font-semibold text-[#0EA5E9] hover:underline">{clip.nickname}</a></p>
                        ) : <p className="mt-0.5 text-[12px] text-[#9CA3AF]">{clip.nickname}</p>} />
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
