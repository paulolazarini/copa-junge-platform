"use client";
/**
 * /times/<id> e /confronto/<id> (CJ-010) em React — paridade com modules/cj7-team-page.js + Redesign Ticket 5/7.
 * Fontes: /data/fantasy-cj7-v3.json + /scout-cj7.json; resultados de modules/cj7-match-results.js;
 * análises de cj7-team-analysis.mjs / cj7-matchup-analysis.mjs (mesmos módulos puros). Somente leitura.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Card, Skel, Select } from "@/components/ui/cj";
import type { Any } from "@/lib/legacy/runtime";
import { cj7Standings } from "@/lib/cj7-live";
import { CJ7_GROUP_MATCHES, CJ7_PLAYOFFS, CJ7_TEAMS, teamName, teamLogo } from "../../../modules/pickem-core.mjs";
import { normalizeNickname as normalize, teamAnalysis } from "../../../modules/cj7-team-analysis.mjs";
import { matchupAnalysis } from "../../../modules/cj7-matchup-analysis.mjs";
import resultsMod from "../../../modules/cj7-match-results.js";
import anthemsMod from "../../../modules/cj7-anthems.js";
import { playerPhotoSources } from "@/lib/player-photo";
import { TeamClipsSection, useTeamClipIndex } from "@/components/times/TeamClips";
import "@/styles/cj7-team-dossier.css";

const Results = resultsMod as Any, Anthems = anthemsMod as Any;
const nf = (v: Any, d = 2) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const pct = (v: Any) => (v == null ? "—" : `${nf(v, 1)}%`);
const cnt = (v: Any) => nf(v, 0);
const dt = (v: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
const validUrl = (v: Any) => (/^https:\/\//.test(String(v || "")) ? String(v) : "");

const TEAM_PIN_BY_ID: Record<string, string> = {
  jubalecsttv: "/assets/emblems/badge-team-natus.png",
  iagolas: "/assets/emblems/badge-team-gnus.png",
  imb4: "/assets/emblems/badge-team-semxocah.png",
  daftzera: "/assets/emblems/badge-team-refluxo.png",
  lbasqueira: "/assets/emblems/badge-team-pina.png",
  umone1: "/assets/emblems/badge-team-luminoia.png",
};

export function mapKey(x: Any) { if (!x) return "de_dust2"; const c = String(x).toLowerCase().replace(/[^a-z0-9]/g, ""); for (const k of ["ancient", "anubis", "cache", "dust", "inferno", "mirage", "nuke"]) if (c.includes(k)) return k === "dust" ? "de_dust2" : `de_${k}`; return "de_dust2"; }
const Logo = ({ src, size = 22, alt = "" }: { src?: string; size?: number; alt?: string }) => src ? (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt={alt} width={size} height={size} className="inline-block shrink-0 object-contain" style={{ width: size, height: size }} />
) : null;
const Metrics = ({ e }: { e: [string, string][] }) => <dl className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-x-3 gap-y-2">{e.map(([k, v]) => <div key={k}><dt className="text-[11px] text-[#9CA3AF]">{k}</dt><dd className="text-[14px] font-semibold tabular-nums text-white">{v}</dd></div>)}</dl>;
const RosterStats = ({ e }: { e: [string, string][] }) => <dl className="cj7-dossier-stats">{e.map(([k, v]) => <div key={k} className="cj7-team-stat"><dt className="text-[11px] text-[#9CA3AF]">{k}</dt><dd className="text-[14px] font-semibold tabular-nums text-white">{v}</dd></div>)}</dl>;
const Bullets = ({ v }: { v?: string[] }) => v?.length ? <ul className="list-disc pl-5 text-[14px] text-[#D1D5DB]">{v.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="text-[14px] text-[#9CA3AF]">Não disponível nesta fonte.</p>;
const Section = ({ kicker, title, aside, children, id }: { kicker?: string; title: string; aside?: string; children: ReactNode; id: string }) => (
  <Card aria-labelledby={id} className="flex flex-col gap-4"><header className="flex flex-wrap items-end justify-between gap-2"><div>{kicker && <span className="text-[12px] text-[#9CA3AF]">{kicker}</span>}<h2 id={id} className="text-[20px] font-semibold text-white">{title}</h2></div>{aside && <span className="text-[12px] text-[#9CA3AF]">{aside}</span>}</header>{children}</Card>
);
const Det = ({ s, children }: { s: string; children: ReactNode }) => <details className="rounded-xl bg-[#0F0F15] p-3"><summary className="min-h-11 cursor-pointer py-2 text-[14px] text-white">{s}</summary><div className="flex flex-col gap-3 pt-2 text-[14px] text-[#D1D5DB] [&_h4]:font-semibold [&_h4]:text-white">{children}</div></details>;

function rosterFor(target: Any, fantasy: Any, statsByName: Map<string, Any>) {
  const valid = [target.name, target.captain, target.id].filter(Boolean);
  return (fantasy.players || []).filter((p: Any) => valid.includes(p.real_team) || valid.includes(p.captain) || valid.includes(p.draft_team)).sort((a: Any, b: Any) => a.pot - b.pot).map((p: Any) => {
    const raw = statsByName.get(normalize(p.nickname)), period = raw?.statsByTimeframe?.["1y"];
    return { ...p, scout: raw && { ...raw, ...period, matchProvenance: raw.provenanceByTimeframe?.["1y"] || raw.matchProvenance } };
  });
}
/** Resolução de rota idêntica a load() do legado. */
export function resolveRoute(pathname: string, search: string) {
  const parts = pathname.split("/").filter(Boolean), q = new URLSearchParams(search), mq = q.get("match") || q.get("confronto");
  let m: Any = mq ? CJ7_GROUP_MATCHES.find((x: Any) => x.id === mq) : null;
  if (!m && parts.includes("confronto")) {
    const c = parts[parts.length - 1];
    m = CJ7_GROUP_MATCHES.find((x: Any) => x.id === c);
    if (!m) { const h = q.get("home"), a = q.get("away"); if (h && a) m = CJ7_GROUP_MATCHES.find((x: Any) => (x.home === h && x.away === a) || (x.home === a && x.away === h)); }
    if (!m && c === "confronto") m = CJ7_GROUP_MATCHES[0];
  }
  if (!m) {
    const c = parts[parts.length - 1];
    m = CJ7_GROUP_MATCHES.find((x: Any) => x.id === c);
    if (!m && c?.includes("-vs-")) {
      const [t1, t2] = c.split("-vs-"), f = (t: string) => CJ7_TEAMS.find((x: Any) => x.id === t || x.name.toLowerCase().replace(/\s+/g, "-") === t.toLowerCase() || x.captain?.toLowerCase() === t.toLowerCase());
      const a = f(t1), b = f(t2);
      m = a && b ? CJ7_GROUP_MATCHES.find((x: Any) => (x.home === a.id && x.away === b.id) || (x.home === b.id && x.away === a.id)) : CJ7_GROUP_MATCHES.find((x: Any) => (x.home === t1 && x.away === t2) || (x.home === t2 && x.away === t1));
    }
  }
  if (m) return { kind: "matchup" as const, match: m };
  const slug = parts[parts.length - 1] || "", clean = slug.replace(/^time-/i, ""), lc = (s: string) => s.toLowerCase();
  const team = CJ7_TEAMS.find((t: Any) => t.id === slug || t.id === clean || lc(t.name).replace(/\s+/g, "-") === lc(slug) || lc(t.name).replace(/\s+/g, "-") === lc(clean) || t.captain?.toLowerCase() === lc(slug) || t.captain?.toLowerCase() === lc(clean));
  return team ? { kind: "team" as const, team } : { kind: "missing" as const };
}

function Empty({ t, m }: { t: string; m: string }) { return <section role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-[#13131A] p-6"><h1 className="text-[24px] font-semibold text-white">{t}</h1><p className="text-[#D1D5DB]">{m}</p><a className="text-[#FF8A4C] hover:underline" href="/times">Voltar aos Times CJ7</a></section>; }

export function TeamDossier() {
  const [route, setRoute] = useState<Any>(null);
  const [data, setData] = useState<Any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    const sync = () => setRoute(resolveRoute(location.pathname, location.search));
    sync(); window.addEventListener("popstate", sync);
    Promise.all([fetch("/data/fantasy-cj7-v3.json"), fetch("/scout-cj7.json")]).then(async ([a, b]) => {
      if (!a.ok || !b.ok) throw new Error("Não foi possível carregar os dados dos elencos.");
      const [fantasy, scout] = await Promise.all([a.json(), b.json()]);
      setData({ fantasy, scout, statsByName: new Map(scout.participants.map((i: Any) => [normalize(i.name), i])) });
    }).catch((e) => setErr(e.message || "Tente atualizar a página."));
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const selectMatch = (id: string) => { window.history.pushState(null, "", `/confronto/${id}?season=COPA_JUNGE_7`); setRoute(resolveRoute(location.pathname, location.search)); scrollTo({ top: 0, behavior: "smooth" }); };
  let body: ReactNode = <Skel h={480} />;
  if (err) body = <Empty t="Dados indisponíveis" m={err} />;
  else if (route?.kind === "missing") body = <Empty t="Time não encontrado" m="Confira o nome do time ou confronto na lista oficial da CJ7." />;
  else if (route && data) {
    if (route.kind === "team") { const r = rosterFor(route.team, data.fantasy, data.statsByName); body = r.length !== 5 ? <Empty t="Dados indisponíveis" m={`Formação incompleta para ${route.team.name}.`} /> : <TeamView team={route.team} roster={r} />; }
    else { const A = CJ7_TEAMS.find((t: Any) => t.id === route.match.home), B = CJ7_TEAMS.find((t: Any) => t.id === route.match.away); body = !A || !B ? <Empty t="Dados indisponíveis" m="Times do confronto não encontrados." /> : <MatchupView match={route.match} A={A} B={B} rA={rosterFor(A, data.fantasy, data.statsByName)} rB={rosterFor(B, data.fantasy, data.statsByName)} onSelect={selectMatch} />; }
  }
  return <main id="cj7-team-page" data-cj7-team={route?.team?.id} aria-busy={!data && !err} className="shell flex flex-col gap-5 pb-32 pt-6">{body}</main>;
}

function PlayerCard({ player, team, plays = 0 }: Any) {
  const stat = player.scout, stats = stat?.statsCJ || {}, tac = stat?.tactical || {}, review = stat?.tacticalReview, prov = stat?.matchProvenance;
  const captain = Boolean(player.is_captain) || (team?.captain && normalize(player.nickname) === normalize(team.captain)) || (player.captain && normalize(player.nickname) === normalize(player.captain)) || normalize(player.nickname) === normalize(player.real_team);
  const photo = playerPhotoSources(player);
  const avatar = photo?.src || validUrl(player.avatar || stat?.avatar);
  const [imgOk, setImgOk] = useState(true);
  const mark = team?.logo;
  return (
    <article className="cj7-dossier-card flex flex-col gap-3 rounded-2xl p-4">
      {mark ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cj7-dossier-watermark" src={mark} alt="" aria-hidden="true" width={220} height={220} />
      ) : null}
      <header className="flex items-center gap-3">
        {avatar && imgOk ? (
          <span className="cj7-team-portrait">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={avatar} srcSet={photo?.srcSet} sizes="80px" alt="" width={80} height={80} loading="lazy" onError={() => setImgOk(false)} />
          </span>
        ) : <span aria-hidden="true" className="cj7-team-portrait text-[24px] text-[#9CA3AF]">{player.nickname.slice(0, 1).toUpperCase()}</span>}
        <div className="min-w-0 flex-1">
          <span className="text-[11px] font-semibold text-[#FF8A4C]">{captain ? "CAPITÃO" : `POTE ${player.pot}`}</span>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[18px] font-semibold text-white">{player.nickname}</h3>
              <p className="truncate text-[12px] text-[#9CA3AF]">{team?.name}</p>
            </div>
            {mark ? <span className="cj7-dossier-badge" aria-hidden="true"><Logo src={mark} size={28} alt="" /></span> : null}
          </div>
          <p className="text-[12px] text-[#9CA3AF]">{stat?.playstyle?.archetype || "Arquétipo não disponível"}</p>
          {plays > 0 ? <a href={`/times/${team.id}?season=COPA_JUNGE_7&jogador=${encodeURIComponent(player.nickname)}#team-clips-title`} className="text-[13px] font-semibold text-[#0EA5E9] hover:underline">{plays === 1 ? "1 jogada" : `${plays} jogadas`}</a> : <p className="text-[13px] text-[#9CA3AF]">Sem jogada</p>}
        </div>
      </header>
      <RosterStats e={[["PR oficial", nf(player.pr, 3)], ["FACEIT Elo", cnt(stat?.faceit?.elo)], ["Nível FACEIT", cnt(stat?.faceit?.level)], ["Rating", nf(stats.rating)], ["ADR", nf(stats.adr, 1)], ["Win rate", pct(stats.winRate)], ["K/D", nf(stats.kd)], ["HS", pct(stats.headshotPercentage)], ["Partidas CJ", cnt(stats.matchesPlayed)]]} />
      {!stat ? <p className="text-[14px] text-[#9CA3AF]">Scout indisponível para este jogador.</p> : (<>
        <Det s={`Estatísticas e mapas de ${player.nickname}`}>
          <RosterStats e={[["Vitórias", cnt(stats.wins)], ["Derrotas", cnt(stats.losses)], ["K/R", nf(stats.kr)], ["Kills/jogo", nf(stats.kills, 1)], ["Mortes/jogo", nf(stats.deaths, 1)], ["Assist./jogo", nf(stats.assists, 1)], ["Ranking CJ", cnt(stats.position)], ["Pontos CJ", cnt(stats.rankingPoints)], ["Pico de pontos", cnt(stats.peakRankingPoints)], ["Sequência atual", cnt(stats.currentStreak)], ["Maior sequência", cnt(stats.longestWinStreak)], ["Temporadas", cnt(stats.activeSeasonsCount)], ["First kills", cnt(tac.firstKills)], ["First deaths", cnt(tac.firstDeaths)], ["Duelos ganhos", pct(tac.firstKillRate)], ["Clutches ganhos", cnt(tac.clutchWins)], ["Tentativas clutch", cnt(tac.clutchAttempts)], ["Clutch WR", pct(tac.clutchRate)], ["1v1 ganhos", cnt(tac.clutch1v1)], ["Tentativas 1v1", cnt(tac.clutch1v1Attempts)], ["Conversão 1v1", tac.clutch1v1Attempts > 0 ? pct((tac.clutch1v1 / tac.clutch1v1Attempts) * 100) : "Não disponível"], ["Dano utilitário", cnt(tac.utilityDamage)], ["Flashes eficientes", cnt(tac.flashSuccesses)], ["Dano util./jogo", stats.matchesPlayed > 0 && tac.utilityDamage != null ? nf(tac.utilityDamage / stats.matchesPlayed, 1) : "Não disponível"], ["Flashes/jogo", stats.matchesPlayed > 0 && tac.flashSuccesses != null ? nf(tac.flashSuccesses / stats.matchesPlayed, 1) : "Não disponível"], ["País", stat.country?.toUpperCase() || "Não disponível"], ["Jogos nos mapas", cnt(stat.mapPoolSummary?.totalMatches)], ["V / D nos mapas", `${cnt(stat.mapPoolSummary?.wins)} / ${cnt(stat.mapPoolSummary?.losses)}`], ["WR nos mapas", pct(stat.mapPoolSummary?.winRate)], ["Pentakills", cnt(tac.pentaKills)], ["Kills de faca", cnt(tac.knifeKills)], ["Preço na escalação", nf(player.price, 1)]]} />
          <h4>Estilo e custo-benefício</h4><p>{stat.playstyle?.archetypeDesc || "Descrição não disponível."}</p>
          <p>{stat.costBenefit?.status || "Custo-benefício não disponível"} · diferença rating/PR: {nf(stat.costBenefit?.diff, 3)}</p>
          <h4>Forças</h4><Bullets v={stat.playstyle?.strengths} /><h4>Pontos de atenção</h4><Bullets v={stat.playstyle?.weaknesses} />
          <h4>Mapas individuais</h4>
          <div role="region" aria-label={`Mapas de ${player.nickname}`} tabIndex={0} className="overflow-x-auto"><table className="w-full text-[13px] tabular-nums"><thead><tr className="text-left text-[#9CA3AF]"><th className="py-1">Mapa</th><th>Jogos</th><th>V / D</th><th>WR</th><th>Rating</th><th>ADR</th></tr></thead><tbody>{Object.values(stat.maps || {}).map((m: Any) => <tr key={m.name} className="border-t border-[#1F1F2E]"><th scope="row" className="py-1 text-left font-normal text-white">{m.name}</th><td>{cnt(m.matches)}</td><td>{cnt(m.wins)} / {cnt(m.losses)}</td><td>{pct(m.winRate)}</td><td>{nf(m.avgRating)}</td><td>{nf(m.avgAdr, 1)}</td></tr>)}</tbody></table></div>
          <p>Melhor mapa: {stat.bestMap?.name || "Não disponível"} · maior dificuldade: {stat.worstMap?.name || "Não disponível"}.</p>
          <p>Distribuição estimada da base: {cnt(prov?.cjStats)} jogos CJ, {cnt(prov?.faceit)} FACEIT e {cnt(prov?.csNormal)} CS normal. Total estimado: {cnt(prov?.total)}.</p>
        </Det>
        {review && <Det s={`Dossiê tático de ${player.nickname}`}><p>Dossiê de referência anual.</p><p><strong className="text-white">{review.verdict}</strong></p><p>{review.diagnosis}</p><h4>Forças</h4><Bullets v={review.strengths} /><h4>Gargalos</h4><Bullets v={review.bottlenecks} /><h4>Ajustes de jogo</h4><Bullets v={review.playstyleOptimization} /><h4>Conselhos de mapas</h4><Bullets v={Object.values(review.mapPoolAdvice || {}) as string[]} /></Det>}
      </>)}
      <nav aria-label={`Perfis de ${player.nickname}`} className="flex flex-wrap gap-2">{Object.entries(stat?.links || {}).filter(([, u]) => validUrl(u)).map(([s, u]) => <a key={s} href={u as string} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-[#3D3D4D] px-3 text-[13px] text-white hover:bg-[#262636]">{({ faceit: "FACEIT", statscj: "StatsCJ", steam: "Steam", csstats: "CSStats" } as Record<string, string>)[s] || s} ↗</a>)}</nav>
    </article>
  );
}

type TeamSubTab = "elenco" | "mapas" | "h2h";

function TeamView({ team, roster }: Any) {
  const [subTab, setSubTab] = useState<TeamSubTab>("elenco");
  useEffect(() => { document.title = `${team.name} · Times CJ7 · Copa Junge`; }, [team]);
  const clips = useTeamClipIndex(roster, team.id);
  useEffect(() => {
    if (clips.status !== "ready" || location.hash !== "#team-clips-title") return;
    document.getElementById("team-clips-title")?.scrollIntoView({ block: "start" });
  }, [clips.status]);

  const standings = useMemo(() => cj7Standings(), []);
  const standingRow = useMemo(
    () => standings.rows.find((r) => r.id.toLowerCase() === String(team.id).toLowerCase()) || null,
    [standings.rows, team.id]
  );

  const an = useMemo(() => teamAnalysis(roster), [roster]);
  const complete = an.maps.filter((m: Any) => m.coverage === roster.length && m.winRate !== null), best = complete[0], worst = complete.length > 1 ? complete.at(-1) : null;
  const matches = CJ7_GROUP_MATCHES.filter((m: Any) => m.home === team.id || m.away === team.id);
  const anthem = Anthems.anthemFor?.(team.id, "COPA_JUNGE_7");
  const pinSrc = TEAM_PIN_BY_ID[String(team.id).toLowerCase()] || team.logo;

  return (<>
    <nav aria-label="Breadcrumb" className="text-[13px] text-[#9CA3AF]">
      <a href="/times" className="hover:text-white">Times CJ7</a> / <span aria-current="page" className="text-white">{team.name}</span>
    </nav>

    {/* 1. Hero do Time (.pin-hero-card) */}
    <header className="pin-hero-card flex-wrap justify-between">
      <div className="flex flex-wrap items-center gap-5">
        <div className="pin-img-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pinSrc}
            alt={`Pin ${team.name}`}
            onError={(e) => {
              if (team.logo && e.currentTarget.src !== team.logo) {
                e.currentTarget.src = team.logo;
              }
            }}
          />
        </div>
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="chip chip-orange">
              <svg className="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Pin Oficial CJ7
            </span>
            {standingRow ? (
              <span className="chip chip-cyan">
                {standingRow.positionLabel} Colocado · {standingRow.points} PTS
              </span>
            ) : (
              <span className="chip chip-cyan">{team.pr.toLocaleString("pt-BR")} PR</span>
            )}
            {standingRow ? (
              standingRow.positionStart > 0 && standingRow.positionStart <= 4 ? (
                <span className="chip chip-green">Classificado aos Playoffs</span>
              ) : (
                <span className="chip">Eliminado</span>
              )
            ) : null}
          </div>
          <h1 className="cj7-team-title font-display text-[38px] leading-none tracking-[0.5px] text-white sm:text-[44px]">
            {team.name}
          </h1>
          <p className="mt-1.5 text-[13px] text-[#9CA3AF]">
            Capitão: <strong className="text-white">{team.captain || team.name}</strong> · {team.pr.toLocaleString("pt-BR")} PR de formação{standingRow ? ` · ${standingRow.positionStart > 0 && standingRow.positionStart <= 4 ? "Classificado aos Playoffs" : "Eliminado na Fase de Grupos"}` : ""}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {anthem ? (
          <a
            className="btn-primary"
            href={anthem.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ouvir hino de ${anthem.name} no YouTube (abre em nova aba)`}
          >
            Ouvir Hino Oficial ↗
          </a>
        ) : null}
        <a className="btn-secondary" href="/times">
          Todos os Times
        </a>
      </div>

      {standingRow && (
        <div className="mt-2 flex w-full flex-wrap items-center gap-3 border-t border-white/[0.08] pt-3 text-[13px] text-[#9CA3AF]">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Pontos:</span>
            <strong className="font-display text-[18px] tabular-nums text-white">{standingRow.points} PTS</strong>
          </div>
          <span className="text-[#3D3D4D]" aria-hidden="true">·</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Campanha:</span>
            <strong className="tabular-nums font-semibold text-white">{standingRow.wins}V - {standingRow.draws}E - {standingRow.losses}D</strong>
          </div>
          <span className="text-[#3D3D4D]" aria-hidden="true">·</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Saldo de Rounds:</span>
            <strong className={`tabular-nums font-semibold ${standingRow.roundDiff > 0 ? "text-[#10B981]" : standingRow.roundDiff < 0 ? "text-[#EF4444]" : "text-white"}`}>
              {standingRow.roundDiff > 0 ? `+${standingRow.roundDiff}` : standingRow.roundDiff} RD
            </strong>
          </div>
          <span className="text-[#3D3D4D]" aria-hidden="true">·</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">Aproveitamento:</span>
            <strong className="tabular-nums font-semibold text-[#0EA5E9]">
              {standingRow.played > 0 ? `${Math.round((standingRow.points / (standingRow.played * 3)) * 100)}%` : "—"}
            </strong>
          </div>
        </div>
      )}
    </header>

    {/* 2. Sub-abas da Equipe (Elenco Oficial, Desempenho por Mapa, Confrontos Diretos H2H) */}
    <nav className="sub-nav-bar" role="tablist" aria-label={`Seções de ${team.name}`}>
      <button
        type="button"
        role="tab"
        aria-selected={subTab === "elenco"}
        onClick={() => setSubTab("elenco")}
        className={`sub-tab-btn ${subTab === "elenco" ? "active" : ""}`}
      >
        Elenco Oficial (5 Atletas)
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={subTab === "mapas"}
        onClick={() => setSubTab("mapas")}
        className={`sub-tab-btn ${subTab === "mapas" ? "active" : ""}`}
      >
        Desempenho por Mapa
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={subTab === "h2h"}
        onClick={() => setSubTab("h2h")}
        className={`sub-tab-btn ${subTab === "h2h" ? "active" : ""}`}
      >
        Confrontos Diretos (H2H)
      </button>
    </nav>

    {/* ABA 1: ELENCO OFICIAL (5 ATLETAS) */}
    {subTab === "elenco" && (
      <div className="flex flex-col gap-5" data-testid="team-tab-elenco">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {roster.map((p: Any) => {
            const stat = p.scout;
            const stats = stat?.statsCJ || {};
            const isCap = Boolean(p.is_captain) || (team?.captain && normalize(p.nickname) === normalize(team.captain)) || normalize(p.nickname) === normalize(p.real_team);
            const photo = playerPhotoSources(p);
            const avatar = photo?.src || validUrl(p.avatar || stat?.avatar) || "/assets/icons/user.svg";
            const roleLabel = isCap ? "Capitão / IGL" : (stat?.playstyle?.archetype || `Pote ${p.pot}`);
            return (
              <div
                key={p.nickname}
                className="card-item flex flex-col justify-between gap-3"
                style={{
                  borderColor: isCap ? "rgba(255, 85, 0, 0.45)" : "rgba(14, 165, 233, 0.3)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div className="size-[42px] shrink-0 overflow-hidden rounded-md border border-[#2D2D3D] bg-[#0A0A0F]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatar}
                      srcSet={photo?.srcSet}
                      alt={p.nickname}
                      className="size-full object-cover"
                      onError={(e) => { e.currentTarget.src = "/assets/icons/user.svg"; }}
                    />
                  </div>
                  <div className="min-w-0">
                    <strong className="block truncate text-[14px] text-white">{p.nickname}</strong>
                    <span className={`flex items-center gap-1 truncate text-[11px] font-semibold ${isCap ? "text-[#FF5500]" : "text-[#0EA5E9]"}`}>
                      {isCap && (
                        <svg className="size-3 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M2 19h20v2H2v-2zM2 5l5 3.5L12 2l5 6.5L22 5v12H2V5z" />
                        </svg>
                      )}
                      {roleLabel}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-around border-t border-[#2D2D3D] pt-2 text-[12px] font-semibold tabular-nums text-[#E5E7EB]">
                  <span className={Number(stats.rating) >= 1.2 ? "text-[#10B981]" : ""} title="Rating">{nf(stats.rating)} Rtg</span>
                  <span className={Number(stats.kd) >= 1.2 ? "text-[#10B981]" : ""} title="K/D">{nf(stats.kd)} KD</span>
                  <span className={Number(stats.adr) >= 85 ? "text-[#10B981]" : ""} title="ADR">{nf(stats.adr, 1)} ADR</span>
                  <span title="Headshot %">{stats.headshotPercentage != null ? `${Math.round(Number(stats.headshotPercentage))}% HS` : "—"}</span>
                </div>
              </div>
            );
          })}
        </div>

        <Section id="team-analysis-title" title="Sinergia e perfil do time" aside={`${an.coverage}/5 jogadores com scout`}>
          <Metrics e={[["PR médio oficial", nf(roster.reduce((t: number, p: Any) => t + p.pr, 0) / roster.length, 3)], ["Rating médio", nf(an.rating)], ["ADR médio", nf(an.adr, 1)], ["Elo médio", cnt(an.elo)], ["Duelos de abertura", pct(an.openingRate)], ["First kills / deaths", `${cnt(an.firstKills)} / ${cnt(an.firstDeaths)}`], ["Clutches individuais", cnt(an.clutches)]]} />
          <h3 className="font-semibold text-white">Composição de funções</h3>
          <ul className="flex flex-wrap gap-2">{Object.entries(an.roles).map(([r, t]) => <li key={r} className="rounded-lg bg-[#1F1F2E] px-3 py-1 text-[13px] text-[#D1D5DB]"><strong className="text-white">{t as number}</strong> {r}</li>)}</ul>
          <Bullets v={an.insights} />
        </Section>

        <Section id="team-roster-title" title="Dossiê Individual dos 5 Atletas" aside="Ordenados por pote do draft">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {roster.map((p: Any) => <PlayerCard key={p.nickname} player={p} team={team} plays={clips.byNick.get(normalize(p.nickname)) || 0} />)}
          </div>
        </Section>
      </div>
    )}

    {/* ABA 2: DESEMPENHO POR MAPA */}
    {subTab === "mapas" && (
      <div className="flex flex-col gap-5" data-testid="team-tab-mapas">
        <Section id="team-maps-title" kicker="7 mapas competitivos" title="Desempenho por Mapa (Win Rate)" aside="Referência histórica individual">
          <p className="text-[14px] text-[#D1D5DB]">
            {best ? (
              <>
                Maior aproveitamento agregado: <strong className="text-white">{best.name} ({pct(best.winRate)})</strong>
                {worst && <> · menor aproveitamento: <strong className="text-white">{worst.name} ({pct(worst.winRate)})</strong></>}.
              </>
            ) : (
              "Não há cobertura completa para comparar os mapas dos cinco jogadores."
            )}
          </p>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {an.maps.map((m: Any) => {
              const k = mapKey(m.id || m.name);
              const wrNum = Number(m.winRate ?? 0);
              const wrColor = wrNum >= 55 ? "text-[#10B981]" : wrNum >= 45 ? "text-[#0EA5E9]" : "text-[#F59E0B]";
              return (
                <article key={m.name} className="card-surface relative overflow-hidden p-4">
                  <div aria-hidden="true" className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url('/assets/maps/bgs/${k}.jpg')` }} />
                  <div className="relative flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#9CA3AF]">{m.name}</span>
                      <Logo src={`/assets/maps/${k}.png`} size={28} />
                    </div>
                    <div className={`font-display text-[34px] leading-none tabular-nums ${wrColor}`}>
                      {m.winRate !== null ? pct(m.winRate) : "—"}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F1F2E]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          wrNum >= 55 ? "bg-[#10B981]" : wrNum >= 45 ? "bg-[#0EA5E9]" : "bg-[#F59E0B]"
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, wrNum))}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#9CA3AF]">Win Rate</span>
                    <div className="mt-1 flex flex-wrap gap-2 border-t border-white/[0.06] pt-2 text-[12px] tabular-nums text-[#D1D5DB]">
                      <span>Rating <strong className="text-white">{nf(m.rating)}</strong></span>
                      <span>ADR <strong className="text-white">{nf(m.adr, 1)}</strong></span>
                      <span><strong className="text-white">{cnt(m.matches)}</strong> jogos</span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <Det s="Ver dados em tabela tradicional">
            <div className="overflow-x-auto">
              <table className="stats-table w-full text-[13px] tabular-nums">
                <thead>
                  <tr className="text-left text-[#9CA3AF]">
                    <th>Mapa</th>
                    <th>WR histórico</th>
                    <th>Rating médio</th>
                    <th>ADR médio</th>
                    <th>Amostras</th>
                    <th>Jogadores</th>
                  </tr>
                </thead>
                <tbody>
                  {an.maps.map((m: Any) => (
                    <tr key={m.name} className="border-t border-[#1F1F2E]">
                      <th scope="row" className="py-2 text-left font-semibold text-white">{m.name}</th>
                      <td className="tabular-nums">{pct(m.winRate)}</td>
                      <td className="tabular-nums">{nf(m.rating)}</td>
                      <td className="tabular-nums">{nf(m.adr, 1)}</td>
                      <td className="tabular-nums">{cnt(m.matches)}</td>
                      <td className="tabular-nums">{m.coverage}/5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Det>
        </Section>
      </div>
    )}

    {/* ABA 3: CONFRONTOS DIRETOS (H2H) */}
    {subTab === "h2h" && (
      <div className="flex flex-col gap-5" data-testid="team-tab-h2h">
        <div className="card-surface overflow-x-auto p-0">
          <table className="stats-table w-full text-[13px] tabular-nums">
            <thead className="bg-[#0A0A0F]/60 text-[11px] font-bold uppercase tracking-[0.5px] text-[#9CA3AF]">
              <tr>
                <th scope="col" className="px-4 py-3 text-left">Rodada</th>
                <th scope="col" className="px-4 py-3 text-left">Adversário</th>
                <th scope="col" className="px-4 py-3 text-center">Placar</th>
                <th scope="col" className="hidden px-4 py-3 text-left md:table-cell">Mapas</th>
                <th scope="col" className="min-w-[155px] whitespace-nowrap px-4 py-3 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m: Any) => {
                const opp = m.home === team.id ? m.away : m.home;
                const r = Results.resultForFixture(m);
                const sc = r ? Results.seriesScore(r) : null;
                const mine = sc ? (r.teamA === team.id ? sc.teamA : sc.teamB) : null;
                const theirs = sc ? (r.teamA === team.id ? sc.teamB : sc.teamA) : null;
                const won = mine != null && theirs != null && mine > theirs;
                const lost = mine != null && theirs != null && mine < theirs;
                const draw = mine != null && theirs != null && mine === theirs;

                return (
                  <tr key={m.id} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-3 text-[#9CA3AF]">
                      <strong className="text-white">R{m.round}</strong> · {dt(m.scheduledAt)}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`/times/${opp}?season=COPA_JUNGE_7`}
                        className="flex min-h-11 items-center gap-2.5 font-bold text-white hover:text-[#FF5500]"
                      >
                        <div className="team-shield-box">
                          <Logo src={teamLogo(opp)} size={24} />
                        </div>
                        <span>{teamName(opp)}</span>
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center font-display text-[20px] font-bold tabular-nums text-white">
                      {r ? `${mine} – ${theirs}` : "—"}
                    </td>
                    <td className="hidden px-4 py-3 text-[12px] tabular-nums text-[#9CA3AF] md:table-cell">
                      {r
                        ? r.maps
                            .map((x: Any) => `${x.name} (${r.teamA === team.id ? `${x.teamAScore}–${x.teamBScore}` : `${x.teamBScore}–${x.teamAScore}`})`)
                            .join(" · ")
                        : "Aguardando confronto"}
                    </td>
                    <td className="min-w-[155px] whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {won ? (
                          <span className="chip chip-green">Vitória</span>
                        ) : draw ? (
                          <span className="chip chip-cyan">Empate</span>
                        ) : lost ? (
                          <span className="chip chip-red">Derrota</span>
                        ) : (
                          <span className="chip chip-orange">Agendado</span>
                        )}
                        <a
                          href={`/confronto/${m.id}?season=COPA_JUNGE_7`}
                          className="btn-secondary min-h-9 px-2.5 py-1 text-[11px]"
                        >
                          Raio-X →
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <Section id="team-playoffs-title" kicker="Classificação Top 4" title="Agenda dos Playoffs (MD3)">
          <ol className="flex flex-col gap-2 text-[14px]">
            {CJ7_PLAYOFFS.map((m: Any) => (
              <li key={m.label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] px-3.5 py-2.5">
                <span className="font-semibold text-white">{m.label} · MD3</span>
                <span className="text-[#9CA3AF]">{m.home} × {m.away}</span>
                <time className="tabular-nums text-[#0EA5E9]" dateTime={`${m.date}T${m.time}:00-03:00`}>
                  {dt(`${m.date}T${m.time}:00-03:00`)}
                </time>
              </li>
            ))}
          </ol>
        </Section>
      </div>
    )}

    {clips.status === "ready" && (
      <Section id="team-clips-title" kicker="Mapas e jogadas" title="Clipes do time" aside={clips.highlights + clips.plays > 0 ? `${clips.highlights} mapas · ${clips.plays} jogadas` : undefined}>
        <TeamClipsSection team={team} roster={roster} index={clips} />
      </Section>
    )}

    <nav aria-label="Ferramentas da CJ7" className="flex flex-wrap gap-2.5">
      <a className="btn-primary" href="/pickem?season=COPA_JUNGE_7">Pick’em CJ7</a>
      <a className="btn-secondary" href="/scout?season=COPA_JUNGE_7">Scout e Dossiê</a>
      <a className="btn-secondary" href="/times">Todos os Times</a>
    </nav>
  </>);
}

const adv = (cond: "A" | "B" | "=", A: string, B: string, prefix = "Vantagem ") => <span className={`rounded-md px-2 py-0.5 text-[12px] ${cond === "A" ? "bg-[rgba(212,68,0,.15)] text-[#FF8A4C]" : cond === "B" ? "bg-[rgba(14,165,233,.15)] text-[#7DD3FC]" : "bg-[#1F1F2E] text-[#9CA3AF]"}`}>{cond === "A" ? prefix + A : cond === "B" ? prefix + B : "Equilibrado"}</span>;
const cmp = (a: number, b: number, tol: number): "A" | "B" | "=" => (a > b + tol ? "A" : b > a + tol ? "B" : "=");

function VetoCard({ t, v }: Any) { return (
    <article className="flex flex-col gap-3 rounded-2xl bg-[#0F0F15] p-4"><h3 className="flex items-center gap-2 font-semibold text-white"><Logo src={t.logo} />Recomendações para {t.name}</h3>
      {[["Banimento Prioritário (Permaban)", v.ban.name, v.banReason], ["Pick Recomendado", v.pick.name, v.pickReason]].map(([l, n, r]) => <div key={l}><span className="text-[12px] text-[#9CA3AF]">{l}</span><div className="flex items-center gap-2"><Logo src={`/assets/maps/${mapKey(n)}.png`} size={24} /><span className="text-white">{n}</span></div><p className="text-[13px] text-[#D1D5DB]">{r}</p></div>)}</article>
  ); }

function MatchupView({ match, A, B, rA, rB, onSelect }: Any) {
  useEffect(() => { document.title = `Raio-X: ${A.name} × ${B.name} · CJ7`; }, [A, B]);
  const an = useMemo(() => matchupAnalysis(A, rA, B, rB), [A, rA, B, rB]);
  const a = an.teamA.analysis, b = an.teamB.analysis, res = Results.resultForFixture(match), sc = res ? Results.seriesScore(res) : null;
  return (<>
    <nav aria-label="Breadcrumb" className="text-[13px] text-[#9CA3AF]"><a href="/times" className="hover:text-white">Times CJ7</a> / Confrontos / <span aria-current="page" className="text-white">{A.name} × {B.name}</span></nav>
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">{[A, B].map((t, i) => (<div key={t.id} className="flex items-center gap-3">{i === 1 && <span aria-hidden="true" className="mr-2 font-display text-[28px] text-[#9CA3AF]">VS</span>}<Logo src={t.logo} size={56} alt={t.name} /><div><span className="text-[11px] text-[#9CA3AF]">Time {i ? "B" : "A"}</span><h1 className="font-display text-[28px] leading-8 text-white">{t.name}</h1><small className="text-[#9CA3AF]">Capitão: {t.captain || t.name}</small></div></div>))}</div>
      <p className="text-[13px] text-[#9CA3AF]">Rodada {match.round} · Fase de Grupos · MD2 · {dt(match.scheduledAt)} (Horário de Brasília) · {res ? "Resultado concluído · análise tática histórica" : "Raio-X pré-jogo & análise tática"}</p>
      <label className="sr-only" htmlFor="cj7-matchup-select">Trocar confronto</label>
      <Select id="cj7-matchup-select" className="select max-w-md" value={match.id} onChange={(e) => onSelect(e.target.value)}>{CJ7_GROUP_MATCHES.map((m: Any) => <option key={m.id} value={m.id}>R{m.round}: {teamName(m.home)} × {teamName(m.away)}</option>)}</Select>
    </header>
    <nav aria-label="Navegação dos times no confronto" className="flex flex-wrap gap-2">{[A, B].map((t) => <a key={t.id} href={`/times/${t.id}?season=COPA_JUNGE_7`} className="btn-secondary"><Logo src={t.logo} size={16} />{t.name}</a>)}<a href="/times" className="btn-secondary">Todos os times</a></nav>
    {res && <Section id="cj7-official-result-title" kicker="Resultado da série" title={`${sc.teamA}–${sc.teamB}`} aside="Concluída"><ol className="flex flex-wrap gap-3 text-[14px]">{res.maps.map((m: Any) => <li key={m.name} className="rounded-lg bg-[#1F1F2E] px-3 py-1 tabular-nums text-white">{m.name} <strong>{m.teamAScore}–{m.teamBScore}</strong></li>)}</ol><a href={res.faceitUrl} target="_blank" rel="noopener noreferrer" className="text-[14px] text-[#FF8A4C]" aria-label={`Abrir sala FACEIT: ${A.name} contra ${B.name}`}>Sala FACEIT ↗</a></Section>}
    <Section id="matchup-head-title" kicker="Head-to-Head" title="Comparativo das Equipes" aside="Métricas históricas agregadas (1 ano)">
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-[14px] tabular-nums"><thead><tr className="text-[12px] text-[#9CA3AF]"><th className="text-left">Métrica coletiva</th><th>{A.name}</th><th>Balanço</th><th>{B.name}</th></tr></thead><tbody className="text-center [&_td]:py-2 [&_th]:py-2">
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">Power Ranking Oficial</th><td><strong>{A.pr.toLocaleString("pt-BR")} PR</strong></td><td><span className="rounded-md bg-[#1F1F2E] px-2 py-0.5 text-[12px]">{A.pr > B.pr ? `+ ${A.pr - B.pr} ${A.name}` : B.pr > A.pr ? `+ ${B.pr - A.pr} ${B.name}` : "Empate"}</span></td><td><strong>{B.pr.toLocaleString("pt-BR")} PR</strong></td></tr>
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">Rating Médio do Elenco</th><td>{nf(a.rating)}</td><td>{adv(cmp(a.rating || 0, b.rating || 0, 0.02), A.name, B.name)}</td><td>{nf(b.rating)}</td></tr>
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">ADR Médio do Elenco</th><td>{nf(a.adr, 1)}</td><td>{adv(cmp(a.adr || 0, b.adr || 0, 2), A.name, B.name)}</td><td>{nf(b.adr, 1)}</td></tr>
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">Elo Médio FACEIT</th><td>{cnt(a.elo)}</td><td>{adv(cmp(a.elo || 0, b.elo || 0, 50), A.name, B.name)}</td><td>{cnt(b.elo)}</td></tr>
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">Duelos de Abertura (WR)</th><td>{pct(a.openingRate)} <small>({cnt(a.firstKills)}/{cnt(a.firstDeaths)})</small></td><td>{adv(cmp(a.openingRate || 0, b.openingRate || 0, 3), A.name, B.name)}</td><td>{pct(b.openingRate)} <small>({cnt(b.firstKills)}/{cnt(b.firstDeaths)})</small></td></tr>
        <tr className="border-t border-[#1F1F2E]"><th scope="row" className="text-left font-normal text-white">Clutches Individuais Ganhos</th><td>{cnt(a.clutches)} vitórias</td><td>{adv(cmp(a.clutches || 0, b.clutches || 0, 0), A.name, B.name, "Mais clutches ")}</td><td>{cnt(b.clutches)} vitórias</td></tr>
      </tbody></table></div>
    </Section>
    <Section id="matchup-veto-title" kicker="Vetos & Pick/Ban" title="Recomendação de Banimentos e Escolhas" aside="Planejamento tático de vetos (MD2)">
      <div className="grid gap-3 md:grid-cols-2"><VetoCard t={A} v={an.vetoA} /><VetoCard t={B} v={an.vetoB} /></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-[14px] tabular-nums"><caption className="text-left text-[12px] text-[#9CA3AF]">Comparativo histórico agregado nos 7 mapas competitivos da CJ7.</caption><thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th>Mapa</th><th>{A.name} (WR / Rating)</th><th className="text-center">Vantagem teórica</th><th>{B.name} (WR / Rating)</th><th>Amostras somadas</th></tr></thead><tbody>{an.maps.map((m: Any) => <tr key={m.name} className="border-t border-[#1F1F2E]"><th scope="row" className="flex items-center gap-2 py-2 text-left font-normal text-white"><Logo src={`/assets/maps/${mapKey(m.name)}.png`} />{m.name}</th><td>{pct(m.teamA.winRate)} · {nf(m.teamA.rating)}</td><td className="text-center">{adv(m.advantage === "teamA" ? "A" : m.advantage === "teamB" ? "B" : "=", A.name, B.name)}</td><td>{pct(m.teamB.winRate)} · {nf(m.teamB.rating)}</td><td>{cnt(m.teamA.matches + m.teamB.matches)} jogos</td></tr>)}</tbody></table></div>
    </Section>
    <Section id="matchup-rosters-title" kicker="Arquétipos & Elencos" title="Análise da Composição" aside="Distribuição de funções táticas dos elencos">
      <div className="grid gap-4 md:grid-cols-2">{[[A, rA, a], [B, rB, b]].map(([t, r, x]: Any) => <div key={t.id} className="flex flex-col gap-2"><h3 className="flex items-center gap-2 font-semibold text-white"><Logo src={t.logo} />{t.name}</h3><ul className="flex flex-col gap-1 text-[14px]">{r.map((p: Any) => <li key={p.nickname} className="flex justify-between gap-2"><strong className="text-white">Pote {p.pot}: {p.nickname}</strong><span className="text-[#9CA3AF]">{p.scout?.playstyle?.archetype || "Flex"}</span></li>)}</ul><Bullets v={x.insights} /></div>)}</div>
    </Section>
    <Section id="matchup-tactics-title" kicker="Plano de Partida" title="Recomendações de Jogo" aside="Diretrizes baseadas nas forças e fraquezas de cada elenco">
      <div className="grid gap-4 md:grid-cols-2">{[[A, an.adviceA], [B, an.adviceB]].map(([t, tips]: Any) => <article key={t.id} className="rounded-2xl bg-[#0F0F15] p-4"><h3 className="mb-2 font-semibold text-white">Como o {t.name} vence o confronto:</h3><Bullets v={tips} /></article>)}</div>
    </Section>
    <nav aria-label="Ferramentas da CJ7" className="flex flex-wrap gap-2"><a className="btn-primary" href="/pickem?season=COPA_JUNGE_7">Pick’em CJ7</a><a className="btn-secondary" href="/scout?season=COPA_JUNGE_7">Scout e dossiê</a><a className="btn-secondary" href="/times">Todos os times</a></nav>
  </>);
}
