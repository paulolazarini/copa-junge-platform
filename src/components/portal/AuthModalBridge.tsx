"use client";

import { useEffect } from "react";

type AuthWindow = Window & {
  openAuthModal?: (mode?: "login" | "signup") => void;
  CJ7RequireLogin?: (onAuthenticated?: () => void, mode?: "login" | "signup") => boolean;
};

const AUTH_MODAL_SRC = "/modules/auth-modal.js";

function ensureAuthModal(): Promise<void> {
  const w = window as AuthWindow;
  if (w.openAuthModal) return Promise.resolve();
  return new Promise((resolve) => {
    let el = document.querySelector<HTMLScriptElement>(`script[data-cj-auth-modal]`);
    if (!el) {
      el = document.createElement("script");
      el.type = "module";
      el.src = AUTH_MODAL_SRC;
      el.dataset.cjAuthModal = "true";
      document.body.appendChild(el);
    }
    el.addEventListener("load", () => resolve(), { once: true });
    el.addEventListener("error", () => resolve(), { once: true });
  });
}

/**
 * Padrão do site para login: o mesmo modal "Entrar na Conta" do Pastola
 * (modules/auth-modal.js, compartilhado com as rotas legadas). O PortalHeader
 * emite `cj7:auth-request`; rotas Next podem chamar `requestLogin(cb)`.
 */
export async function requestLogin(onAuthenticated?: () => void, mode: "login" | "signup" = "login") {
  await ensureAuthModal();
  const w = window as AuthWindow;
  if (w.CJ7RequireLogin) return w.CJ7RequireLogin(onAuthenticated, mode);
  w.openAuthModal?.(mode);
  return false;
}

export function AuthModalBridge() {
  useEffect(() => {
    void ensureAuthModal();
    const onRequest = (event: Event) => {
      const mode = (event as CustomEvent<{ mode?: "login" | "signup" }>).detail?.mode === "signup" ? "signup" : "login";
      void requestLogin(undefined, mode);
    };
    window.addEventListener("cj7:auth-request", onRequest);
    return () => window.removeEventListener("cj7:auth-request", onRequest);
  }, []);
  return null;
}
