import { expect, type Page } from "@playwright/test";

// Ruído conhecido e não relacionado ao portal.
const IGNORED = [
  /statscj\.com/i, // API externa sem CORS (também falha em produção)
  /net::ERR_FAILED/i,
  /sentry/i,
  /favicon/i,
  // Preview protegido: fetch com credentials:'omit' não leva o cookie de bypass e cai no SSO da Vercel.
  /vercel\.com\/sso-api/i,
  /Failed to load resource: the server responded with a status of 4\d\d/i, // detalhado pelos responses abaixo
];

export interface Guard { consoleErrors: string[]; badResponses: string[]; pageErrors: string[] }

export function guard(page: Page, allow: RegExp[] = []): Guard {
  const g: Guard = { consoleErrors: [], badResponses: [], pageErrors: [] };
  const ignored = (s: string) => [...IGNORED, ...allow].some((r) => r.test(s));
  page.on("console", (m) => { if (m.type() === "error" && !ignored(m.text())) g.consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => { if (!ignored(e.message)) g.pageErrors.push(e.message); });
  page.on("response", (r) => {
    const s = r.status();
    if (s >= 400 && !ignored(r.url())) g.badResponses.push(`${s} ${r.request().method()} ${r.url()}`);
  });
  return g;
}

export function expectClean(g: Guard) {
  expect.soft(g.pageErrors, "erros de JS na página").toEqual([]);
  expect.soft(g.consoleErrors, "erros de console").toEqual([]);
  expect.soft(g.badResponses, "respostas 4xx/5xx inesperadas").toEqual([]);
}

export async function settle(page: Page, ms = 2500) {
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

export async function expectAuthModal(page: Page) {
  const dialog = page.locator("#auth-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#auth-title")).toHaveText("Entrar na Conta");
  await expect(dialog.locator("#auth-subtitle")).toHaveText("Entre para salvar seus picks e simulações.");
  await expect(dialog.locator("#auth-tab-login")).toHaveText("Entrar");
  await expect(dialog.locator("#auth-tab-signup")).toHaveText("Cadastrar");
  await expect(dialog.locator("#auth-email")).toBeVisible();
  await expect(dialog.locator("#auth-password")).toBeVisible();
  await expect(dialog.locator("#auth-forgot-link")).toHaveText("Esqueceu sua senha?");
  await expect(dialog.locator("#auth-submit-btn")).toHaveText("Entrar");
  await expect(dialog.locator("#auth-toggle-link")).toHaveText("Cadastre-se");
  await expect(page.locator("#auth-dialog")).toHaveCount(1);
}
