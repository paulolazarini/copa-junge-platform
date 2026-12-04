import { test, expect } from "@playwright/test";
import { guard, expectClean, settle } from "./helpers";

// Cada rota: HTTP 200, conteúdo-chave renderizado, sem erro de JS/console nem 4xx/5xx inesperado.
const ROUTES: { path: string; ready: string; allow?: RegExp[] }[] = [
  { path: "/", ready: ".portal-header" },
  { path: "/classificacao", ready: "#portal-grupos-playoffs, main" },
  { path: "/partidas", ready: "main" },
  { path: "/pickem", ready: "[data-pickem-editor] [data-match]" },
  { path: "/draft", ready: "main" },
  { path: "/fantasy", ready: "#fantasy-main" },
  { path: "/rifas", ready: ".raffle-card" },
  { path: "/apostuca", ready: "#apostuca-list" },
  { path: "/v/e2e-inexistente", ready: "#poll-main-section", allow: [/\/api\/polls\/e2e-inexistente/, /cj7_polls_get/] },
  { path: "/v", ready: "#poll-lookup-section" },
  { path: "/conta", ready: "#account-gate" },
  { path: "/admin", ready: "#auth-dialog" },
  { path: "/suporte", ready: "[data-support-form]" },
  { path: "/stats", ready: "#stats-main" },
  { path: "/times", ready: "#cj7-team-page, main" },
  { path: "/times/imb4", ready: "#cj7-team-page" },
  { path: "/match", ready: "#match-selector, #match-details-container" },
  { path: "/ranking-oficial", ready: "#pr-search" },
  { path: "/player", ready: "#player-directory-root" },
  { path: "/historico", ready: "#history-app" },
  { path: "/wrapped", ready: "#wrapped-box" },
  { path: "/scout", ready: "#search-input" },
  { path: "/design-system", ready: "h1" },
];

for (const route of ROUTES) {
  test(`rota ${route.path} carrega limpa`, async ({ page }) => {
    const g = guard(page, route.allow);
    const res = await page.goto(route.path);
    expect(res?.status(), "status HTTP").toBe(200);
    await expect(page.locator(route.ready).first()).toBeAttached();
    await settle(page);
    expectClean(g);
  });
}
