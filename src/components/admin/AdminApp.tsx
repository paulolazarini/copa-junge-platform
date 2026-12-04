"use client";
/**
 * /admin (CJ-010) em React — paridade com o script inline de admin.html + modules/polls-admin.js.
 * Mesmo gate: sessão de conta → verifyAdminSession (modules/admin-access.js) → token admin (localStorage cj7_admin_bearer_token).
 * Mesmas chamadas: api.getAdminPlayers / getHiddenMatches / manageAdminPlayer (updatePot/remove/add);
 * enquetes via /api/polls* com fallback às RPCs cj7_polls_list/participants/close.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Btn, Card, Field, Modal, Skel, inputCls, Select } from "@/components/ui/cj";
import { requestLogin } from "@/components/portal/AuthModalBridge";
import { load, readSession, SESSION_KEY, type Any } from "@/lib/legacy/runtime";
import { closePoll, fetchParticipation, fetchPollsList, filterVoters, potCounts } from "@/lib/admin/polls.mjs";
import { playerPhoto } from "@/lib/player-photo";

const ADMIN_TOKEN_KEY = "cj7_admin_bearer_token", DEFAULT_TOKEN = "CJ2026";
const fmt = (iso?: string) => { if (!iso) return "—"; const d = new Date(iso); return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }); };
const POT_COLORS = ["", "#F59E0B", "#0EA5E9", "#10B981", "#A855F7", "#94A3B8"];
let mods: Any = null;
const getMods = async () => (mods ||= await Promise.all([load("/services/api.js"), load("/modules/admin-access.js"), load("/services/cj7-polls.mjs")]).then(([a, acc, polls]) => ({ api: a.api || a.default, verify: acc.verifyAdminSession, hudKey: polls.DEFAULT_HUD_KEY_SHA256 })));

type Phase = "checking" | "gate" | "panel";

export function AdminApp() {
  const [phase, setPhase] = useState<Phase>("checking");
  const [token, setToken] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);
  const show = useCallback((msg: string, type = "normal") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3500); }, []);
  useEffect(() => {
    let alive = true;
    const boot = async () => {
      if (!readSession()?.access_token) { void requestLogin(() => void boot()); return; }
      const { verify } = await getMods();
      if (!(await verify())) { window.location.replace("/"); return; }
      if (!alive) return;
      const stored = localStorage.getItem(ADMIN_TOKEN_KEY);
      if (stored) { setToken(stored); setPhase("panel"); } else setPhase("gate");
    };
    void boot();
    const enforce = async () => { if (!readSession()?.access_token) return; const { verify } = await getMods(); if (!(await verify())) window.location.replace("/"); };
    const onStorage = (e: StorageEvent) => { if (e.key === SESSION_KEY) void enforce(); };
    window.addEventListener("storage", onStorage); window.addEventListener("cj7:account-updated", enforce);
    return () => { alive = false; window.removeEventListener("storage", onStorage); window.removeEventListener("cj7:account-updated", enforce); };
  }, []);
  return (
    <main className="admin-container mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-32 pt-6 sm:px-6">
      {phase === "checking" && <Skel h={320} />}
      {phase === "gate" && <Gate onOk={(t) => { localStorage.setItem(ADMIN_TOKEN_KEY, t); setToken(t); setPhase("panel"); show("Acesso de Administrador concedido!", "success"); }} />}
      {phase === "panel" && token && <Panel token={token} toast={show} onLogout={() => { localStorage.removeItem(ADMIN_TOKEN_KEY); setToken(null); setPhase("gate"); show("Sessão administrativa encerrada."); }} />}
      <div id="admin-toast" role="status" aria-live="polite" className={`fixed bottom-[calc(88px+env(safe-area-inset-bottom))] left-1/2 z-[90] -translate-x-1/2 rounded-xl px-4 py-3 text-[14px] shadow-lg transition-opacity ${toast ? "opacity-100" : "pointer-events-none opacity-0"} ${toast?.type === "error" ? "bg-[#7F1D1D] text-white" : toast?.type === "success" ? "bg-[#064E3B] text-white" : "bg-[#1F1F2E] text-white"}`}>{toast?.msg}</div>
    </main>
  );
}

function Gate({ onOk }: { onOk: (t: string) => void }) {
  const [v, setV] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return (
    <div id="admin-auth-gate" className="flex justify-center py-10">
      <Card className="flex w-full max-w-[420px] flex-col items-center gap-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/CJL-logo-color-s1.png" alt="CJL" width={54} height={54} />
        <h2 className="font-display text-[28px] uppercase text-white">Backoffice Administrativo</h2>
        <p className="text-[12px] text-[#9CA3AF]">Área restrita à diretoria da Copa Junge para gestão de potes e integridade de confrontos.</p>
        <form id="admin-login-form" className="flex w-full flex-col gap-3 text-left" onSubmit={async (e) => {
          e.preventDefault(); const t = v.trim(); if (!t) return; setBusy(true); setErr("");
          try { const { api } = await getMods(); const r = await api.getAdminPlayers({ token: t }); if (r?.players) onOk(t); else throw new Error(); }
          catch { setErr("Token de administrador inválido ou não autorizado."); } finally { setBusy(false); }
        }}>
          <Field label="Chave de Acesso / Admin Bearer Token"><input id="admin-token-input" type="password" required autoComplete="current-password" placeholder="Digite o Bearer Token (Ex: CJ2026)" value={v} onChange={(e) => setV(e.target.value)} className={inputCls} /></Field>
          <Btn type="submit" disabled={busy}>{busy ? "Validando…" : "Desbloquear Painel Admin →"}</Btn>
        </form>
        {err && <p id="gate-error" role="alert" className="text-[12px] font-semibold text-[#EF4444]">{err}</p>}
      </Card>
    </div>
  );
}

function Panel({ token, toast, onLogout }: { token: string; toast: (m: string, t?: string) => void; onLogout: () => void }) {
  const [players, setPlayers] = useState<Any[] | null>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [tab, setTab] = useState<"players" | "hidden" | "polls">("players");
  const [pollsCount, setPollsCount] = useState(0);
  useEffect(() => {
    (async () => {
      try { const { api } = await getMods(); const p = await api.getAdminPlayers({ token }); setPlayers(p.players || []); const h = await api.getHiddenMatches({ token }); setHidden(h.hiddenMatches || []); }
      catch (e: Any) { console.error("Erro ao carregar dados do backoffice:", e); setPlayers((x) => x || []); toast("Erro ao carregar atletas: " + e.message, "error"); }
    })();
  }, [token, toast]);
  const c = potCounts(players || []);
  const tabs = [["players", "👥 Gerenciamento de Atletas & Potes"], ["hidden", `🚫 Partidas Ocultadas (${hidden.length})`], ["polls", `📊 Enquetes MVP / PTW & Participação (${pollsCount})`]] as const;
  return (
    <div id="admin-panel-content" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="flex items-center gap-2 font-display text-[36px] text-white">Governança da Liga <span className="rounded-md bg-[rgba(212,68,0,.15)] px-2 py-0.5 font-sans text-[11px] font-semibold uppercase text-[#FF8A4C]">Admin Oficial</span></h1><p className="text-[13px] text-[#9CA3AF]">Gerencie a distribuição de potes (1 a 5) para balanceamento do Draft e audite partidas ocultadas.</p></div>
        <div className="flex items-center gap-3"><span className="rounded-lg bg-[#13131A] px-3 py-1.5 text-[12px] text-[#9CA3AF]">Chave: <strong id="active-token-label" className="text-[#FF8A4C]">{token || DEFAULT_TOKEN}</strong></span><Btn variant="danger" onClick={onLogout}>Sair do Admin ✕</Btn></div>
      </div>
      <div className="grid grid-cols-3 gap-3 md:grid-cols-6">{[["Total Atletas", c.total, "#fff"], ["Pote 1 (Estrelas)", c[1], POT_COLORS[1]], ["Pote 2", c[2], POT_COLORS[2]], ["Pote 3", c[3], POT_COLORS[3]], ["Pote 4", c[4], POT_COLORS[4]], ["Pote 5 (Âncoras)", c[5], POT_COLORS[5]]].map(([l, n, col]) => <div key={l as string} className="rounded-2xl bg-[#13131A] p-3"><div className="text-[11px] text-[#9CA3AF]">{l}</div><div className="font-display text-[28px] tabular-nums" style={{ color: col as string }}>{n}</div></div>)}</div>
      <div role="tablist" aria-label="Seções do painel" className="-mx-4 flex gap-1 overflow-x-auto border-b border-[#1F1F2E] px-4 sm:mx-0 sm:px-0">{tabs.map(([k, l]) => <button key={k} id={`tab-btn-${k}`} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 shrink-0 border-b-2 px-3 text-[14px] ${tab === k ? "border-[#FF5500] text-white" : "border-transparent text-[#9CA3AF] hover:text-white"}`}>{l}</button>)}</div>
      {tab === "players" && <Players token={token} players={players} setPlayers={setPlayers} toast={toast} />}
      {tab === "hidden" && <Hidden list={hidden} />}
      <div hidden={tab !== "polls"}><Polls onCount={setPollsCount} /></div>
    </div>
  );
}

function Players({ token, players, setPlayers, toast }: Any) {
  const [q, setQ] = useState(""), [pot, setPot] = useState<"all" | number>("all"), [adding, setAdding] = useState(false), [confirmRm, setConfirmRm] = useState<string | null>(null);
  const list = useMemo(() => (players || []).filter((p: Any) => (pot === "all" || Number(p.pot) === Number(pot)) && (!q.trim() || p.nickname.toLowerCase().includes(q.trim().toLowerCase()))), [players, q, pot]);
  const manage = async (payload: Any) => { const { api } = await getMods(); return api.manageAdminPlayer(payload, { token }); };
  const updatePot = async (nickname: string, newPot: number) => {
    try { const r = await manage({ action: "updatePot", nickname, pot: newPot }); if (!r.success) throw new Error(r.message || "Falha ao atualizar pote.");
      setPlayers((ps: Any[]) => ps.map((p) => (p.nickname?.toLowerCase() === nickname.toLowerCase() ? { ...p, pot: newPot } : p))); toast(`Pote de ${nickname} atualizado para Pote ${newPot}!`, "success");
    } catch (e: Any) { toast("Erro ao alterar pote: " + e.message, "error"); }
  };
  const remove = async (nickname: string) => {
    try { const r = await manage({ action: "remove", nickname }); if (!r.success) throw new Error(r.message || "Falha ao remover atleta.");
      setPlayers((ps: Any[]) => ps.filter((p) => p.nickname?.toLowerCase() !== nickname.toLowerCase())); toast(`Atleta "${nickname}" removido com sucesso.`, "success");
    } catch (e: Any) { toast("Erro ao remover atleta: " + e.message, "error"); }
  };
  return (
    <section id="section-players" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input id="player-search" type="text" placeholder="Buscar atleta por nickname..." value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} min-w-[220px] flex-1`} aria-label="Buscar atleta" />
        <div role="group" aria-label="Filtrar por pote" className="flex flex-wrap gap-1.5">{(["all", 1, 2, 3, 4, 5] as const).map((k) => <button key={k} type="button" aria-pressed={pot === k} onClick={() => setPot(k)} className={`min-h-9 rounded-lg px-3 text-[13px] ${pot === k ? "bg-[rgba(212,68,0,.15)] text-[#FF8A4C]" : "bg-[#1F1F2E] text-[#D1D5DB]"}`}>{k === "all" ? "Todos" : `Pote ${k}`}</button>)}</div>
        <Btn onClick={() => setAdding(true)}>+ Adicionar Atleta</Btn>
      </div>
      <div className="overflow-x-auto rounded-2xl bg-[#13131A]"><table className="w-full min-w-[720px] text-[14px]"><thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th className="p-3">Atleta</th><th>Status</th><th>Rating Atual</th><th>Definir Pote (1 a 5)</th><th className="p-3 text-right">Ações</th></tr></thead>
        <tbody id="players-tbody">{!players ? <tr><td colSpan={5} className="p-4"><Skel h={120} /></td></tr> : !list.length ? <tr><td colSpan={5} className="p-9 text-center text-[#9CA3AF]">Nenhum atleta encontrado com os filtros selecionados.</td></tr> : list.map((p: Any) => { const cur = Number(p.pot) || 3; return (
          <tr key={p.nickname} id={`row-player-${p.nickname}`} className="border-t border-[#1F1F2E]">
            <td className="p-3"><div className="flex items-center gap-2.5">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={playerPhoto(p, p.avatar || "/assets/icons/user.svg")} alt="" width={32} height={32} className="size-8 rounded-full object-cover" onError={(e) => { (e.target as HTMLImageElement).src = "/assets/icons/user.svg"; }} /><div><div className="font-semibold text-white">{p.nickname}</div><span className="text-[11px] text-[#9CA3AF]">{p.status || "paid"}</span></div></div></td>
            <td className="text-[12px] text-[#9CA3AF]">Ativo</td>
            <td className="font-semibold tabular-nums text-[#22D3EE]">{Number(p.rating || 1.0).toFixed(2)}</td>
            <td><div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" title={`Definir para Pote ${n}`} aria-pressed={cur === n} onClick={() => updatePot(p.nickname, n)} className="min-h-9 min-w-9 rounded-lg text-[12px] font-semibold" style={cur === n ? { background: POT_COLORS[n], color: "#0A0A0F" } : { background: "#1F1F2E", color: "#D1D5DB" }}>P{n}</button>)}</div></td>
            <td className="p-3 text-right"><Btn variant="danger" title="Remover atleta da liga" onClick={() => setConfirmRm(p.nickname)}>Remover</Btn></td>
          </tr>); })}</tbody></table></div>
      {confirmRm && <Modal open title="Remover atleta" onClose={() => setConfirmRm(null)}><p className="mb-4 text-[#D1D5DB]">Tem certeza que deseja remover o atleta “{confirmRm}” do backoffice?</p><div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setConfirmRm(null)}>Cancelar</Btn><Btn variant="danger" onClick={() => { const n = confirmRm; setConfirmRm(null); void remove(n); }}>Remover</Btn></div></Modal>}
      {adding && <AddPlayer onClose={() => setAdding(false)} onSubmit={async (nick: string, pot: number, rating: number) => {
        try { const r = await manage({ action: "add", nickname: nick, pot, rating }); if (!r.success) throw new Error(r.message || "Falha ao adicionar atleta.");
          setPlayers((ps: Any[]) => [...ps, { playerId: `gen-${Date.now()}`, nickname: nick, pot, rating, status: "paid" }]); setAdding(false); toast(`Atleta "${nick}" cadastrado no Pote ${pot}!`, "success");
        } catch (e: Any) { toast("Erro ao cadastrar atleta: " + e.message, "error"); }
      }} />}
    </section>
  );
}

function AddPlayer({ onClose, onSubmit }: Any) {
  const [nick, setNick] = useState(""), [pot, setPot] = useState("3"), [rating, setRating] = useState("1.00");
  return (
    <Modal open title="Adicionar Novo Atleta" onClose={onClose}>
      <h3 className="text-[18px] font-semibold text-white">Adicionar Novo Atleta</h3><p className="mb-4 text-[12px] text-[#9CA3AF]">Cadastre um jogador no banco de dados administrativo da liga.</p>
      <form id="add-player-form" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const n = nick.trim(); if (n) onSubmit(n, Number(pot) || 3, Number(rating) || 1.0); }}>
        <Field label="Nickname FACEIT"><input id="new-player-nickname" autoFocus required placeholder="Ex: Fallen" value={nick} onChange={(e) => setNick(e.target.value)} className={inputCls} /></Field>
        <Field label="Pote Inicial (1 a 5)"><Select id="new-player-pot" value={pot} onChange={(e) => setPot(e.target.value)}><option value="1">Pote 1 (Estrelas / Capitães)</option><option value="2">Pote 2 (Táticos)</option><option value="3">Pote 3 (Suportes)</option><option value="4">Pote 4 (Coringas)</option><option value="5">Pote 5 (Âncoras / Fechamento)</option></Select></Field>
        <Field label="Rating de Referência (Opcional)"><input id="new-player-rating" type="number" step="0.01" placeholder="1.00" value={rating} onChange={(e) => setRating(e.target.value)} className={inputCls} /></Field>
        <div className="mt-2 flex justify-end gap-2"><Btn type="button" variant="secondary" onClick={onClose}>Cancelar</Btn><Btn type="submit">Salvar Atleta ✓</Btn></div>
      </form>
    </Modal>
  );
}

function Hidden({ list }: { list: string[] }) {
  return (
    <section id="section-hidden" className="flex flex-col gap-3">
      <Card><h3 className="mb-1 text-[15px] font-semibold text-white">Diretrizes de Partidas Desconsideradas</h3><p className="text-[12px] leading-relaxed text-[#9CA3AF]">Partidas registradas nesta lista são ignoradas na contabilização de vitórias, derrotas, ratings e recordistas do ranking geral da CJ League (ex: partidas canceladas por W.O., testes técnicos ou erros de servidor).</p></Card>
      <div className="overflow-x-auto rounded-2xl bg-[#13131A]"><table className="w-full min-w-[640px] text-[14px]"><thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th className="p-3">ID da Partida FACEIT</th><th>Status</th><th>Motivo Cadastrado</th><th className="p-3 text-right">Ações</th></tr></thead>
        <tbody id="hidden-matches-tbody">{!list.length ? <tr><td colSpan={4} className="p-9 text-center text-[#9CA3AF]">Nenhuma partida ocultada ou desconsiderada até o momento.</td></tr> : list.map((id) => <tr key={id} className="border-t border-[#1F1F2E]"><td className="p-3"><code className="rounded bg-[#1F1F2E] px-2 py-1 text-[12px] text-[#22D3EE]">{id}</code></td><td><span className="rounded bg-[rgba(239,68,68,.15)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#EF4444]">Desconsiderada</span></td><td className="text-[12px] text-[#9CA3AF]">W.O. / Cancelada pela Administração</td><td className="p-3 text-right"><a href={`https://www.faceit.com/en/cs2/room/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-lg bg-[#1F1F2E] px-3 text-[13px] text-white">Abrir na FACEIT ↗</a></td></tr>)}</tbody></table></div>
    </section>
  );
}

function Polls({ onCount }: { onCount: (n: number) => void }) {
  const [edition, setEdition] = useState("COPA_JUNGE_7"), [poll, setPoll] = useState("all"), [q, setQ] = useState("");
  const [polls, setPolls] = useState<Any[]>([]), [part, setPart] = useState<Any>(null), [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => { const { hudKey } = await getMods(); const ps = await fetchPollsList(hudKey, edition); if (!live) return; setPolls(ps); onCount(ps.length); const pd = await fetchParticipation(hudKey, poll, edition); if (live) setPart(pd); })();
    return () => { live = false; };
  }, [edition, poll, nonce, onCount]);
  const voters = filterVoters(Array.isArray(part?.userParticipation) ? part.userParticipation : [], q);
  return (
    <section id="section-polls" className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-[16px] font-semibold text-white">Enquetes MVP / PTW &amp; Participação por Usuário</h3><p className="text-[12px] text-[#9CA3AF]">Auditoria em tempo real das votações do HUD de transmissão e engajamento individual por conta Copa Junge.</p></div>
          <div className="flex flex-wrap gap-2"><Select id="polls-admin-edition-select" aria-label="Edição" className={`w-auto`} value={edition} onChange={(e) => setEdition(e.target.value)}><option value="COPA_JUNGE_7">Copa Junge 7 (CJ7)</option><option value="ALL">Todas as Edições</option></Select>
            <Select id="polls-admin-poll-select" aria-label="Filtrar Enquete" className={`w-auto max-w-[280px]`} value={polls.some((p) => p.pollId === poll) ? poll : "all"} onChange={(e) => setPoll(e.target.value)}><option value="all">Todas as enquetes ({polls.length})</option>{polls.map((p) => <option key={p.pollId} value={p.pollId}>[{String(p.type).toUpperCase()}] {p.title} ({p.totalVotes} votos)</option>)}</Select>
            <Btn id="polls-admin-refresh-btn" onClick={() => setNonce((n) => n + 1)}>Atualizar Enquetes</Btn></div></div>
        <div className="grid grid-cols-3 gap-3">{[["Enquetes Criadas", polls.length], ["Total de Votos Auditados", part?.totalVotesCast ?? 0], ["Eleitores Únicos (Contas CJ)", part?.uniqueUsersCount ?? voters.length]].map(([l, n]) => <div key={l} className="rounded-xl bg-[#0F0F15] p-3"><div className="text-[11px] text-[#9CA3AF]">{l}</div><div className="font-display text-[26px] tabular-nums text-white">{n}</div></div>)}</div>
      </Card>
      <div className="overflow-x-auto rounded-2xl bg-[#13131A]"><table className="w-full min-w-[760px] text-[14px]"><thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th className="p-3">Enquete (MVP / PTW)</th><th>Tipo</th><th>Status</th><th>Total de Votos</th><th>Link Curto (/v/:pollId)</th><th className="p-3 text-right">Ações</th></tr></thead>
        <tbody id="polls-admin-list-tbody">{!polls.length ? <tr><td colSpan={6} className="p-7 text-center text-[#9CA3AF]">Nenhuma enquete encontrada para o filtro selecionado.</td></tr> : polls.map((p) => { const closed = p.status === "closed"; return (
          <tr key={p.pollId} data-poll-row={p.pollId} className="border-t border-[#1F1F2E]">
            <td className="p-3"><div className="font-semibold text-white">{p.title}</div><div className="text-[11px] text-[#9CA3AF]">ID: <code>{p.pollId}</code> · Criada em {fmt(p.createdAt)}</div></td>
            <td><span className="rounded bg-[rgba(212,68,0,.15)] px-1.5 text-[10px] font-semibold text-[#FF8A4C]">{p.type === "ptw" ? "PTW" : p.type === "mvp" ? "MVP" : "Custom"}</span></td>
            <td className={`text-[11px] font-semibold uppercase ${closed ? "text-[#EF4444]" : "text-[#10B981]"}`}>{closed ? "Encerrada" : "Aberta"}</td>
            <td className="font-semibold tabular-nums">{Number(p.totalVotes || 0)}</td>
            <td><a href={`/v/${encodeURIComponent(p.pollId)}`} target="_blank" rel="noopener noreferrer" className="text-[12px] text-[#22D3EE]">/v/{p.pollId} ↗</a></td>
            <td className="p-3 text-right"><div className="inline-flex gap-2"><Btn variant="secondary" onClick={() => setPoll(p.pollId)}>Ver Eleitores</Btn>{!closed && <Btn variant="danger" onClick={async () => { const { hudKey } = await getMods(); await closePoll(hudKey, p.pollId); setNonce((n) => n + 1); }}>Encerrar</Btn>}</div></td>
          </tr>); })}</tbody></table></div>
      <Card className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="text-[14px] font-semibold text-white">Participação Consolidada por Usuário</h4><p className="text-[12px] text-[#9CA3AF]">Contabilização individual de votos registrados por conta autenticada para critérios de presença nas próximas Copas.</p></div><input id="polls-admin-user-search" type="search" aria-label="Filtrar eleitor" placeholder="Filtrar eleitor por nickname ou SteamID..." value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} max-w-[320px]`} /></Card>
      <div className="overflow-x-auto rounded-2xl bg-[#13131A]"><table className="w-full min-w-[760px] text-[14px]"><thead><tr className="text-left text-[12px] text-[#9CA3AF]"><th className="p-3">Usuário / Nickname</th><th className="text-right">Total de Enquetes Votadas</th><th className="text-right">Votos MVP</th><th className="text-right">Votos PTW</th><th className="pl-3">Último Voto</th><th>Detalhamento por Enquete</th></tr></thead>
        <tbody id="polls-admin-users-tbody">{!voters.length ? <tr><td colSpan={6} className="p-7 text-center text-[#9CA3AF]">Nenhum voto registrado para o recorte selecionado.</td></tr> : voters.map((u: Any) => (
          <tr key={u.userId} data-user-participation-row={u.userId} className="border-t border-[#1F1F2E]">
            <td className="p-3"><div className="font-semibold text-white">{u.nickname}</div><div className="text-[11px] text-[#9CA3AF]">{u.steamId ? `Steam: ${u.steamId}` : `Conta: ${u.emailPrefix || u.userId}`}</div></td>
            <td className="text-right font-semibold tabular-nums text-[#FF8A4C]">{Number(u.totalPollsVoted || 0)}</td><td className="text-right tabular-nums">{Number(u.mvpVotes || 0)}</td><td className="text-right tabular-nums">{Number(u.ptwVotes || 0)}</td>
            <td className="pl-3 text-[12px] tabular-nums text-[#9CA3AF]">{fmt(u.lastVotedAt)}</td>
            <td className="py-2"><div className="flex flex-wrap gap-1">{Array.isArray(u.votes) ? u.votes.map((v: Any, i: number) => <span key={i} className="rounded-md bg-[#1F1F2E] px-2 py-0.5 text-[11px]"><strong>[{v.pollType === "ptw" ? "PTW" : "MVP"}]</strong> {v.pollTitle}: <span className="text-[#FF8A4C]">{v.optionLabel}</span></span>) : "—"}</div></td>
          </tr>))}</tbody></table></div>
    </section>
  );
}
