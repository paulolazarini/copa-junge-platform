"use client";

/**
 * /v e /v/<código> em React (CJ-010). Mesmos endpoints do legado modules/poll-vote.js
 * (/api/polls/:id e /api/polls/:id/vote, fallback RPC cj7_polls_get / cj7_polls_vote) — src/lib/polls/vote.mjs.
 * Login: modal compartilhado (requestLogin); deslogado, a enquete carrega e o modal abre (igual ao legado).
 * Mantém os ids #poll-main-section/#poll-title/#poll-error-banner (usados pelo PollQr e pelo E2E).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseUrl } from "../../../services/cj7-polls.mjs";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { fetchPoll, formatRemainingTime, submitState, submitVote } from "@/lib/polls/vote.mjs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const KEY = "cj7_supabase_auth_session";
const TYPE: Record<string, string> = { mvp: "MVP da Partida", ptw: "Player of the Week (PTW)", custom: "Enquete Oficial" };

function session(): Any {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return s?.access_token && s?.user?.id ? s : null; } catch { return null; }
}
function currentPollId(): string | null {
  const q = new URLSearchParams(location.search);
  const fromQuery = q.get("id") || q.get("pollId") || q.get("poll");
  return (fromQuery && parseUrl(fromQuery)) || parseUrl(location.href);
}
/** Link de confirmação de e-mail volta com #access_token: grava a sessão como o legado. */
function consumeAuthHash() {
  try {
    const h = location.hash || "";
    if (!h.includes("access_token=")) return;
    const p = new URLSearchParams(h.slice(1));
    const at = p.get("access_token"); if (!at) return;
    const payload = JSON.parse(atob(at.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (!payload?.sub) return;
    localStorage.setItem(KEY, JSON.stringify({ user: { id: payload.sub, email: payload.email || "", user_metadata: payload.user_metadata || {} }, access_token: at, refresh_token: p.get("refresh_token"), expires_at: Date.now() + Number(p.get("expires_in") || 3600) * 1000 }));
    history.replaceState(null, "", location.pathname + location.search);
    window.dispatchEvent(new Event("cj7:account-updated"));
  } catch {}
}

export function PollVote() {
  const [pollId, setPollId] = useState<string | null | undefined>(undefined);
  const [poll, setPoll] = useState<Any>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [now, setNow] = useState(0);
  const [lookup, setLookup] = useState("");
  const retry = useRef<() => void>(() => {});

  const load = useCallback(async (id: string) => {
    setError("");
    const s = session(); setAuthed(Boolean(s));
    const { body } = await fetchPoll(id, s?.access_token || null).catch(() => ({ body: null as Any }));
    if (!body?.success || !body?.poll) { setNotFound(true); setError(body?.error?.message || "Não foi possível localizar esta enquete."); return; }
    setNotFound(false); setPoll(body.poll);
    if (body.poll.myVote?.optionId) setSelected(body.poll.myVote.optionId);
  }, []);

  useEffect(() => {
    consumeAuthHash();
    const id = currentPollId();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única da URL/sessão no cliente
    setPollId(id); setNow(Date.now()); setAuthed(Boolean(session()));
    if (id) {
      void load(id);
      if (!session()) void requestLogin();
    }
    const onAuth = () => { if (id) void load(id); };
    window.addEventListener("cj7:account-updated", onAuth);
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.removeEventListener("cj7:account-updated", onAuth); clearInterval(t); };
  }, [load]);

  // Ao passar do prazo, recarrega (legado: countdown → loadPoll).
  const closed = poll ? poll.status === "closed" || now >= Date.parse(poll.deadlineAt) : false;
  const wasOpen = useRef(true);
  useEffect(() => {
    if (poll && closed && poll.status !== "closed" && wasOpen.current && pollId) { wasOpen.current = false; void load(pollId); }
  }, [closed, poll, pollId, load]);

  const vote = async () => {
    if (!poll || submitting) return;
    const s = session();
    if (!s?.access_token) { void requestLogin(() => retry.current()); return; }
    if (!selected) { setError("Selecione uma opção antes de confirmar seu voto."); return; }
    setSubmitting(true); setError("");
    try {
      const { status, body } = await submitVote(poll.pollId, selected, s.access_token);
      if (!body?.success) {
        if (status === 401 || body?.error?.code === "AUTH_REQUIRED") {
          try { localStorage.removeItem(KEY); } catch {}
          setAuthed(false); void requestLogin(() => retry.current()); return;
        }
        if (body?.error?.code === "ALREADY_VOTED" && body?.myVote) { setPoll((p: Any) => ({ ...p, myVote: body.myVote })); setSelected(body.myVote.optionId); }
        setError(body?.error?.message || "Não foi possível registrar seu voto.");
      } else {
        setPoll((p: Any) => ({ ...(body.poll || p), ...(body.myVote ? { myVote: body.myVote } : {}) }));
      }
    } catch (e) { setError((e as Error)?.message || "Erro de conexão ao registrar voto."); }
    finally { setSubmitting(false); }
  };
  useEffect(() => { retry.current = () => void vote(); });

  const options = useMemo(() => {
    if (!poll) return [];
    const f = filter.trim().toLocaleLowerCase("pt-BR");
    return [...poll.options].sort((a: Any, b: Any) => a.index - b.index).filter((o: Any) => !f || o.label.toLocaleLowerCase("pt-BR").includes(f));
  }, [poll, filter]);

  if (pollId === undefined) return <div className="h-64 animate-pulse rounded-2xl bg-[#1F1F2E] motion-reduce:animate-none" role="status" aria-label="Carregando enquete" />;

  if (!pollId) {
    return (
      <section id="poll-lookup-section" className="flex flex-col gap-4 rounded-2xl bg-[#13131A] p-5" data-poll-lookup>
        <span className="w-fit rounded-full bg-[#1F1F2E] px-3 py-1 text-[12px] font-semibold text-[#9CA3AF]">Enquetes Copa Junge</span>
        <h1 className="font-display text-[32px] text-white">Abrir enquete oficial</h1>
        <p className="text-[15px] text-[#9CA3AF]">Escaneie o QR Code na transmissão oficial ou informe o código/link da enquete abaixo.</p>
        {error && <p role="alert" className="text-[14px] text-[#EF4444]">{error}</p>}
        {/* /v/<código> usa o rewrite compartilhado pelo Next local e pela Vercel: navegação completa. */}
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); const p = parseUrl(lookup); if (!p) { setError("Informe um link ou código válido de enquete da Copa Junge (links do Strawpoll não são aceitos)."); return; } location.href = `/v/${encodeURIComponent(p)}`; }}>
          <label htmlFor="poll-lookup-input" className="sr-only">Código ou link da enquete</label>
          <input id="poll-lookup-input" required value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Ex.: cj7m9x2k ou https://copajunge.games/v/cj7m9x2k" className="min-h-12 min-w-[220px] flex-1 rounded-[10px] border border-[#3D3D4D] bg-[#0A0A0F] px-3 text-[16px] text-white" />
          <button type="submit" className="min-h-12 rounded-[10px] bg-[#D44400] px-5 font-semibold text-white hover:bg-[#BF3F00]">Abrir enquete</button>
        </form>
      </section>
    );
  }

  const st = poll ? submitState({ poll, authenticated: authed, selected, submitting, now }) : { hidden: true };
  const total = Number(poll?.totalVotes || 0);
  const myVote = poll?.myVote?.optionId || null;
  const votedOpt = myVote ? poll.options.find((o: Any) => o.id === myVote) : null;

  return (
    <section id="poll-main-section" aria-live="polite" className="flex flex-col gap-4 rounded-2xl bg-[#13131A] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <span className="rounded-full bg-[#1F1F2E] px-3 py-1 text-[12px] font-semibold text-white">{poll ? TYPE[poll.type] || "Enquete Oficial" : "Enquete"}</span>
          {poll && <span className={`rounded-full px-3 py-1 text-[12px] font-semibold ${closed ? "bg-[#2D2D3D] text-white" : "bg-[rgba(16,185,129,.12)] text-[#10B981]"}`}>{closed ? "Encerrada" : "Aberta"}</span>}
        </div>
        <span className="text-[13px] tabular-nums text-[#9CA3AF]" aria-live="off">{poll ? (closed ? "Votação encerrada" : formatRemainingTime(poll.deadlineAt, now)) : "Carregando prazo…"}</span>
      </div>
      <h1 id="poll-title" className="font-display text-[28px] leading-8 text-white sm:text-[36px] sm:leading-10">{notFound ? "Enquete não encontrada" : poll?.title || "Carregando enquete…"}</h1>
      <p className="flex flex-wrap justify-between gap-2 text-[13px] text-[#9CA3AF]"><span>1 voto único por conta Copa Junge</span><span className="tabular-nums">{total} {total === 1 ? "voto" : "votos"}</span></p>
      {error && <div id="poll-error-banner" role="alert" className="rounded-xl border border-[rgba(239,68,68,.45)] bg-[rgba(239,68,68,.08)] px-4 py-3 text-[14px] text-white">{error}</div>}
      {poll && !authed && !closed && !myVote && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(14,165,233,.45)] bg-[rgba(14,165,233,.08)] px-4 py-3">
          <div className="text-[14px] text-white"><strong className="block">Conta Copa Junge necessária para votar</strong>Entre para registrar seu voto único.</div>
          <button type="button" className="min-h-11 rounded-[10px] bg-[#D44400] px-4 font-semibold text-white hover:bg-[#BF3F00]" onClick={() => void requestLogin()}>Entrar para votar</button>
        </div>
      )}
      {myVote && <div role="status" className="rounded-xl border border-[rgba(16,185,129,.45)] bg-[rgba(16,185,129,.08)] px-4 py-3 text-[14px] text-white"><strong className="block">Voto registrado!</strong>{votedOpt ? `Seu voto em "${votedOpt.label}" foi confirmado.` : "Sua participação foi confirmada nesta enquete."}</div>}
      {poll?.resultsHidden && <p className="text-[13px] text-[#9CA3AF]">Os resultados parciais estão ocultos durante a votação e serão revelados assim que a enquete encerrar.</p>}
      {poll && poll.options.length > 10 && (
        <><label htmlFor="poll-option-search" className="sr-only">Filtrar jogadores da enquete</label>
          <input id="poll-option-search" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar jogador ou time…" className="min-h-11 rounded-[10px] border border-[#3D3D4D] bg-[#0A0A0F] px-3 text-[16px] text-white" /></>
      )}
      {poll && (
        <div role="radiogroup" aria-labelledby="poll-title" className="flex flex-col gap-3">
          {options.map((o: Any) => {
            const mine = myVote === o.id; const sel = selected === o.id;
            const leader = !poll.resultsHidden && Array.isArray(poll.leaderOptionIds) && poll.leaderOptionIds.includes(o.id);
            const can = !closed && !myVote && !submitting;
            const pct = !poll.resultsHidden && o.voteCount !== null && o.percentage !== null ? o.percentage : null;
            return (
              <button key={o.id} type="button" role="radio" aria-checked={sel || mine} aria-disabled={!can} data-option-id={o.id} onClick={() => can && setSelected(o.id)}
                className={`relative flex min-h-16 items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.99] motion-reduce:active:scale-100 ${sel || mine ? "border-[#FF5500] bg-[rgba(255,85,0,.08)] shadow-[inset_0_0_0_1px_#FF5500]" : "border-[#3D3D4D] bg-[#1F1F2E] hover:bg-[#262636]"}`}>
                {pct !== null && <span aria-hidden className="absolute inset-y-0 left-0 bg-[rgba(255,255,255,.04)]" style={{ width: `${pct}%` }} />}
                <span className="relative flex min-w-0 items-center gap-3">
                  <span aria-hidden className={`flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${sel || mine ? "border-transparent bg-[#FF5500]" : "border-[#6B7280]"}`}>{(sel || mine) && <span className="size-2 rounded-full bg-white" />}</span>
                  <span className="text-[13px] text-[#6B7280]">#{o.index + 1}</span>
                  <span className={`truncate text-[17px] text-white ${sel || mine ? "font-semibold" : ""}`}>{o.label}</span>
                </span>
                <span className="relative flex shrink-0 items-center gap-2 text-[12px]">
                  {mine && <span className="rounded-full bg-[#FF5500] px-2 py-0.5 font-semibold text-[#0A0A0F]">Seu voto</span>}
                  {leader && <span className="rounded-full bg-[#2D2D3D] px-2 py-0.5 font-semibold text-white">{closed ? "Vencedor" : "Líder"}</span>}
                  {pct !== null && <span className="tabular-nums text-[#9CA3AF]">{pct.toFixed(1)}% ({o.voteCount})</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {!st.hidden && !notFound && (
        <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 -mx-4 bg-[rgba(19,19,26,.94)] px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:p-0">
          <button type="button" id="poll-submit-btn" disabled={st.disabled} onClick={() => void vote()} className="min-h-12 w-full rounded-[10px] bg-[#D44400] px-5 font-semibold text-white transition-colors duration-150 hover:bg-[#BF3F00] disabled:bg-[#3D3D4D] disabled:text-[#9CA3AF]">{st.label}</button>
        </div>
      )}
    </section>
  );
}
