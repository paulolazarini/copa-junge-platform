"use client";
/**
 * /match (CJ-010) em React — paridade com o script inline de match/index.html.
 * Mesmas fontes: services/api.js (getMatchResults/getMatchStats/getClipsByMatch),
 * competition-visibility.mjs e /data/copa-junge-stream-audit.json. Somente leitura.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Card, Modal, Skel, inputCls, Select } from "@/components/ui/cj";
import { load, type Any } from "@/lib/legacy/runtime";
import { matchLookupResult, matchRouteId } from "@/lib/match-route";
import { clipEmbed, hasLocalVideo } from "@/lib/clips/embed";
import { loadCjClipsCatalog, mergeCatalogIntoHistory } from "../../../modules/cj-clips.mjs";
import { ClipShareBar } from "@/components/clips/ClipShare";
import { playerPhoto } from "@/lib/player-photo";

export { clipEmbed, hasLocalVideo } from "@/lib/clips/embed";

const MAPS: Record<string, string> = { de_ancient: "Ancient", de_anubis: "Anubis", de_dust2: "Dust II", de_inferno: "Inferno", de_mirage: "Mirage", de_nuke: "Nuke", de_overpass: "Overpass", Ancient: "Ancient", Anubis: "Anubis", "Dust II": "Dust II", Inferno: "Inferno", Mirage: "Mirage", Nuke: "Nuke", Overpass: "Overpass" };
export function formatMapName(n?: string) { if (!n) return "Competitivo"; const c = n.trim(); if (MAPS[c]) return MAPS[c]; const s = c.replace(/^(de_|cs_)/i, ""); return s.charAt(0).toUpperCase() + s.slice(1); }
export function mapAsset(n?: string) { if (!n) return "/assets/maps/bgs/de_ancient.jpg"; const c = n.toLowerCase().trim(), k = c.startsWith("de_") ? c : `de_${c}`; return ["de_ancient", "de_anubis", "de_cache", "de_dust2", "de_inferno", "de_mirage", "de_nuke"].includes(k) ? `/assets/maps/bgs/${k}.jpg` : "/assets/maps/bgs/de_ancient.jpg"; }
const fmtDate = (ts?: number) => (ts ? new Date(ts * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }) : "");
const who = (c: Any) => c.nickname || c.username || "Jogador";

type S = { kind: "loading" } | { kind: "empty" } | { kind: "missing" } | { kind: "error" } | { kind: "ready"; match: Any; clips: Any[] };

export function MatchRoom() {
  const [matches, setMatches] = useState<Any[]>([]);
  const [selected, setSelected] = useState("");
  const [league, setLeague] = useState(false);
  const [st, setSt] = useState<S>({ kind: "loading" });
  useEffect(() => {
    (async () => {
      const requested = matchRouteId(location.search, location.pathname);
      if (requested.kind === "invalid") return setSt({ kind: "missing" });
      const [{ default: api }, vis] = await Promise.all([load("/services/api.js"), load("/modules/competition-visibility.mjs")]);
      const LEAGUE = Boolean(vis.CJ_LEAGUE_PUBLIC_ENABLED); setLeague(LEAGUE);
      const q = new URLSearchParams(location.search); let id = requested.kind === "provided" ? requested.id : "";
      let list: Any[] = [];
      let resultsVerified = false;
      try {
        const rs = q.get("season"), season = LEAGUE ? "SEASON_2" : /^COPA_JUNGE_[1-7]$/.test(rs || "") ? rs : "COPA_JUNGE_7";
        const r = await api.getMatchResults(season);
        resultsVerified = LEAGUE || (r.source !== "mock_fallback" && Array.isArray(r.matches));
        if (resultsVerified) list = r.matches || [];
      } catch (e) { console.warn("Erro ao carregar matches list:", e); }
      setMatches(list);
      if (!id && list.length) id = list[0].matchId; else if (!id && LEAGUE) id = "1-67bbba8b-b6bf-45fb-9e4a-abb97c795bdb";
      setSelected(id || "");
      if (!LEAGUE) {
        if (!id) return setSt({ kind: resultsVerified ? "empty" : "error" });
        const resultsMatched = list.some((m) => m.matchId === id);
        let auditMatched = false, auditVerified = false;
        if (!resultsMatched) try {
          const r = await fetch("/data/copa-junge-stream-audit.json");
          if (r.ok) {
            auditVerified = true;
            auditMatched = (await r.json()).associations?.some((i: Any) => i.matchIds?.includes(id)) || false;
          }
        } catch { /* indisponibilidade tratada abaixo */ }
        const lookup = matchLookupResult({ resultsMatched, resultsVerified, auditMatched, auditVerified });
        if (lookup !== "found") return setSt({ kind: lookup });
      }
      const [s, c] = await Promise.allSettled([api.getMatchStats(id), api.getClipsByMatch(id)]);
      if (s.status === "rejected" || (!LEAGUE && s.value?.source === "mock_fallback")) return setSt({ kind: "error" });
      const match = s.value?.match;
      let clips = c.status === "fulfilled" && (LEAGUE || c.value?.source !== "mock_fallback") ? c.value?.clips || [] : [];
      try {
        const hRes = await fetch("/data/copa-junge-history.json");
        if (hRes.ok) {
          let hData = await hRes.json();
          const catalog = await loadCjClipsCatalog();
          if (catalog) hData = mergeCatalogIntoHistory(hData, catalog);
          const cj7Matches = hData?.editions?.cj7?.matches || [];
          const target = cj7Matches.find((m: Any) =>
            m.faceitRoomId === id ||
            m.id === id ||
            (match && m.round === match.round && (
              String(m.teamA).toLowerCase().includes(String(match.teamA?.name || match.teamA || "").toLowerCase()) ||
              String(m.teamB).toLowerCase().includes(String(match.teamB?.name || match.teamB || "").toLowerCase())
            ))
          );
          const officialList = (target?.mapHighlights || []).map((hl: Any) => ({
            id: hl.id,
            matchId: target.id || id,
            clipTitle: hl.title,
            thumbUrl: hl.thumbUrl || (hl.videoId ? `https://img.youtube.com/vi/${hl.videoId}/hqdefault.jpg` : "/assets/maps/bgs/de_anubis.jpg"),
            clipUrl: hl.videoUrl,
            youtubeVideoId: hl.youtubeVideoId || hl.videoId,
            driveFileId: hl.driveFileId,
            nickname: `${target.teamA} vs ${target.teamB}`,
            clipsCount: hl.clipsCount,
            useCase: "MAP_HIGHLIGHT",
            isMapHighlight: true,
          }));
          const individualList = (target?.clips || []).map((ic: Any) => ({
            id: ic.id,
            matchId: target.faceitRoomId || target.id || id,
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
          }));
          if (officialList.length || individualList.length) {
            clips = [...officialList, ...individualList, ...clips];
          }
        }
      } catch {}
      setSt(match ? { kind: "ready", match, clips } : { kind: "missing" });
    })().catch((e) => { console.error("Erro ao carregar partida:", e); setSt({ kind: "error" }); });
  }, []);
  return (
    <main className="mx-auto flex w-full max-w-[1152px] flex-col gap-6 px-4 pb-32 pt-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href="/partidas" className="inline-flex min-h-11 items-center gap-2 text-[14px] text-[#9CA3AF] hover:text-white"><span aria-hidden="true">←</span> Voltar para Partidas &amp; Clipes</a>
        <label className="flex items-center gap-3 text-[12px] text-[#9CA3AF]" hidden={!league && !matches.length}><span className="hidden sm:inline">Outra partida:</span>
          <Select id="match-selector" className={`w-auto`} value={selected} hidden={!league && !matches.length} onChange={(e) => { if (e.target.value) location.search = `?id=${encodeURIComponent(e.target.value)}`; }}>
            {!matches.length && <option value="">Carregando salas...</option>}
            {matches.map((m) => <option key={m.matchId} value={m.matchId}>{m.teamA} vs {m.teamB} ({formatMapName(m.maps?.[0]?.map)})</option>)}
          </Select></label>
      </div>
      <div id="match-details-container" className="flex flex-col gap-8" aria-busy={st.kind === "loading"}>
        {st.kind === "loading" && <><Skel h={260} /><span className="sr-only">Carregando sala de partida e estatísticas dos atletas...</span></>}
        {st.kind === "empty" && <p className="portal-empty rounded-2xl bg-[#13131A] p-8 text-center text-[#9CA3AF]" role="status">Selecione uma partida disponível da Copa Junge.</p>}
        {st.kind === "missing" && <Card className="py-12 text-center"><p className="mb-2 text-[20px] font-semibold text-white">Partida não encontrada</p><p className="text-[13px] text-[#9CA3AF]">Não foi possível carregar os detalhes da sala especificada.</p><a href="/partidas" className="mt-4 inline-flex min-h-11 items-center rounded-[10px] bg-[#1F1F2E] px-4 text-[14px] text-white">Ver todas as partidas</a></Card>}
        {st.kind === "error" && <Card className="py-12 text-center"><p className="mb-2 text-[20px] font-semibold text-white">Erro de carregamento</p><p className="text-[13px] text-[#9CA3AF]">Ocorreu um erro ao buscar os dados da sala de partida.</p></Card>}
        {st.kind === "ready" && <Details match={st.match} clips={st.clips} />}
      </div>
    </main>
  );
}

function Details({ match, clips }: { match: Any; clips: Any[] }) {
  const [clip, setClip] = useState<Any>(null);
  const mo = match.maps?.[0] || null, raw = mo?.map || "de_ancient", name = formatMapName(raw);
  const a = mo ? mo.scoreA : match.scoreA ?? 0, b = mo ? mo.scoreB : match.scoreB ?? 0, wA = a > b, wB = b > a, ot = a + b > 24;
  return (<>
    <section className="relative overflow-hidden rounded-3xl bg-[#0A0A0F] shadow-[inset_0_0_0_1px_#2D2D3D]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={mapAsset(raw)} alt={name} className="absolute inset-0 size-full object-cover opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0F] via-[#0A0A0F]/80 to-[#0A0A0F]/90" />
      <div className="relative flex flex-col items-center gap-6 p-6 sm:p-10">
        <div className="flex items-center gap-2.5"><span className="rounded-full bg-black/60 px-3 py-1 text-[12px] font-semibold uppercase tracking-widest text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,.2)]">🗺️ {name}</span>{ot && <span className="rounded-full bg-[#F59E0B]/20 px-2.5 py-1 text-[12px] font-semibold uppercase text-[#F59E0B]">Prorrogação (Overtime)</span>}</div>
        <div className="flex w-full max-w-3xl items-center justify-between gap-4 sm:gap-8">
          <div className="min-w-0 flex-1 text-right"><h2 className={`truncate font-display text-[22px] uppercase sm:text-[32px] ${wA ? "text-[#10B981]" : "text-white"}`}>{match.teamA}</h2>{wA && <span className="text-[12px] font-semibold uppercase text-[#10B981]">Vencedor</span>}</div>
          <div className="flex items-center gap-3 rounded-2xl bg-black/80 px-6 py-3 sm:gap-5"><span className={`font-display text-[40px] tabular-nums sm:text-[60px] ${wA ? "text-[#10B981]" : "text-white"}`}>{a}</span><span className="text-[28px] text-[#6B7280]">:</span><span className={`font-display text-[40px] tabular-nums sm:text-[60px] ${wB ? "text-[#10B981]" : "text-white"}`}>{b}</span></div>
          <div className="min-w-0 flex-1 text-left"><h2 className={`truncate font-display text-[22px] uppercase sm:text-[32px] ${wB ? "text-[#10B981]" : "text-white"}`}>{match.teamB}</h2>{wB && <span className="text-[12px] font-semibold uppercase text-[#10B981]">Vencedor</span>}</div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 text-[12px] text-[#9CA3AF]">{match.finishedAt && <><span>Finalizada em {fmtDate(match.finishedAt)}</span><span>•</span></>}<span>Servidor: FACEIT São Paulo</span>{match.faceitUrl && <><span>•</span><a href={match.faceitUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#FF5500] hover:underline">Sala Oficial FACEIT ↗</a></>}</div>
      </div>
    </section>
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display text-[22px] uppercase text-white">Estatísticas Individuais do Confronto (Scoreboard)</h3><span className="text-[12px] text-[#9CA3AF]">Métricas oficiais HLTV / FACEIT</span></div>
      <div className="grid gap-4 lg:grid-cols-2"><Board team={match.teamA} score={a} won={wA} players={mo?.teamA} /><Board team={match.teamB} score={b} won={wB} players={mo?.teamB} /></div>
    </section>
    {clips.length > 0 && <MatchClipsSection clips={clips} onOpen={(c: Any) => setClip(c)} />}
    {clip && <Modal
      open
      title={
        !clip.isMapHighlight
          ? `⭐ ${clip.eventType || "Destaque"} · ${who(clip)} (Round ${clip.round || 1} - ${formatMapName(clip.map)})`
          : (clip.clipTitle || "Melhores Momentos")
      }
      onClose={() => setClip(null)}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9CA3AF]">
        <p>{who(clip)}{clip.map ? ` • ${formatMapName(clip.map)}` : ""}{clip.killCount ? ` • ${clip.killCount}K` : ""}</p>
        {!clip.isMapHighlight && clip.clipLength ? (
          <span className="rounded bg-[#FF5500]/20 px-2 py-0.5 text-[11px] font-bold text-[#FF5500]">
            Lance individual ({Math.round(clip.clipLength)}s)
          </span>
        ) : null}
      </div>
      <div className="aspect-video overflow-hidden rounded-xl bg-black">
        {hasLocalVideo(clip) ? (
          <video
            controls
            autoPlay
            playsInline
            src={clip.localVideoUrl || clip.clipUrl}
            className="size-full rounded-lg bg-black object-contain"
          />
        ) : clipEmbed(clip) ? (
          <iframe title={clip.clipTitle || "Highlight"} src={clipEmbed(clip)} allow="clipboard-write; autoplay; fullscreen" allowFullScreen className="size-full border-0" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-[#9CA3AF]">
            <span className="text-2xl">⏳</span>
            <p className="font-semibold text-white">Vídeo em processamento</p>
            <p className="text-xs">Este clipe está sendo sincronizado e estará disponível em breve.</p>
          </div>
        )}
      </div>
      <ClipShareBar id={clip.id} />
    </Modal>}
  </>);
}

export function ClipCard({ c, onOpen, href, plainBadge, person, meta }: { c: Any; onOpen?: () => void; href?: string; plainBadge?: boolean; person?: ReactNode; meta?: string }) {
  const isMapHighlight = Boolean(c.isMapHighlight || c.useCase === "MAP_HIGHLIGHT" || c.type === "map_highlight");
  const potg = !isMapHighlight && String(c.useCase || "").toUpperCase() === "POTG";
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const thumbnail = c.thumbUrl || c.snapshotUrl;
  const thumbClass = "relative block aspect-video w-full overflow-hidden bg-black/60";
  const thumbLabel = `Assistir: ${c.clipTitle || "Highlight"}`;
  const thumb = (children: ReactNode) => href ? (
    <a href={href} aria-label={thumbLabel} className={thumbClass}>{children}</a>
  ) : (
    <button type="button" onClick={onOpen} aria-label={thumbLabel} className={thumbClass}>{children}</button>
  );
  return (
    <div className="group relative overflow-hidden rounded-xl bg-[#13131A] shadow-[inset_0_0_0_1px_#2D2D3D] transition-transform hover:-translate-y-1 motion-reduce:transition-none">
      {thumb(<>
        {thumbnail && !thumbnailFailed ? <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnail} alt="" loading="lazy" onError={() => setThumbnailFailed(true)} className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
        </>
          : <span className="absolute inset-0 grid place-items-center text-[12px] font-semibold text-[var(--text-secondary)]">Miniatura indisponível</span>}
        <span className="absolute inset-0 grid place-items-center bg-black/20 group-hover:bg-black/40"><span className="grid size-12 place-items-center rounded-full bg-[#FF5500] text-black">▶</span></span>
        {isMapHighlight ? (
          <span className={`absolute left-2 top-2 rounded bg-[#FF5500] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow ${plainBadge ? "text-[#0A0A0F]" : "text-black"}`}>
            {plainBadge ? "Melhores momentos" : "🎬 MELHORES MOMENTOS"}
          </span>
        ) : potg && !plainBadge ? (
          <span className="absolute left-2 top-2 rounded bg-[#FF5500] px-2 py-0.5 text-[10px] font-semibold uppercase text-black">
            ⭐ Jogada da Partida
          </span>
        ) : c.eventType ? (
          <span className="absolute left-2 top-2 rounded bg-black/85 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FF5500] border border-[#FF5500]/40">
            {c.eventType}
          </span>
        ) : null}
        {isMapHighlight ? (
          c.clipsCount ? <span className="absolute right-2 top-2 rounded bg-black/80 px-2 py-0.5 text-[11px] font-semibold text-white">{c.clipsCount} lances</span> : null
        ) : c.killCount ? (
          <span className="absolute right-2 top-2 rounded bg-black/80 px-2 py-0.5 text-[11px] font-semibold text-white">{c.killCount}K</span>
        ) : null}
      </>)}
      <div className="p-3">
        <h4 className="truncate text-[14px] font-semibold text-white">{c.clipTitle || "Highlight"}</h4>
        <ClipShareBar id={c.id} compact />
        {person !== undefined ? person : (
          <p className="mt-0.5 truncate text-[12px]">
            {c.playerId ? (
              <a href={`/player/${encodeURIComponent(c.playerId || who(c))}`} className="font-semibold text-[#0EA5E9] hover:underline">{who(c)}</a>
            ) : (
              <span className="font-semibold text-[#9CA3AF]">{who(c)}</span>
            )}
          </p>
        )}
        {meta ? <p className="mt-0.5 truncate text-[12px] text-[#9CA3AF]">{meta}</p> : null}
      </div>
    </div>
  );
}

function Board({ team, score, won, players }: Any) {
  const list: Any[] = Array.isArray(players) ? players : [];
  return (
    <div className="overflow-hidden rounded-2xl bg-[#13131A] shadow-[inset_0_0_0_1px_#2D2D3D]">
      <div className={`flex items-center justify-between px-5 py-3.5 ${won ? "bg-[#10B981]/10" : "bg-white/[0.02]"}`}><div className="flex min-w-0 items-center gap-3"><span className="truncate font-display text-[18px] text-white">{team}</span>{won && <span className="rounded bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#10B981]">VITÓRIA</span>}</div><span className="font-display text-[24px] tabular-nums text-white">{score}</span></div>
      <div className="overflow-x-auto"><table className="w-full text-[14px]"><thead><tr className="text-[10px] uppercase tracking-wider text-[#9CA3AF]"><th className="px-4 py-2.5 text-left">Jogador</th><th>K</th><th>D</th><th>A</th><th>+/-</th><th>K/D</th><th>ADR</th><th className="hidden sm:table-cell">HS%</th><th className="px-4 text-right">Rating</th></tr></thead>
        <tbody className="divide-y divide-[#1F1F2E]">{list.map((p) => { const k = Number(p.kills) || 0, d = Number(p.deaths) || 0, as = Number(p.assists) || 0, diff = k - d, kd = Number(p.kd) || (d > 0 ? k / d : k), adr = Number(p.adr) || 0, hs = Number(p.hsPercent) || 0, r = Number(p.rating) || 1.0; return (
          <tr key={p.playerId || p.nickname} className="text-center tabular-nums hover:bg-white/[0.03]">
            <td className="px-4 py-2.5 text-left"><a href={`/player/${encodeURIComponent(p.playerId || p.nickname)}`} className="flex items-center gap-2.5 hover:text-[#0EA5E9]">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={playerPhoto(p, p.avatar || "/assets/icons/user.svg")} alt="" className="size-6 rounded-full object-cover" onError={(e) => { (e.target as HTMLImageElement).src = "/assets/icons/user.svg"; }} /><span className="max-w-[130px] truncate font-medium text-[#E5E7EB] sm:max-w-[180px]">{p.nickname}</span></a></td>
            <td className="font-semibold text-white">{k}</td><td className="text-[#9CA3AF]">{d}</td><td className="text-[#9CA3AF]">{as}</td>
            <td className={`font-mono text-[12px] ${diff > 0 ? "text-[#10B981]" : diff < 0 ? "text-[#EF4444]" : "text-[#9CA3AF]"}`}>{diff > 0 ? `+${diff}` : diff}</td>
            <td className={`font-semibold ${kd >= 1.2 ? "text-[#10B981]" : kd >= 0.9 ? "text-[#0EA5E9]" : "text-[#EF4444]"}`}>{kd.toFixed(2)}</td><td className="text-[#E5E7EB]">{adr.toFixed(0)}</td><td className="hidden text-[#9CA3AF] sm:table-cell">{hs}%</td>
            <td className={`px-4 text-right font-semibold ${r >= 1.2 ? "text-[#10B981]" : r >= 1.0 ? "text-[#0EA5E9]" : "text-[#9CA3AF]"}`}>{r.toFixed(2)}</td>
          </tr>); })}</tbody></table></div>
    </div>
  );
}

function MatchClipsSection({ clips, onOpen }: { clips: Any[]; onOpen: (c: Any) => void }) {
  const [filter, setFilter] = useState<"all" | "highlights" | "plays">("all");
  const hlCount = clips.filter((c) => Boolean(c.isMapHighlight || c.useCase === "MAP_HIGHLIGHT")).length;
  const playsCount = clips.length - hlCount;

  const filtered = clips.filter((c) => {
    const isHl = Boolean(c.isMapHighlight || c.useCase === "MAP_HIGHLIGHT");
    if (filter === "highlights") return isHl;
    if (filter === "plays") return !isHl;
    return true;
  });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="text-[24px]">🎬</span>
          <div>
            <h3 className="font-display text-[22px] uppercase text-white">Melhores Jogadas Desta Sala ({clips.length})</h3>
            <p className="text-[12px] text-[#9CA3AF]">Melhores momentos oficiais do mapa e destaques individuais gravados</p>
          </div>
        </div>
        {hlCount > 0 && playsCount > 0 && (
          <div className="flex items-center gap-1.5 rounded-lg bg-[#151521] p-1 border border-[#2D2D3D]">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${filter === "all" ? "bg-[#FF5500] text-black" : "text-[#9CA3AF] hover:text-white"}`}
            >
              Todos ({clips.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("highlights")}
              className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${filter === "highlights" ? "bg-[#FF5500] text-black" : "text-[#9CA3AF] hover:text-white"}`}
            >
              🎬 Melhores Momentos ({hlCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("plays")}
              className={`rounded-md px-3 py-1 text-[12px] font-semibold transition-colors ${filter === "plays" ? "bg-[#FF5500] text-black" : "text-[#9CA3AF] hover:text-white"}`}
            >
              ⭐ Jogadas Individuais ({playsCount})
            </button>
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => (
          <ClipCard key={`${c.matchId || ""}:${c.id}`} c={c} onOpen={() => onOpen(c)} />
        ))}
      </div>
    </section>
  );
}
