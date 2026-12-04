"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { load, type Any } from "@/lib/legacy/runtime";
import { ClipCard, clipEmbed, hasLocalVideo } from "@/components/match/MatchRoom";
import { ClipShareBar } from "@/components/clips/ClipShare";
import { loadCjClipsCatalog, mergeCatalogIntoHistory } from "../../../modules/cj-clips.mjs";
import { Modal } from "@/components/ui/cj";
import { selectOfficialClips } from "@/lib/partidas/official-clips";

const PICKEM_CONFIG = { url: "https://ofutztjbepyurgcvhegn.supabase.co", publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0" };
const percent = (v: number) => new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v);
const decimal = (v: number) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

type OddsState = { status: "loading" | "ok" | "error"; byId: Map<string, Any> };
const OddsCtx = createContext<OddsState>({ status: "loading", byId: new Map() });

/** Mesma fonte do legado (modules/cj7-agenda-odds.js): pickem.loadPublicGroupVotes + calculateCommunityOdds. Só leitura. */
export function OddsProvider({ matches, children }: { matches: Any[]; children: React.ReactNode }) {
  const [state, setState] = useState<OddsState>({ status: "loading", byId: new Map() });
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [{ createPickemClient }, { calculateCommunityOdds }] = await Promise.all([load("/services/pickem.js"), load("/modules/cj7-community-odds.mjs")]);
        const entries = await createPickemClient(PICKEM_CONFIG).loadPublicGroupVotes();
        const results: Any[] = calculateCommunityOdds(entries, matches);
        if (alive) setState({ status: "ok", byId: new Map(results.map((r) => [r.matchId, r])) });
      } catch { if (alive) setState({ status: "error", byId: new Map() }); }
    })();
    return () => { alive = false; };
  }, [matches]);
  return <OddsCtx.Provider value={state}>{children}</OddsCtx.Provider>;
}

function Row({ label, sr, o }: { label: string; sr: string; o: Any }) {
  return (
    <li className="flex flex-col items-center rounded-lg bg-[#151521] px-2 py-1.5">
      <span className="sr-only">{sr}</span>
      <span aria-hidden="true" className="text-[11px] text-[#9CA3AF]">{label}</span>
      {o.votes ? <><strong className="text-[13px] text-white">{percent(o.share)}</strong><small className="text-[11px] text-[var(--text-secondary)]">{decimal(o.decimalOdds)}</small></> : <strong className="text-[12px] text-[var(--text-secondary)]">Sem votos</strong>}
    </li>
  );
}

export function MatchOdds({ matchId, homeName, awayName }: { matchId: string; homeName: string; awayName: string }) {
  const { status, byId } = useContext(OddsCtx);
  const r = byId.get(matchId);
  return (
    <div data-cj7-odds={matchId} className="flex flex-col gap-1.5 border-t border-[#2D2D3D] pt-2">
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Palpite da comunidade</span>
      {status === "loading" ? <p className="text-[12px] text-[var(--text-secondary)]">Carregando votos…</p>
        : status === "error" ? <p className="text-[12px] text-[var(--text-secondary)]">Não foi possível confirmar a votação; odds indisponíveis.</p>
        : !r?.totalVotes ? <p className="text-[12px] text-[var(--text-secondary)]">Sem votos válidos neste confronto.</p>
        : <>
            <span className="text-[12px] text-[#9CA3AF]">{r.totalVotes} {r.totalVotes === 1 ? "voto válido" : "votos válidos"}</span>
            <ul className="grid grid-cols-3 gap-1.5 text-center">
              <Row label="Vitória" sr={`Vitória de ${homeName}`} o={r.outcomes.home} />
              <Row label="Empate" sr="Empate" o={r.outcomes.draw} />
              <Row label="Vitória" sr={`Vitória de ${awayName}`} o={r.outcomes.away} />
            </ul>
          </>}
    </div>
  );
}

export function PartidasClips({ officialRoomIds }: { officialRoomIds: string[] }) {
  const [result, setResult] = useState<{ status: "loading" | "ready" | "empty" | "error"; clips: Any[] }>({ status: "loading", clips: [] });
  const [open, setOpen] = useState<Any>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const hRes = await fetch("/data/copa-junge-history.json");
        if (hRes.ok) {
          let hData = await hRes.json();
          const catalog = await loadCjClipsCatalog();
          if (catalog) hData = mergeCatalogIntoHistory(hData, catalog);
          const matches = hData?.editions?.cj7?.matches || [];
          const plays: Any[] = [];
          for (const m of matches) {
            for (const ic of m.clips || []) {
              if (ic.isMapHighlight || ic.useCase === "MAP_HIGHLIGHT" || ic.type === "map_highlight") continue;
              plays.push({
                id: ic.id,
                matchId: m.faceitRoomId || m.id || "r1-1",
                clipTitle: ic.clipTitle || `${ic.eventType || "Destaque"} R${ic.round} - ${ic.nickname || ic.player}`,
                thumbUrl: ic.thumbUrl || (ic.videoId ? `https://img.youtube.com/vi/${ic.videoId}/hqdefault.jpg` : `/assets/maps/bgs/${ic.map || "de_anubis"}.jpg`),
                clipUrl: ic.videoUrl || ic.clipUrl,
                localVideoUrl: ic.localVideoUrl,
                youtubeVideoId: ic.youtubeVideoId || ic.videoId,
                driveFileId: ic.driveFileId,
                nickname: ic.nickname || ic.player,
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
              });
            }
          }
          if (plays.length && alive) {
            setResult({ status: "ready", clips: plays });
            return;
          }
        }
        const { default: api } = await load("/services/api.js");
        const res = await api.getClipsMatches("COPA_JUNGE_7");
        if (alive) setResult(selectOfficialClips(res, new Set(officialRoomIds)));
      } catch { if (alive) setResult({ status: "empty", clips: [] }); }
    })();
    return () => { alive = false; };
  }, [officialRoomIds]);
  return (
    <section aria-labelledby="partidas-clipes" className="flex flex-col gap-3" data-testid="partidas-clips">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="partidas-clipes" className="font-display text-[24px] text-white">Melhores jogadas</h2>
      </div>
      {result.status === "ready" && result.clips.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.clips.map((c) => (
            <ClipCard key={`${c.matchId}:${c.id}`} c={c} onOpen={() => setOpen(c)} />
          ))}
        </div>
      )}
      {result.status === "loading" ? <p className="text-[13px] text-[var(--text-secondary)]">Carregando clipes…</p>
        : result.status === "empty" ? <p className="text-[13px] text-[var(--text-secondary)]">Nenhum clipe associado aos confrontos disponíveis.</p>
        : result.status === "error" ? <p className="text-[13px] text-[var(--text-secondary)]" role="status">Clipes indisponíveis no momento.</p>
        : null}
      {open && (
        <Modal
          open
          onClose={() => setOpen(null)}
          title={`${open.eventType || "Destaque"} · ${open.nickname || "Jogador"} (Round ${open.round || 1} - ${open.map ? open.map.replace("de_", "").toUpperCase() : ""})`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9CA3AF]">
            <p>{open.nickname || "Jogador"}{open.map ? ` • ${open.map.replace("de_", "").toUpperCase()}` : ""}{open.killCount ? ` • ${open.killCount}K` : ""}</p>
            {open.clipLength ? (
              <span className="rounded bg-[#FF5500]/20 px-2 py-0.5 text-[11px] font-bold text-[#FF5500]">
                Lance individual ({Math.round(open.clipLength)}s)
              </span>
            ) : null}
          </div>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
            {hasLocalVideo(open) ? (
              <video
                controls
                autoPlay
                playsInline
                src={open.localVideoUrl || open.clipUrl}
                className="size-full rounded-lg bg-black object-contain"
              />
            ) : clipEmbed(open) ? (
              <iframe src={clipEmbed(open)} title={open.clipTitle || "Clipe"} allow="autoplay; fullscreen" allowFullScreen className="size-full rounded-lg border-0" />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 rounded-lg bg-[#151521] p-6 text-center text-[#9CA3AF]">
                <p className="font-semibold text-white">Vídeo em processamento</p>
                <p className="text-xs">Este clipe está sendo sincronizado e estará disponível em breve.</p>
              </div>
            )}
          </div>
          <ClipShareBar id={open.id} />
        </Modal>
      )}
    </section>
  );
}
