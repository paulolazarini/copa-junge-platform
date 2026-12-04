"use client";
/**
 * Runtime compartilhado dos ports React (CJ-010): carrega os MESMOS módulos/serviços do legado
 * servidos em /public (services/*.js, modules/*.js) — mesmo client Supabase, mesma sessão
 * (localStorage cj7_supabase_auth_session), mesmas RPCs/tabelas/endpoints.
 */
import { useEffect, useState } from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
export const load = (src: string): Promise<Any> => import(/* webpackIgnore: true */ /* @vite-ignore */ src);
export const SESSION_KEY = "cj7_supabase_auth_session";
export const SUPABASE = { url: "https://ofutztjbepyurgcvhegn.supabase.co", publishableKey: "sb_publishable_9Lj6vURTBMn5pXt-nrfklg_BejlxwR0" };

export function readSession(): Any {
  try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); return s?.access_token ? s : null; } catch { return null; }
}

/** Sessão atual + re-render em login/logout (eventos do auth-modal compartilhado). */
export function useSession() {
  const [session, setSession] = useState<Any>(undefined);
  useEffect(() => {
    const sync = () => setSession(readSession());
    sync();
    window.addEventListener("cj7:account-updated", sync);
    window.addEventListener("cj7:session-ended", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("cj7:account-updated", sync); window.removeEventListener("cj7:session-ended", sync); window.removeEventListener("storage", sync); };
  }, []);
  return session as Any; // undefined = ainda não lido (SSR/1º render)
}

export const username = (u: Any) => String(u?.user_metadata?.username || u?.email?.split("@")[0] || "Conta").trim();
const fmtDT = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
export const whenBR = (v?: string | number | null) => (v ? `${fmtDT.format(new Date(v))} (Brasília)` : "Horário a confirmar");
export const num2 = (v: unknown) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
