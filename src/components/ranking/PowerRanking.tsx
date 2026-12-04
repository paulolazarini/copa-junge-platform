"use client";
/** Power Ranking Oficial (CJ-010) em React — mesmas fontes do legado: /scout-cj7.json + /scripts/all-seasons-consolidated.json, fallback api.getHubStats('s2'). */
import { useEffect, useMemo, useState } from "react";
import { playerPhotoSources } from "@/lib/player-photo";
import { Card, Field, Skel, inputCls, Select } from "@/components/ui/cj";
import { load, type Any } from "@/lib/legacy/runtime";
import { classifyRankingSource, filterPlayers, playersFromHub, playersFromScout, sortPlayers, sparkBars, type RankingSource } from "@/lib/ranking/power.mjs";

const TIER_CLS: Record<string, string> = { "S+": "bg-[#FACC15] text-black", S: "bg-[#D44400] text-white", A: "bg-[#0EA5E9] text-white", B: "bg-[#3D3D4D] text-white", C: "bg-[#1F1F2E] text-[#9CA3AF]" };
const Avatar = ({ p, alt, size = 40, className = "" }: { p: Any; alt: string; size?: number; className?: string }) => {
  const photo = playerPhotoSources(p);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo?.src || p.avatar || "/assets/icons/user.svg"} srcSet={photo?.srcSet} sizes={`${size}px`} alt={alt} width={size} height={size} loading="lazy" className={`shrink-0 rounded-full bg-[#1F1F2E] object-cover ${className}`} style={{ width: size, height: size }} onError={(e) => { const img = e.target as HTMLImageElement; img.onerror = null; img.removeAttribute("srcset"); img.src = "/assets/icons/user.svg"; }} />
  );
};
const Pot = ({ p }: Any) => <span className="rounded-md bg-[#1F1F2E] px-2 py-0.5 text-[12px] text-[#D1D5DB]">{p.role === "captain" ? "Capitão" : p.pote ? `Pote ${p.pote}` : "—"}</span>;
const Tier = ({ t }: Any) => <span className={`rounded-md px-2 py-0.5 text-[12px] font-bold ${TIER_CLS[t.name]}`}>{t.name}</span>;
const SOURCE_INFO: Record<RankingSource, { total: (count: number) => string; status: string; audit: string }> = {
  canonical: { total: (count) => `${count} participantes homologados`, status: "Homologado ✓", audit: "Auditado com histórico de 5 edições" },
  "cj7-partial": { total: (count) => `${count} participantes da edição CJ7`, status: "CJ7 parcial", audit: "Sem auditoria multiedição" },
  auxiliary: { total: (count) => `${count} atletas da Season 2 auxiliar`, status: "Season 2 auxiliar", audit: "Fonte de rede não homologada para CJ7" },
  sample: { total: (count) => `${count} atletas da amostra local`, status: "Amostra local", audit: "Dados de contingência não homologados" },
  unverified: { total: (count) => `${count} atletas da fonte não verificada`, status: "Não verificado", audit: "Origem sem comprovação de auditoria" },
};

export function PowerRanking() {
  const [all, setAll] = useState<Any[] | null>(null);
  const [err, setErr] = useState(false);
  const [source, setSource] = useState<RankingSource | null>(null);
  const [f, setF] = useState({ search: "", tier: "", pot: "" });
  const [sort, setSort] = useState({ key: "pr", dir: "desc" });
  useEffect(() => {
    (async () => {
      try {
        let scout: Any = null, cons: Any = null, hub: Any = null, scoutOk = false, consolidatedOk = false;
        try { const r = await fetch("/scout-cj7.json"); if (r.ok) { scout = await r.json(); scoutOk = true; } } catch {}
        try { const r = await fetch("/scripts/all-seasons-consolidated.json"); if (r.ok) { cons = await r.json(); consolidatedOk = true; } } catch {}
        const players = scout?.participants ? playersFromScout(scout, cons || {}) : playersFromHub(hub = await (await load("/services/api.js")).default.getHubStats("s2"));
        setSource(classifyRankingSource({ scoutOk, scout, consolidatedOk, consolidated: cons, hub }));
        setAll(sortPlayers(players, "pr", "desc"));
      } catch { setSource("unverified"); setErr(true); setAll([]); }
    })();
  }, []);
  const sorted = useMemo(() => (all ? sortPlayers(all, sort.key, sort.dir) : []), [all, sort]);
  const rows = useMemo(() => filterPlayers(sorted, f), [sorted, f]);
  const byPr = useMemo(() => (all ? sortPlayers(all, "pr", "desc") : []), [all]);
  const avg = all?.length ? all.reduce((a, p) => a + p.pr, 0) / all.length : null;
  const leader = byPr[0];
  const sortBy = (key: string) => setSort(sort.key === key ? { key, dir: sort.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" });
  const th = (k: string, children: string) => <th key={k} className="p-2 text-right" aria-sort={sort.key === k ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}><button type="button" data-sort-col={k} onClick={() => sortBy(k)} className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:text-white ${sort.key === k ? "font-semibold text-white" : ""}`}>{children} {sort.key === k ? (sort.dir === "desc" ? "▼" : "▲") : ""}</button></th>;
  const pill = (key: string, on: boolean, onClick: () => void, children: string) => <button key={key} type="button" onClick={onClick} aria-pressed={on} className={`min-h-11 min-w-11 rounded-full px-3 text-[13px] transition-colors duration-150 ${on ? "bg-[#1F1F2E] font-semibold text-white shadow-[inset_0_0_0_1px_#FF5500]" : "text-[#9CA3AF] hover:text-white"}`}>{children}</button>;
  const podiumTop = sort.key === "pr" && sort.dir === "desc";
  const sourceInfo = source ? SOURCE_INFO[source] : { total: () => "Validando fonte dos dados", status: "Validando", audit: "Verificando origem e auditoria" };
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 pb-32 pt-6 sm:px-6" data-ranking-react data-ranking-source={source || "loading"}>
      <header className="flex flex-col gap-2">
        <span className="text-[12px] text-[#9CA3AF]">Comitê Técnico &amp; Algoritmo CJ · Edição CJ7</span>
        <h1 className="font-display text-[40px] leading-[44px] text-white">Power Ranking Oficial</h1>
        <p className="max-w-[760px] text-[15px] text-[#9CA3AF]">Tabela de força e consistência dos atletas disponíveis. O cálculo de PR pondera rating HLTV, ADR, taxa de vitórias em playoffs, conversão de clutches e impacto de aberturas.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><span className="text-[12px] text-[#9CA3AF]">Total de atletas avaliados</span><div id="total-players-val" className="font-display text-[32px] tabular-nums text-white">{all ? all.length : "—"}</div><span className="text-[12px] text-[#9CA3AF]">{all ? sourceInfo.total(all.length) : sourceInfo.total(0)}</span></Card>
        <Card><span className="text-[12px] text-[#9CA3AF]">Líder do ranking</span><div className="flex items-center gap-2">{leader && <Avatar p={leader} alt="" size={32} />}<span id="top-pr-player" className="truncate text-[20px] font-semibold text-white">{leader ? leader.name : all ? "—" : "Carregando…"}</span></div><span id="top-pr-score" className="text-[12px] text-[#9CA3AF]">{leader ? `PR ${leader.pr.toFixed(3)} (Líder Geral)` : "—"}</span></Card>
        <Card><span className="text-[12px] text-[#9CA3AF]">Média de PR da liga</span><div id="avg-pr-val" className="font-display text-[32px] tabular-nums text-white">{avg == null ? "—" : avg.toFixed(3)}</div><span className="text-[12px] text-[#9CA3AF]">Linha base de equilíbrio</span></Card>
        <Card><span className="text-[12px] text-[#9CA3AF]">Status da auditoria</span><div className="font-display text-[32px] text-white">{sourceInfo.status}</div><span className="text-[12px] text-[#9CA3AF]">{sourceInfo.audit}</span></Card>
      </div>
      <section aria-label="Pódio do Power Ranking" className="flex flex-col gap-3">
        <div><h2 className="text-[20px] font-semibold text-white">Pódio dos líderes · Power Ranking</h2><p className="text-[14px] text-[#9CA3AF]">Os três maiores expoentes estatísticos da Copa Junge 7</p></div>
        <div id="pr-podium" className="grid gap-4 md:grid-cols-3 md:items-end">
          {!all ? [1, 2, 3].map((n) => <Skel key={n} h={196} />) : byPr.slice(0, 3).map((p, i) => {
            const configs = [
              {
                rank: 1,
                title: source === "canonical" ? "Líder Oficial da Edição" : "Líder da fonte",
                cardCls: "bg-gradient-to-b from-[#FACC15]/10 to-[#13131A] border border-[#FACC15]/45 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6),0_0_24px_rgba(250,204,21,0.12)] order-1 md:order-2 md:-translate-y-2",
                rankCls: "text-[#FACC15]",
                avatarSize: 64,
                avatarRing: "ring-2 ring-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.25)]",
                scoreCls: "text-[#FACC15]",
                icon: "👑",
              },
              {
                rank: 2,
                title: "Vice-Líder",
                cardCls: "bg-gradient-to-b from-slate-200/5 to-[#13131A] border border-slate-400/30 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.5)] order-2 md:order-1",
                rankCls: "text-[#E2E8F0]",
                avatarSize: 56,
                avatarRing: "ring-2 ring-[#CBD5E1]",
                scoreCls: "text-white",
                icon: "🥈",
              },
              {
                rank: 3,
                title: "Top 3",
                cardCls: "bg-gradient-to-b from-amber-600/5 to-[#13131A] border border-amber-600/35 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.5)] order-3 md:order-3",
                rankCls: "text-[#F59E0B]",
                avatarSize: 56,
                avatarRing: "ring-2 ring-[#D97706]",
                scoreCls: "text-white",
                icon: "🥉",
              },
            ];
            const cfg = configs[i] || configs[2];
            return (
              <article key={p.id} aria-label={`${cfg.rank}º lugar: ${p.name}, Power Ranking ${p.pr.toFixed(3)}`} className={`flex flex-col gap-3.5 rounded-2xl p-4 transition-all duration-200 hover:-translate-y-1 ${cfg.cardCls}`}>
                <div className="flex items-center justify-between border-b border-[#2D2D3D]/60 pb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="text-[14px]">{cfg.icon}</span>
                    <span className={`text-[11px] font-bold uppercase tracking-wider ${cfg.rankCls}`}>{cfg.title}</span>
                  </div>
                  <span className={`font-display text-[28px] leading-none ${cfg.rankCls}`}>#{cfg.rank}</span>
                </div>
                <div className="flex items-center gap-3.5 pt-0.5">
                  <div className={`shrink-0 overflow-hidden rounded-full ${cfg.avatarRing}`}>
                    <Avatar p={p} alt="" size={cfg.avatarSize} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <a href={`/player/${encodeURIComponent(p.id)}`} className="truncate text-[17px] font-bold text-white hover:text-[#FF8A4C]">
                        {p.name}
                      </a>
                      <Tier t={p.tier} />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[12px] text-[#9CA3AF]">
                      <Pot p={p} />
                      <span>{p.matchesPlayed} partidas</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-baseline justify-between rounded-xl border border-[#2D2D3D]/50 bg-[#0A0A0F]/60 px-3.5 py-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">Power Ranking Oficial</span>
                  <strong className={`font-display text-[32px] leading-none tabular-nums ${cfg.scoreCls}`}>{p.pr.toFixed(3)}</strong>
                </div>
                <div className="grid grid-cols-3 divide-x divide-[#2D2D3D]/60 rounded-lg bg-[#0A0A0F]/40 py-2 text-center text-[12px]">
                  <div><span className="text-[#9CA3AF]">Rating</span> <b className="font-bold tabular-nums text-white">{Number(p.rating).toFixed(2)}</b></div>
                  <div><span className="text-[#9CA3AF]">ADR</span> <b className="font-bold tabular-nums text-white">{Number(p.adr).toFixed(1)}</b></div>
                  <div><span className="text-[#9CA3AF]">K/D</span> <b className="font-bold tabular-nums text-white">{Number(p.kd).toFixed(2)}</b></div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <Card className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Buscar"><input id="pr-search" className={inputCls} type="search" placeholder="Buscar por jogador no Power Ranking..." autoComplete="off" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} /></Field>
          <Field label="Tier"><Select id="pr-tier-filter" value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}><option value="">Todos os Tiers</option><option value="S+">Tier S+ (Lendários)</option><option value="S">Tier S (Elite)</option><option value="A">Tier A (Titulares)</option><option value="B">Tier B (Consistentes)</option><option value="C">Tier C (Apoio)</option></Select></Field>
          <Field label="Pote"><Select id="pr-pot-filter" value={f.pot} onChange={(e) => setF({ ...f, pot: e.target.value })}><option value="">Todos os Potes</option><option value="captain">Capitães</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Pote {n}</option>)}</Select></Field>
        </div>
        <div className="flex flex-wrap items-center gap-1"><span className="mr-1 text-[12px] text-[#9CA3AF]">Tiers:</span>{["", "S+", "S", "A", "B", "C"].map((t) => pill(t, f.tier === t, () => setF({ ...f, tier: t }), t ? (t === "S+" ? "⭐ S+" : t) : "Todos"))}
          <span className="ml-3 mr-1 text-[12px] text-[#9CA3AF]">Potes:</span>{["", "captain", "1", "2", "3", "4", "5"].map((t) => pill(t, f.pot === t, () => setF({ ...f, pot: t }), t === "" ? "Todos" : t === "captain" ? "Capitães" : `Pote ${t}`))}</div>
      </Card>
      <div className="flex justify-between text-[13px] text-[#9CA3AF]"><span id="pr-results-count">{all ? `Mostrando ${rows.length} de ${all.length} atletas` : "Carregando atletas…"}</span><span className="hidden sm:inline">Clique nos títulos de coluna para ordenar</span></div>
      <div className="overflow-x-auto rounded-2xl bg-[#13131A]">
        <table className="w-full min-w-[900px] text-[14px]">
          <thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th className="p-3">#</th><th className="p-2">Atleta</th><th className="p-2">Tier</th><th className="p-2">Pote</th>{th("pr", "PR Oficial")}<th className="p-2">Evolução</th>{th("rating", "Rating HLTV")}{th("adr", "ADR")}{th("kd", "K/D")}{th("winRate", "Win%")}{th("matchesPlayed", "Partidas")}</tr></thead>
          <tbody id="pr-tbody">
            {err ? <tr><td colSpan={11} className="p-8 text-center text-[#FCA5A5]">Não foi possível carregar os dados do Power Ranking.</td></tr>
              : !all ? <tr><td colSpan={11} className="p-4"><Skel h={240} /></td></tr>
              : !rows.length ? <tr><td colSpan={11} className="p-8 text-center"><strong className="text-white">Nenhum atleta encontrado</strong><p className="text-[13px] text-[#9CA3AF]">Nenhum jogador corresponde aos filtros ou busca informada.</p><button type="button" id="btn-reset-filters" onClick={() => setF({ search: "", tier: "", pot: "" })} className="mt-2 min-h-11 rounded-[10px] border border-[#3D3D4D] px-4 text-white">Limpar filtros</button></td></tr>
              : rows.map((p, i) => { const bars = sparkBars(p.history); return (
                <tr key={p.id} className={`border-t border-[#1F1F2E] ${podiumTop && i < 3 ? "bg-[rgba(212,68,0,.06)]" : ""}`}>
                  <td className="p-3 text-center text-[#9CA3AF]">#{i + 1}</td>
                  <td className="p-2"><div className="flex items-center gap-2"><Avatar p={p} alt={p.name} size={36} /><div className="min-w-0"><a href={`/player/${encodeURIComponent(p.id)}`} className="block truncate font-semibold text-white hover:text-[#FF8A4C]">{p.name}</a><span className="text-[12px] text-[#9CA3AF]">{p.role === "captain" ? "Capitão CJ7" : `Participante · ${p.matchesPlayed} partidas`}</span></div></div></td>
                  <td className="p-2"><Tier t={p.tier} /></td><td className="p-2"><Pot p={p} /></td>
                  <td className={`p-2 text-right font-semibold tabular-nums ${i === 0 && sort.key === "pr" ? "text-[#FACC15]" : "text-white"}`}>{p.pr.toFixed(3)}</td>
                  <td className="p-2">{bars ? <div className="flex h-6 items-end gap-0.5" title={`Histórico por temporada: ${bars.map((b) => b.rating.toFixed(2)).join(" | ")}`}>{bars.map((b: Any, j: number) => <span key={j} className={`w-1.5 rounded-sm ${b.best ? "bg-[#FF5500]" : "bg-[#3D3D4D]"}`} style={{ height: b.height }} />)}</div> : <span className="whitespace-nowrap text-[11px] text-[#9CA3AF]">Histórico indisponível</span>}</td>
                  <td className="p-2 text-right font-semibold tabular-nums text-white">{Number(p.rating).toFixed(2)}</td><td className="p-2 text-right tabular-nums">{Number(p.adr).toFixed(1)}</td><td className="p-2 text-right tabular-nums">{Number(p.kd).toFixed(2)}</td><td className="p-2 text-right tabular-nums">{Number(p.winRate).toFixed(1)}%</td><td className="p-2 text-right tabular-nums">{p.matchesPlayed}</td>
                </tr>); })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
