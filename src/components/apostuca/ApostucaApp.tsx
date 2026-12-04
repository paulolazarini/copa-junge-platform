"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { load, readSession, useSession, type Any } from "@/lib/legacy/runtime";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { Btn, Field, Modal, inputCls, Select } from "@/components/ui/cj";
import * as M from "@/lib/apostuca/model.mjs";

// CJ-010: Apostuca em React. Mesmas RPCs do legado via services/apostuca.js (apostuca_state, apostuca_public_proposal,
// apostuca_command, apostuca_results_overview, apostuca_result_detail, apostuca_result_command, apostuca_result_queue,
// apostuca_meter, apostuca_invite_users). Chaves de idempotência nas mesmas chaves de sessionStorage.

let clientPromise: Promise<Any> | null = null;
const getClient = () => (clientPromise ||= load("/services/apostuca.js").then((m) => m.loadApostucaClient()).catch((e) => { clientPromise = null; throw e; }));
const AREAS = [
  { id: "open", label: "Apostas em aberto" }, { id: "accepted", label: "Apostas em andamento" }, { id: "completed", label: "Concluídas" },
  { id: "cancelled", label: "Canceladas" }, { id: "mine", label: "Meu histórico" }, { id: "meter", label: "Pastucômetro" }, { id: "result-admin", label: "Contestações · Admin" },
];
const AREA_IDS = AREAS.map((a) => a.id);
const MAINT = "Apostuca em manutenção. A listagem e as ações estão temporariamente indisponíveis.";
const RESULT_TITLES: Record<string, string> = { pending: "Aguardando confirmação", disputed: "Aguardando decisão do Admin", final: "Resultado homologado" };
const quantity = (v: Any) => BigInt(v || "0").toLocaleString("pt-BR");
const signed = (v: Any) => { const n = BigInt(v || "0"); return (n > BigInt(0) ? "+" : "") + n.toLocaleString("pt-BR"); };
const isGenericHandle = (handle?: string | null): boolean => {
  if (!handle) return true;
  const clean = String(handle).replace(/^@/, "").trim().toLowerCase();
  return !clean || clean === "jogador cj" || clean === "jogadorcj" || clean === "jogador_cj" || clean.startsWith("jogador cj");
};

const cleanHandle = (handle?: string | null, email?: string | null) => {
  const clean = String(handle || "").replace(/^@/, "").trim();
  if (clean && !isGenericHandle(clean)) return clean;
  if (email && email.includes("@")) {
    const prefix = email.split("@")[0].trim();
    if (prefix && !isGenericHandle(prefix)) return prefix;
  }
  return "";
};
const rname = (p: Any, user?: Any) => {
  let name = cleanHandle(p?.username, p?.email);
  if (!name && (p?.is_user || (user && p?.id === user.id))) {
    name = cleanHandle(user?.user_metadata?.username, user?.email);
  }
  return "@" + (name || "desafiante");
};
function outcomeLabel(o: string, a: Any) { return ({ creator: `${rname(a?.creator)} · ${a?.creator_outcome || "resultado do criador"}`, taker: `${rname(a?.taker)} · ${a?.taker_outcome || "resultado de quem aceitou"}`, draw: "Empate · sem ganho ou perda", cancelled: "Cancelado · sem ganho ou perda", inconclusive: "Inconclusivo · sem ganho ou perda" } as Record<string, string>)[o] || "Não informado"; }
function safeAvatar(v: Any) { try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password && u.hostname.endsWith(".steamstatic.com") ? u.href : ""; } catch { return ""; } }
function storedMap(key: string) { try { return new Map<string, string>(JSON.parse(sessionStorage.getItem(key) || "[]")); } catch { return new Map<string, string>(); } }
function saveMap(key: string, m: Map<string, string>) { try { sessionStorage.setItem(key, JSON.stringify([...m])); } catch { /* sem storage */ } }
function urlArea() { const a = new URLSearchParams(location.search).get("area"); return a && AREA_IDS.includes(a) ? a : "open"; }
const urlTarget = () => new URLSearchParams(location.search).get("proposal")?.toLowerCase() || null;

function Avatar({ p, size = 36 }: { p: Any; size?: number }) {
  const [bad, setBad] = useState(false);
  const name = cleanHandle(p?.username, p?.email);
  const src = safeAvatar(p?.avatar);
  const raw = String(p?.username || "").replace(/^@/, "").trim();
  const initial = (
    name && !isGenericHandle(name)
      ? name.replace(/^@/, "")
      : raw && !isGenericHandle(raw)
      ? raw
      : p?.email ? p.email.split("@")[0] : "?"
  ).slice(0, 1).toUpperCase();
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#2D2D3D] text-[14px] font-bold text-white"
    >
      {src && !bad ? (
        <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setBad(true)} />
      ) : (
        initial === "D" && (!name || name === "desafiante") ? "?" : initial
      )}
    </span>
  );
}
function Person({ p, role, winner, right = false }: { p: Any; role: string; winner?: boolean; right?: boolean }) {
  const session = useSession();
  const curUser = session?.user;
  const isMe = p?.is_user || (curUser && (p?.id === curUser.id || (role === "Quem aceitou" && p?.is_taker) || (role === "Criador" && p?.is_creator)));
  let name = cleanHandle(p?.username, p?.email);
  if (!name && isMe && curUser) {
    name = cleanHandle(curUser.user_metadata?.username, curUser.email);
  }
  if (!name && p?.email && p.email.includes("@")) {
    name = p.email.split("@")[0].trim();
  }
  if (!name && isMe && curUser?.email) {
    name = curUser.email.split("@")[0].trim();
  }

  const isWaiting = !p || !name || isGenericHandle(name);
  const displayLabel = isWaiting
    ? (role === "Quem aceitou" ? "Aguardando desafiante" : "Aguardando desafiante")
    : `@${name}`;

  const cleanP = isWaiting
    ? { avatar: null, username: "?" }
    : { ...p, username: name };

  return (
    <div className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""} ${winner ? "text-[#10B981]" : ""}`}>
      <Avatar p={cleanP} />
      <div className="flex min-w-0 flex-col">
        <small className="text-[11px] text-[#9CA3AF]">{role}</small>
        <strong className={`truncate text-[14px] ${isWaiting ? "text-[#9CA3AF] font-normal" : "text-white"}`}>
          {displayLabel}
        </strong>
        {winner && <span className="text-[12px] font-semibold text-[#10B981]">🏆 Vencedor</span>}
      </div>
    </div>
  );
}
function Dues({ d }: { d: Any }) {
  return <div className="flex flex-col gap-1.5 text-[13px] text-[#D1D5DB]">
    {d.free && <><p><strong>Como conferir o resultado:</strong> {d.free.criterion}</p>{d.free.context_note && <p>Contexto: {d.free.context_note}</p>}<p>Prazo destes termos: {d.free.closes}</p></>}
    {d.multiplier && <p>Odd {d.multiplier.odds} · Multiplicador para {d.multiplier.who}.</p>}
    {d.open && <p>Quantidade em aberto. Uma oferta com quantidade precisa ser revisada e aceita para virar acordo.</p>}
    <dl className="grid grid-cols-2 gap-2">{d.rows.map((r: Any, i: number) => <div key={i} className="rounded-lg bg-[#151521] p-2"><dt className="text-[12px] text-[#9CA3AF]">{r.cond}</dt><dd className="flex flex-col"><span className="flex items-center gap-1 font-semibold text-white"><img src="/assets/pastuca.png" alt="" width={16} height={16} /> {r.amount}</span><small className="text-[11px] text-[#9CA3AF]">{r.person}</small></dd></div>)}</dl>
  </div>;
}
function ActionBtns({ list, onAction, busy }: { list: Any[]; onAction: (a: Any) => void; busy: boolean }) {
  return <>{list.map((a, i) => <Btn key={i} variant={a.primary ? "primary" : "secondary"} disabled={busy} data-action={a.action} onClick={() => onAction(a)}>{a.label}</Btn>)}</>;
}

function ProposalCard({ p, m, ctx }: { p: Any; m: Any; ctx: Any }) {
  const r = ctx.resultFor(p), participant = p.is_creator || p.is_taker;
  const showResult = p.state === "accepted" && participant;
  const actions = showResult && r ? m.actions.filter((a: Any) => a.action !== "cancel") : m.actions;
  const status = showResult && r ? (r.status === "final" ? M.finalLabel(r) : r.status === "disputed" ? "Contestada" : "Resultado pendente") : m.statusLabel;
  const user = ctx.user || readSession()?.user;
  const userHandle = cleanHandle(user?.user_metadata?.username, user?.email);
  const creatorPerson = p.is_creator && userHandle
    ? { ...p.creator, username: userHandle, is_user: true }
    : { ...p.creator, username: cleanHandle(p.creator?.username, p.creator?.email) || (p.creator?.email ? p.creator.email.split("@")[0] : "") };
  const otherPerson = p.is_taker && userHandle
    ? { ...m.other.person, username: userHandle, is_user: true }
    : (p.taker || m.other.person)
    ? { ...m.other.person, username: cleanHandle(m.other.person?.username, m.other.person?.email) || (m.other.person?.email ? m.other.person.email.split("@")[0] : "") }
    : null;
  return (
    <article id={`apostuca-proposal-${p.id}`} tabIndex={-1} className="flex flex-col gap-3 rounded-xl border border-[#2D2D3D] bg-[#1F1F2E] p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><Person p={creatorPerson} role="Criador" winner={m.winner === "creator"} /><span aria-hidden="true" className="font-display text-[#6B7280]">VS</span><Person p={otherPerson} role={m.other.role} winner={m.winner === "taker"} right /></div>
      <h3 className="text-[17px] font-semibold text-white">{m.title}</h3>
      <span className="w-fit rounded-full bg-[#2D2D3D] px-2 py-0.5 text-[12px] font-semibold text-white">{status}</span>
      {m.inviteState && <p className="text-[13px] text-[#9CA3AF]">{m.inviteState}</p>}
      {m.cancel && <><p className="text-[13px] text-[#D1D5DB]"><strong>Motivo do cancelamento:</strong> {m.cancel.reason}</p><p className="text-[12px] text-[#9CA3AF]">{m.cancel.by}</p></>}
      <p className="text-[13px] text-[#D1D5DB]">{m.summary.free ? "Se o palpite acontecer, vale o resultado do criador." : <>Previsão do criador: <strong>{m.summary.outcome}</strong></>} · {m.pricing}</p>
      <Dues d={m.dues} />
      <p className="text-[12px] text-[#9CA3AF]"><time dateTime={p.match.closes_at}>Aceites até {m.closes}</time></p>
      <div className="flex flex-wrap gap-2"><ActionBtns list={actions} busy={ctx.busy} onAction={(a) => ctx.onAction(p, a)} /><Btn variant="secondary" data-action="share" onClick={() => ctx.onShare(p)}>Compartilhar</Btn></div>
      {m.counters.length > 0 && <details className="rounded-lg border border-[#2D2D3D] p-3"><summary className="cursor-pointer text-[13px] text-white">Ofertas e contrapropostas ({p.terms.length - 1})</summary>
        <div className="mt-2 flex flex-col gap-3">{m.counters.map((c: Any) => <div key={c.id} className="flex flex-col gap-2 border-t border-[#2D2D3D] pt-2"><strong className="text-[13px] text-white">{c.title}</strong>{c.statement && <h4 className="text-[13px] text-white">{c.statement}</h4>}<Dues d={c.dues} /><p className="text-[12px] text-[#9CA3AF]">{c.pricing} · {c.status}</p>{c.actions.length > 0 && <div className="flex flex-wrap gap-2"><ActionBtns list={c.actions} busy={ctx.busy} onAction={(a) => ctx.onAction(p, a)} /></div>}</div>)}</div></details>}
      {m.history && <details className="rounded-lg border border-[#2D2D3D] p-3"><summary className="cursor-pointer text-[13px] text-white">Histórico do acordo</summary><div className="mt-2 flex flex-col gap-1 text-[12px] text-[#9CA3AF]"><p>{m.history.created}</p>{m.history.original && <><h4 className="text-white">Termos originais preservados</h4>{m.history.original.statement && <h4 className="text-white">{m.history.original.statement}</h4>}<Dues d={m.history.original.dues} /></>}{m.history.events.map((e: string, i: number) => <p key={i}>{e}</p>)}</div></details>}
      {p.state === "accepted" && ctx.admin && !(r && r.status !== "pending") && <div className="flex flex-wrap items-center gap-2 border-t border-[#2D2D3D] pt-2 text-[13px] text-[#D1D5DB]"><p><strong>Admin</strong> · defina o vencedor sem aceite dos jogadores.</p><Btn variant="secondary" data-result-admin-winner={p.id} onClick={() => ctx.onWinner(p)}>Definir vencedor</Btn></div>}
      {showResult && <div className="flex flex-col gap-2 border-t border-[#2D2D3D] pt-2 text-[13px]"><p><strong className="text-white">{r ? RESULT_TITLES[r.status] : ctx.available ? "Ainda sem resultado informado" : "Validação de resultado indisponível no momento"}</strong></p>{r && <p className="text-[#9CA3AF]">Cancelamento bloqueado desde o primeiro resultado informado.</p>}<Btn variant="secondary" disabled={!ctx.available} data-result-open={p.id} onClick={() => ctx.onResult(p.id)}>{r ? "Ver resultado" : "Informar resultado"}</Btn></div>}
    </article>
  );
}

/* ---------- Diálogo de proposta (create/offer/counter/accept/cancel/reject/withdraw/decline_invite) ---------- */
function initialValues(state: Any, p: Any, t: Any, action: string, matchId?: string, qty?: number) {
  const v: Record<string, string> = {};
  if (["create", "offer", "counter"].includes(action)) {
    if (!p) {
      v.kind = state?.matches?.length ? "match" : "free";
      v.pricing_mode = "fixed";
      v.match_id = (matchId && state?.matches?.some((m: Any) => m.id === matchId)) ? matchId : (state?.matches?.[0]?.id || "");
      if (qty) {
        v.creator_quantity = String(qty);
        v.taker_quantity = String(qty);
      }
    }
    if (t) {
      for (const k of ["taker_quantity", "creator_quantity", "base", "odds", "multiplier_side", "statement", "criterion", "context_note"]) {
        if (t[k] != null) v[k] = String(t[k]);
      }
      v.taker_quantity = t.taker_due ? String(t.taker_due) : (v.taker_quantity || "");
      v.creator_quantity = t.creator_due ? String(t.creator_due) : (v.creator_quantity || "");
      if (t.closes_at) {
        const d = new Date(t.closes_at);
        v.closes_at = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
    }
    Object.assign(v, outcomeDefaults(state, p, t, v.match_id));
  }
  return v;
}
function outcomeDefaults(state: Any, p: Any, t: Any, matchId?: string): Record<string, string> {
  const m = p?.match || state?.matches?.find((x: Any) => x.id === matchId);
  if (!m?.outcomes) return {};
  return { creator_outcome: t?.creator_outcome && m.outcomes.includes(t.creator_outcome) ? t.creator_outcome : m.outcomes[0], taker_outcome: t?.taker_outcome && m.outcomes.includes(t.taker_outcome) ? t.taker_outcome : m.outcomes[1] };
}

function InvitePicker({ selected, onSelect }: { selected: Any; onSelect: (p: Any) => void }) {
  const [q, setQ] = useState(selected?.username || "");
  const [items, setItems] = useState<Any[]>([]);
  const [status, setStatus] = useState(selected ? `Convidado: @${selected.username}.` : "");
  const ver = useRef(0), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function changed(value: string) {
    setQ(value); ver.current++; clearTimeout(timer.current); onSelect(null); setItems([]);
    const query = value.normalize("NFC").trim().replace(/^@/, "");
    if ([...query].length < 2) { setStatus(query ? "Digite ao menos 2 caracteres do username." : ""); return; }
    setStatus("Buscando usuários…"); const epoch = ver.current;
    timer.current = setTimeout(async () => {
      try {
        const res = await (await getClient()).inviteUsers(query); if (epoch !== ver.current) return;
        const list = (Array.isArray(res?.items) ? res.items : []).filter((p: Any) => uuid.test(p?.id) && typeof p.username === "string" && [...p.username].length >= 2 && [...p.username].length <= 24).slice(0, 8).map((p: Any) => ({ id: p.id, username: p.username, avatar: safeAvatar(p.avatar) }));
        setItems(list); setStatus(list.length ? `${list.length} usuários encontrados.` : "Nenhum username público disponível. Nomes ambíguos não podem receber convites.");
      } catch { if (epoch === ver.current) setStatus("Não foi possível buscar usuários. Tente novamente ou limpe o campo."); }
    }, 250);
  }
  function choose(p: Any) { ver.current++; setItems([]); setQ(p?.username || ""); setStatus(p ? `Convidado: @${p.username}. Convite exclusivo; a proposta será pública.` : ""); onSelect(p); }
  return (
    <div className="flex flex-col gap-1">
      <Field label="Enviar para alguém (opcional)"><input className={inputCls} name="invitee_query" autoComplete="off" spellCheck={false} maxLength={25} value={q} onChange={(e) => changed(e.target.value)} placeholder="Buscar por username público" /></Field>
      {items.length > 0 && <ul role="listbox" aria-label="Usuários encontrados" className="flex flex-col gap-1">{items.map((p) => <li key={p.id}><button type="button" role="option" aria-selected={false} onClick={() => choose(p)} className="flex min-h-11 w-full items-center gap-2 rounded-lg bg-[#151521] px-2 text-left text-white hover:bg-[#2D2D3D]"><Avatar p={p} size={28} />@{p.username}</button></li>)}</ul>}
      <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{status}</p>
      {selected && <Btn variant="secondary" type="button" onClick={() => choose(null)}>Remover convidado</Btn>}
      <p className="text-[12px] text-[#6B7280]">Se escolher alguém, somente essa conta poderá participar. A proposta continuará pública. O convidado ainda precisará revisar os termos. O convidado não poderá ser trocado depois da criação.</p>
    </div>
  );
}

function ProposalDialog({ dlg, state, user, now, onClose, onDone }: { dlg: Any; state: Any; user: Any; now: () => number; onClose: () => void; onDone: (action: string) => Promise<void> }) {
  const { action, p, t, offerMode, matchId, qty } = dlg;
  const [vals, setVals] = useState<Record<string, string>>(() => initialValues(state, p, t, action, matchId, qty));
  const [confirmed, setConfirmed] = useState(false);
  const [invitee, setInvitee] = useState<Any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const termsAction = ["create", "offer", "counter"].includes(action);
  const kind = M.formKind(p, vals), mode = M.pricingMode(p, vals);
  const set = (k: string, v: string) => { setConfirmed(false); setVals((o) => ({ ...o, [k]: v, ...(k === "match_id" ? outcomeDefaults(state, p, null, v) : {}) })); };
  const ctx = { ...dlg, invitee };
  let preview: Any = null, reason = "";
  if (termsAction) {
    try { const term = M.formTerms(p, vals, ctx, now()); preview = M.duesModel(term, p ? M.creatorLabel(p) : M.currentLabel(user), p ? M.negotiationTaker(p, t, user) : invitee ? M.username(invitee) : M.isFixed(term) ? "Quem aceitar" : "Quem enviar uma oferta"); }
    catch (e) { reason = (e as Error).message; preview = reason; }
  }
  if (!reason && action === "create" && vals.invitee_query?.trim() && !invitee) reason = "Selecione um usuário da busca ou limpe o campo de convite.";
  if (!reason && action === "cancel" && !vals.reason?.trim()) reason = "Escreva o motivo do cancelamento para continuar.";
  if (!reason && !confirmed) reason = "Marque a ciência dos termos para continuar.";
  if (busy) reason = "Enviando. Aguarde a confirmação.";
  const title = action === "offer" ? (offerMode === "proposal" ? "Fazer proposta" : "Fazer contraproposta") : M.DIALOG_TITLES(action);
  const requests = useRef(storedMap("cj7_apostuca_pending_requests"));

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy || reason) return;
    if (!readSession()?.access_token) { void requestLogin(); return; }
    try {
      const payload = M.buildPayload(p, vals, ctx, now());
      const signature = JSON.stringify({ action, payload });
      let key = requests.current.get(signature); if (!key) { key = crypto.randomUUID(); requests.current.set(signature, key); saveMap("cj7_apostuca_pending_requests", requests.current); }
      setBusy(true); setMsg("Enviando…");
      await (await getClient()).command(action, payload, key);
      requests.current.delete(signature); saveMap("cj7_apostuca_pending_requests", requests.current);
      await onDone(action);
    } catch (err) { setMsg(M.inviteLimitMessage((err as Error).message)); } finally { setBusy(false); }
  }

  const counter = t && p && t.id !== p.original_term_id;
  const reviewTaker = p && (action === "cancel" || M.isNew(p) ? M.negotiationTaker(p, t, user) : (p.is_creator && counter ? M.username(t.author) : M.currentLabel(user)));
  const mtch = p?.match || state?.matches?.find((x: Any) => x.id === vals.match_id);
  return (
    <Modal open title={title} onClose={() => { if (!busy) onClose(); }}>
      <form id="apostuca-form" onSubmit={submit} className="flex flex-col gap-3 text-[14px] text-[#D1D5DB]">
        {termsAction ? <>
          {!p ? <Field label="Tipo de proposta"><Select name="kind" value={kind} onChange={(e) => setVals((o) => ({ ...initialValues(state, null, null, "create"), pricing_mode: o.pricing_mode, kind: e.target.value }))}><option value="match" disabled={!state?.matches?.length}>Confronto</option><option value="free">Proposta livre</option></Select></Field>
            : <p>Criador: {M.username(p.creator)} · {kind === "free" ? "Proposta livre" : p.match.title}</p>}
          {action === "offer" ? <h3 className="text-white">{kind === "free" ? t.statement : p.match.title}</h3> : kind === "free" ? <>
            <Field label="Enunciado da proposta"><input className={inputCls} name="statement" required minLength={10} maxLength={280} value={vals.statement || ""} onChange={(e) => set("statement", e.target.value)} placeholder="Caiosergio será MVP da rodada 2" /></Field>
            <Field label="Como conferir o resultado"><textarea className={`${inputCls} py-2`} name="criterion" required minLength={10} maxLength={1000} rows={3} value={vals.criterion || ""} onChange={(e) => set("criterion", e.target.value)} placeholder="Descreva a fonte e o critério para conferir o palpite." /></Field>
            <Field label="Rodada ou contexto (opcional)"><input className={inputCls} name="context_note" maxLength={80} value={vals.context_note || ""} onChange={(e) => set("context_note", e.target.value)} /></Field>
            <Field label="Prazo de aceite (horário deste dispositivo)"><input className={inputCls} type="datetime-local" name="closes_at" required value={vals.closes_at || ""} onChange={(e) => set("closes_at", e.target.value)} /></Field>
            <p className="text-[12px] text-[#9CA3AF]">Se o palpite acontecer, vale o resultado do criador. Se o palpite não acontecer, vale o resultado de quem aceitar. Se não for possível confirmar o resultado, não há vencedor nem pontuação definida.</p>
          </> : <>
            {!p && <Field label="Confronto"><Select name="match_id" required value={vals.match_id || ""} onChange={(e) => set("match_id", e.target.value)}>{(state?.matches || []).map((m: Any) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select></Field>}
            <Field label="Previsão do criador"><Select name="creator_outcome" required value={vals.creator_outcome || ""} onChange={(e) => set("creator_outcome", e.target.value)}>{(mtch?.outcomes || []).map((o: string) => <option key={o} value={o}>{o}</option>)}</Select></Field>
            <Field label="Resultado favorável a quem aceitar"><Select name="taker_outcome" required value={vals.taker_outcome || ""} onChange={(e) => set("taker_outcome", e.target.value)}>{(mtch?.outcomes || []).map((o: string) => <option key={o} value={o}>{o}</option>)}</Select></Field>
          </>}
          {!p && <Field label="Como definir as pastucas"><Select name="pricing_mode" value={mode} onChange={(e) => set("pricing_mode", e.target.value)}><option value="fixed">Valores fixos</option><option value="odds">ODDs</option></Select></Field>}
          {!p && state?.features?.exclusive_invites && <InvitePicker selected={invitee} onSelect={(x) => { setInvitee(x); setConfirmed(false); setVals((o) => ({ ...o, invitee_query: x?.username || o.invitee_query || "" })); }} />}
          <div className="grid gap-3 sm:grid-cols-2">
            {mode === "fixed" ? <>
              <Field label={p ? "Pastucas do criador se o palpite acontecer" : "Suas Pastucas se acertar"}><input className={inputCls} name="taker_quantity" inputMode="numeric" required value={vals.taker_quantity || ""} onChange={(e) => set("taker_quantity", e.target.value)} /></Field>
              <Field label={p ? "Pastucas de quem entrar se o palpite não acontecer" : "Pastucas de quem entrar se você errar"}><input className={inputCls} name="creator_quantity" inputMode="numeric" required value={vals.creator_quantity || ""} onChange={(e) => set("creator_quantity", e.target.value)} /></Field>
            </> : <>
              {action !== "create" && <Field label={M.isNew(p) ? "Quantidade base da oferta" : "Pontuação base do criador se acertar"}><input className={inputCls} name="base" inputMode="numeric" required value={vals.base || ""} onChange={(e) => set("base", e.target.value)} /></Field>}
              {action === "offer" && offerMode === "proposal" ? <p className="sm:col-span-2">Odd original {t.odds} · Multiplicador para {t.multiplier_side === "creator" ? M.creatorLabel(p) : M.currentLabel(user)}. A proposta mantém estes termos; informe apenas a quantidade.</p> : <>
                <Field label="Odd da proposta"><input className={inputCls} name="odds" inputMode="decimal" required value={vals.odds || ""} onChange={(e) => set("odds", e.target.value)} /></Field>
                {M.isNew(p) && <Field label="Quem recebe o multiplicador"><Select name="multiplier_side" required value={vals.multiplier_side || ""} onChange={(e) => set("multiplier_side", e.target.value)}><option value="">Escolha um lado</option><option value="creator">Criador{p ? ` · ${M.username(p.creator)}` : ""}</option><option value="taker">Quem entrar</option></Select></Field>}
              </>}
            </>}
          </div>
          <div id="apostuca-terms-preview" aria-live="polite">{typeof preview === "string" ? <p className="text-[13px] text-[#F59E0B]">{preview}</p> : preview && <Dues d={preview} />}</div>
        </> : <>
          <h3 className="text-white">{p.kind === "free" ? (t?.statement || M.originalTerm(p)?.statement) : p.match.title}</h3>
          {t && <Dues d={M.duesModel(t, M.creatorLabel(p), reviewTaker)} />}
          {action === "decline_invite" && <p>Recusar o convite não aceita os termos nem apaga o histórico. A proposta continuará pública como convite recusado; o criador poderá cancelá-la. Somente você pode recusar este convite.</p>}
          {action === "cancel" && <><p>O cancelamento é imediato e não exige aprovação da outra parte. Participantes, quantidades e histórico serão preservados. O motivo será público na aba Canceladas, inclusive para visitantes. Não inclua dados pessoais ou sensíveis.</p>
            <Field label="Justificativa do cancelamento"><textarea className={`${inputCls} py-2`} name="reason" required maxLength={1000} rows={3} placeholder="Explique por que deseja cancelar." value={vals.reason || ""} onChange={(e) => set("reason", e.target.value)} /></Field></>}
        </>}
        <label className="flex items-start gap-2"><input type="checkbox" name="confirmed" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>{termsAction ? `Li o palpite, as Pastucas de cada lado e a regra: sem valor monetário, prêmio ou obrigação real. ${action === "create" ? "Sei que ainda não existe acordo." : ""}` : action === "accept" ? "Li e concordo com o palpite, as Pastucas de cada lado e a regra: sem valor monetário, prêmio ou obrigação real." : "Confirmo esta ação com Pastucas, sem valor monetário, prêmio ou obrigação real."}</span></label>
        <p id="apostuca-form-requirements" role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{reason || "Tudo pronto para enviar estes termos."}</p>
        <p id="apostuca-form-message" role="alert" className="text-[13px] text-[#F87171]">{msg}</p>
        <Btn id="apostuca-submit" type="submit" disabled={busy || !!reason}>{M.SUBMIT_LABELS[action]}</Btn>
      </form>
    </Modal>
  );
}

/* ---------- Resultado (apostuca-results.mjs) ---------- */
function ResultDialog({ target, onClose, onChanged }: { target: Any; onClose: () => void; onChanged: () => Promise<void> }) {
  const [detail, setDetail] = useState<Any>(null);
  const [status, setStatus] = useState(target.winner ? "" : "Consultando resultado…");
  const [mode, setMode] = useState<string | null>(target.winner ? "admin_winner" : null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const keys = useRef(storedMap("cj7_apostuca_result_requests"));
  useEffect(() => {
    if (target.winner) return;
    let alive = true;
    (async () => { try { const d = await (await getClient()).resultDetail(target.id); if (!alive) return; setDetail(d); setStatus(""); setMode(d.can_propose ? "propose" : d.can_adjudicate ? "adjudicate" : null); } catch (e) { if (alive) setStatus((e as Error).message); } })();
    return () => { alive = false; };
  }, [target]);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy || !mode) return;
    const payload: Any = { proposal_id: target.id };
    if (!["propose", "admin_winner"].includes(mode)) payload.result_id = detail.result.id;
    if (["propose", "adjudicate", "admin_winner"].includes(mode)) { if (!vals.outcome) return setStatus("Selecione o resultado."); payload.outcome = vals.outcome; }
    if (!["confirm", "admin_winner"].includes(mode)) { const r = (vals.reason || "").trim(); if (r.length < 10) return setStatus("A justificativa precisa de pelo menos 10 caracteres."); payload.reason = r; }
    if (mode !== "admin_winner" && !reviewed) return setStatus("Marque que conferiu os termos.");
    const actor = readSession()?.user?.id, signature = JSON.stringify({ actor, action: mode, payload }), key = keys.current.get(signature) || crypto.randomUUID();
    keys.current.set(signature, key); saveMap("cj7_apostuca_result_requests", keys.current); setBusy(true); setStatus("Registrando…");
    try {
      const c = await getClient(); await c.resultCommand(mode, payload, key); keys.current.delete(signature); saveMap("cj7_apostuca_result_requests", keys.current);
      const d = await c.resultDetail(target.id); setDetail(d); setMode(null); setStatus("Resultado atualizado. O histórico foi preservado."); await onChanged();
    } catch (err) { setStatus((err as Error).message); } finally { setBusy(false); }
  }
  const a = detail?.agreement, r = detail?.result;
  const wt = target.winner ? (target.p.terms?.find((x: Any) => x.id === target.p.agreed_term_id) || {}) : null;
  return (
    <Modal open title={target.winner ? "Definir vencedor" : "Resultado da Apostuca"} onClose={() => { if (!busy) onClose(); }}>
      <div className="flex flex-col gap-3 text-[14px] text-[#D1D5DB]">
        {a && <>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"><span className="flex items-center gap-2"><Avatar p={a.creator} /><strong className="text-white">{rname(a.creator)}</strong></span><span aria-hidden="true">VS</span><span className="flex items-center gap-2"><Avatar p={a.taker} /><strong className="text-white">{rname(a.taker)}</strong></span></div>
          <h3 className="text-white">{a.statement || "Confronto acordado"}</h3><p><strong>Critério:</strong> {a.criterion}</p>
          <dl className="grid grid-cols-2 gap-2"><div className="rounded-lg bg-[#151521] p-2"><dt className="text-[12px]">Se o resultado do criador acontecer</dt><dd className="text-white">{quantity(a.taker_due)} <small className="text-[#9CA3AF]">para {rname(a.creator)}</small></dd></div><div className="rounded-lg bg-[#151521] p-2"><dt className="text-[12px]">Se o resultado de quem aceitou acontecer</dt><dd className="text-white">{quantity(a.creator_due)} <small className="text-[#9CA3AF]">para {rname(a.taker)}</small></dd></div></dl>
          {r && <div className="flex flex-col gap-1 rounded-lg border border-[#2D2D3D] p-3"><h3 className="text-white">{RESULT_TITLES[r.status]}</h3><p><strong>Resultado informado:</strong> {outcomeLabel(r.proposed_outcome, a)}</p><p><strong>Justificativa:</strong> {r.proposal_reason}</p>{r.dispute_reason && <p><strong>Contestação:</strong> {r.dispute_reason}</p>}
            {r.status === "final" && <><p><strong>Resultado homologado:</strong> {outcomeLabel(r.outcome, a)}</p>{r.admin_reason && <p><strong>Justificativa do Admin:</strong> {r.admin_reason}</p>}<p><strong>Saldo realizado:</strong> {(detail.realized || []).map((x: Any) => `${rname(a[x.side])} ${signed(x.delta)}`).join(" · ")} Pastucas.</p></>}</div>}
          {r?.status !== "final" && <p className="text-[12px] text-[#9CA3AF]">Sem ganho ou perda enquanto houver confirmação pendente ou contestação. Empate, cancelado e inconclusivo têm saldo zero.</p>}
          {!mode && r?.status === "pending" && detail.can_respond && <div className="flex flex-wrap gap-2"><Btn onClick={() => setMode("confirm")}>Confirmar resultado</Btn><Btn variant="secondary" onClick={() => setMode("dispute")}>Contestar resultado</Btn></div>}
        </>}
        <form onSubmit={submit} className="flex flex-col gap-3">
          {mode === "admin_winner" && wt && <><p>{target.p.kind === "free" ? wt.statement : target.p.match?.title || wt.statement || "Acordo aceito"}</p>
            <fieldset className="flex flex-col gap-2"><legend className="mb-1 text-white">Quem venceu?</legend>{["creator", "taker"].map((o) => <label key={o} className="flex items-center gap-2"><input type="radio" name="outcome" value={o} checked={vals.outcome === o} onChange={() => setVals({ outcome: o })} /> {outcomeLabel(o, o === "creator" ? { creator: target.p.creator, creator_outcome: wt.creator_outcome } : { taker: target.p.taker, taker_outcome: wt.taker_outcome })}</label>)}</fieldset>
            <p className="text-[12px] text-[#9CA3AF]">Decisão definitiva: registra o resultado sem confirmação dos jogadores e atualiza o saldo realizado. Não pode ser desfeita.</p></>}
          {mode && mode !== "admin_winner" && a && <>
            {["propose", "adjudicate"].includes(mode) && <Field label="Resultado"><Select name="outcome" required value={vals.outcome || ""} onChange={(e) => setVals((o) => ({ ...o, outcome: e.target.value }))}><option value="">Selecione o resultado</option>{["creator", "taker", "draw", "cancelled", "inconclusive"].map((o) => <option key={o} value={o}>{outcomeLabel(o, a)}</option>)}</Select></Field>}
            {mode !== "confirm" ? <Field label="Justificativa"><textarea className={`${inputCls} py-2`} name="reason" required minLength={10} maxLength={1000} rows={3} value={vals.reason || ""} onChange={(e) => setVals((o) => ({ ...o, reason: e.target.value }))} /></Field> : <p>Você está confirmando: <strong>{outcomeLabel(r.proposed_outcome, a)}</strong>.</p>}
            <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /><span>Conferi os termos aceitos e o resultado. {mode === "propose" ? "O cancelamento ficará bloqueado após enviar." : ""}</span></label></>}
          {mode && <Btn type="submit" disabled={busy}>{({ propose: "Enviar para confirmação", confirm: "Confirmar e homologar", dispute: "Enviar contestação", adjudicate: "Registrar decisão do Admin", admin_winner: "Confirmar vencedor" } as Record<string, string>)[mode]}</Btn>}
          <p role="status" aria-live="polite" className="text-[13px] text-[#9CA3AF]">{status}</p>
        </form>
      </div>
    </Modal>
  );
}

function ShareDialog({ p, now, onClose }: { p: Any; now: number; onClose: () => void }) {
  const [mod, setMod] = useState<Any>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => { let alive = true; load("/modules/apostuca-share.mjs").then((m) => { if (!alive) return; setMod(m); try { setText(m.proposalShareText(p, now)); } catch (e) { setStatus((e as Error).message); } }); return () => { alive = false; }; }, [p, now]);
  let href = ""; let err = "";
  if (mod) { try { href = mod.whatsappDraftUrl(text); } catch (e) { err = (e as Error).message; } }
  const link = mod ? (() => { try { return mod.proposalUrl(p.id); } catch { return ""; } })() : "";
  return (
    <Modal open title="Compartilhar Apostuca" onClose={onClose}>
      <div className="flex flex-col gap-3 text-[14px] text-[#D1D5DB]">
        <p>Revise a mensagem. Você escolhe a conversa e confirma o envio no WhatsApp.</p>
        <p className="text-[12px] text-[#9CA3AF]">O link público fica disponível por até 30 dias após o prazo da proposta. Participantes mantêm o histórico na conta.</p>
        <Field label="Mensagem para compartilhar"><textarea className={`${inputCls} py-2`} rows={9} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <Field label="Link público da proposta"><input className={inputCls} readOnly value={link} onFocus={(e) => e.target.select()} /></Field>
        <div className="flex flex-wrap gap-2">
          {href ? <a className="inline-flex min-h-11 items-center rounded-[10px] bg-[#FF5500] px-4 font-semibold text-white" href={href} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a> : <span aria-disabled="true" className="inline-flex min-h-11 items-center rounded-[10px] bg-[#2D2D3D] px-4 text-[#9CA3AF]">Abrir WhatsApp</span>}
          <Btn variant="secondary" onClick={async () => { try { if (!navigator.clipboard?.writeText) throw Error(); await navigator.clipboard.writeText(link); setStatus("Link copiado."); } catch { setStatus("Selecione o link e copie. A cópia automática não está disponível."); } }}>Copiar link</Btn>
        </div>
        <p role="status" aria-live="polite" className="text-[12px] text-[#9CA3AF]">{err || status}</p>
      </div>
    </Modal>
  );
}


export function PastolaTickerBanner({ bet }: { bet?: { creator: string; amount: number; challenger: string; match?: string } | null }) {
  if (!bet) {
    return (
      <div className="pastola-ticker-banner" role="status" aria-label="Ticker de apostas recentes">
        <span className="ticker-icon" aria-hidden="true">
          <img src="/assets/pastuca.png" alt="" width={20} height={20} className="inline-block object-contain" />
        </span>
        <div className="ticker-content">
          <span>
            <span style={{ color: "#FF5500", fontWeight: 700 }}>HYPE:</span>{" "}
            Apostuca aberta na Copa Junge 7! Lance seu desafio na comunidade ou crie uma proposta livre.
          </span>
        </div>
      </div>
    );
  }
  const matchDesc = bet.match ? `em ${bet.match}` : "nesta rodada";
  return (
    <div className="pastola-ticker-banner" role="status" aria-label="Ticker de apostas recentes">
      <span className="ticker-icon" aria-hidden="true">
        <img src="/assets/pastuca.png" alt="" width={20} height={20} className="inline-block object-contain" />
      </span>
      <div className="ticker-content">
        <span>
          <span style={{ color: "#FF5500", fontWeight: 700 }}>HYPE:</span>{" "}
          <span className="ticker-highlight">{bet.creator}</span> combinou duelo de{" "}
          <span className="ticker-highlight">{bet.amount} {bet.amount === 1 ? "pastel" : "pastéis"}</span> contra{" "}
          <span className="ticker-highlight">{bet.challenger}</span> {matchDesc}!
        </span>
      </div>
    </div>
  );
}

export function PastometroCard({
  totalPastels = 0,
  roundNumber = 1,
  temperature = "INICIAL",
  activeDuels = 0,
  fillPercent = 0,
}: {
  totalPastels?: number;
  roundNumber?: number;
  temperature?: string;
  activeDuels?: number;
  fillPercent?: number;
}) {
  return (
    <div className="pastometro-card">
      <div className="pastometro-top">
        <div>
          <small className="text-[11px] font-bold uppercase text-[#9CA3AF]">Hype da Rodada {roundNumber}</small>
          <div className="pastometro-val" id="pastometro-count">
            {totalPastels}{" "}
            <img src="/assets/pastuca.png" alt="Pastel" width={22} height={22} className="inline-block object-contain" />
          </div>
        </div>
        <div className="text-right">
          <span className="text-[12px] font-bold text-[#F59E0B] flex items-center justify-end gap-1">
            <span style={{ color: "#FF5500", fontWeight: 700 }}>HYPE:</span> TEMPERATURA: {temperature}
          </span>
          <small className="block text-[11px] text-[#9CA3AF]">{activeDuels} {activeDuels === 1 ? "Duelo em andamento" : "Duelos em andamento"}</small>
        </div>
      </div>
      <div
        className="thermo-track"
        role="progressbar"
        aria-valuenow={fillPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Termômetro de Hype da Rodada"
      >
        <div className="thermo-fill" id="thermo-bar" style={{ width: `${fillPercent}%` }} />
      </div>
    </div>
  );
}

export function DuelSimulatorCard({
  match,
  onPlaceBet,
}: {
  match?: Any;
  onPlaceBet?: (qty: number, matchId?: string) => void;
}) {
  const [qty, setQty] = useState(3);
  const odds = 2.0;
  const payout = Math.round(qty * odds);

  if (!match) return null;

  const rawTeamA = String(match?.outcomes?.[0] || "").replace(/\s+vence$/, "").trim();
  const rawTeamB = String(match?.outcomes?.[1] || "").replace(/\s+vence$/, "").trim();
  const teamA = rawTeamA || "Equipe A";
  const teamB = rawTeamB || "Equipe B";
  const title = match?.title ? `🔥 Duelo na Rodada · ${match.title}` : "🔥 Desafio Oficial na Rodada";

  const handleBancar = () => {
    if (onPlaceBet) {
      onPlaceBet(qty, match?.id);
    }
  };

  return (
    <div className="duel-card">
      <div className="flex items-center justify-between mb-3">
        <span className="duel-match-title truncate">{title}</span>
        <span className="duel-odds">ODDS 2.0x</span>
      </div>

      <div className="duel-versus-grid">
        <div className="duel-user">
          <div className="flex items-center gap-2">
            <Avatar p={{ username: teamA }} size={34} />
            <strong className="text-white truncate">{teamA}</strong>
          </div>
          <small className="text-[11px] text-[#9CA3AF]">Escolha sua aposta</small>
        </div>

        <div className="font-display text-[20px] text-[#6B7280]">VS</div>

        <div className="duel-user right">
          <div className="flex items-center gap-2 flex-row-reverse text-right">
            <Avatar p={{ username: teamB }} size={34} />
            <strong className="text-white truncate">{teamB}</strong>
          </div>
          <small className="text-[11px] text-[#9CA3AF]">Adversário</small>
        </div>
      </div>

      <div className="bet-simulator-box">
        <div>
          <small className="block text-[11px] font-bold uppercase text-[#9CA3AF]">Quantos pastéis você banca?</small>
          <div className="stepper mt-1.5">
            <button
              type="button"
              className="step-btn"
              aria-label="Diminuir pastéis"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
            >
              −
            </button>
            <span className="pastel-count-display" id="pastel-qty">
              {qty}{" "}
              <img src="/assets/pastuca.png" alt="Pastel" width={18} height={18} className="inline-block object-contain" />
            </span>
            <button
              type="button"
              className="step-btn"
              aria-label="Aumentar pastéis"
              onClick={() => setQty((q) => Math.min(20, q + 1))}
            >
              +
            </button>
          </div>
        </div>

        <div className="text-right flex flex-col items-end gap-1.5">
          <div className="payout-preview">
            Retorno estimado: <strong id="pastel-payout">{payout} Pastéis</strong>
          </div>
        </div>
      </div>

      <div className="card-action-pinned">
        <button
          type="button"
          className="btn btn-orange"
          onClick={handleBancar}
        >
          Bancar Desafio
        </button>
      </div>
    </div>
  );
}

export function PodiumGrid({ items }: { items?: Any[] }) {
  const tycoons = useMemo(() => {
    if (!items || items.length === 0) return [];
    return items.slice(0, 3).map((item, idx) => ({
      rank: idx + 1,
      name: rname(item),
      balance: signed(item.realized),
      wins: Number(item.agreements) || 0,
      tag: idx === 0 ? "REI DO PASTEL" : "",
    }));
  }, [items]);

  if (tycoons.length === 0) {
    return (
      <div className="podium-section mt-4 mb-4 rounded-xl border border-[#2D2D3D] bg-[#13131A] p-4 text-center">
        <h4 className="font-display text-[20px] text-white">Top Magnatas do Pastel</h4>
        <p className="mt-1 text-[13px] text-[#9CA3AF]">
          Ainda não há magnatas com acordos homologados na edição CJ7. Crie ou aceite um duelo para inaugurar o pódio!
        </p>
      </div>
    );
  }

  const first = tycoons.find((t) => t.rank === 1);
  const second = tycoons.find((t) => t.rank === 2);
  const third = tycoons.find((t) => t.rank === 3);

  return (
    <div className="podium-section mt-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-display text-[20px] text-white">Top Magnatas do Pastel</h4>
        <small className="text-[11px] text-[#9CA3AF]">Temporada CJ7</small>
      </div>

      <div className="podium-grid">
        {/* 2nd Place */}
        {second ? (
          <div className="podium-item">
            <div className="rank-crown"><span style={{ color: "#CBD5E1", fontWeight: 800, fontSize: "14px" }}>2º</span></div>
            <div className="podium-name">{second.name}</div>
            <div className="podium-balance">
              {second.balance}{" "}
              <img src="/assets/pastuca.png" alt="Pastel" width={16} height={16} className="inline-block object-contain" />
            </div>
            <small className="text-[10px] text-[#9CA3AF]">{second.wins} {second.wins === 1 ? "Acordo" : "Acordos"}</small>
          </div>
        ) : <div className="podium-item opacity-40"><small className="text-[11px] text-[#9CA3AF]">2º Lugar vago</small></div>}

        {/* 1st Place */}
        {first && (
          <div className="podium-item rank-1">
            <div className="rank-crown">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" strokeWidth="2" className="inline-block">
                <path d="M2 4l3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14v2H5v-2z" fill="#F59E0B" />
              </svg>
            </div>
            <div className="podium-name text-white">{first.name}</div>
            <div className="podium-balance">
              {first.balance}{" "}
              <img src="/assets/pastuca.png" alt="Pastel" width={18} height={18} className="inline-block object-contain" />
            </div>
            <small className="text-[10px] font-bold text-[#F59E0B]">{first.tag || "REI DO PASTEL"}</small>
          </div>
        )}

        {/* 3rd Place */}
        {third ? (
          <div className="podium-item">
            <div className="rank-crown"><span style={{ color: "#D97706", fontWeight: 800, fontSize: "14px" }}>3º</span></div>
            <div className="podium-name">{third.name}</div>
            <div className="podium-balance">
              {third.balance}{" "}
              <img src="/assets/pastuca.png" alt="Pastel" width={16} height={16} className="inline-block object-contain" />
            </div>
            <small className="text-[10px] text-[#9CA3AF]">{third.wins} {third.wins === 1 ? "Acordo" : "Acordos"}</small>
          </div>
        ) : <div className="podium-item opacity-40"><small className="text-[11px] text-[#9CA3AF]">3º Lugar vago</small></div>}
      </div>
    </div>
  );
}

function Meter() {
  const [data, setData] = useState<Any>(null);
  const [status, setStatus] = useState("Consultando toda a edição…");
  const refresh = useCallback(async () => {
    setStatus("Consultando toda a edição…");
    try { const d = await (await getClient()).meter(); setData(d); setStatus(!d.enabled ? "Pastucômetro em manutenção." : d.items.length ? "Quantidades em Pastucas. Ordenado por saldo realizado, total apostado e acordos." : "Nenhum acordo aceito nesta edição ainda."); }
    catch (e) { setData(null); setStatus((e as Error).message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void refresh(); }, [refresh]);
  return (
    <section id="apostuca-meter" aria-labelledby="apostuca-meter-title" className="flex flex-col gap-3 text-[14px] text-[#D1D5DB]">
      <div className="flex items-center justify-between"><div><p className="text-[12px] font-bold uppercase tracking-widest text-[#FF5500]">Toda a edição CJ7</p><h2 id="apostuca-meter-title" className="font-display text-[24px] text-white">Pastucômetro</h2></div><img src="/assets/pastuca.png" width={48} height={48} alt="" /></div>
      <p>Acordos aceitos, sem os cancelados. Total apostado é o risco de cada pessoa; saldo realizado só muda após confirmação dos dois lados ou decisão do Admin.</p>
      <PodiumGrid items={data?.items} />
      <p>Empate e inconclusivo não geram ganho ou perda. Registro da comunidade, sem carteira, pagamento ou obrigação de entregar pastéis.</p>
      <p role="status" className="text-[#9CA3AF]">{status}</p>
      {data?.enabled && data.items.length > 0 && <div className="overflow-x-auto rounded-xl border border-[#2D2D3D]" tabIndex={0} role="region" aria-label="Ranking completo do Pastucômetro CJ7"><table className="w-full text-left text-[13px]"><caption className="sr-only">Pastucômetro · edição CJ7</caption><thead className="bg-[#151521] text-[#9CA3AF]"><tr><th scope="col" className="p-2">Pessoa</th><th scope="col" className="p-2">Acordos aceitos</th><th scope="col" className="p-2">Total apostado</th><th scope="col" className="p-2">Saldo realizado</th></tr></thead>
        <tbody>{data.items.map((p: Any, i: number) => <tr key={i} className="border-t border-[#2D2D3D]"><th scope="row" className="p-2"><span className="flex items-center gap-2"><Avatar p={p} /><strong className="text-white">{rname(p)}</strong></span></th><td className="p-2 tabular-nums">{quantity(p.agreements)}</td><td className="p-2 tabular-nums">{quantity(p.total_risk)}</td><td className="p-2 tabular-nums"><strong className="text-white">{signed(p.realized)}</strong></td></tr>)}</tbody></table></div>}
      <Btn variant="secondary" className="w-fit" onClick={() => void refresh()}>Atualizar Pastucômetro</Btn>
    </section>
  );
}

function Queue({ admin, onOpen, version }: { admin: boolean; onOpen: (id: string) => void; version: number }) {
  const [items, setItems] = useState<Any[]>([]);
  const [cursor, setCursor] = useState<Any>(null);
  const [more, setMore] = useState(false);
  const [status, setStatus] = useState("");
  const loadQ = useCallback(async (next: boolean, cur: Any) => {
    if (!admin) { setStatus("Entre com a conta Admin autorizada para consultar."); return; }
    setStatus("Consultando contestações…");
    try { const d = await (await getClient()).resultQueue(...(next && cur ? cur : [null, null])); setItems((o) => { const all = next ? [...o, ...d.items] : d.items; setStatus(all.length ? `${all.length} contestações disponíveis para revisão.` : "Nenhuma contestação pendente."); return all; }); setCursor(d.items.length ? [d.items.at(-1).created_at, d.items.at(-1).result_id] : null); setMore(d.items.length >= 30); }
    catch (e) { setStatus((e as Error).message); }
  }, [admin]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadQ(false, null); }, [loadQ, version]);
  return (
    <section id="apostuca-result-admin" aria-labelledby="apostuca-result-admin-title" className="flex flex-col gap-3 text-[14px] text-[#D1D5DB]">
      <h2 id="apostuca-result-admin-title" className="font-display text-[24px] text-white">Contestações · Admin</h2>
      <p>Confira os termos aceitos e as justificativas antes de decidir. Não há resultado automático.</p>
      <p role="status" className="text-[#9CA3AF]">{status}</p>
      {items.map((p, i) => <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-[#2D2D3D] p-3"><span>Contestação {i + 1}</span><Btn variant="secondary" onClick={() => onOpen(p.proposal_id)}>Revisar contestação {i + 1}</Btn></div>)}
      {more && <Btn variant="secondary" className="w-fit" onClick={() => void loadQ(true, cursor)}>Carregar anteriores</Btn>}
    </section>
  );
}

export function ApostucaApp() {
  const session = useSession();
  const user = session?.user;
  const [area, setArea] = useState("open");
  const [state, setState] = useState<Any>(null);
  const [meterData, setMeterData] = useState<Any>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("Consultando propostas…");
  const [overview, setOverview] = useState<{ map: Map<string, Any>; admin: boolean; available: boolean }>({ map: new Map(), admin: false, available: false });
  const [dlg, setDlg] = useState<Any>(null);
  const [result, setResult] = useState<Any>(null);
  const [share, setShare] = useState<Any>(null);
  const [season, setSeason] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [qVersion, setQVersion] = useState(0);
  const clock = useRef({ serverAt: 0, syncedAt: 0 });
  const loadVersion = useRef(0);
  const pendingReveal = useRef<string | null>(null);
  const now = useCallback(() => clock.current.serverAt ? clock.current.serverAt + performance.now() - clock.current.syncedAt : Date.now(), []);
  const modalOpen = useRef(false);
  modalOpen.current = !!(dlg || result || share);

  const reload = useCallback(async () => {
    const version = ++loadVersion.current; setLoading(true);
    try {
      const service = await getClient();
      const [next, meterRes] = await Promise.all([
        service.state(),
        service.meter().catch(() => null),
      ]);
      if (version !== loadVersion.current) return;
      const userHandle = cleanHandle(readSession()?.user?.user_metadata?.username, readSession()?.user?.email);
      if (next.proposals) {
        for (const p of next.proposals) {
          if (p.is_creator) {
            if (userHandle && (!cleanHandle(p.creator?.username, p.creator?.email) || isGenericHandle(p.creator?.username))) {
              p.creator = { ...(p.creator || {}), username: userHandle, email: readSession()?.user?.email, is_user: true };
            } else if (isGenericHandle(p.creator?.username)) {
              p.creator = { ...(p.creator || {}), username: cleanHandle(p.creator?.username, p.creator?.email) || "desafiante" };
            }
          }
          if (p.is_taker) {
            if (userHandle && (!cleanHandle(p.taker?.username, p.taker?.email) || isGenericHandle(p.taker?.username))) {
              p.taker = { ...(p.taker || {}), username: userHandle, email: readSession()?.user?.email, is_user: true };
            } else if (isGenericHandle(p.taker?.username)) {
              p.taker = { ...(p.taker || {}), username: cleanHandle(p.taker?.username, p.taker?.email) || "desafiante" };
            }
          }
          if (!p.is_creator && isGenericHandle(p.creator?.username)) {
            p.creator = { ...(p.creator || {}), username: cleanHandle(p.creator?.username, p.creator?.email) || "desafiante" };
          }
          if (!p.is_taker && isGenericHandle(p.taker?.username)) {
            p.taker = { ...(p.taker || {}), username: cleanHandle(p.taker?.username, p.taker?.email) || "desafiante" };
          }
        }
      }
      const tgt = urlTarget();
      if (tgt && next.enabled && !next.proposals?.some((p: Any) => p.id === tgt)) {
        const detail = await service.publicProposal(tgt); if (version !== loadVersion.current) return;
        if (detail.enabled === false) { next.enabled = false; next.proposals = []; next.server_now = detail.server_now; }
        else if (detail.proposal?.id === tgt) { next.proposals = [...(next.proposals || []), detail.proposal]; next.server_now = detail.server_now; }
      }
      let ov = { map: new Map<string, Any>(), admin: false, available: false };
      if (readSession()?.user?.id) { try { const d = await service.resultsOverview(); ov = { map: new Map(d.items.map((r: Any) => [r.proposal_id, r])), admin: d.is_admin === true, available: true }; } catch { /* proposta continua legível */ } }
      if (version !== loadVersion.current) return;
      clock.current = { serverAt: Date.parse(next.server_now), syncedAt: performance.now() };
      setOverview(ov); setMeterData(meterRes); setState(next); setTarget(tgt); setLoading(false);
      if (tgt) { setArea("proposal"); pendingReveal.current = tgt; }
      setFeedback(next.enabled ? "Confira os dois resultados e as quantidades antes de combinar." : MAINT);
    } catch (e) { if (version !== loadVersion.current) return; setLoading(false); setState(null); setFeedback((e as Error).message); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setArea(urlArea()); setSeason(new URLSearchParams(location.search).get("season"));
    void reload();
    const pop = () => { setArea(urlArea()); void reload(); };
    let actor = readSession()?.user?.id;
    const acct = () => { const a = readSession()?.user?.id; if (a !== actor) { actor = a; setDlg(null); setResult(null); setShare(null); setState(null); void reload(); } else if (!modalOpen.current) void reload(); };
    const iv = setInterval(() => { if (document.visibilityState === "visible" && !modalOpen.current && !document.querySelector("#apostuca-list details[open]")) void reload(); }, 30000);
    window.addEventListener("popstate", pop); window.addEventListener("cj7:account-updated", acct); window.addEventListener("cj7:notifications-updated", acct);
    return () => { clearInterval(iv); window.removeEventListener("popstate", pop); window.removeEventListener("cj7:account-updated", acct); window.removeEventListener("cj7:notifications-updated", acct); };
  }, [reload]);

  useEffect(() => {
    const id = pendingReveal.current; if (!id || loading) return; pendingReveal.current = null;
    const card = document.getElementById(`apostuca-proposal-${id}`);
    if (card) { card.querySelectorAll("details").forEach((d) => { d.open = true; }); card.focus(); card.scrollIntoView({ block: "start" }); }
  }, [loading, state]);

  const resultFor = useCallback((p: Any) => overview.map.get(p.id) || p.result, [overview]);
  const hasResultFor = (p: Any) => Object.hasOwn(p, "result") || ((p.is_creator || p.is_taker) && overview.available);

  function go(a: string) {
    const run = () => { setArea(a); const url = new URL(location.href); url.searchParams.set("area", a); url.searchParams.delete("proposal"); history.pushState(null, "", url); setTarget(null); };
    if (a === "mine" && !readSession()?.access_token) { void requestLogin(run); return; }
    run();
  }
  function openDialog(action: string, p: Any, t: Any, offerMode?: string, matchId?: string, qty?: number) {
    const go2 = () => openDialog(action, p, t, offerMode, matchId, qty);
    if (!readSession()?.access_token) { void requestLogin(go2); return; }
    if (!state?.enabled) { setFeedback(MAINT); return; }
    if (p?.invitation && !p.is_creator && !p.is_invitee) { setFeedback("Esta proposta é exclusiva para o convidado."); return; }
    if (p?.invitation?.declined_at && action !== "cancel") { setFeedback("O convite foi recusado."); return; }
    if (action === "cancel" || action === "decline_invite") t = p.terms.find((x: Any) => x.id === (p.agreed_term_id || p.original_term_id));
    setDlg({ action, p, t, offerMode: offerMode || "counter", matchId, qty, key: crypto.randomUUID() });
  }
  async function done(action: string) {
    if (action === "cancel") { setArea("cancelled"); const url = new URL(location.href); url.searchParams.set("area", "cancelled"); url.searchParams.delete("proposal"); history.replaceState(null, "", url); setTarget(null); }
    setDlg(null); await reload(); setFeedback("Registro atualizado. Os termos ficam preservados no histórico.");
  }

  const nowMs = now();
  const ctx = { busy: !!dlg, admin: overview.admin, available: overview.available, resultFor,
    onAction: (p: Any, a: Any) => openDialog(a.action, p, p.terms.find((t: Any) => t.id === a.termId), a.offerMode || undefined),
    onShare: (p: Any) => setShare({ p, at: now() }),
    onResult: (id: string) => { if (!readSession()?.user?.id) { void requestLogin(); return; } setResult({ id }); },
    onWinner: (p: Any) => setResult({ id: p.id, p, winner: true }) };

  const visibleAreas = AREAS.filter((a) => a.id !== "result-admin" || overview.admin);
  const offSeason = season && season !== "COPA_JUNGE_7";
  const list = useMemo(() => state?.enabled ? M.filterProposals(state.proposals, area, { now: nowMs, resultFor, target }) : [], [state, area, nowMs, resultFor, target]);

  const realBet = useMemo(() => {
    if (!state?.proposals?.length) return null;
    const accepted = state.proposals.find((p: Any) => p.state === "accepted");
    const target = accepted || state.proposals[0];
    if (!target) return null;
    const term = target.terms?.find((t: Any) => t.id === (target.agreed_term_id || target.original_term_id)) || target.terms?.[0];
    const creator = rname(target.creator, user);
    const challenger = target.taker ? rname(target.taker, user) : target.invitation?.invitee ? rname(target.invitation.invitee, user) : "@comunidade";
    const amount = Number(term?.taker_due || term?.creator_due || term?.base || 5);
    const mapOrMatch = target.kind === "match" ? (target.match?.title || "") : (target.terms?.[0]?.context_note || "");
    return { creator, amount, challenger, match: mapOrMatch };
  }, [state, user]);

  const pastometroProps = useMemo(() => {
    let totalPastels = 0;
    let activeDuels = 0;
    for (const p of state?.proposals || []) {
      if (p.state === "accepted") {
        activeDuels++;
        const term = p.terms?.find((t: Any) => t.id === p.agreed_term_id) || p.terms?.[0];
        const due = Number(term?.creator_due || 0) + Number(term?.taker_due || 0);
        totalPastels += due || 0;
      }
    }
    if (meterData?.items?.length) {
      const meterTotal = meterData.items.reduce((acc: number, item: Any) => acc + (Number(item.total_risk) || 0), 0);
      if (meterTotal > 0) {
        totalPastels = Math.max(totalPastels, Math.round(meterTotal / 2));
      }
    }
    const temperature = totalPastels >= 50 ? "FERVENDO" : totalPastels >= 20 ? "ALTA" : totalPastels >= 5 ? "AQUECENDO" : "INICIAL";
    const fillPercent = Math.min(100, Math.round((totalPastels / 50) * 100));
    return {
      totalPastels,
      roundNumber: 1,
      temperature,
      activeDuels,
      fillPercent,
    };
  }, [state, meterData]);

  const currentMatch = useMemo(() => {
    if (!state?.matches?.length) return undefined;
    return state.matches.find((m: Any) => !m.closes_at || new Date(m.closes_at).getTime() > nowMs) || state.matches[0];
  }, [state, nowMs]);

  let body: React.ReactNode;
  let heading = M.listTitle(area);
  if (offSeason) { heading = "Edição indisponível"; body = <Empty title="Apostuca disponível na edição CJ7" text="Não há listagem de Apostucas para esta temporada."><Link className="text-[#0EA5E9] underline" href="/apostuca?season=COPA_JUNGE_7&area=completed">Ver concluídas da CJ7</Link></Empty>; }
  else if (loading && !state) body = <div role="status" className="rounded-xl border border-[#2D2D3D] p-6 text-[#9CA3AF]">Consultando Apostucas…</div>;
  else if (!state || !state.enabled) { heading = state ? "Apostuca em manutenção" : "Listagem indisponível"; body = <Empty title={state ? "Apostuca em manutenção" : "Não foi possível consultar a listagem"} text="A listagem está temporariamente indisponível. Isso não significa que seus registros foram apagados. Tente atualizar em instantes." />; }
  else if (area === "proposal" && !list.length) body = <Empty title="Link não disponível publicamente" text="Confira o endereço ou consulte o histórico da sua conta." />;
  else if (!list.length) { const e = M.emptyState(area, !!readSession()?.access_token); body = <Empty title={e.title} text={e.text} />; }
  else body = list.map((p: Any) => { const m = M.cardModel(p, { now: nowMs, result: resultFor(p), user }); return m && <ProposalCard key={p.id} p={p} m={m} ctx={ctx} />; });

  return (
    <div id="apostuca-main" className="flex flex-col gap-5" tabIndex={-1}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[12px] font-bold uppercase tracking-widest text-[#FF5500]">Comunidade · Edição CJ7</p><h1 className="flex items-center gap-3 font-display text-[36px] text-white"><img src="/assets/pastuca.png" width={56} height={56} alt="" />Apostuca</h1><p className="text-[15px] text-[#9CA3AF]">Sua previsão. Os termos na mesa.</p></div>
        <Btn id="apostuca-create" disabled={!!dlg || !state?.enabled || !!offSeason} onClick={() => openDialog("create", null, null)}>Criar Apostuca</Btn>
      </div>
      <p id="apostuca-feedback" role="status" aria-live="polite" className="text-[14px] text-[#9CA3AF]">{feedback}</p>
      {!offSeason && <PastolaTickerBanner bet={realBet} />}
      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-[#2D2D3D] bg-[#0A0A0F] p-1" aria-label="Propostas da Apostuca">
        {visibleAreas.map((a) => <button key={a.id} type="button" data-area={a.id} aria-current={area === a.id ? "page" : undefined} onClick={() => go(a.id)} className={`min-h-11 shrink-0 whitespace-nowrap rounded-[9px] px-4 text-[14px] ${area === a.id ? "bg-[#1F1F2E] font-semibold text-white shadow-[inset_0_0_0_1px_#FF5500]" : "text-[#9CA3AF] hover:text-white"}`}>{a.label}</button>)}
      </nav>
      {area === "meter" && !offSeason ? <Meter /> : area === "result-admin" && !offSeason ? <Queue admin={overview.admin} version={qVersion} onOpen={(id) => setResult({ id })} /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <section aria-labelledby="apostuca-list-title" className="flex flex-col gap-3">
            {area === "open" && !offSeason && (
              <div className="flex flex-col gap-4 mb-2">
                {pastometroProps.totalPastels > 0 && <PastometroCard {...pastometroProps} />}
                {currentMatch && (
                  <DuelSimulatorCard
                    match={currentMatch}
                    onPlaceBet={(qty, matchId) => {
                      openDialog("create", null, null, undefined, matchId, qty);
                    }}
                  />
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-2"><h2 id="apostuca-list-title" className="font-display text-[24px] text-white">{heading}</h2><Btn variant="secondary" id="apostuca-refresh" onClick={() => void reload()}>Atualizar</Btn></div>
            <div id="apostuca-list" className="flex flex-col gap-3">{body}</div>
          </section>
          <aside className="flex h-fit flex-col gap-2 rounded-xl border border-[#2D2D3D] bg-[#13131A] p-4 text-[14px] text-[#D1D5DB]">
            <p className="text-[12px] font-bold uppercase tracking-widest text-[#FF5500]">Como funciona</p><h2 className="text-[18px] font-semibold text-white">Palpites entre amigos.</h2>
            <ol className="list-decimal pl-5"><li>Escolha um confronto ou escreva uma proposta livre.</li><li>Defina quantidades fixas ou a odd e quem recebe o multiplicador.</li><li>Receba ofertas com quantidade e revise as Pastucas de cada lado antes de aceitar.</li></ol>
            <p className="text-[13px] text-[#9CA3AF]">Confrontos fecham antes do início da partida. Propostas livres têm prazo de aceite próprio. Depois do aceite, participantes e quantidades ficam preservados no histórico.</p>
            <Link href="/conta" className="text-[#0EA5E9] underline">Minha conta Copa Junge</Link>
          </aside>
        </div>
      )}
      {dlg && <ProposalDialog key={dlg.key} dlg={dlg} state={state} user={user} now={now} onClose={() => setDlg(null)} onDone={done} />}
      {result && <ResultDialog target={result} onClose={() => setResult(null)} onChanged={async () => { await reload(); setQVersion((v) => v + 1); }} />}
      {share && <ShareDialog p={share.p} now={share.at} onClose={() => setShare(null)} />}
    </div>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return <div role="status" className="flex flex-col gap-2 rounded-xl border border-[#2D2D3D] p-6"><h3 className="text-[16px] font-semibold text-white">{title}</h3><p className="text-[14px] text-[#9CA3AF]">{text}</p>{children}</div>;
}
