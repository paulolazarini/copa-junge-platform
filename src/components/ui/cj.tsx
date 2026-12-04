/** Primitivos visuais dos ports CJ-010 (DS: laranja #D44400, superfícies #13131A/#1F1F2E, alvo ≥44px, motion 150ms). */
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Btn({ variant = "primary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const v = {
    primary: "bg-[#D44400] text-white hover:bg-[#BF3F00] disabled:bg-[#3D3D4D] disabled:text-[#9CA3AF]",
    secondary: "border border-[#3D3D4D] text-white hover:bg-[#262636] disabled:opacity-50",
    ghost: "text-[#9CA3AF] hover:text-white disabled:opacity-50",
    danger: "border border-[rgba(239,68,68,.5)] text-[#FCA5A5] hover:bg-[rgba(239,68,68,.08)] disabled:opacity-50",
  }[variant];
  return <button type="button" {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 text-[14px] font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-not-allowed ${v} ${className}`} />;
}

export function Card({ children, className = "", ...p }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return <section {...p} className={`rounded-2xl bg-[#13131A] p-4 sm:p-5 ${className}`}>{children}</section>;
}

export function PageHead({ kicker, title, children }: { kicker?: string; title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2">
      {kicker && <span className="text-[12px] text-[#9CA3AF]">{kicker}</span>}
      <h1 className="font-display text-[32px] leading-9 text-white sm:text-[40px] sm:leading-[44px]">{title}</h1>
      {children && <div className="text-[15px] text-[#9CA3AF]">{children}</div>}
    </header>
  );
}

export function Notice({ tone = "info", children, role }: { tone?: "info" | "error" | "ok"; children: ReactNode; role?: string }) {
  const c = { info: "border-[rgba(14,165,233,.45)] bg-[rgba(14,165,233,.08)]", error: "border-[rgba(239,68,68,.45)] bg-[rgba(239,68,68,.08)]", ok: "border-[rgba(16,185,129,.45)] bg-[rgba(16,185,129,.08)]" }[tone];
  return <div role={role ?? (tone === "error" ? "alert" : "status")} className={`rounded-xl border px-4 py-3 text-[14px] text-white ${c}`}>{children}</div>;
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex w-full max-w-full gap-1 overflow-x-auto rounded-xl border border-[#2D2D3D] bg-[#0A0A0F] p-1 sm:w-fit">
      {items.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`min-h-11 shrink-0 whitespace-nowrap rounded-[9px] px-4 text-[14px] transition-colors duration-150 ${value === t.id ? "bg-[#1F1F2E] font-semibold text-white shadow-[inset_0_0_0_1px_#FF5500]" : "text-[#9CA3AF] hover:text-white"}`}>{t.label}</button>
      ))}
    </div>
  );
}

export const Skel = ({ h = 160 }: { h?: number }) => <div style={{ height: h }} className="animate-pulse rounded-xl bg-[#1F1F2E] motion-reduce:animate-none" role="status" aria-label="Carregando" />;
/**
 * Padrão de campo CJ (CJ-010): port exato do legado `.input` / `select.input` (styles/design-system.css em main),
 * o mesmo usado em /stats?season=COPA_JUNGE_7 em produção. Raio 8px, borda 1px #2D2D3D, fundo #13131A,
 * padding 10px 16px, texto 14px; select com chevron azul 12×8 a 16px da borda direita e padding-right 40px;
 * foco: borda #0EA5E9 + anel 2px rgba(14,165,233,.3). Select: min-height 44px; input: altura natural 38px (igual ao legado). Fonte dos controles: Arial (o legado não herda a fonte em form controls).
 */
export const inputCls = "w-full min-w-0 rounded-[8px] border border-[#2D2D3D] bg-[#13131A] px-4 py-2.5 font-[Arial,Helvetica,sans-serif] text-[14px] text-white outline-none transition-all duration-150 placeholder:text-[#6B7280] focus:border-[#0EA5E9] focus:shadow-[0_0_0_2px_rgba(14,165,233,0.3)] disabled:cursor-not-allowed disabled:opacity-50";
export const selectCls = `${inputCls} min-h-11 cursor-pointer appearance-none bg-[url('/assets/chevron-select.svg')] bg-[length:12px_8px] bg-[position:right_1rem_center] bg-no-repeat pr-10`;
/** Select padrão do app inteiro — use sempre este (nunca <select> cru). */
export function Select({ className = "", ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${selectCls} ${className}`} />;
}
/** Rótulo acima do controle: 14px, branco, gap 8px (legado `.stats-controls > label`). */
export const Field = ({ label, children, className = "" }: { label: ReactNode; children: ReactNode; className?: string }) => <label className={`grid min-w-0 gap-2 text-[14px] text-white ${className}`}>{label}{children}</label>;

/** Diálogo nativo (<dialog>) — foco preso e Esc pelo navegador; bottom-sheet abaixo de 680px. */
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-[#13131A] p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:max-w-[560px] sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-[18px] font-semibold text-white">{title}</h2><button type="button" onClick={onClose} aria-label="Fechar" className="min-h-11 min-w-11 rounded-[10px] text-[#9CA3AF] hover:text-white">✕</button></div>
        {children}
      </div>
    </div>
  );
}

/** Barra de ação fixa (mobile acima da bottom bar; desktop flutuante). */
export const ActionBar = ({ children }: { children: ReactNode }) => (
  <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] px-3 md:bottom-6">
    <div className="mx-auto flex max-w-[720px] items-center gap-3 rounded-2xl border border-[#2D2D3D] bg-[#13131A]/95 p-3 shadow-2xl backdrop-blur">{children}</div>
  </div>
);
