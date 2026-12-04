import { test, expect, type Page } from "@playwright/test";
import { expectAuthModal, settle } from "./helpers";

/**
 * Sino de notificações do header (porta React). Só leitura: o RPC portal_notification_read
 * (marcar lida) NÃO é exercitado aqui; qualquer chamada a ele faz o teste falhar.
 */
const EMAIL = process.env.CJ_TEST_EMAIL;
const PASSWORD = process.env.CJ_TEST_PASSWORD;
test.use({ trace: "off", screenshot: "off", video: "off" });
const bell = (page: Page) => page.locator(".portal-header .portal-notifications-toggle");

function forbidWrites(page: Page) {
  const writes: string[] = [];
  page.on("request", (r) => { if (/portal_notification_read/.test(r.url())) writes.push(r.url()); });
  return writes;
}

for (const vp of [{ name: "desktop", width: 1366, height: 900 }, { name: "mobile", width: 390, height: 844 }]) {
  test.describe(`${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`sino visível e deslogado abre o modal de login (${vp.name})`, async ({ page }) => {
      await page.goto("/?season=COPA_JUNGE_7");
      await settle(page, 1500);
      await expect(bell(page)).toBeVisible();
      await bell(page).click();
      await expectAuthModal(page);
      await expect(page.locator("#portal-notifications-panel")).toBeHidden();
    });

    test(`logado: painel abre com lista e sem escrita (${vp.name})`, async ({ page }) => {
      test.skip(!EMAIL || !PASSWORD, "credenciais ausentes");
      const writes = forbidWrites(page);
      await page.goto("/conta");
      await settle(page, 1500);
      const dialog = page.locator("#auth-dialog[open]");
      if (!(await dialog.count())) await page.locator('[data-auth-open="login"]').first().click();
      await dialog.locator("#auth-email").fill(EMAIL!);
      await dialog.locator("#auth-password").fill(PASSWORD!);
      await dialog.locator("#auth-submit-btn").click();
      await expect(page.locator("#account-content")).toBeVisible({ timeout: 30_000 });
      await page.goto("/?season=COPA_JUNGE_7");
      await expect(bell(page)).toBeVisible();
      await expect(bell(page)).toHaveAttribute("aria-label", /Notificações: \d+ não lidas/, { timeout: 20_000 });
      await bell(page).click();
      const panel = page.locator("#portal-notifications-panel");
      await expect(panel).toBeVisible();
      await expect(panel).toHaveAttribute("data-state", /ready|error/, { timeout: 20_000 });
      await expect(panel.locator("h2")).toHaveText("Notificações");
      if (process.env.NOTIF_SHOT) await page.screenshot({ path: process.env.NOTIF_SHOT, fullPage: false });
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      expect(writes).toEqual([]);
    });
  });
}
