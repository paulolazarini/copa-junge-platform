"use client";
/**
 * /player (CJ-010) em React — paridade com modules/player-directory.js.
 * Usa as mesmas funções puras do módulo legado (buildPlayerDirectory/search/resolve/addLegacyParticipantIds)
 * e as mesmas fontes (/data/copa-junge-history.json via copa-history.js, /data/player-identities.json, /scout-cj7.json).
 */
import { useEffect, useMemo, useState } from "react";
import { Card, Skel, inputCls, Select } from "@/components/ui/cj";
import { load, type Any } from "@/lib/legacy/runtime";
import { playerPhotoSources } from "@/lib/player-photo";

const FACEIT_ID = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const STAT_FIELDS: [string, string, (v: number) => string][] = [
  ["matchesPlayed", "Partidas", String], ["wins", "Vitórias", String], ["losses", "Derrotas", String],
  ["mapsPlayed", "Mapas", String], ["killsTotal", "Kills", String], ["deathsTotal", "Deaths", String],
  ["winRate", "Win rate", (v) => `${v.toFixed(1)}%`], ["rating", "Rating", (v) => v.toFixed(2)], ["kd", "K/D", (v) => v.toFixed(2)],
  ["adr", "ADR", (v) => v.toFixed(1)], ["headshotPercentage", "Headshots", (v) => `${v.toFixed(1)}%`],
];
const count = (n: number, s: string, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;
const href = (p: Any, q = "") => { const u = new URLSearchParams({ id: p.id }); if (q) u.set("q", q); return `/player?${u}`; };
const photoOf = (p: Any) => playerPhotoSources(p);
const Gold = ({ gold, children }: Any) => <span className={`rounded-md px-2 py-0.5 text-[12px] ${gold ? "bg-[rgba(234,179,8,.15)] text-[#FACC15]" : "bg-[rgba(203,213,225,.12)] text-[#CBD5E1]"}`}>{children}</span>;
function Avatar({ p, size }: { p: Any; size: number }) {
  const ph = photoOf(p);
  // eslint-disable-next-line @next/next/no-img-element
  return ph ? <img src={ph.src} srcSet={ph.srcSet} sizes={`${size}px`} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-xl object-cover" style={{ width: size, height: size }} />
    : <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-xl bg-[#1F1F2E] font-semibold text-[#D1D5DB]" style={{ width: size, height: size }}>{Array.from(p.nickname as string)[0] || "?"}</span>;
}

type State = { kind: "loading" } | { kind: "error" } | { kind: "missing"; target: string } | { kind: "ready"; dir: Any; mod: Any; selected: Any; edition: string };

export function PlayerDirectory() {
  const [st, setSt] = useState<State>({ kind: "loading" });
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "awards" | "stats">("all");
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      const [mod, hist] = await Promise.all([load("/modules/player-directory.js"), load("/services/copa-history.js")]);
      const [historyData, idr] = await Promise.all([hist.loadHistoryData(), fetch("/data/player-identities.json")]);
      if (!idr.ok) throw new Error(`HTTP ${idr.status}`);
      const identities = await idr.json();
      const params = new URLSearchParams(location.search), segs = location.pathname.split("/").filter(Boolean);
      let target = params.get("id") || "";
      if (!target && segs.length > 1 && segs[0] === "player") { try { target = decodeURIComponent(segs[1]); } catch { target = segs[1]; } }
      let latestStats: Any = null;
      const refresh = async () => {
        try {
          const response = await fetch("/data/cj7-stats.json", { cache: "no-store" });
          if (response.ok) latestStats = await response.json();
        } catch { /* O histórico permanece disponível se a fonte atual falhar. */ }
        if (cancelled) return;
        const dir = mod.buildPlayerDirectory(historyData, identities, latestStats);
        if (!dir.players.length) throw new Error("vazio");
        let tp = target ? mod.resolveDirectoryPlayer(dir, target) : null;
        if (target && !tp && FACEIT_ID.test(target)) {
          tp = dir.legacyIds.get(target) || null;
          if (!tp) try { const r = await fetch("/scout-cj7.json"); if (r.ok) { const d = await r.json(); const pt = (d.participants || []).find((i: Any) => String(i.id) === target); if (pt) { mod.addLegacyParticipantIds(dir, [pt]); tp = dir.legacyIds.get(target) || null; } } } catch { /* igual ao legado */ }
        }
        if (target && !tp) return setSt({ kind: "missing", target });
        const q = params.get("q") || "", matching = mod.searchPlayerDirectory(dir.players, q);
        const def = mod.resolveDirectoryPlayer(dir, "rhandreco") || matching[0] || dir.players[0];
        setSt((previous) => ({ kind: "ready", dir, mod,
          selected: (previous.kind === "ready" ? mod.resolveDirectoryPlayer(dir, previous.selected?.id) : null) || tp || (q ? matching[0] : def),
          edition: params.get("edition") || "" }));
      };
      setQuery(params.get("q") || "");
      await refresh();
      if (cancelled) return;
      timer = setInterval(() => { if (document.visibilityState === "visible") void refresh().catch(console.error); }, 60_000);
      const onVisible = () => { if (document.visibilityState === "visible") void refresh().catch(console.error); };
      document.addEventListener("visibilitychange", onVisible);
      return () => document.removeEventListener("visibilitychange", onVisible);
    })().then((removeListener) => { if (removeListener) cleanup = removeListener; }).catch((e) => { if (!cancelled) { console.error("[PlayerDirectory] Não foi possível carregar o arquivo público:", e); setSt({ kind: "error" }); } });
    let cleanup: (() => void) | undefined;
    return () => { cancelled = true; if (timer) clearInterval(timer); cleanup?.(); };
  }, []);
  const list = useMemo(() => {
    if (st.kind !== "ready") return [];
    return st.mod.searchPlayerDirectory(st.dir.players, query.trim()).filter((p: Any) => filter === "awards" ? p.titles.length > 0 || p.runnerUpFinishes.length > 0 : filter === "stats" ? p.appearances.some((a: Any) => a.stats) : true);
  }, [st, query, filter]);
  const onQuery = (v: string) => { setQuery(v); const u = new URL(location.href); if (v.trim()) u.searchParams.set("q", v.trim()); else u.searchParams.delete("q"); window.history.replaceState(window.history.state, "", u); };

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 pb-32 pt-6 sm:px-6">
      <header><span className="text-[12px] text-[#9CA3AF]">Arquivo público</span><h1 className="font-display text-[40px] leading-[44px] text-white">Jogadores da Copa Junge</h1><p className="text-[#9CA3AF]">Perfis com ID estável, histórico por edição, títulos e estatísticas preservadas por copa.</p></header>
      <div id="player-directory-root" aria-busy={st.kind === "loading"} className="flex flex-col gap-5">
        {st.kind === "loading" && <Skel h={420} />}
        {st.kind === "error" && <Card className="flex flex-col items-start gap-2"><h2 className="text-[20px] font-semibold text-white">Arquivo indisponível</h2><p className="text-[#D1D5DB]">Não foi possível carregar os registros públicos agora. Tente novamente em instantes.</p><button type="button" onClick={() => location.reload()} className="min-h-11 rounded-[10px] bg-[#1F1F2E] px-4 text-white">Tentar novamente</button></Card>}
        {st.kind === "missing" && <Card className="flex flex-col items-start gap-2"><h2 className="text-[20px] font-semibold text-white">Perfil não encontrado</h2><p className="text-[#D1D5DB]">Não há um registro público correspondente a “{st.target}”.</p><a href="/player" className="text-[#FF8A4C]">← Abrir o diretório geral</a></Card>}
        {st.kind === "ready" && (<>
          <section aria-label="Cobertura do arquivo" className="grid grid-cols-3 gap-3">{[[st.dir.summary.profiles, "perfis públicos"], [st.dir.summary.confirmedSteamProfiles, "SteamID64 confirmadas"], [st.dir.summary.pendingSteamProfiles, "IDs internas estáveis"]].map(([n, l]) => <div key={l} className="rounded-2xl bg-[#13131A] p-4"><strong className="block font-display text-[28px] text-white">{n}</strong><span className="text-[12px] text-[#9CA3AF]">{l}</span></div>)}</section>
          <div className="grid gap-5 lg:grid-cols-[minmax(300px,380px)_1fr]">
            <aside aria-label="Diretório de jogadores" className={st.selected ? "order-2 lg:order-1" : ""}>
              <Card className="flex flex-col gap-3">
                <header className="flex items-start justify-between gap-2"><div><h2 className="text-[18px] font-semibold text-white">Diretório</h2><p className="text-[13px] text-[#9CA3AF]">Busque por nick, alias confirmado ou grafia histórica.</p></div><span id="player-directory-count" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{count(list.length, "jogador", "jogadores")}</span></header>
                <label htmlFor="player-directory-search" className="sr-only">Buscar jogadores</label>
                <input id="player-directory-search" type="search" autoComplete="off" spellCheck={false} placeholder="Ex.: Junge, dhigo92, iagok" value={query} onChange={(e) => onQuery(e.target.value)} className={inputCls} />
                <div role="group" aria-label="Filtrar diretório" className="flex flex-wrap gap-2">{([["all", "Todos"], ["awards", "Com títulos ou vices"], ["stats", "Com estatísticas"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-9 rounded-lg px-3 text-[13px] ${filter === k ? "bg-[rgba(212,68,0,.15)] text-[#FF8A4C]" : "bg-[#1F1F2E] text-[#D1D5DB]"}`}>{l}</button>)}</div>
                <p className="text-[12px] text-[#9CA3AF]">Aliases confirmados e grafias registradas por edição entram na busca.</p>
                <div id="player-directory-results" role="region" aria-label="Resultados do diretório" className="max-h-[60vh] overflow-y-auto">
                  {list.length ? <ul className="flex flex-col">{list.map((p: Any) => { const aw = [p.titles.length ? count(p.titles.length, "título", "títulos") : "", p.runnerUpFinishes.length ? count(p.runnerUpFinishes.length, "vice", "vices") : ""].filter(Boolean).join(" · "); return (
                    <li key={p.id}><a href={href(p, query.trim())} aria-current={p.id === st.selected?.id ? "page" : undefined} className="player-directory-row flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-[#1A1A24] aria-[current=page]:bg-[rgba(212,68,0,.12)]">
                      <Avatar p={p} size={44} /><span className="min-w-0 flex-1"><strong className="block truncate text-white">{p.nickname}</strong><small className="text-[#9CA3AF]">{p.appearances.length ? count(p.appearances.length, "edição", "edições") : "Sem edição registrada"}</small></span>
                      <span className="text-right text-[11px] text-[#9CA3AF]"><span className="block">{aw || "Arquivo"}</span><span>{p.steamId64 ? "Steam confirmada" : "ID estável"}</span></span></a></li>); })}</ul>
                    : <p className="text-[14px] text-[#9CA3AF]">Nenhum jogador corresponde a esses filtros. Confira o nick ou ajuste a seleção.</p>}
                </div>
              </Card>
            </aside>
            <section id="player-profile-pane" aria-label="Perfil selecionado" aria-live="polite" className="order-1 lg:order-2">
              {st.selected ? <Profile p={st.selected} query={query.trim()} requested={st.edition} /> : <Card><span className="text-[12px] text-[#9CA3AF]">Arquivo público</span><h2 className="text-[20px] font-semibold text-white">Escolha um jogador</h2><p className="text-[#9CA3AF]">O perfil e o histórico de cada edição aparecem aqui.</p></Card>}
            </section>
          </div>
        </>)}
      </div>
    </main>
  );
}

function Profile({ p, query, requested }: Any) {
  const active = p.appearances.some((a: Any) => a.editionId === requested) ? requested : "";
  const apps = active ? p.appearances.filter((a: Any) => a.editionId === active) : p.appearances;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-[13px]"><a className="player-directory-back text-[#FF8A4C]" href={`/player${query ? `?q=${encodeURIComponent(query)}` : ""}`}>Todos os jogadores</a><span className="text-[#9CA3AF]">{count(p.appearances.length, "edição", "edições")} no arquivo</span></div>
      <Card aria-labelledby="player-profile-title" className="flex flex-wrap items-start gap-4">
        <Avatar p={p} size={72} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-[12px] text-[#9CA3AF]">Perfil do arquivo da Copa Junge</span>
          <h2 id="player-profile-title" className="font-display text-[32px] leading-9 text-white">{p.nickname}</h2>
          {p.aliases.length > 0 && <p className="text-[13px] text-[#D1D5DB]"><span className="text-[#9CA3AF]">Aliases confirmados:</span> {p.aliases.join(" · ")}</p>}
          {p.steamId64 ? <div className="flex flex-col gap-1 text-[13px]"><span className="w-fit rounded-md bg-[rgba(16,185,129,.12)] px-2 py-0.5 text-[#6EE7B7]">SteamID64 confirmada</span><a className="w-fit text-[#D1D5DB] hover:text-white" href={`https://steamcommunity.com/profiles/${p.steamId64}`} target="_blank" rel="noopener noreferrer">SteamID64 <code>{p.steamId64}</code> ↗</a><p className="text-[#9CA3AF]">Vínculo confirmado pelo ID FACEIT público cruzado com o SteamID64 registrado no Scout.</p></div>
            : <div className="flex flex-col gap-1 text-[13px]"><span className="w-fit rounded-md bg-[#1F1F2E] px-2 py-0.5 text-[#D1D5DB]">SteamID pendente</span><p className="text-[#9CA3AF]">Este perfil mantém um ID interna estável até haver uma SteamID64 confirmada.</p></div>}
          <div className="flex flex-wrap gap-2">{p.titles.length > 0 && <Gold gold>{count(p.titles.length, "título", "títulos")}</Gold>}{p.runnerUpFinishes.length > 0 && <Gold>{count(p.runnerUpFinishes.length, "vice", "vices")}</Gold>}{!p.titles.length && !p.runnerUpFinishes.length && <span className="text-[13px] text-[#9CA3AF]">Sem título ou vice registrado</span>}</div>
        </div>
      </Card>
      <section aria-labelledby="player-history-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><span className="text-[12px] text-[#9CA3AF]">Arquivo por copa</span><h2 id="player-history-title" className="text-[20px] font-semibold text-white">Histórico por edição</h2><p className="text-[13px] text-[#9CA3AF]">Nomes, times e estatísticas ficam ligados ao registro estável da edição de origem.</p></div>
          <div><label htmlFor="player-edition-filter" className="text-[12px] text-[#9CA3AF]">Filtrar histórico (opcional)</label><Select id="player-edition-filter" value={active} onChange={(e) => { const u = new URL(location.href); if (e.target.value) u.searchParams.set("edition", e.target.value); else u.searchParams.delete("edition"); location.assign(u); }}><option value="">Todas as edições</option>{p.appearances.map((a: Any) => <option key={a.editionId} value={a.editionId}>{a.editionName}</option>)}</Select></div></div>
        {apps.length ? <div className="grid gap-3 md:grid-cols-2">{apps.map((a: Any) => <Appearance key={a.editionId} a={a} />)}</div> : <p className="text-[#9CA3AF]">Este perfil não tem registros de edição no arquivo público.</p>}
      </section>
    </div>
  );
}

function Appearance({ a }: Any) {
  const cells = a.stats ? STAT_FIELDS.filter(([f]) => Object.hasOwn(a.stats, f)) : [];
  return (
    <article className="player-history-card flex flex-col gap-3 rounded-2xl bg-[#13131A] p-4">
      <div className="flex items-start justify-between"><div><p className="text-[12px] text-[#9CA3AF]">{a.editionStatus === "upcoming" ? "Edição não iniciada" : ["active", "ongoing"].includes(a.editionStatus) ? "Edição em andamento" : "Registro da edição"}</p><h3 className="text-[18px] font-semibold text-white">{a.editionName}</h3></div><span className="font-display text-[18px] text-[#FF8A4C]">CJ{a.editionId.replace(/^cj/i, "")}</span></div>
      {a.teams.length > 0 && <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="text-[#9CA3AF]">Time(s)</span>{a.teams.map((t: Any) => <span key={t.name} className="rounded-md bg-[#1F1F2E] px-2 py-0.5 text-white">{t.name}{t.captain && <span className="ml-1 text-[#FF8A4C]">Capitão</span>}</span>)}</div>}
      {a.awards.length > 0 && <div className="flex flex-wrap gap-2">{a.awards.map((w: Any) => <Gold key={w.type + w.teamName} gold={w.type === "title"}>{w.type === "title" ? "Campeão" : "Vice-campeão"} · {w.teamName}</Gold>)}</div>}
      <p className="text-[13px] text-[#D1D5DB]"><span className="text-[#9CA3AF]">Nick no registro:</span> {a.historicalNames.join(" · ") || "—"}</p>
      {cells.length ? <div><p className="text-[12px] text-[#9CA3AF]">Estatísticas desta edição</p><dl className="grid grid-cols-4 gap-2">{cells.map(([f, l, fmt]) => <div key={f}><dt className="text-[11px] text-[#9CA3AF]">{l}</dt><dd className="font-semibold tabular-nums text-white">{fmt(a.stats[f])}</dd></div>)}</dl>{a.editionId === "cj7" && a.stats.rating === undefined && <p className="text-[12px] text-[#9CA3AF]">Rating FACEIT aguardando divulgação oficial.</p>}<p className="text-[12px] text-[#9CA3AF]">Valores preservados por edição; não são somados entre copas.</p></div>
        : <p className="text-[13px] text-[#9CA3AF]">{a.editionStatus === "upcoming" ? "A edição ainda não começou; não há estatísticas desta copa." : "O arquivo desta edição não traz estatísticas individuais para este registro."}</p>}
      <p className="text-[12px] text-[#9CA3AF]">{a.statsUpdatedAt ? `Fonte: scoreboards da CJ7 publicados em ${new Date(a.statsUpdatedAt).toLocaleString("pt-BR")}.` : a.stats ? "Fonte: registro individual no arquivo da edição." : a.editionStatus === "upcoming" ? "Fonte: elenco publicado da edição." : "Fonte: escalação registrada no arquivo da edição."}</p>
    </article>
  );
}
