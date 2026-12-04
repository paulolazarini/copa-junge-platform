"use client";
/**
 * Pastola (CJ-010) em React. Mesmo client/RPCs do legado (services/fantasy.js → loadFantasyClient):
 * fantasy_state, fantasy_my_score_summary, fantasy_create_team, fantasy_trade, fantasy_captain,
 * fantasy_lock/fantasy_admin (admin) e as fontes públicas de services/fantasy-public.js.
 * Login: modal compartilhado (requestLogin).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { Btn, Card, Field, Notice, PageHead, Skel, Tabs, inputCls, Select } from "@/components/ui/cj";
import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { PotBadge } from "@/components/ui/PotBadge";
import { load, num2, useSession, whenBR, type Any } from "@/lib/legacy/runtime";
import { AREAS, LINEUP, PITCH, PUBLIC_AREAS, STATUS_LABEL, filterMarket, marketOpen, marketTeams, ratingMinForGain, rosterValid, rpcArgs, slotBudget } from "@/lib/fantasy/market.mjs";
import { fantasyDeadlineState } from "../../../modules/fantasy-countdown.mjs";
import STATIC from "@/legacy/static.generated.json";
import "@/styles/redesign/pastola.css";
// Mesma resolução de fotos do legado (fantasy.html carrega /modules/cj7-player-photos.js → /assets/players/cj7-user-photos/*).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PHOTOS: Any = require("../../../modules/cj7-player-photos.js");
if (typeof window !== "undefined") (window as Any).CJ7PlayerPhotos = PHOTOS;
if (typeof globalThis !== "undefined") (globalThis as Any).CJ7PlayerPhotos = PHOTOS;
const USER_SVG = "/assets/icons/user.svg";
function playerAvatar(p: Any): { src: string; srcSet: string } {
  const local = PHOTOS?.getCJ7PlayerPhotoSources?.(p);
  if (local) return local;
  const src = typeof p?.avatar === "string" && /^https:\/\/distribution\.faceit-cdn\.net\//.test(p.avatar) ? p.avatar : USER_SVG;
  return { src, srcSet: "" };
}

const BASE = "/modules/fantasy-assets/77e118fa301654a3";
type Area = (typeof AREAS)[number];
const LABEL: Record<string, string> = { time: "Meu time", mercado: "Mercado", rodadas: "Rodadas", ranking: "Ranking", jogadores: "Jogadores", populares: "Mais escalados", regras: "Regras" };
let mods: Any = null;
async function modules() {
  if (!mods) {
    const [svc, pub, view, model, rank, pop, share] = await Promise.all([
      load(`${BASE}/services/fantasy.js`), load(`${BASE}/services/fantasy-public.js`), load(`${BASE}/modules/fantasy-view.js`),
      load(`${BASE}/modules/fantasy-public-model.mjs`), load(`${BASE}/modules/fantasy-user-ranking.mjs`), load(`${BASE}/modules/fantasy-popularity.mjs`), load(`${BASE}/modules/fantasy-share.js`),
    ]);
    const pitch = await load(`${BASE}/modules/fantasy-pitch-round-score.mjs`).catch(() => null);
    mods = { svc, pub, view, model, rank, pop, share, pitch, client: null as Any };
  }
  return mods;
}

export function PastolaApp() {
  const session = useSession();
  const [area, setArea] = useState<Area>("time");
  const [state, setState] = useState<Any>(null);
  const [summary, setSummary] = useState<Any>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [clock, setClock] = useState({ server: 0, perf: 0 });
  const [perfNow, tick] = useState(0);
  // Contexto do mercado aberto a partir do campinho: vaga (pos) ou troca (swap = atleta atual).
  const [ctx, setCtx] = useState<{ pos?: string; swap?: Any } | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [undo, setUndo] = useState<{ label: string; prev: string | null } | null>(null);

  useEffect(() => {
    const a = new URL(location.href).searchParams.get("area");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (a && AREAS.includes(a)) setArea(a);
    const t = setInterval(() => tick(performance.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const go = (a: Area, c: { pos?: string; swap?: Any } | null = null) => { setCtx(c); setArea(a); const u = new URL(location.href); u.searchParams.set("area", a); history.replaceState(null, "", u); };

  const reload = useCallback(async () => {
    const m = await modules();
    m.client ??= await m.svc.loadFantasyClient();
    const s = await m.client.rpc("fantasy_state");
    setClock({ server: Date.parse(s?.server_now) || Date.now(), perf: performance.now() });
    setState(s);
    setSummary(s?.team ? await m.client.rpc("fantasy_my_score_summary", { p_round: s.current_round?.number ?? null }).catch(() => null) : null);
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload().then(() => setPhase("ready"), () => setPhase("error"));
  }, [session, reload]);

  const now = clock.server ? clock.server + Math.max(0, perfNow - clock.perf) : 0;
  const open = marketOpen(state, now);
  const deadline = state?.current_round ? fantasyDeadlineState(state.current_round, now || Number.NaN) : null;
  const closingSoon = deadline?.kind === "closing-soon";
  const roster: Any[] = state?.roster || [];
  const detail = (k: string) => state?.players?.find((p: Any) => p.player_key === k);

  async function mutate(kind: string, [fn, args]: [string, Any], ok: string) {
    if (!session) { void requestLogin(() => void reload()); return; }
    setBusy(kind); setMsg({ t: "Processando…" });
    const prevCaptain: string | null = (state?.roster || []).find((r: Any) => r.is_captain)?.player_key ?? null;
    try {
      await mods.client.rpc(fn, args); await reload(); setMsg({ t: ok }); setSavedAt(new Date());
      // Capitão não tem custo nem limite no servidor (fantasy_private.captain): desfazer = nova chamada com o anterior (ou null).
      if (kind === "captain" && prevCaptain !== args.p_player) setUndo({ label: ok, prev: prevCaptain });
      if (kind === "sell" && ctx?.swap?.player_key === args.p_player) setCtx((c) => c && { ...c, swap: { ...c.swap, sold: true } });
    }
    catch (e: Any) { setMsg({ t: e?.message || "Não foi possível concluir.", err: true }); }
    finally { setBusy(null); }
  }

  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 5000); return () => clearTimeout(t); }, [undo]);
  const tabs = AREAS.map((id) => ({ id, label: LABEL[id] }));
  return (
    <>
    <link rel="stylesheet" href="/styles/fantasy.css" precedence="legacy" />
    <main id="fantasy-main" className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-32 pt-6 sm:px-6" data-pastola-react>
      <PageHead kicker="Copa Junge 7 · Fantasy" title="Pastola">CINCO AO MESMO TEMPO. Monte seu time com 90 pastucas, escolha o capitão e acompanhe a valorização rodada a rodada.</PageHead>
      {deadline && (
        <aside aria-label="Prazo de edição da Pastola" data-pastola-deadline data-state={deadline.kind} data-closing-soon={closingSoon || undefined}
          className={`sticky top-14 z-20 flex flex-col items-start justify-between gap-2 rounded-xl border border-l-4 bg-[linear-gradient(100deg,rgba(255,85,0,.11),#13131A_55%)] p-3 backdrop-blur-[10px] min-[680px]:static min-[680px]:gap-[18px] sm:flex-row sm:items-center sm:px-5 sm:py-4 ${closingSoon ? "border-[#F59E0B] border-l-[#F59E0B]" : "border-[color-mix(in_srgb,#FF5500_55%,#2D2D3D)] border-l-[#FF5500]"}`}>
          <div className="grid gap-[3px]">
            <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#9CA3AF]">Fechamento da escalação{closingSoon && <b className="ml-2 text-[#F59E0B]">Últimos 30 min!</b>}</span>
            <strong className="text-[16px] text-white">{deadline.title}</strong>
            <span className="text-[13px] text-[#9CA3AF]">Rodada {state.current_round.number} · {STATUS_LABEL[state.current_round.status] || state.current_round.status}</span>
            {state.current_round.deadline && <time dateTime={state.current_round.deadline} className="text-[13px] text-[#9CA3AF]">{whenBR(state.current_round.deadline)}</time>}
            <small className="text-[13px] text-[#9CA3AF]">{deadline.detail}</small>
            {state.team && <span className="text-[13px] text-white">Saldo <strong className="tabular-nums">{num2(state.team.balance)}</strong> pastucas</span>}
          </div>
          <div className="grid min-w-0 justify-items-start gap-[3px] sm:min-w-[190px] sm:justify-items-end" role="timer" aria-label={deadline.accessibleLabel}>
            <span className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#9CA3AF]">{deadline.counterLabel}</span>
            <strong className="whitespace-nowrap font-display text-[24px] leading-none tabular-nums text-[#FF5500] min-[680px]:text-[32px]" aria-live="off">{deadline.countdown}</strong>
          </div>
        </aside>
      )}
      <Tabs label="Áreas da Pastola" value={area} onChange={(a: Area) => go(a)} items={tabs} />
      {state?.team && area === "time" && <WalletBar state={state} open={open} savedAt={savedAt} sticky />}
      {state?.team && area === "mercado" && <MarketDock state={state} roster={roster} detail={detail} open={open} savedAt={savedAt} ctx={ctx} setCtx={setCtx} />}
      {undo && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-[#3D3D4D] bg-[#1F1F2E] px-4 py-2 shadow-lg" data-testid="pastola-undo">
          <span className="flex-1 text-[14px] text-white">{undo.label}</span>
          <Btn variant="secondary" disabled={!!busy} onClick={() => { const prev = undo.prev; setUndo(null); void mutate("captain-undo", rpcArgs.captain(prev as string), prev ? "Capitão anterior restaurado." : "Capitão removido."); }}>Desfazer</Btn>
        </div>
      )}
      {msg && <Notice tone={msg.err ? "error" : "info"}><span id="fantasy-feedback">{msg.t}</span></Notice>}
      {phase === "loading" && !PUBLIC_AREAS.has(area) && area !== "regras" ? <Skel h={320} /> : (
        <>
          {area === "time" && <TeamArea {...{ session, state, phase, roster, detail, open, busy, summary, mutate, go }} />}
          {area === "mercado" && <MarketArea key={JSON.stringify(ctx?.pos ?? ctx?.swap?.player_key ?? "")} {...{ state, roster, open, busy, mutate, phase, ctx, setCtx }} />}
          {area === "rodadas" && <RoundsArea state={state} />}
          {area === "ranking" && <RankingArea />}
          {area === "jogadores" && <PlayersArea />}
          {area === "populares" && <PopularArea />}
          {area === "regras" && <Card id="fantasy-regras"><div className="cj-prose flex flex-col gap-3 text-[15px] leading-6 text-[#D1D5DB] [&_h3]:mt-3 [&_h3]:font-semibold [&_h3]:text-white" dangerouslySetInnerHTML={{ __html: STATIC.fantasyRules }} /></Card>}
          {state?.is_admin && <AdminPanel state={state} mutate={mutate} />}
        </>
      )}
    </main>
    </>
  );
}

function TeamArea({ session, state, phase, roster, detail, open, busy, summary, mutate, go }: Any) {
  const [name, setName] = useState("");
  const [scores, setScores] = useState<Any>(null);
  const roundNo = state?.current_round?.number;
  useEffect(() => {
    if (!state?.team || roundNo == null) return;
    let live = true;
    modules().then((m) => m.pitch?.loadPitchRoundScores(roundNo)).then((r) => { if (live) setScores(r ?? null); }, () => {});
    return () => { live = false; };
  }, [state?.team, roundNo]);
  if (phase === "error") return <Card id="fantasy-entry"><p className="text-[#9CA3AF]">Não foi possível conectar à Pastola. Leia as regras e tente atualizar quando o ambiente estiver disponível.</p></Card>;
  if (!session) return (
    <Card id="fantasy-entry" className="flex flex-col items-start gap-3">
      <p className="text-[#D1D5DB]">Entre com sua conta Copa Junge para criar um time com 90 pastucas.</p>
      <Btn data-action="login" onClick={() => void requestLogin()}>Entrar na Conta</Btn>
    </Card>
  );
  if (!state?.team) return (
    <Card id="fantasy-entry">
      <form className="flex flex-col gap-3 sm:max-w-md" onSubmit={(e) => { e.preventDefault(); void mutate("create", rpcArgs.create(name.trim()), "Time criado. Boa sorte!"); }}>
        <p className="text-[#D1D5DB]">Escolha um username público único. Sua conta começa com 90 pastucas. Se a rodada já fechou, você participa da próxima.</p>
        <Field label="Username público"><input className={inputCls} name="username" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_\-]+" autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} disabled={!!busy} /></Field>
        <Btn type="submit" disabled={!!busy}>{busy === "create" ? "Criando…" : "Criar time"}</Btn>
      </form>
    </Card>
  );
  const valid = rosterValid(roster);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card id="fantasy-team" aria-label="Campinho">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[20px] font-semibold text-white">{state.team.username}</h2>
          <span className="text-[13px] text-[#9CA3AF]">{roster.length}/5 atletas · {valid ? "escalação válida" : "precisa de 5 atletas e 1 capitão"}</span>
        </div>
        <div className="fantasy-shell">
          <div className={`fantasy-roster-status-bar ${valid ? "is-valid" : "is-incomplete"}`}><span>{valid ? "Escalação válida: cinco jogadores e um capitão definido" : "Escalação incompleta: vale zero nesta rodada (necessário 5 atletas e 1 capitão)"}</span></div>
          <div className="fantasy-pitch-header-row"><div><span className="portal-kicker">Formação 1-2-2 · CJ7</span><h4 className="fantasy-pitch-section-title">Escalação Tática do Esquadrão</h4></div></div>
          <div className={`fantasy-soccer-pitch fantasy-own-pitch ${open ? "market-open" : "market-closed"}`} role="region" aria-label="Campo tático do meu time" data-testid="pastola-pitch">
            <span className="fantasy-pitch-watermark">Copa Junge 7</span>
            <span className="fantasy-pitch-watermark-right">Formação 1-2-2</span>
            {["line-mid", "circle-center", "box-top", "arc-top", "box-bottom", "arc-bottom"].map((c) => <div key={c} className={`fantasy-pitch-${c}`} aria-hidden="true" />)}
            {[["attack", PITCH.slice(0, 2)], ["mid", PITCH.slice(2, 4)], ["def", PITCH.slice(4)]].map(([row, slots]: Any) => (
              <div key={row} className={`fantasy-pitch-row fantasy-pitch-row-${row}`}>
                {slots.map(([idx, pos]: Any) => <PitchNode key={idx} own={roster[idx]} p={roster[idx] && detail(roster[idx].player_key)} pos={pos} {...{ open, busy, mutate, go, scores, round: state.current_round?.number }} />)}
              </div>
            ))}
          </div>
        </div>
      </Card>
      <div className="flex flex-col gap-4">
        <Card aria-label="Pontuação do meu time">
          <dl className="grid gap-3 text-[14px]">
            <Stat k="Pontuação oficial acumulada" v={summary?.official_points} />
            <Stat k="Total com parcial" v={summary?.total_with_partial} />
            <Stat k={`Escalação · Rodada ${state.current_round?.number ?? "—"}`} v={summary?.round_points} />
            <div className="flex justify-between"><dt className="text-[#9CA3AF]">Valor do elenco</dt><dd className="inline-flex items-center gap-1.5 font-semibold text-white tabular-nums"><Coin /><span>{num2(state.team.roster_value ?? 0)}</span></dd></div>
          </dl>
        </Card>
        <ShareCard state={state} valid={valid} />
      </div>
    </div>
  );
}
function PitchNode({ own, p, pos, open, busy, mutate, go, scores, round }: Any) {
  if (!own || !p) return (
    <div className="fantasy-pitch-node fantasy-pitch-slot is-empty">
      <div className="fantasy-pitch-avatar-wrap empty-wrap">
        <button type="button" className="fantasy-pitch-btn-empty" data-action="goto-market" disabled={!open} aria-label={`Escalar atleta para ${pos}`} onClick={() => go("mercado", { pos })}><span className="fantasy-pitch-plus" aria-hidden="true">+</span></button>
      </div>
      <div className="fantasy-pitch-info empty-info">
        <strong className="fantasy-pitch-name">Vaga Aberta</strong>
        <span className="fantasy-pitch-pos-label">{pos}</span>
        {open ? <button type="button" className="fantasy-btn-pitch-market" data-action="goto-market" onClick={() => go("mercado", { pos })}>Escalar</button> : <span className="fantasy-empty-locked">Fechado</span>}
      </div>
    </div>
  );
  const av = playerAvatar(p), logo = mods?.view?.getTeamLogo?.(p.real_team), team = mods?.view?.formatTeamDisplay?.(p.real_team) ?? p.real_team;
  const scoreHtml = mods?.pitch && scores ? mods.pitch.renderPitchRoundScore(scores, { ...p, is_captain: own.is_captain }, round) : "";
  const scoreRow = mods?.pitch && scores ? mods.pitch.pitchPlayerScore(scores, { ...p, is_captain: own.is_captain }, round) : null;
  const hasKnownScore = scoreRow && ["partial", "confirmed-absent", "official"].includes(scoreRow.state) && typeof scoreRow.rating === "number" && Number.isFinite(scoreRow.rating);
  const lockedParcialText = hasKnownScore ? `${num2(scoreRow.rating)} pts${own.is_captain ? " (2x)" : ""}` : "Em apuração";

  return (
    <div className={`fantasy-pitch-node ${own.is_captain ? "is-captain" : ""}`} data-player={p.player_key}>
      <div className="fantasy-pitch-avatar-wrap">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="fantasy-pitch-avatar" src={av.src} srcSet={av.srcSet || undefined} sizes={av.srcSet ? "(max-width: 480px) 46px, (max-width: 960px) 52px, 68px" : undefined} alt={p.nickname} width={68} height={68} loading="lazy" decoding="async"
          onError={(e) => { const t = e.currentTarget; if (!t.src.endsWith(USER_SVG)) { t.removeAttribute("srcset"); t.src = USER_SVG; } }} />
        {own.is_captain && <>
          <div className="fantasy-pitch-armband" title="Faixa de Capitão: pontuação em dobro"><span className="fantasy-pitch-armband-letter">C</span><span>CAPITÃO</span></div>
          <div className="fantasy-pitch-captain-ribbon">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="mr-0.5 inline-block align-[-1px]"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            2.0X
          </div>
        </>}
      </div>
      <div className="fantasy-pitch-info">
        <strong className="fantasy-pitch-name" title={p.nickname}>{p.nickname}</strong>
        <div className="fantasy-pitch-team" title={team}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img className="fantasy-team-mini-logo" src={logo} alt="" width={14} height={14} />}
          <span className="fantasy-pitch-team-name">{team}</span>
        </div>
        {scoreHtml && <span className="contents" dangerouslySetInnerHTML={{ __html: scoreHtml }} />}
        <div className="fantasy-pitch-price">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="fantasy-pastuca-coin" src="/assets/pastuca.png" alt="" width={14} height={14} />
          <strong className="tabular-nums">{num2(p.price)}</strong>
          <span className={`badge-pot-${Number(p.pot)} fantasy-pitch-pot`}>P{Number(p.pot)}</span>
        </div>
        {open ? (
          <div className="pitch-action-group">
            <button
              type="button"
              className={`pitch-action-btn btn-captain ${own.is_captain ? "is-active" : ""}`}
              data-action="captain"
              aria-label={own.is_captain ? `${p.nickname} é o capitão (pontuação em dobro)` : `Definir ${p.nickname} como capitão (pontuação em dobro)`}
              aria-pressed={!!own.is_captain}
              aria-busy={busy === "captain" || undefined}
              disabled={!open || !!busy || own.is_captain}
              title={own.is_captain ? "Capitão 2.0x ativo" : "Definir como capitão (2.0x)"}
              onClick={() => mutate("captain", rpcArgs.captain(p.player_key), `${p.nickname} é seu capitão.`)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
            </button>
            <button
              type="button"
              className="pitch-action-btn btn-swap"
              data-action="swap"
              disabled={!open || !!busy}
              aria-label={`Trocar ${p.nickname}`}
              title={`Trocar ${p.nickname}`}
              onClick={() => go("mercado", { pos, swap: p })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m16 3 4 4-4 4" />
                <path d="M20 7H4" />
                <path d="m8 21-4-4 4-4" />
                <path d="M4 17h16" />
              </svg>
            </button>
            <button
              type="button"
              className="pitch-action-btn btn-sell"
              data-action="sell"
              disabled={!open || !!busy}
              aria-busy={busy === "sell" || undefined}
              aria-label={`Vender ${p.nickname}`}
              title={`Vender ${p.nickname}`}
              onClick={() => void mutate("sell", rpcArgs.trade(p.player_key, "sell"), `${p.nickname} vendido.`)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="pitch-locked-notice">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>
              Travado · Parcial: <strong className="tabular-nums text-[#10B981]">{lockedParcialText}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
const Stat = ({ k, v }: { k: string; v: unknown }) => <div className="flex justify-between gap-2"><dt className="text-[#9CA3AF]">{k}</dt><dd className="font-semibold text-white tabular-nums">{typeof v === "number" ? `${num2(v)} pts` : "Pendente"}</dd></div>;

function ShareCard({ state, valid }: Any) {
  const [err, setErr] = useState("");
  async function run(kind: "png" | "pdf") {
    setErr("");
    try {
      if (typeof window !== "undefined") (window as Any).CJ7PlayerPhotos = (window as Any).CJ7PlayerPhotos || PHOTOS;
      if (typeof globalThis !== "undefined") (globalThis as Any).CJ7PlayerPhotos = (globalThis as Any).CJ7PlayerPhotos || PHOTOS;
      const s = mods.share, model = s.shareModel(state), canvas = document.createElement("canvas");
      const pngBlob = await s.drawShareCard(canvas, model);
      if (kind === "png") {
        await s.downloadCard(pngBlob, model.round, model.username);
      } else {
        const pdfBlob = await s.canvasToPdfBlob(canvas, { title: model.title });
        await s.downloadPdf(pdfBlob, model.round, model.username);
      }
    } catch (e: Any) { setErr(e?.message || "Não foi possível gerar o card."); }
  }
  return (
    <Card className="flex flex-col gap-2">
      <h3 className="font-semibold text-white">Compartilhar escalação</h3>
      <div className="flex flex-wrap gap-2"><Btn variant="secondary" disabled={!valid} onClick={() => run("png")}>Baixar card</Btn><Btn variant="ghost" disabled={!valid} onClick={() => run("pdf")}>PDF</Btn></div>
      {err && <p role="alert" className="text-[13px] text-[#FCA5A5]">{err}</p>}
    </Card>
  );
}

const DOCK_KEY = "cj7_pastola_market_dock";
const Coin = () => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/assets/pastuca.png" alt="" width={14} height={14} />
);

function WalletBar({ state, open, savedAt, sticky, cardRef }: Any) {
  return (
    <div ref={cardRef} className={`${sticky ? "sticky top-14 z-20 " : ""}-mx-1 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-[#2D2D3D] bg-[rgba(10,10,15,.92)] px-4 py-2 backdrop-blur`} data-testid="pastola-wallet" aria-label="Orçamento">
      {[["Saldo", state.team.balance], ["Elenco", state.team.roster_value], ["Patrimônio", state.team.patrimony]].map(([k, v]) => (
        <span key={k as string} className="inline-flex items-center gap-1.5 text-[13px] text-[#9CA3AF]">{k} <Coin /><strong className="text-[15px] text-white tabular-nums">{num2(Number(v ?? 0))}</strong></span>
      ))}
      <span className="ml-auto text-[12px] text-[#9CA3AF]" role="status">{open ? (savedAt ? `Salvo automaticamente às ${savedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Cada ação é salva automaticamente") : "Mercado fechado"}</span>
    </div>
  );
}

function useHeaderBottom() {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    const header = document.querySelector(".portal-header");
    if (!header) { setTop(0); return; }
    const apply = () => {
      const next = Math.max(0, Math.ceil(header.getBoundingClientRect().bottom));
      setTop((prev) => (prev === next ? prev : next));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(header);
    window.addEventListener("scroll", apply, { passive: true });
    return () => { ro.disconnect(); window.removeEventListener("scroll", apply); };
  }, []);
  return top;
}

function MarketDock({ state, roster, detail, open, savedAt, ctx, setCtx }: Any) {
  const cardRef = useRef<HTMLDivElement>(null);
  const top = useHeaderBottom();
  const [pinned, setPinned] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    try { setExpanded(localStorage.getItem(DOCK_KEY) === "open"); } catch { /* modo privado */ }
  }, []);
  useEffect(() => {
    const el = cardRef.current;
    if (!el || top == null) return;
    const io = new IntersectionObserver(([entry]) => setPinned(!entry.isIntersecting), { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [top]);
  const budget = slotBudget(state.team.balance, roster.length);
  const faltaLabel = budget.openSlots === 0 ? "Escalação" : budget.openSlots === 1 ? "Falta" : "Faltam";
  const faltaValue = budget.openSlots === 0 ? "completa" : budget.openSlots === 1 ? "1 jogador" : `${budget.openSlots} jogadores`;
  function toggle() {
    setExpanded((v) => {
      const next = !v;
      try { localStorage.setItem(DOCK_KEY, next ? "open" : "closed"); } catch { /* modo privado */ }
      return next;
    });
  }
  function pick(pos: string, player: Any) {
    if (!open) return;
    setCtx(player ? { pos, swap: player } : { pos });
  }
  return (
    <>
      <WalletBar state={state} open={open} savedAt={savedAt} cardRef={cardRef} />
      {pinned && top != null && (
        <div className="pastola-dock-fixed" style={{ top }} data-testid="pastola-market-dock">
          <div className="pastola-dock" style={{ maxHeight: `calc(100dvh - ${top}px - 88px)` }}>
            <button type="button" className={`pastola-dock-toggle${budget.perSlot == null ? " is-full" : ""}`} aria-expanded={expanded} aria-controls="pastola-dock-panel" onClick={toggle}>
              <span className="pastola-dock-stat"><small>Saldo</small><strong><Coin /><span>{num2(Number(state.team.balance ?? 0))}</span></strong></span>
              <span className="pastola-dock-stat"><small>{faltaLabel}</small><strong><span>{faltaValue}</span></strong></span>
              {budget.perSlot != null && <span className="pastola-dock-stat"><small>Por vaga</small><strong><Coin /><span>{num2(budget.perSlot)}</span></strong></span>}
              <span className={`pastola-dock-chevron${expanded ? " is-open" : ""}`} aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 18 18" className={expanded ? "rotate-180" : ""}><path d="M4 7l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </button>
            <div id="pastola-dock-panel" className="pastola-dock-panel" hidden={!expanded}>
              <div className="pastola-dock-wealth">
                <span>Elenco <strong><Coin />{num2(Number(state.team.roster_value ?? 0))}</strong></span>
                <span>Patrimônio <strong><Coin />{num2(Number(state.team.patrimony ?? 0))}</strong></span>
              </div>
              <div className="pastola-dock-lineup-head"><strong>Sua escalação</strong><span>{budget.filled} de 5 escalados</span></div>
              <ul className="pastola-slots">
                {LINEUP.map((slot) => {
                  const owned = roster[slot.idx];
                  const player = owned ? detail(owned.player_key) : null;
                  const active = ctx?.pos === slot.pos;
                  const empty = !player;
                  return (
                    <li key={slot.idx}>
                      <button type="button" className={`pastola-slot${empty ? " is-empty" : ""}${active ? " is-target" : ""}`} data-testid="pastola-dock-slot" disabled={!open} title={open ? undefined : "Mercado fechado"} aria-pressed={active}
                        aria-label={empty ? `Escalar atleta para ${slot.pos}` : `Trocar ${player.nickname}, ${slot.pos}`}
                        onClick={() => pick(slot.pos, player)}>
                        <span className="pastola-slot-mark" data-slot={empty ? undefined : slot.short} aria-hidden="true">{empty ? "+" : slot.short}</span>
                        <span className="pastola-slot-name">{empty ? slot.pos : player.nickname}</span>
                        <span className="pastola-slot-meta">{empty ? (active ? "escalando" : "aberta") : num2(Number(player.price))}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="pastola-dock-hint">Toque numa vaga pra filtrar o mercado por ela</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function MarketArea({ state, roster, open, busy, mutate, phase, ctx, setCtx }: Any) {
  // Pré-filtro: só quem cabe no orçamento da vaga (saldo, ou saldo + valor do atleta trocado).
  const budget = state?.team ? Number(state.team.balance ?? 0) + (ctx?.swap && !ctx.swap.sold ? Number(ctx.swap.price ?? 0) : 0) : null;
  const [f, setF] = useState({ search: "", team: "", pot: "", price: ctx && budget != null ? String(Math.floor(budget * 100) / 100) : "", sort: ctx ? "-price" : "price" });
  const rows = useMemo(() => filterMarket(state?.players || [], f), [state, f]);
  if (phase === "error") return <Notice tone="error">Não foi possível carregar o mercado. Atualize a página para tentar novamente.</Notice>;
  if (!state?.players) return <Skel h={320} />;
  const set = (k: string) => (e: Any) => setF({ ...f, [k]: e.target.value });
  return (
    <Card id="fantasy-market" className="flex flex-col gap-4">
      {ctx && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgba(14,165,233,.4)] bg-[rgba(14,165,233,.08)] p-3" data-testid="pastola-market-context" role="status">
          <div className="min-w-0 flex-1 text-[14px] text-white">
            {ctx.swap ? (ctx.swap.sold
              ? <>Vaga de <strong>{ctx.pos}</strong> liberada ({ctx.swap.nickname} vendido). Agora compre o substituto.</>
              : <>Trocando <strong>{ctx.swap.nickname}</strong> ({ctx.pos}). A troca são duas ações separadas no servidor: primeiro venda, depois compre o substituto.</>)
              : <>Escalando para <strong>{ctx.pos}</strong>. Filtrado pelo seu saldo.</>}
          </div>
          {ctx.swap && !ctx.swap.sold && <Btn variant="danger" disabled={!open || !!busy} onClick={() => mutate("sell", rpcArgs.trade(ctx.swap.player_key, "sell"), `${ctx.swap.nickname} vendido.`)}>{busy === "sell" ? "Vendendo…" : `Vender ${ctx.swap.nickname}`}</Btn>}
          <Btn variant="ghost" onClick={() => setCtx(null)}>Limpar</Btn>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {/* Botões de filtro de Pote simplificados: Todos, Pote 1..Pote 5 */}
        <div className="sub-nav-bar" role="group" aria-label="Filtrar por pote">
          {[
            { value: "", label: "Todos" },
            { value: "1", label: "Pote 1" },
            { value: "2", label: "Pote 2" },
            { value: "3", label: "Pote 3" },
            { value: "4", label: "Pote 4" },
            { value: "5", label: "Pote 5" },
          ].map((potOpt) => (
            <button
              key={potOpt.label}
              type="button"
              aria-pressed={f.pot === potOpt.value}
              onClick={() => setF({ ...f, pot: potOpt.value })}
              className={`sub-tab-btn ${f.pot === potOpt.value ? "active" : ""}`}
            >
              {potOpt.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Buscar"><input className={inputCls} value={f.search} onChange={set("search")} placeholder="Nickname" /></Field>
          <Field label="Filtrar Time"><Select className="select" value={f.team} onChange={set("team")}><option value="">Todos os Times</option>{marketTeams(state.players).map((t: string) => <option key={t} value={t}>{mods.view.formatTeamDisplay(t) || t}</option>)}</Select></Field>
          <Field label="Preço máx."><input className={inputCls} type="number" inputMode="decimal" min={0} value={f.price} onChange={set("price")} /></Field>
          <Field label="Ordenar"><Select className="select" value={f.sort} onChange={set("sort")}><option value="price">Menor preço</option><option value="-price">Maior preço</option><option value="-rating">Rating</option><option value="-pr">PR</option><option value="nickname">Nome</option></Select></Field>
        </div>
      </div>
      <div className="fantasy-market-intro"><h2>Mercado de jogadores</h2><p>Rating histórico orienta a comparação. Para valorizar, conta o rating da próxima rodada; o mínimo abaixo considera a regra de preços e notas com duas casas decimais.</p></div>
      <ul className="fantasy-market-list">
        {rows.map((p: Any) => {
          const st = mods.view.getMarketPlayerStatus({ team: state.team, roster, player: p, isOpen: open, busy: !!busy });
          const avatar = playerAvatar(p);
          const team = mods.view.formatTeamDisplay(p.real_team) || p.real_team;
          const logo = mods.view.getTeamLogo(p.real_team);
          const opponent = p.opponent ? mods.view.formatTeamDisplay(p.opponent) || p.opponent : null;
          const minimum = ratingMinForGain(p.price, p.maintenance);
          const variation = Number(p.variation ?? 0);
          return (
            <li key={p.player_key} className="fantasy-market-row">
              <div className="fantasy-market-identity">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="fantasy-market-avatar" src={avatar.src} srcSet={avatar.srcSet || undefined} alt="" width={52} height={52} loading="lazy" />
                <div className="fantasy-market-person"><strong>{p.nickname}</strong><span className="fantasy-market-team">{logo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" width={18} height={18} loading="lazy" />
                )}{team}</span><small>Pote {p.pot}{!st.isEligible ? " · Eliminado" : opponent ? ` · Próximo: ${opponent}` : ""}</small></div>
              </div>
              <div className="fantasy-market-stats">
                <span><small>Rating histórico</small><strong className="tabular-nums">{p.rating == null ? "—" : num2(Number(p.rating))}</strong></span>
                <span><small>Rating mín. para valorizar</small><strong className="tabular-nums">{minimum == null ? Number(p.price) >= 50 ? "No teto" : "—" : num2(minimum)}</strong></span>
                <span><small>PR</small><strong className="tabular-nums">{p.pr == null ? "—" : num2(Number(p.pr))}</strong></span>
                <span><small>Última variação</small><strong className={`tabular-nums ${variation > 0 ? "is-positive" : variation < 0 ? "is-negative" : ""}`}>{variation > 0 ? "+" : ""}{num2(variation)}</strong></span>
              </div>
              <div className="fantasy-market-purchase">
                <span>
                  <small>Preço</small>
                  <strong className="inline-flex items-center gap-1.5 tabular-nums"><Coin /><span>{num2(p.price)}</span></strong>
                  {ctx?.swap && !st.owned && <small className={`tabular-nums ${Number(p.price) > Number(ctx.swap.price) ? "is-negative" : "is-positive"}`}>Diferença {Number(p.price) >= Number(ctx.swap.price) ? "+" : "−"}{num2(Math.abs(Number(p.price) - Number(ctx.swap.price)))}</small>}
                </span>
                <Btn variant={st.owned ? "danger" : "primary"} disabled={st.disabled} title={st.reason} aria-label={st.reason}
                  onClick={() => mutate(st.owned ? "sell" : "buy", rpcArgs.trade(p.player_key, st.owned ? "sell" : "buy"), st.owned ? `${p.nickname} vendido.` : `${p.nickname} contratado.`)}>{st.owned ? "Vender" : "Comprar"}</Btn>
              </div>
            </li>
          );
        })}
        {!rows.length && <li className="fantasy-market-empty"><p>Nenhum jogador encontrado. Ajuste os filtros ou tente outro nome.</p><Btn variant="secondary" onClick={() => setF({ search: "", team: "", pot: "", price: "", sort: "price" })}>Limpar filtros</Btn></li>}
      </ul>
    </Card>
  );
}

function RoundsArea({ state }: Any) {
  const rounds: Any[] = state?.rounds || [];
  if (!rounds.length) return <Card><p className="text-[#9CA3AF]">Nenhuma rodada publicada.</p></Card>;
  return (
    <div id="fantasy-rounds" className="flex flex-col gap-3">
      {rounds.map((r) => {
        const scores = (state.scores || []).filter((s: Any) => Number(s.round_number) === Number(r.number));
        const snaps = (state.snapshots || []).filter((s: Any) => Number(s.round_number) === Number(r.number));
        const locked = mods?.view?.fantasyRoundLocked?.(r), info = mods?.view?.roundStatusMessage?.(r.status);
        return (
          <Card key={r.number} className="flex flex-col gap-2">
            <h3 className="font-semibold text-white">Rodada {r.number} · {STATUS_LABEL[r.status] || r.status}</h3>
            <p className="text-[13px] text-[#9CA3AF]">Fechamento: {whenBR(r.deadline)} · Versão {Number(r.version || 1)}{r.version > 1 ? " · Resultado corrigido" : ""}</p>
            {info && <p className="text-[14px] text-[#D1D5DB]">{info}</p>}
            {r.status === "FINALIZADA" && <ul className="text-[14px] text-[#D1D5DB]">{scores.length ? scores.map((s: Any) => <li key={s.username}>{s.username} · {num2(s.points)} pontos · {num2(s.patrimony)} pastucas</li>) : <li>Ainda não há participantes pontuados nesta rodada.</li>}</ul>}
            {locked && <details><summary className="min-h-11 cursor-pointer py-2 text-[14px] text-white">Escalações oficiais após o fechamento</summary>
              {snaps.length ? snaps.map((s: Any) => <p key={s.username} className="text-[13px] text-[#D1D5DB]"><strong className="text-white">{s.username}</strong>: {s.players.map((p: Any) => `${p.nickname}${p.is_captain ? " (C)" : ""}`).join(", ")}</p>) : <p className="text-[13px] text-[#9CA3AF]">Sem escalações registradas.</p>}
            </details>}
          </Card>
        );
      })}
    </div>
  );
}

function usePublic<T>(fn: (m: Any) => Promise<T>) {
  const [d, setD] = useState<{ v?: T; err?: string }>({});
  useEffect(() => { modules().then(fn).then((v) => setD({ v }), (e) => setD({ err: e?.message || "Fonte pública indisponível." })); }, [fn]);
  return d;
}
const getRanking = (m: Any) => m.pub.loadFantasyPublicRanking();
const getStats = (m: Any) => m.pub.loadFantasyPublicStats();
const getPlayerStats = async (m: Any) => {
  const [stats, projection] = await Promise.all([m.pub.loadFantasyPublicStats(), m.pub.loadFantasyAthleteProjection()]);
  return { stats, projection };
};

function RankingOwnerAvatar({ username, avatar }: { username: string; avatar: string }) {
  const [failed, setFailed] = useState(false);
  return <span className="fantasy-ranking-owner-avatar" aria-hidden="true">
    {username ? <span>{Array.from(username)[0]?.toLocaleUpperCase("pt-BR")}</span> : <UserRound size={18} strokeWidth={1.8} />}
    {avatar && !failed && <Image src={avatar} alt="" width={36} height={36} loading="lazy" unoptimized referrerPolicy="no-referrer" onError={() => setFailed(true)} />}
  </span>;
}

function RankingArea() {
  const d = usePublic(getRanking);
  const [mode, setMode] = useState<"partial" | "official">("partial");
  if (d.err) return <Notice tone="error">{d.err}</Notice>;
  if (!d.v) return <Card id="fantasy-ranking" className="fantasy-ranking-card"><div className="fantasy-ranking-loading" role="status" aria-label="Carregando ranking">{Array.from({ length: 4 }, (_, i) => <div key={i} className="fantasy-ranking-loading-row"><span /><span /><span /><span /></div>)}</div></Card>;
  const data: Any = d.v, rows: Any[] = mods.rank.sortRankingRows(data, mode, { key: "position", direction: "asc" }), partial = mode === "partial" && data.partial;
  return (
    <Card id="fantasy-ranking" className="fantasy-ranking-card flex flex-col gap-3">
      {data.partial && <Tabs label="Modo do ranking" value={mode} onChange={setMode} items={[{ id: "partial", label: "Parcial" }, { id: "official", label: "Homologado" }]} />}
      <p className="text-[13px] text-[#9CA3AF]">Rodada {data.round_number} · {rows.length} participantes · {partial ? `Apuração parcial · ${data.partial.matches}/${data.partial.total_matches} confrontos` : "Classificação homologada"}</p>
      {rows.length ? <table className="fantasy-ranking-list"><caption className="sr-only">Classificação da rodada {data.round_number}</caption><colgroup><col className="fantasy-ranking-list-position" /><col /><col className="fantasy-ranking-list-points" /><col className="fantasy-ranking-list-wealth" /></colgroup><thead><tr><th scope="col">#</th><th scope="col">Time e criador</th><th scope="col">Pontos</th><th scope="col">Patrimônio</th></tr></thead>
        <tbody>{rows.map((r) => { const pos = partial ? r.partial_position : r.official_position; const pts = partial ? r.partial_points : r.official_points, pat = partial ? r.estimated_patrimony : r.official_patrimony; const owner = typeof r.owner_username === "string" ? r.owner_username.trim() : ""; const avatar = mods.rank.safeRankingAvatar(r.avatar_url); return (
          <tr key={r.username}><td className="fantasy-ranking-list-place">{pos ?? "—"}</td><th scope="row" className="fantasy-ranking-list-team"><span className="fantasy-ranking-list-identity"><RankingOwnerAvatar key={`${r.username}:${avatar}`} username={owner} avatar={avatar} /><span className="fantasy-ranking-list-names"><strong>{r.username}</strong><small>{owner ? `por @${owner}` : "Criador indisponível"}</small></span></span></th><td className="fantasy-ranking-list-score"><small>Pontos</small><strong>{pts == null ? "—" : num2(pts)}</strong></td><td className="fantasy-ranking-list-wealth-value"><small>Patrimônio</small><span>{pat == null ? "—" : num2(pat)}</span></td></tr>); })}</tbody></table> : <p className="fantasy-players-empty">Nenhum participante disponível.</p>}
    </Card>
  );
}

function PlayersArea() {
  const d = usePublic(getPlayerStats);
  const [f, setF] = useState({ search: "", team: "", sort: "-price" });
  if (d.err) return <Notice tone="error">{d.err}</Notice>;
  if (!d.v) return <Skel h={280} />;
  const { stats, projection } = d.v;
  const round = stats.current_round.number;
  const partial = projection?.season === "CJ7" && projection.round_number === round && projection.partial;
  let rows: Any[] = [];
  try { rows = mods.model.filterPlayerRows(mods.model.buildPlayerRows(stats, null, round, projection), f); } catch (e: Any) { return <Notice tone="error">{e.message}</Notice>; }
  const teams = [...new Set<string>(stats.players.map((p: Any) => String(p.real_team)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const statusLabel = (state: string, rating: number | null) => ({ official: rating == null ? "Sem rating homologado" : "Homologado", "official-missing": "Dados indisponíveis", partial: "Apuração parcial", "confirmed-absent": "Ausência confirmada", "awaiting-game": "Aguardando partida", "awaiting-rating": "Aguardando rating", pending: "Aguardando apuração" }[state] || "Aguardando apuração");
  const value = (n: number | null) => n == null ? "—" : num2(n);
  const delta = (n: number | null) => n == null ? "—" : `${n > 0 ? "+" : ""}${num2(n)}`;
  return (
    <Card id="fantasy-players" className="fantasy-players-card">
      <div className="fantasy-players-heading"><div><h2>Desempenho dos jogadores</h2><p>Preço, rating da rodada e valorização dos atletas.</p></div><span>{rows.length} jogadores</span></div>
      {partial && <p className="fantasy-players-progress">Rodada {round} · Apuração parcial · {partial.matches}/{partial.total_matches} confrontos · {partial.maps} mapas. Projeções podem mudar até a homologação.</p>}
      <div className="fantasy-players-filters">
        <Field label="Buscar jogador"><input className={inputCls} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} placeholder="Nome do atleta" /></Field>
        <Field label="Time"><Select value={f.team} onChange={(e) => setF({ ...f, team: e.target.value })}><option value="">Todos os times</option>{teams.map((t) => <option key={t} value={t}>{mods.view.formatTeamDisplay(t) || t}</option>)}</Select></Field>
        <Field label="Ordenar"><Select value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}><option value="-price">Maior preço</option><option value="price">Menor preço</option><option value="-rating">Rating da rodada</option><option value={partial ? "-estimatedVariation" : "-variation"}>{partial ? "Valorização estimada" : "Valorização"}</option><option value="nickname">Nome</option></Select></Field>
      </div>
      {rows.length ? <div className="fantasy-players-table-wrap"><table className="fantasy-players-table"><caption className="sr-only">Jogadores da rodada {round}, valores em pastucas</caption><thead><tr><th scope="col">Jogador / time</th><th scope="col">Preço atual</th><th scope="col">Preço projetado</th><th scope="col">Rating da rodada</th><th scope="col">{partial ? "Δ estimado" : "Variação"}</th></tr></thead><tbody>
        {rows.map((r) => {
          const variation = partial ? r.estimatedVariation : r.variation;
          const team = mods.view.formatTeamDisplay(r.team) || r.team;
          const logo = mods.view.getTeamLogo(r.team);
          const status = statusLabel(r.state, r.rating);
          return <tr key={r.playerKey}>
            <th scope="row" className="fantasy-player-identity-cell"><span className="fantasy-player-identity"><PlayerAvatar player={{ player_key: r.playerKey, nickname: r.nickname, real_team: r.team }} nickname={r.nickname} size={48} /><span className="fantasy-player-person"><strong>{r.nickname}</strong><span className="fantasy-player-team">{logo && <Image src={logo} alt="" width={18} height={18} unoptimized />}<span className="fantasy-player-team-name">{team}</span><PotBadge pote={r.pot} /></span></span></span></th>
            <td className="fantasy-player-price"><small>Preço atual</small><strong>{value(r.price)}</strong><em>pastucas</em></td>
            <td className="fantasy-player-projection"><small>Proj.</small><strong>{partial ? value(r.projectedPrice) : "—"}</strong><em>{partial && r.projectedPrice != null ? "estimativa" : "sem projeção"}</em></td>
            <td className="fantasy-player-rating"><small>Rating da rodada</small><strong>{r.rating == null ? "—" : value(r.rating)}</strong><em>{status}</em></td>
            <td className={`fantasy-player-variation ${variation > 0 ? "is-positive" : variation < 0 ? "is-negative" : ""}`}><small>{partial ? "Δ estimado" : "Variação"}</small><strong>{delta(variation)}</strong><em>pastucas</em></td>
          </tr>;
        })}
      </tbody></table></div> : <div className="fantasy-players-empty">Nenhum jogador encontrado. Ajuste a busca ou o time.</div>}
    </Card>
  );
}

function PopularArea() {
  const d = usePublic(getStats);
  if (d.err) return <Notice tone="error">{d.err}</Notice>;
  if (!d.v) return <Skel h={240} />;
  const p: Any = mods.pop.aggregateFantasyPopularity(d.v);
  if (p.status !== "ready" && p.status !== "empty") return <Card><p className="text-[#9CA3AF]">{p.status === "pending" ? "Os mais escalados aparecem após o fechamento da primeira rodada." : "Dados de popularidade indisponíveis."}</p></Card>;
  const players = new Map((((d.v as Any).players || []) as Any[]).map((player: Any) => [player.player_key, player]));
  return (
    <Card id="fantasy-popular" className="fantasy-popular-card">
      <div className="fantasy-popular-heading">
        <div><h2>Mais escalados</h2><p>Rodada {p.roundNumber} · {p.rows.length} jogadores elegíveis</p></div>
        <div className="fantasy-popular-total" role="status" aria-label={`${p.validLineups} escalações válidas nesta rodada`}><strong>{p.validLineups}</strong><span>escalações válidas<br />nesta rodada</span></div>
      </div>
      <p className="fantasy-popular-help">Percentuais calculados sobre as {p.validLineups} escalações válidas da rodada. Todos os jogadores elegíveis aparecem, inclusive com zero.</p>
      {p.status === "empty" && <p className="fantasy-popular-empty">Nenhuma escalação válida registrada para esta rodada.</p>}
      {p.rows.length ? <ol className="fantasy-popular-list">{p.rows.map((r: Any) => {
        const player: Any = players.get(r.playerKey);
        return <li key={r.playerKey} className="fantasy-popular-row">
          <span className="fantasy-popular-position" aria-label={`Posição ${r.position}`}>{r.position}</span>
          <span className="fantasy-popular-person"><strong>{r.nickname}</strong><small>{player?.real_team ? (mods.view.formatTeamDisplay(player.real_team) || player.real_team) : "Time não informado"}</small></span>
          <span className="fantasy-popular-metrics">
            <span><strong>{r.selectedPercent == null ? "—" : `${num2(r.selectedPercent)}%`}</strong><small>Escalado · {r.picked} de {p.validLineups}</small></span>
            <span><strong>{r.captainPercent == null ? "—" : `${num2(r.captainPercent)}%`}</strong><small>Capitão · {r.captains} de {p.validLineups}</small></span>
          </span>
          <span className="fantasy-popular-track" aria-hidden="true"><span style={{ width: `${r.selectedPercent ?? 0}%` }} /></span>
        </li>;
      })}</ol> : <p className="fantasy-popular-empty">Nenhum jogador elegível nesta rodada.</p>}
    </Card>
  );
}

function AdminPanel({ state, mutate }: Any) {
  const [f, setF] = useState({ action: "lock", round: String(state.current_round?.number ?? ""), payload: "{}", key: "", reason: "" });
  return (
    <Card aria-label="Administração da Pastola" className="flex flex-col gap-3 border border-[#3D3D4D]">
      <h2 className="font-semibold text-white">Admin da Pastola</h2>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); let payload: Any; try { payload = JSON.parse(f.payload || "{}"); } catch { return; } if (!confirm(`Executar ${f.action} na rodada ${f.round}?`)) return; void mutate("admin", rpcArgs.admin({ ...f, payload }), "Ação administrativa concluída."); }}>
        <Field label="Ação"><Select value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })}>{[["import","Importar resultados"],["preview","Prévia de homologação"],["settle","Homologar rodada"],["correct","Corrigir e recalcular dependências"],["eliminate","Aplicar eliminações"],["open","Abrir próxima rodada"],["reschedule","Reagendar antes do primeiro jogo"],["configure","Configurar faixa de detecção de erro"],["configure_matches","Definir confrontos dos playoffs"],["lock","Fechar mercado no deadline"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Rodada"><input className={inputCls} inputMode="numeric" value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} /></Field>
        {f.action !== "lock" && <>
          <Field label="Payload JSON"><textarea className={`${inputCls} min-h-24 py-2 font-mono`} value={f.payload} onChange={(e) => setF({ ...f, payload: e.target.value })} /></Field>
          <Field label="Chave de idempotência"><input className={inputCls} value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></Field>
          <Field label="Motivo"><input className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        </>}
        <Btn type="submit" variant="danger" className="sm:col-span-2">Executar</Btn>
      </form>
    </Card>
  );
}
