"use client";
/**
 * Rifas (CJ-010) em React. Mesmo client do legado (services/cj7-raffles.mjs → loadRafflesClient):
 * cj7_raffle_list/get/create/reserve_numbers/manual_assign/confirm_numbers/release_numbers/update_details/draw_winner
 * e upload no bucket raffle-images. Login: modal compartilhado.
 */
import { useCallback, useEffect, useState } from "react";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { ActionBar, Btn, Card, Field, Modal, Notice, PageHead, Skel, Tabs, inputCls, Select } from "@/components/ui/cj";
import { load, useSession, type Any } from "@/lib/legacy/runtime";
import { EDIT_FIELDS, FILTERS, cellState, createPayload, editPayload, parseManualNumbers, statusLabel, visibleNumbers } from "@/lib/raffles/model.mjs";

let svc: Any = null, client: Any = null;
async function api() {
  svc ??= await load("/services/cj7-raffles.mjs");
  client ??= await svc.loadRafflesClient();
  return client;
}
const cellCls: Record<string, string> = {
  free: "bg-[#1F1F2E] text-white hover:bg-[#2D2D3D]", selected: "bg-[#D44400] text-white", reserved: "bg-[rgba(245,158,11,.15)] text-[#FCD34D]",
  "my-reserved": "bg-[rgba(245,158,11,.25)] text-[#FCD34D] shadow-[inset_0_0_0_1px_#F59E0B]", confirmed: "bg-[rgba(16,185,129,.15)] text-[#6EE7B7]", winner: "bg-[#FACC15] text-black font-bold",
};

export function RafflesApp() {
  const session = useSession();
  const [id, setId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setId(new URLSearchParams(location.search).get("id"));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    sync(); setReady(true);
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const open = (next: string | null) => { const u = new URL(location.href); if (next) u.searchParams.set("id", next); else u.searchParams.delete("id"); history.pushState({}, "", u); setId(next); scrollTo({ top: 0 }); };
  return (
    <main id="raffles-main" className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-40 pt-6 sm:px-6" data-raffles-react>
      {!ready ? <Skel h={300} /> : id ? <Detail id={id} session={session} back={() => open(null)} /> : <Catalog session={session} open={open} />}
    </main>
  );
}

function Catalog({ session, open }: Any) {
  const [filter, setFilter] = useState("active");
  const [list, setList] = useState<Any[] | null>(null);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    let live = true;
    api().then((c) => c.list(filter)).then((r) => live && (setList(r || []), setErr("")), (e) => live && (setList([]), setErr("Erro ao carregar rifas: " + (e?.message || "Falha de conexão."))));
    return () => { live = false; };
  }, [filter, session]);
  const startCreate = () => { if (!session) { void requestLogin(() => setCreating(true)); return; } setCreating(true); };
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHead kicker="Comunidade" title="Rifas">Rifas da comunidade com PIX direto ao organizador e sorteio auditável ao vivo.</PageHead>
        <Btn id="btn-create-raffle" onClick={startCreate}>Criar rifa</Btn>
      </div>
      <Tabs label="Filtro de rifas" value={filter} onChange={(v) => { setList(null); setFilter(v); }} items={FILTERS.map(([id, label]) => ({ id, label }))} />
      {err && <Notice tone="error">{err}</Notice>}
      {!list ? <Skel h={240} /> : !list.length && !err ? <p className="text-[#9CA3AF]" role="status">Nenhuma rifa encontrada nesta categoria.</p> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => {
            const pg = svc.calculateSalesProgress(r.confirmed_count, r.total_numbers);
            return (
              <button key={r.id} type="button" onClick={() => open(r.id)} className="raffle-card group flex flex-col overflow-hidden rounded-2xl bg-[#13131A] text-left transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.image_url || "/assets/CJL-logo-color-s1.png"} alt="" className="aspect-[16/9] w-full bg-[#0A0A0F] object-cover" loading="lazy" />
                <div className="flex flex-1 flex-col gap-2 p-4">
                  <span className="text-[12px] text-[#9CA3AF]">{statusLabel(r.status)} · {r.price_per_number > 0 ? svc.formatCurrency(r.price_per_number) : "Grátis"} / número</span>
                  <strong className="text-[17px] text-white">{r.title}</strong>
                  <span className="text-[14px] text-[#D1D5DB]">🏆 {r.prize}</span>
                  <span className="mt-auto h-1.5 overflow-hidden rounded bg-[#1F1F2E]"><span className="block h-full bg-[#D44400]" style={{ width: `${pg.percent}%` }} /></span>
                  <span className="text-[12px] text-[#9CA3AF]">{pg.label} · Sorteio {svc.formatDrawDate(r.draw_date)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
      <CreateDialog open={creating} onClose={() => setCreating(false)} session={session} done={(nid: string) => { setCreating(false); open(nid); }} />
    </>
  );
}

const EMPTY = { title: "", prize: "", cause: "", description: "", price: "10.00", total: "70", pix_key: "", pix_beneficiary_name: "", contact_info: "", draw_location: "Ao vivo no Discord", draw_date: "" };
function CreateDialog({ open, onClose, session, done }: Any) {
  const [f, setF] = useState(EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof EMPTY) => (e: Any) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!session) { void requestLogin(); return; }
    setMsg("Criando rifa…");
    try {
      const c = await api();
      let img = null;
      if (file && session.user?.id) { setMsg("Enviando imagem do prêmio…"); img = await c.uploadImage(file, session.user.id); }
      const r = await c.create(createPayload(f, img));
      setF(EMPTY); setFile(null); setMsg(""); done(r.id);
    } catch (err: Any) { setMsg("Erro ao criar: " + (err?.message || "Tente novamente.")); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Criar rifa">
      <form id="raffle-create-form" className="flex flex-col gap-3" onSubmit={submit}>
        <Field label="Título da Rifa *"><input className={inputCls} required minLength={3} maxLength={100} value={f.title} onChange={set("title")} /></Field>
        <Field label="Prêmio em Destaque *"><input className={inputCls} required minLength={2} maxLength={150} value={f.prize} onChange={set("prize")} /></Field>
        <Field label="Causa / Propósito (opcional)"><input className={inputCls} maxLength={500} value={f.cause} onChange={set("cause")} /></Field>
        <Field label="Descrição completa *"><textarea className={`${inputCls} min-h-24 py-2`} required maxLength={3000} value={f.description} onChange={set("description")} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Preço por número (R$) *"><input className={inputCls} type="number" required min={0} step={0.5} value={f.price} onChange={set("price")} /></Field>
          <Field label="Total de números (imutável) *"><Select value={f.total} onChange={set("total")}>{[20, 25, 30, 50, 70, 75, 100, 150, 200, 500].map((n) => <option key={n} value={n}>{n} números</option>)}</Select></Field>
          <Field label="Chave PIX *"><input className={inputCls} required maxLength={120} value={f.pix_key} onChange={set("pix_key")} /></Field>
          <Field label="Nome do beneficiário PIX *"><input className={inputCls} required maxLength={120} value={f.pix_beneficiary_name} onChange={set("pix_beneficiary_name")} /></Field>
          <Field label="Contato para comprovante *"><input className={inputCls} required maxLength={150} value={f.contact_info} onChange={set("contact_info")} /></Field>
          <Field label="Local do sorteio"><input className={inputCls} maxLength={150} value={f.draw_location} onChange={set("draw_location")} /></Field>
          <Field label="Data e hora prevista"><input className={inputCls} type="datetime-local" value={f.draw_date} onChange={set("draw_date")} /></Field>
          <Field label="Imagem do prêmio (até 5 MB)"><input className={`${inputCls} py-2`} type="file" accept="image/png, image/jpeg, image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
        </div>
        {msg && <p role="alert" className="text-[14px] text-[#FF8A4C]">{msg}</p>}
        <Btn type="submit">Publicar rifa</Btn>
      </form>
    </Modal>
  );
}

function Detail({ id, session, back }: Any) {
  const [r, setR] = useState<Any>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [onlyFree, setOnlyFree] = useState(false);
  const [mode, setMode] = useState<"grid" | "whatsapp">("grid");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const reload = useCallback(async () => {
    try { const d = await (await api()).get(id); if (!d) setErr("Rifa não encontrada."); else { setR(d); setErr(""); } }
    catch (e: Any) { setErr("Erro ao carregar: " + (e?.message || "")); }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void reload(); }, [reload, session]);
  if (err) return <><BackLink back={back} /><Notice tone="error">{err}</Notice></>;
  if (!r) return <><BackLink back={back} /><Skel h={360} /></>;
  const uid = session?.user?.id, isCreator = uid && uid === r.creator_id, pg = svc.calculateSalesProgress(r.confirmed_count, r.total_numbers);
  const toggle = (n: number) => { const s = new Set(sel); if (s.has(n)) s.delete(n); else s.add(n); setSel(s); };
  async function reserve() {
    if (!session) { void requestLogin(() => void reserve()); return; }
    setBusy(true);
    try { await (await api()).reserve(r.id, [...sel]); setSel(new Set()); await reload(); document.getElementById("raffle-pix-box")?.scrollIntoView({ behavior: "smooth" }); }
    catch (e: Any) { alert("Erro ao reservar números: " + (e?.message || "Tente novamente.")); }
    finally { setBusy(false); }
  }
  const last = r.change_log?.length ? r.change_log[r.change_log.length - 1] : null;
  const nums = visibleNumbers(r.numbers, onlyFree, sel);
  return (
    <>
      <BackLink back={back} />
      {last && <Notice tone="info" role="alert"><strong>Aviso de alteração pelo organizador:</strong> {last.reason || "Informações do sorteio foram atualizadas."} ({svc.formatDrawDate(last.timestamp)})</Notice>}
      {r.status === "finished" && r.winning_number && (
        <Card className="flex flex-col items-center gap-1 text-center shadow-[inset_0_0_0_1px_#FACC15]" role="region" aria-label="Ganhador da Rifa">
          <span className="text-[13px] text-[#FACC15]">SORTEIO CONCLUÍDO</span>
          <strong className="font-display text-[36px] text-white">Nº {svc.formatNumberLabel(r.winning_number, r.total_numbers)}</strong>
          <span className="text-[#D1D5DB]">Ganhador: @{r.winner_username || "Participante"}</span>
          {r.draw_result?.seed_proof && <code className="break-all text-[11px] text-[#9CA3AF]">Hash de auditoria: {r.draw_result.seed_proof}</code>}
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.image_url || "/assets/CJL-logo-color-s1.png"} alt={r.prize} className="aspect-square w-full rounded-2xl bg-[#13131A] object-cover" />
        <div className="flex flex-col gap-3">
          <span className="text-[12px] text-[#9CA3AF]">{statusLabel(r.status)} · 📍 {r.draw_location}</span>
          <h1 className="font-display text-[32px] leading-9 text-white">{r.title}</h1>
          <p className="text-[#FF8A4C]">🏆 Prêmio: {r.prize}</p>
          <p className="whitespace-pre-line text-[15px] text-[#D1D5DB]">{r.description}</p>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[13px] text-[#9CA3AF]"><span><strong className="text-white">{r.confirmed_count}</strong> confirmados · <strong className="text-white">{r.reserved_count}</strong> aguardando PIX · <strong className="text-white">{r.free_count}</strong> livres</span><strong className="text-white">{pg.label}</strong></div>
            <span className="h-2 overflow-hidden rounded bg-[#1F1F2E]"><span className="block h-full bg-[#D44400]" style={{ width: `${pg.percent}%` }} /></span>
          </div>
          <p className="text-[13px] text-[#9CA3AF]">{r.price_per_number > 0 ? svc.formatCurrency(r.price_per_number) : "Grátis"} / número · Criado por @{r.creator_username} · Sorteio: {svc.formatDrawDate(r.draw_date)}</p>
          <Card id="raffle-pix-box" className="flex flex-col gap-2 bg-[#1F1F2E]">
            <strong className="text-white">Pagamento via PIX direto ao organizador</strong>
            <span className="text-[14px] text-[#D1D5DB]">Chave PIX: <span id="raffle-pix-key" className="text-white">{r.pix_key}</span></span>
            <span className="text-[14px] text-[#D1D5DB]">Beneficiário: {r.pix_beneficiary_name}</span>
            <span className="text-[14px] text-[#D1D5DB]">Envio do comprovante: {r.contact_info}</span>
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" onClick={() => navigator.clipboard?.writeText(r.pix_key).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); })}>{copied ? "Chave copiada!" : "Copiar chave PIX"}</Btn>
              <a className="inline-flex min-h-11 items-center rounded-[10px] border border-[#3D3D4D] px-4 text-[14px] font-semibold text-white hover:bg-[#262636]" href={svc.buildWhatsAppShareUrl(r, r.free_count)} target="_blank" rel="noopener noreferrer">Compartilhar no WhatsApp</a>
            </div>
          </Card>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs label="Visualização dos números" value={mode} onChange={setMode} items={[{ id: "grid", label: "Grade" }, { id: "whatsapp", label: "Lista WhatsApp" }]} />
        <label className="flex min-h-11 items-center gap-2 text-[14px] text-[#D1D5DB]"><input type="checkbox" className="size-5 accent-[#D44400]" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />Apenas livres</label>
      </div>
      {mode === "grid" ? (
        <div id="raffle-numbers-container" className="grid grid-cols-[repeat(auto-fill,minmax(52px,1fr))] gap-2">
          {nums.map((n: Any) => { const st = cellState(n, r, sel, uid); const clickable = n.status === "free" && r.status === "active";
            return <button key={n.number} type="button" data-status={n.status} className={`raffle-num-cell status-${st} min-h-11 rounded-[10px] text-[14px] tabular-nums transition-colors duration-150 ${cellCls[st] || cellCls.reserved}`} disabled={!clickable && !sel.has(n.number)} title={n.status === "free" ? "Livre" : n.username ? `@${n.username}` : n.status} aria-pressed={sel.has(n.number)} onClick={() => toggle(n.number)}>{svc.formatNumberLabel(n.number, r.total_numbers)}</button>; })}
        </div>
      ) : (
        <ol id="raffle-numbers-container" className="flex flex-col divide-y divide-[#1F1F2E] rounded-2xl bg-[#13131A]">
          {nums.map((n: Any) => { const st = cellState(n, r, sel, uid); const clickable = n.status === "free" && r.status === "active";
            return <li key={n.number}><button type="button" className={`raffle-num-cell flex min-h-11 w-full items-center gap-3 px-4 text-left text-[14px] ${st === "selected" ? "text-[#FF8A4C]" : "text-[#D1D5DB]"}`} disabled={!clickable && !sel.has(n.number)} onClick={() => toggle(n.number)}><span className="w-10 tabular-nums text-white">{svc.formatNumberLabel(n.number, r.total_numbers)}</span>{n.status === "free" ? (sel.has(n.number) ? "Selecionado" : "Livre") : `@${n.username || "—"}${n.status === "confirmed" ? " ✅" : " ⏳"}`}{st === "winner" && " 👑"}</button></li>; })}
        </ol>
      )}
      {!!r.draw_history?.length && (
        <Card data-testid="raffle-draw-history"><h3 className="mb-2 font-semibold text-white">Histórico do sorteio</h3>
          <ol className="flex flex-col gap-1 text-[14px] text-[#D1D5DB]">{r.draw_history.map((h: Any) => <li key={h.round}><strong className="text-white">Rodada {h.round}</strong> · Nº {svc.formatNumberLabel(h.winning_number, r.total_numbers)} · {h.outcome === "claimed" ? `ganhador @${h.participant_username}` : "número livre, sem ganhador"}{h.justification && <em> · {h.justification}</em>} <small className="text-[#9CA3AF]">{svc.formatDrawDate(h.drawn_at)}</small></li>)}</ol>
        </Card>
      )}
      {isCreator && <CreatorPanel r={r} reload={reload} />}
      {sel.size > 0 && (
        <ActionBar>
          <div className="min-w-0 flex-1"><strong className="block text-white">{sel.size} número{sel.size > 1 ? "s" : ""} selecionado{sel.size > 1 ? "s" : ""}</strong><span className="text-[13px] text-[#9CA3AF]">Total a pagar: {svc.formatCurrency(sel.size * (r.price_per_number || 0))}</span></div>
          <Btn id="btn-checkout-reserve" disabled={busy} onClick={reserve}>{busy ? "Reservando…" : "Reservar números"}</Btn>
        </ActionBar>
      )}
    </>
  );
}
const BackLink = ({ back }: Any) => <a href="/rifas" onClick={(e) => { e.preventDefault(); back(); }} className="inline-flex min-h-11 w-fit items-center text-[14px] text-[#9CA3AF] hover:text-white">← Voltar para todas as rifas</a>;

function CreatorPanel({ r, reload }: Any) {
  const [dlg, setDlg] = useState<"manual" | "edit" | "draw" | null>(null);
  const [manual, setManual] = useState({ numbers: "", nick: "", paid: true });
  const [edit, setEdit] = useState<Any>({});
  const [just, setJust] = useState("");
  const [draw, setDraw] = useState<{ spinning: boolean; shown?: number; result?: Any; err?: string }>({ spinning: false });
  const pending = (r.numbers || []).filter((n: Any) => n.status === "reserved");
  const act = async (fn: () => Promise<unknown>, label: string) => { try { await fn(); await reload(); } catch (e: Any) { alert(`${label}: ${e?.message || ""}`); } };
  async function spin() {
    setDraw({ spinning: true });
    try {
      const res = await (await api()).drawWinner(r.id, just.trim() || null);
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      for (let i = 0; !reduce && i < 24; i++) { setDraw({ spinning: true, shown: 1 + Math.floor(Math.random() * r.total_numbers) }); await new Promise((ok) => setTimeout(ok, 40 + i * 6)); }
      setDraw({ spinning: false, shown: res.winning_number, result: res });
      await reload();
    } catch (e: Any) { setDraw({ spinning: false, err: e?.message || "Falha no sorteio." }); }
  }
  return (
    <Card aria-label="Painel de Gestão do Organizador" className="flex flex-col gap-4 border border-[#3D3D4D]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[18px] font-semibold text-white">Painel do organizador</h2>
        <div className="flex flex-wrap gap-2">
          <Btn variant="secondary" onClick={() => setDlg("manual")}>+ Lançar manual (WhatsApp)</Btn>
          <Btn variant="secondary" onClick={() => { setEdit({ ...Object.fromEntries(EDIT_FIELDS.map((k) => [k, r[k] || ""])), reason: "" }); setDlg("edit"); }}>Editar rifa</Btn>
          <Btn onClick={() => { setDraw({ spinning: false }); setDlg("draw"); }}>Sorteio ao vivo</Btn>
        </div>
      </div>
      <h3 className="text-white">Reservas pendentes ({pending.length})</h3>
      {!pending.length ? <p className="text-[14px] text-[#9CA3AF]">Nenhuma reserva pendente no momento.</p> : (
        <ul className="flex flex-col divide-y divide-[#1F1F2E]">{pending.map((n: Any) => (
          <li key={n.number} className="flex flex-wrap items-center gap-3 py-2 text-[14px]"><strong className="w-10 text-white">{svc.formatNumberLabel(n.number, r.total_numbers)}</strong><span className="flex-1 text-[#D1D5DB]">@{n.username || "Sem nick"} · {n.is_manual ? "Manual (WhatsApp)" : "Site"}</span>
            <Btn className="min-h-9" onClick={() => act(async () => (await api()).confirm(r.id, [n.number]), "Erro ao confirmar")}>Confirmar PIX</Btn>
            <Btn variant="secondary" className="min-h-9" onClick={() => confirm(`Deseja liberar o número ${n.number}?`) && act(async () => (await api()).release(r.id, [n.number]), "Erro ao liberar")}>Liberar</Btn></li>))}</ul>
      )}
      <Modal open={dlg === "manual"} onClose={() => setDlg(null)} title="Lançamento manual">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const nums = parseManualNumbers(manual.numbers); if (!nums.length || !manual.nick) return; void act(async () => { await (await api()).manualAssign(r.id, nums, manual.nick, manual.paid); setDlg(null); setManual({ numbers: "", nick: "", paid: true }); }, "Erro no lançamento manual"); }}>
          <Field label="Números (separados por vírgula)"><input className={inputCls} required value={manual.numbers} onChange={(e) => setManual({ ...manual, numbers: e.target.value })} /></Field>
          <Field label="Nick do participante"><input className={inputCls} required value={manual.nick} onChange={(e) => setManual({ ...manual, nick: e.target.value })} /></Field>
          <label className="flex min-h-11 items-center gap-2 text-[14px] text-[#D1D5DB]"><input type="checkbox" className="size-5 accent-[#D44400]" checked={manual.paid} onChange={(e) => setManual({ ...manual, paid: e.target.checked })} />PIX já confirmado</label>
          <Btn type="submit">Lançar</Btn>
        </form>
      </Modal>
      <Modal open={dlg === "edit"} onClose={() => setDlg(null)} title="Editar rifa">
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void act(async () => { await (await api()).updateDetails(r.id, editPayload(edit)); setDlg(null); }, "Erro ao salvar alterações"); }}>
          {EDIT_FIELDS.map((k) => <Field key={k} label={{ title: "Título", prize: "Prêmio", cause: "Causa", description: "Descrição", pix_key: "Chave PIX", pix_beneficiary_name: "Beneficiário PIX", contact_info: "Contato", draw_location: "Local do sorteio" }[k] || k}>{k === "description" ? <textarea className={`${inputCls} min-h-24 py-2`} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /> : <input className={inputCls} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />}</Field>)}
          <Field label="Total de números (imutável)"><input className={inputCls} value={r.total_numbers} disabled /></Field>
          <Field label="Motivo da alteração (visível aos participantes)"><input className={inputCls} value={edit.reason || ""} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} /></Field>
          <Btn type="submit">Salvar alterações</Btn>
        </form>
      </Modal>
      <Modal open={dlg === "draw"} onClose={() => !draw.spinning && setDlg(null)} title={`Sorteio · ${r.title}`}>
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="text-[#FF8A4C]">🏆 {r.prize}</p>
          <div aria-live="polite" className="font-display text-[64px] leading-none text-white tabular-nums">{draw.shown ? svc.formatNumberLabel(draw.shown, r.total_numbers) : "—"}</div>
          {draw.result && <p className="text-white">{draw.result.outcome === "claimed" ? "Temos um ganhador!" : "Número livre — sem ganhador nesta rodada."}</p>}
          {draw.err && <p role="alert" className="text-[#FCA5A5]">{draw.err}</p>}
          <Field label="Justificativa (opcional, fica no histórico)"><input className={inputCls} value={just} onChange={(e) => setJust(e.target.value)} disabled={draw.spinning} /></Field>
          <Btn onClick={spin} disabled={draw.spinning} className="w-full">{draw.spinning ? "Sorteando…" : "Girar roleta 🎲"}</Btn>
        </div>
      </Modal>
    </Card>
  );
}
