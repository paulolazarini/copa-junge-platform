import { cj7PinnedRoute } from "../../modules/cj7-pinned-routes.mjs";

/**
 * A Home deixou de ter abas internas: cada antiga ?tab=X vira rota própria
 * ou âncora na Home (hub). Usado pelo header, pela bottom bar e pelo
 * redirecionamento de links antigos.
 */
export const TAB_ROUTES: Record<string, string> = {
  inicio: "/",
  cj7: "/",
  ranking: "/#ranking",
  destaques: "/#destaques",
  "global-stats": "/#stats-globais",
  "grupos-playoffs": "/classificacao",
  matches: "/partidas",
  pickem: "/pickem",
  draft: "/draft",
  times: "/times",
  community: "/draft?view=community&season=COPA_JUNGE_7",
  cj6: "/historico?ed=cj6",
};

/** Rota equivalente a uma aba antiga, preservando os demais parâmetros e o hash. */
export function tabRoute(tab: string | null | undefined, extra?: URLSearchParams | null, hash = ""): string {
  const pinned = cj7PinnedRoute(tab, extra, hash);
  if (pinned) return pinned;
  const target = TAB_ROUTES[tab || ""] ?? "/";
  const url = new URL(target, "https://copa.junge.invalid");
  extra?.forEach((v, k) => { if (k !== "tab" && !url.searchParams.has(k)) url.searchParams.set(k, v); });
  return `${url.pathname}${url.search}${url.hash || hash}`;
}

/** Entrada histórica de resultado na raiz: mantém token e contexto, mas fixa o Draft CJ7. */
export function legacyDraftShareRoute(extra: URLSearchParams, hash = ""): string | null {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  if (!extra.has("s") && !hashParams.has("s")) return null;
  const url = new URL("/draft", "https://copa.junge.invalid");
  extra.forEach((value, key) => { if (key !== "tab") url.searchParams.set(key, value); });
  url.searchParams.set("season", "COPA_JUNGE_7");
  return `${url.pathname}${url.search}${hash}`;
}
