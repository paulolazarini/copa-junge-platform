"use client";

/**
 * Hub da Home: "Meus Pick'ems · Rodada N / Playoffs" + "Meu Pastola" (campinho virtual).
 * Fontes (as mesmas do legado, carregadas em runtime do /public sincronizado):
 *   - rodada atual: modules/cj7-current-round.mjs (getCurrentRound) sobre CJ7_GROUP_MATCHES,
 *     resultados de modules/cj7-match-results.js (recarregado a cada 30 s com a aba visível) e
 *     deadlines de fantasy_rounds (fantasy_state / fantasy_public_stats);
 *   - picks: services/pickem.js → cj7_pickem_entries (RLS: só a própria linha) + pickem-results.mjs;
 *   - Pastola: bundle modules/fantasy-assets/…/services/fantasy.js → rpc fantasy_state (somente leitura).
 * Nada é gravado aqui.
 */
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { CjIcon } from "@/components/nav/CjIcon";
import { CJ7_GROUP_MATCHES, CJ7_PLAYOFFS, CJ7_TEAMS } from "@/lib/cj-data";
import { cj7Standings } from "@/lib/cj7-live";
import { playerPhoto } from "@/lib/player-photo";
import resultsMod from "../../../modules/cj7-match-results.js";
import { subscribeTableChanges } from "@/lib/cj7-realtime.mjs";

const FANTASY_BUNDLE = "/modules/fantasy-assets/77e118fa301654a3";
const MATCH_RESULTS_TABLE = process.env.NEXT_PUBLIC_CJ7_MATCH_RESULTS_TABLE === "1";
const PICKEM_CONFIG = { url: "https://ofutztjbepyurgcvhegn.supabase.co", publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0" };
const POLL_MS = 30_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const load = (src: string): Promise<Any> => import(/* webpackIgnore: true */ /* @vite-ignore */ src);

type Registry = { matches: Any[]; resultForFixture: (f: Any) => Any; isValidResult: (r: Any) => boolean; seriesScore: (r: Any) => Any };
type Round = { number: number; state: "proxima" | "em-andamento" | "encerrada"; deadline: string | null; completed: number; total: number };
type Pastola = { team: Any; roster: Any[]; players: Map<string, Any>; marketOpen: boolean; currentRound: Any; points: number | null; pointsRound: number | null };

const teamById = new Map(CJ7_TEAMS.map((t) => [t.id, t]));
const fmtDate = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const fmtNum = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function readSessionUserId(): string | null {
  try { const s = JSON.parse(localStorage.getItem("cj7_supabase_auth_session") || "null"); return s?.access_token ? s?.user?.id || "anon-user" : null; } catch { return null; }
}

function countdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d ? `${d}d ` : ""}${p(h)}:${p(m)}:${p(x)}`;
}

/** Recarrega o registro UMD de resultados (arquivo versionado) para pegar resultados novos sem recarregar a página. */
async function fetchRegistry(): Promise<Registry> {
  try {
    const res = await fetch(`/modules/cj7-match-results.js?ts=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error();
    const mod: Any = { exports: {} };
    new Function("module", "exports", "define", await res.text())(mod, mod.exports, undefined);
    if (Array.isArray(mod.exports?.matches)) return mod.exports;
  } catch {}
  return resultsMod as unknown as Registry;
}

function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  return now;
}

function StatusLine({ round, now, marketOpen }: { round: Round | null; now: number | null; marketOpen?: boolean }) {
  if (!round) return null;
  const dl = round.deadline ? Date.parse(round.deadline) : NaN;
  if (round.state === "proxima" && (marketOpen ?? true) && Number.isFinite(dl)) {
    const warn = now != null && dl - now < 3600_000;
    return (
      <p className={`flex flex-wrap items-center gap-2 text-[13px] ${warn ? "text-[#F59E0B]" : "text-[#9CA3AF]"}`}>
        <span className="chip chip-green">Aberto</span>
        <span>até {fmtDate.format(new Date(dl))}</span>
        {now != null && (
          <span className="font-display text-[20px] tabular-nums text-white" aria-live="off">
            <CjIcon name="clock" size={16} className="mr-1 align-[-2px] text-[#0EA5E9]" />
            {countdown(dl - now)}
          </span>
        )}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-2 text-[13px] text-[#9CA3AF]">
      <span className="chip"><CjIcon name="lock" size={12} />Travado</span>
      <span>{round.state === "em-andamento" ? `Rodada em andamento · ${round.completed}/${round.total} resultados` : "Rodada encerrada"}</span>
    </p>
  );
}

function Card({ title, badge, children, cta, testid, icon }: { title: string; badge?: React.ReactNode; children: React.ReactNode; cta?: React.ReactNode; testid: string; icon?: React.ReactNode }) {
  return (
    <section data-testid={testid} aria-label={title} className="card-surface cj-enter flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-[24px] leading-7 tracking-[0.5px] text-white sm:text-[26px] sm:leading-8">{icon}{title}</h2>
        {badge}
      </div>
      {children}
      {cta && <div className="mt-auto flex flex-col gap-2 pt-2 sm:flex-row">{cta}</div>}
    </section>
  );
}

function Skeleton({ rows = 3, testid }: { rows?: number; testid: string }) {
  return (
    <div data-testid={testid} aria-busy="true" className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-[#1F1F2E] motion-reduce:animate-none" />)}
    </div>
  );
}

function ErrorBox({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(239,68,68,.45)] bg-[rgba(239,68,68,.08)] p-3 text-[14px] text-white">
      Não conseguimos carregar. Verifique sua conexão.
      <button type="button" onClick={onRetry} className="btn-secondary min-h-11">Tentar de novo</button>
    </div>
  );
}

function Teaser({ text, testid }: { text: string; testid: string }) {
  return (
    <div data-testid={testid} className="flex flex-col gap-3 rounded-xl border border-dashed border-[#3D3D4D] p-4">
      <p className="text-[14px] text-[#9CA3AF]">{text}</p>
      <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => void requestLogin()}>Entrar na Conta</button>
    </div>
  );
}

/** Campinho estilizado (quadra de esports em perspectiva): 2 + 1 + 2, capitão com anel laranja. */
function Pitch({ p }: { p: Pastola }) {
  const slots = [...p.roster];
  while (slots.length < 5) slots.push(null);
  const pos = ["left-[18%] top-[16%]", "right-[18%] top-[16%]", "left-1/2 top-[44%] -translate-x-1/2", "left-[18%] bottom-[8%]", "right-[18%] bottom-[8%]"];
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#2D2D3D] bg-[radial-gradient(ellipse_at_center,#1b2a3a_0%,#0f1622_60%,#0A0A0F_100%)]" role="list" aria-label="Escalação no campinho">
      <div aria-hidden="true" className="absolute inset-3 rounded-lg border border-[rgba(14,165,233,.35)]" />
      <div aria-hidden="true" className="absolute left-3 right-3 top-1/2 h-px bg-[rgba(14,165,233,.35)]" />
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[rgba(14,165,233,.35)]" />
      <div aria-hidden="true" className="absolute left-1/2 top-3 h-8 w-1/3 -translate-x-1/2 rounded-b-lg border border-t-0 border-[rgba(255,85,0,.35)]" />
      <div aria-hidden="true" className="absolute bottom-3 left-1/2 h-8 w-1/3 -translate-x-1/2 rounded-t-lg border border-b-0 border-[rgba(255,85,0,.35)]" />
      {slots.map((slot, i) => {
        const pl = slot ? p.players.get(slot.player_key) : null;
        const name = pl?.nickname || slot?.player_key;
        const avatar = slot ? playerPhoto(pl || { player_key: slot.player_key }, pl?.avatar || "") : "";
        return (
          <div key={i} role="listitem" className={`absolute flex w-[30%] max-w-[120px] flex-col items-center gap-1 text-center ${pos[i]}`}>
            {slot ? (
              <>
                <span className={`relative inline-flex size-11 shrink-0 sm:size-12 ${slot.is_captain ? "rounded-full ring-2 ring-[#FF5500]" : ""}`}>
                  <span className={`relative grid size-full place-items-center overflow-hidden rounded-full bg-[#2D2D3D] ${slot.is_captain ? "" : "ring-1 ring-[#3D3D4D]"}`}>
                    {avatar ? <Image src={avatar} alt="" fill sizes="48px" className="object-cover" unoptimized /> : <span className="text-[13px] font-bold text-white">{String(name).slice(0, 2).toUpperCase()}</span>}
                  </span>
                  {slot.is_captain && <span className="absolute -right-1 -top-1 z-10 grid size-5 place-items-center rounded-full border-2 border-[#0A0A0F] bg-[#FF5500] text-[11px] font-bold leading-none text-[#0A0A0F]" aria-label="Capitão">C</span>}
                </span>
                <span className="max-w-full truncate text-[12px] font-semibold text-white">{name}{slot.is_captain ? " (C)" : ""}</span>
                <span className="flex items-center gap-1 text-[11px] tabular-nums text-[#9CA3AF]">
                  {pl?.pot != null && <span className="rounded-full px-1.5 font-bold text-[#0A0A0F]" style={{ background: `var(--pot-${Number(pl.pot)}-pastel)` }}>P{Number(pl.pot)}</span>}
                  {pl?.price != null && fmtNum(Number(pl.price))}
                </span>
              </>
            ) : (
              <span className="grid size-11 place-items-center rounded-full border border-dashed border-[#3D3D4D] text-[18px] text-[#6B7280] sm:size-12" aria-label="Vaga livre">+</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function HomeHub() {
  const now = useNow();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [registry, setRegistry] = useState<Registry>(resultsMod as unknown as Registry);
  const [rounds, setRounds] = useState<Any[] | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [picks, setPicks] = useState<{ status: "idle" | "loading" | "error" | "ready"; entry: Any | null; feedback?: (f: Any, chosen: string) => Any }>({ status: "idle", entry: null });
  const [pastola, setPastola] = useState<{ status: "idle" | "loading" | "error" | "ready"; data: Pastola | null }>({ status: "idle", data: null });
  const version = useRef(0);

  const standings = useMemo(() => cj7Standings(), []);

  const refresh = useCallback(async (withSpinner: boolean) => {
    const v = ++version.current;
    const uid = readSessionUserId();
    setUserId(uid);
    let nextRegistry = await fetchRegistry();
    if (MATCH_RESULTS_TABLE) {
      try {
        const store = await load("/services/cj7-match-results-store.mjs");
        const rows = await store.fetchMatchResultsRows({ supabaseUrl: PICKEM_CONFIG.url, publishableKey: PICKEM_CONFIG.publishableKey });
        if (rows) {
          store.applyRowsToRegistry(nextRegistry, rows);
          nextRegistry = { ...nextRegistry, matches: store.mergeWithStaticResults(nextRegistry.matches, rows) };
        }
      } catch {}
    }
    if (v !== version.current) return;
    setRegistry(nextRegistry);

    let fantasyRounds: Any[] | null = null;
    if (uid) {
      if (withSpinner) { setPicks((p) => ({ ...p, status: "loading" })); setPastola((p) => ({ ...p, status: "loading" })); }
      try {
        const { loadFantasyClient } = await load(`${FANTASY_BUNDLE}/services/fantasy.js`);
        const client = await loadFantasyClient();
        const state = await client.rpc("fantasy_state");
        if (v !== version.current) return;
        fantasyRounds = [...(state?.rounds || []), ...(state?.current_round ? [state.current_round] : [])];
        const players = new Map<string, Any>((state?.players || []).map((p: Any) => [p.player_key, p]));
        const cr = state?.current_round;
        const marketOpen = Boolean(cr && String(cr.status).toUpperCase() === "ABERTA" && Date.parse(cr.deadline) > Date.parse(state.server_now));
        const username = state?.team?.username;
        const scored = (state?.scores || []).filter((s: Any) => s.username === username).sort((a: Any, b: Any) => b.round_number - a.round_number)[0] || null;
        setPastola({ status: "ready", data: { team: state?.team || null, roster: state?.roster || [], players, marketOpen, currentRound: cr, points: scored ? Number(scored.points) : null, pointsRound: scored?.round_number ?? null } });
      } catch { if (v === version.current) setPastola({ status: "error", data: null }); }
      try {
        const [{ createPickemClient }, results] = await Promise.all([load("/services/pickem.js"), load("/modules/pickem-results.mjs")]);
        const entry = await createPickemClient(PICKEM_CONFIG).loadMine();
        if (v !== version.current) return;
        setPicks({ status: "ready", entry: entry || null, feedback: (fixture: Any, chosen: string) => results.pickemResultFeedback({ type: "group", fixture, chosen, registry: nextRegistry }) });
      } catch { if (v === version.current) setPicks({ status: "error", entry: null }); }
    } else {
      setPicks({ status: "idle", entry: null });
      setPastola({ status: "idle", data: null });
      try {
        const { loadFantasyPublicStats } = await load("/services/fantasy-public.js");
        const data = await loadFantasyPublicStats();
        if (Array.isArray(data?.rounds)) fantasyRounds = data.rounds;
      } catch {}
    }
    if (v !== version.current) return;
    setRounds(fantasyRounds);
  }, []);

  const tick = now == null ? null : Math.floor(now / 1000);
  useEffect(() => {
    let alive = true;
    void load("/modules/cj7-current-round.mjs").then(({ getCurrentRound }) => {
      if (!alive) return;
      setRound(getCurrentRound(CJ7_GROUP_MATCHES, rounds || [], Date.now(), registry.matches));
    }).catch(() => {});
    return () => { alive = false; };
  }, [rounds, registry, tick]);

  useEffect(() => {
    void refresh(true);
    const onAuth = () => void refresh(true);
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(false); }, POLL_MS);
    const onVis = () => { if (document.visibilityState === "visible") void refresh(false); };
    window.addEventListener("cj7:account-updated", onAuth);
    window.addEventListener("cj7:session-ended", onAuth);
    window.addEventListener("cj7:pickem-saved", onAuth);
    window.addEventListener("storage", onAuth);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      window.removeEventListener("cj7:account-updated", onAuth);
      window.removeEventListener("cj7:session-ended", onAuth);
      window.removeEventListener("cj7:pickem-saved", onAuth);
      window.removeEventListener("storage", onAuth);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  useEffect(() => {
    if (!MATCH_RESULTS_TABLE) return;
    let timer: number | undefined;
    const off = subscribeTableChanges({
      url: PICKEM_CONFIG.url, publishableKey: PICKEM_CONFIG.publishableKey, table: "cj7_match_results",
      onChange: () => { clearTimeout(timer); timer = window.setTimeout(() => void refresh(false), 500); },
    });
    return () => { clearTimeout(timer); off(); };
  }, [refresh]);

  const roundMatches = useMemo(() => (round ? CJ7_GROUP_MATCHES.filter((m) => m.round === round.number) : []), [round]);
  const isPlayoffStage = Boolean(round && (round.number > 5 || roundMatches.length === 0));
  const logged = Boolean(userId);
  const N = round?.number;

  // Dados reais dos picks do usuário (Fase de Grupos + Playoffs)
  const group = picks.entry?.picks?.group || {};
  const po = picks.entry?.picks?.playoffs || {};
  const semi1Pick = po.semifinal1 || po.semi1 || po["semi-1"] || null;
  const semi2Pick = po.semifinal2 || po.semi2 || po["semi-2"] || null;
  const championPick = po.champion || null;
  const playoffMadeCount = (semi1Pick ? 1 : 0) + (semi2Pick ? 1 : 0) + (championPick ? 1 : 0);

  const allGroupFeedback = useMemo(
    () => CJ7_GROUP_MATCHES.map((m) => (group[m.id] ? picks.feedback?.(m, group[m.id]) : null)),
    [group, picks]
  );
  const totalGroupCorrect = allGroupFeedback.filter((f) => f?.state === "correct").length;
  const totalGroupDecided = allGroupFeedback.filter((f) => f && ["correct", "incorrect"].includes(f.state)).length;
  const totalGroupPicked = CJ7_GROUP_MATCHES.filter((m) => Boolean(group[m.id])).length;

  // Confrontos reais dos Playoffs com base nos 4 classificados da Fase de Grupos
  const seed1 = standings.rows[0];
  const seed2 = standings.rows[1];
  const seed3 = standings.rows[2];
  const seed4 = standings.rows[3];

  const renderGroupMatchesList = (matchesToRender: typeof CJ7_GROUP_MATCHES, titlePrefix?: string) => {
    const fb = matchesToRender.map((m) => (group[m.id] ? picks.feedback?.(m, group[m.id]) : null));
    const correct = fb.filter((f) => f?.state === "correct").length;
    const decided = fb.filter((f) => f && ["correct", "incorrect"].includes(f.state)).length;
    return (
      <div data-testid="hub-pickem-list" className="flex flex-col gap-2.5">
        {titlePrefix && (
          <div className="flex items-center justify-between text-[12px] font-semibold uppercase tracking-wide text-[#9CA3AF]">
            <span>{titlePrefix}</span>
            {decided > 0 && <span className="text-[#10B981] tabular-nums">{correct}/{decided} acertos</span>}
          </div>
        )}
        {!titlePrefix && decided > 0 && (
          <p className="text-[13px] text-[#9CA3AF]">
            <strong className="font-display text-[22px] tabular-nums text-white">{correct}/{decided}</strong> acertos nesta rodada
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {matchesToRender.map((m, i) => {
            const chosen = group[m.id];
            const home = teamById.get(m.home), away = teamById.get(m.away);
            const chosenTeam = chosen && chosen !== "draw" ? teamById.get(chosen) : null;
            const label = chosen === "draw" ? "Empate (1–1)" : chosenTeam?.name || "Sem pick";
            const f = fb[i];
            const stateTone = f?.state === "correct"
              ? "border-[#10B981]/50 bg-[#10B981]/10 text-[#34D399]"
              : f?.state === "incorrect"
                ? "border-[#EF4444]/40 bg-[#EF4444]/10 text-[#F87171]"
                : chosen
                  ? "border-[#FF5500]/60 bg-[#FF5500]/10 text-white"
                  : "border-[#3D3D4D] text-[#9CA3AF]";
            return (
              <li key={m.id} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                    {home?.logo && <span className="relative size-4 shrink-0"><Image src={home.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                    <span className="truncate">{home?.name}</span>
                    <span className="text-[#9CA3AF]">×</span>
                    <span className="truncate">{away?.name}</span>
                    {away?.logo && <span className="relative size-4 shrink-0"><Image src={away.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                  </div>
                  <span className="text-[11px] text-[#9CA3AF]">{fmtDate.format(new Date(m.scheduledAt))}</span>
                </div>
                <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${stateTone}`}>
                  {chosenTeam?.logo && <span className="relative size-3.5 shrink-0"><Image src={chosenTeam.logo} alt="" fill sizes="14px" className="object-contain" /></span>}
                  <span>{f?.state === "correct" ? "✓ " : f?.state === "incorrect" ? "✕ " : ""}{label}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  // ── Pick'em Body ──
  let pickemBody: React.ReactNode;
  let pickemBadge: React.ReactNode = null;

  if (userId === undefined || !round) {
    pickemBody = <Skeleton testid="hub-pickem-skeleton" />;
  } else if (!logged) {
    pickemBody = <Teaser testid="hub-pickem-teaser" text={isPlayoffStage ? "Entre para fazer e acompanhar seus palpites dos Playoffs da CJ7." : `Entre para fazer e acompanhar seus picks da Rodada ${N}.`} />;
  } else if (picks.status === "loading" || picks.status === "idle") {
    pickemBody = <Skeleton testid="hub-pickem-skeleton" />;
  } else if (picks.status === "error") {
    pickemBody = <ErrorBox onRetry={() => void refresh(true)} />;
  } else if (isPlayoffStage) {
    const s1Team = semi1Pick ? teamById.get(semi1Pick) : null;
    const s2Team = semi2Pick ? teamById.get(semi2Pick) : null;
    const champTeam = championPick ? teamById.get(championPick) : null;

    if (playoffMadeCount > 0) {
      pickemBadge = <span className="chip chip-green">{playoffMadeCount === 3 ? "Palpites Salvos" : `${playoffMadeCount}/3 Salvos`}</span>;
      pickemBody = (
        <div data-testid="hub-pickem-list" className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {/* Semifinal 1: 2º vs 3º */}
            <li className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-[#0EA5E9]">
                  {CJ7_PLAYOFFS[0].label} · MD3 · 29/11 19:00
                </span>
                <span className="block truncate text-[13px] font-semibold text-white">
                  {seed2 ? `2º ${seed2.name}` : CJ7_PLAYOFFS[0].home} <span className="text-[#9CA3AF]">×</span> {seed3 ? `3º ${seed3.name}` : CJ7_PLAYOFFS[0].away}
                </span>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${s1Team ? "border-[#10B981]/50 bg-[#10B981]/10 text-[#34D399]" : "border-[#3D3D4D] text-[#9CA3AF]"}`}>
                {s1Team?.logo && <span className="relative size-4 shrink-0"><Image src={s1Team.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                <span>{s1Team ? s1Team.name : "Aguardando"}</span>
              </span>
            </li>

            {/* Semifinal 2: 1º vs 4º */}
            <li className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-[#0EA5E9]">
                  {CJ7_PLAYOFFS[1].label} · MD3 · 30/11 21:00
                </span>
                <span className="block truncate text-[13px] font-semibold text-white">
                  {seed1 ? `1º ${seed1.name}` : CJ7_PLAYOFFS[1].home} <span className="text-[#9CA3AF]">×</span> {seed4 ? `4º ${seed4.name}` : CJ7_PLAYOFFS[1].away}
                </span>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${s2Team ? "border-[#10B981]/50 bg-[#10B981]/10 text-[#34D399]" : "border-[#3D3D4D] text-[#9CA3AF]"}`}>
                {s2Team?.logo && <span className="relative size-4 shrink-0"><Image src={s2Team.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                <span>{s2Team ? s2Team.name : "Aguardando"}</span>
              </span>
            </li>

            {/* Grande Campeão Previsto */}
            <li className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/40 bg-[rgba(245,158,11,0.08)] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-[#F59E0B]">
                  {CJ7_PLAYOFFS[2].label} · Campeão Previsto
                </span>
                <span className="block truncate text-[13px] text-[#E5E7EB]">
                  { s1Team && s2Team ? `${s1Team.name} × ${s2Team.name}` : "06/12 · 21:00 · MD3" }
                </span>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-bold ${champTeam ? "border-[#F59E0B]/60 bg-[#F59E0B]/15 text-[#FBBF24]" : "border-[#3D3D4D] text-[#9CA3AF]"}`}>
                <CjIcon name="trophy" size={14} className="text-[#F59E0B]" />
                {champTeam?.logo && <span className="relative size-4 shrink-0"><Image src={champTeam.logo} alt="" fill sizes="16px" className="object-contain" /></span>}
                <span>{champTeam ? champTeam.name : "Aguardando"}</span>
              </span>
            </li>
          </ul>

          {totalGroupPicked > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-[#2D2D3D] bg-black/30 px-3.5 py-2.5">
              <span className="text-[12px] text-[#9CA3AF]">Acertos acumulados (Fase de Grupos):</span>
              <strong className="font-display text-[20px] tabular-nums text-[#10B981]">
                {totalGroupCorrect}/{totalGroupDecided || 15} acertos
              </strong>
            </div>
          )}
        </div>
      );
    } else if (totalGroupPicked > 0) {
      // Usuário tem picks da Fase de Grupos, mas ainda não preencheu os Playoffs
      const lastPickedRound = [5, 4, 3, 2, 1].find((rNum) =>
        CJ7_GROUP_MATCHES.some((m) => m.round === rNum && Boolean(group[m.id]))
      ) || 5;
      const lastRoundMatches = CJ7_GROUP_MATCHES.filter((m) => m.round === lastPickedRound);
      pickemBadge = <span className="chip chip-orange">Playoffs Pendentes</span>;
      pickemBody = (
        <div className="flex flex-col gap-3">
          <p data-testid="hub-pickem-empty" className="rounded-xl border border-[#FF5500]/40 bg-[#FF5500]/10 px-3.5 py-2.5 text-[13px] text-white">
            Os palpites dos <strong>Playoffs (Semifinais e Campeão)</strong> estão abertos! Confira abaixo seus últimos picks da Fase de Grupos:
          </p>
          {renderGroupMatchesList(lastRoundMatches, `Seus Picks · Rodada ${lastPickedRound}`)}
          <div className="flex items-center justify-between rounded-lg border border-[#2D2D3D] bg-black/30 px-3.5 py-2.5">
            <span className="text-[12px] text-[#9CA3AF]">Total na Fase de Grupos:</span>
            <strong className="font-display text-[20px] tabular-nums text-[#10B981]">
              {totalGroupCorrect}/{totalGroupDecided || 15} acertos
            </strong>
          </div>
        </div>
      );
    } else {
      pickemBody = <p data-testid="hub-pickem-empty" className="text-[15px] text-[#9CA3AF]">Você ainda não fez picks da Rodada {N}.</p>;
    }
  } else {
    const made = roundMatches.filter((m) => group[m.id]).length;
    if (!made) {
      pickemBody = <p data-testid="hub-pickem-empty" className="text-[15px] text-[#9CA3AF]">Você ainda não fez picks da Rodada {N}.</p>;
    } else {
      pickemBadge = <span className="chip chip-green">{made}/{roundMatches.length} Salvos</span>;
      pickemBody = renderGroupMatchesList(roundMatches);
    }
  }

  // ── Pastola Body ──
  let pastolaBody: React.ReactNode;
  let pastolaBadge: React.ReactNode = null;
  const pd = pastola.data;
  if (userId === undefined) pastolaBody = <Skeleton rows={2} testid="hub-pastola-skeleton" />;
  else if (!logged) pastolaBody = <Teaser testid="hub-pastola-teaser" text="Entre para escalar seu time no Pastola e ver seu campinho aqui." />;
  else if (pastola.status === "loading" || pastola.status === "idle") pastolaBody = <Skeleton rows={2} testid="hub-pastola-skeleton" />;
  else if (pastola.status === "error") pastolaBody = <ErrorBox onRetry={() => void refresh(true)} />;
  else if (!pd?.team || !pd.roster.length) pastolaBody = <p data-testid="hub-pastola-empty" className="text-[15px] text-[#9CA3AF]">{pd?.team ? "Seu time ainda não tem jogadores escalados." : "Você ainda não criou seu time no Pastola."}</p>;
  else {
    pastolaBadge = <span className="chip chip-cyan">{pd.roster.length} Titulares Ativos</span>;
    pastolaBody = (
      <div data-testid="hub-pastola-pitch" className="flex flex-col gap-3">
        <Pitch p={pd} />
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[["Saldo", pd.team.balance], ["Elenco", pd.team.roster_value], ["Patrimônio", pd.team.patrimony]].map(([k, v]) => (
            <div key={k as string} className="rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] px-2 py-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#9CA3AF]">{k}</dt>
              <dd className="text-[15px] font-semibold tabular-nums text-white">{v == null ? "—" : fmtNum(Number(v))}</dd>
            </div>
          ))}
        </dl>
        {pd.points != null && (
          <p className="text-[13px] text-[#9CA3AF]">
            Pontuação da Rodada {pd.pointsRound}: <strong className="font-display text-[22px] tabular-nums text-[#FF5500]">{fmtNum(pd.points)}</strong> pts
          </p>
        )}
      </div>
    );
  }

  const hasCurrentPicks = isPlayoffStage
    ? playoffMadeCount > 0
    : Boolean(picks.entry && roundMatches.some((m) => picks.entry?.picks?.group?.[m.id]));

  const pickemTitle = isPlayoffStage
    ? `Meus Pick'ems · Playoffs${N ? ` (Rodada ${N})` : ""}`
    : `Meus Pick'ems${N ? ` · Rodada ${N}` : ""}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" data-testid="home-hub">
      <Card
        testid="hub-pickem"
        title={pickemTitle}
        badge={pickemBadge}
        icon={<CjIcon name="trophy" size={22} className="text-[#F59E0B]" />}
        cta={logged ? (
          <Link href="/pickem" className="btn-primary w-full sm:w-auto">
            {hasCurrentPicks ? "Editar meus picks" : "Fazer meus picks"}
          </Link>
        ) : null}
      >
        <StatusLine round={round} now={now} />
        {pickemBody}
      </Card>
      <Card
        testid="hub-pastola"
        title="Meu Pastola"
        badge={pastolaBadge}
        icon={/* eslint-disable-next-line @next/next/no-img-element */ <img src="/assets/icons/pastola-cartola.png" srcSet="/assets/icons/pastola-cartola.png 1x, /assets/icons/pastola-cartola@2x.png 2x, /assets/icons/pastola-cartola@3x.png 3x" alt="" width={35} height={30} aria-hidden="true" />}
        cta={logged ? <Link href="/fantasy" className="btn-primary w-full sm:w-auto">Escalar time</Link> : null}
      >
        {logged && pd ? (
          <StatusLine
            round={round ? { ...round, state: pd.marketOpen ? "proxima" : round.state === "proxima" ? "em-andamento" : round.state, deadline: pd.currentRound?.deadline || round.deadline } : null}
            now={now}
            marketOpen={pd.marketOpen}
          />
        ) : (
          <StatusLine round={round} now={now} />
        )}
        {pastolaBody}
      </Card>
    </div>
  );
}
