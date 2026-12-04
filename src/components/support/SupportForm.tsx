"use client";

/**
 * /suporte em React (CJ-010). Mesma Edge Function `support-ticket` e mesmo bucket `support-evidence`
 * (services/support.js, carregado de /services), mesma validação (modules/support-validation.mjs).
 * Fluxo testado em tests/support-react-flow.test.mjs. Não exige login (igual ao legado); e-mail da sessão é pré-preenchido.
 */
import { useEffect, useRef, useState } from "react";
import {
  SUPPORT_MAX_DESCRIPTION, SUPPORT_MAX_FILES, capturePageUrl, normalizeCreatePayload, ticketReferenceFromId, validateFileDescriptor,
} from "../../../modules/support-validation.mjs";
import { makeCapability, submitSupport } from "@/lib/support/submit.mjs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const load = (src: string): Promise<Any> => import(/* webpackIgnore: true */ /* @vite-ignore */ src);
type Item = { id: string; file: File; previewUrl: string; slotId?: string };
const PREVIEW = ["image/png", "image/jpeg", "image/gif", "image/webp", "video/mp4", "video/webm", "video/quicktime"];

const field = "min-h-11 w-full rounded-[10px] border border-[#3D3D4D] bg-[#0A0A0F] px-3 py-2 text-[16px] text-white placeholder:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-[#FF5500] aria-[invalid=true]:border-[#EF4444] sm:text-[15px]";

export function SupportForm() {
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const [emailEdited, setEmailEdited] = useState(false);
  const [files, setFiles] = useState<Item[]>([]);
  const [error, setError] = useState<{ msg: string; field?: string; restart?: boolean } | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState("");
  const cap = useRef({ capability: "", payload: "" });
  const errRef = useRef<HTMLDivElement>(null);
  const okRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefill = async () => {
      if (emailEdited) return;
      try { const m = await load("/services/auth-session.js"); setEmail(m.readSession()?.user?.email || ""); } catch {}
    };
    void prefill();
    window.addEventListener("cj7:account-updated", prefill);
    return () => window.removeEventListener("cj7:account-updated", prefill);
  }, [emailEdited]);
  useEffect(() => { if (error) errRef.current?.focus(); }, [error]);
  useEffect(() => { if (receipt) okRef.current?.focus(); }, [receipt]);

  const reset = () => { cap.current = { capability: "", payload: "" }; };
  const len = Array.from(description.trim()).length;

  function addFiles(list: FileList | null) {
    const problems: string[] = []; const next = [...files];
    for (const file of Array.from(list || [])) {
      const check = validateFileDescriptor({ name: file.name, mime: file.type, size: file.size });
      if (!check.ok) { problems.push(`${file.name || "Arquivo"}: ${check.message}`); continue; }
      if (next.length >= SUPPORT_MAX_FILES) { problems.push(`${file.name}: o limite é de ${SUPPORT_MAX_FILES} arquivos.`); continue; }
      next.push({ id: crypto.randomUUID(), file, previewUrl: PREVIEW.includes(file.type) ? URL.createObjectURL(file) : "" });
    }
    setFiles(next); reset();
    setError(problems.length ? { msg: problems.join(" "), field: "files" } : null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    const normalized: Any = normalizeCreatePayload({ description, contact_email: email, page_url: capturePageUrl(), user_agent: navigator.userAgent, files: files.map(({ file }) => ({ name: file.name, mime: file.type, size: file.size })) });
    if (!normalized.ok) { setError({ msg: normalized.message, field: normalized.field }); return; }
    const serialized = JSON.stringify(normalized.payload);
    if (!cap.current.capability || serialized !== cap.current.payload) cap.current = { capability: makeCapability(), payload: serialized };
    setBusy(true);
    try {
      const deps = await load("/services/support.js");
      const work = files.map((f) => ({ ...f }));
      const result = await submitSupport({ payload: normalized.payload, capability: cap.current.capability, files: work, deps, onStatus: setStatus });
      const ref = result.reference || ticketReferenceFromId(result.ticket_id);
      if (!ref) throw new Error("Resposta inválida do suporte. Tente novamente.");
      files.forEach((f) => f.previewUrl && URL.revokeObjectURL(f.previewUrl));
      setFiles([]); reset(); setReceipt(ref); setStatus("");
    } catch (err) {
      const x = err as Any;
      let msg = `${x?.message || "Não foi possível enviar. Seus dados continuam no formulário; tente novamente."}${x?.activeFileName ? ` (${x.activeFileName})` : ""}`;
      if (Number(x?.retryAfter) > 0) msg += ` Aguarde ${Math.ceil(x.retryAfter)} segundos antes de tentar novamente.`;
      setError({ msg, field: x?.field, restart: x?.code === "expired" || x?.code === "principal_changed" }); setStatus("");
    } finally { setBusy(false); }
  }

  if (receipt) {
    return (
      <div ref={okRef} tabIndex={-1} className="flex flex-col gap-3 rounded-2xl bg-[#1F1F2E] p-6" role="status">
        <h2 className="font-display text-[28px] text-white">Relato enviado</h2>
        <p className="text-[15px] text-[#9CA3AF]">Guarde o código do seu relato: <strong className="font-mono text-white" data-testid="support-reference">{receipt}</strong></p>
        <button type="button" className="min-h-11 w-fit rounded-[10px] border border-[#3D3D4D] px-4 font-semibold text-white" onClick={() => { setReceipt(""); setDescription(""); setEmailEdited(false); setError(null); }}>Enviar outro relato</button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={busy} className="flex flex-col gap-5 rounded-2xl bg-[#13131A] p-4 sm:p-6" data-support-form>
      {error && (
        <div ref={errRef} tabIndex={-1} role="alert" className="rounded-xl border border-[rgba(239,68,68,.45)] bg-[rgba(239,68,68,.08)] px-4 py-3 text-[14px] text-white">
          {error.msg}
          {error.restart && <><br /><button type="button" className="mt-2 font-semibold underline" onClick={() => { reset(); setError(null); setStatus("Envio reiniciado. Seus dados continuam no formulário."); }}>Reiniciar envio mantendo os dados</button></>}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="support-description" className="text-[15px] font-semibold text-white">O que aconteceu?</label>
        <textarea id="support-description" rows={7} maxLength={10000} required disabled={busy} value={description} aria-invalid={error?.field === "description" || undefined}
          aria-describedby="support-description-help support-description-count" onChange={(e) => { setDescription(e.target.value); reset(); }} className={field} />
        <div className="flex justify-between gap-3 text-[12px] text-[#9CA3AF]"><small id="support-description-help">Inclua os passos para reproduzir e o que você esperava ver. De 10 a 5.000 caracteres.</small><small id="support-description-count" aria-live="polite" className="tabular-nums">{len.toLocaleString("pt-BR")} / {SUPPORT_MAX_DESCRIPTION.toLocaleString("pt-BR")}</small></div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="support-email" className="text-[15px] font-semibold text-white">E-mail para contato <span className="font-normal text-[#9CA3AF]">(opcional)</span></label>
        <input id="support-email" type="email" maxLength={254} autoComplete="email" disabled={busy} value={email} aria-invalid={error?.field === "contact_email" || undefined} aria-describedby="support-email-help"
          onChange={(e) => { setEmail(e.target.value); setEmailEdited(true); reset(); }} className={field} />
        <small id="support-email-help" className="text-[12px] text-[#9CA3AF]">Usaremos este endereço apenas para responder sobre o relato.</small>
      </div>
      <section aria-labelledby="support-evidence-title" className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3"><div><h2 id="support-evidence-title" className="text-[15px] font-semibold text-white">Evidências</h2><p className="text-[12px] text-[#9CA3AF]">Até 5 arquivos, com no máximo 10 MB cada. Imagens, MP4, WebM, QuickTime, PDF ou texto.</p></div><span className="text-[12px] tabular-nums text-[#9CA3AF]">{files.length} de {SUPPORT_MAX_FILES}</span></div>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-[#3D3D4D] text-[14px] font-semibold text-white hover:bg-[#1F1F2E]">
          Adicionar arquivos
          <input id="support-files" type="file" multiple disabled={busy} className="sr-only" aria-invalid={error?.field === "files" || undefined} accept="image/*,video/mp4,video/webm,video/quicktime,application/pdf,text/plain" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </label>
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((it) => (
              <li key={it.id} className="flex items-center gap-3 rounded-xl bg-[#1F1F2E] p-2">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#0A0A0F] text-[11px] text-[#9CA3AF]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {it.previewUrl && it.file.type.startsWith("image/") ? <img src={it.previewUrl} alt="" className="size-full object-cover" /> : it.file.type === "application/pdf" ? "PDF" : it.file.type === "text/plain" ? "TXT" : it.file.type.startsWith("video/") ? "Vídeo" : "Arquivo"}
                </span>
                <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[14px] text-white">{it.file.name}</span><span className="text-[12px] text-[#9CA3AF]">{(it.file.size / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} MB</span></span>
                <button type="button" disabled={busy} aria-label={`Remover ${it.file.name}`} className="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold text-[#9CA3AF] hover:text-white"
                  onClick={() => { if (it.previewUrl) URL.revokeObjectURL(it.previewUrl); setFiles((f) => f.filter((x) => x.id !== it.id)); reset(); setError(null); }}>Remover</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="min-h-12 rounded-[10px] bg-[#D44400] px-6 font-semibold text-white transition-colors duration-150 hover:bg-[#BF3F00] disabled:bg-[#3D3D4D]">{busy ? "Enviando…" : "Enviar relato"}</button>
        <p role="status" aria-live="polite" className="text-[13px] text-[#9CA3AF]">{status}</p>
      </div>
    </form>
  );
}
