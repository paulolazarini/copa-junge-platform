import { test, expect } from "@playwright/test";
import { expectAuthModal, settle } from "./helpers";

// Footer do site. Somente leitura: nenhum login ou escrita.
const ROUTES = ["/", "/partidas", "/classificacao", "/times", "/stats", "/draft", "/pickem", "/fantasy", "/apostuca", "/rifas", "/historico", "/wrapped", "/conta", "/suporte"];

test("footer desktop: um contentinfo, 4 grupos abertos, links válidos, patrocinadores CJ7", async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/?season=COPA_JUNGE_7");
  await settle(page, 1500);
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
  const footer = page.getByTestId("site-footer");
  await footer.scrollIntoViewIfNeeded();
  const nav = footer.getByRole("navigation", { name: "Mapa do site" });
  await expect(nav).toHaveCount(1);
  for (const g of ["Competição", "Jogue junto", "Memória", "Ajuda e conta"]) await expect(nav.getByRole("heading", { name: g })).toBeVisible();
  const hrefs = await nav.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs.sort()).toEqual([...ROUTES].sort());
  await expect(nav.locator('a[href="/"]')).toHaveAttribute("aria-current", "page");
  for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
  // Sem placeholders: nenhum link externo, social, termos ou privacidade.
  await expect(footer.locator('a[href^="http"], a[href^="mailto:"]')).toHaveCount(0);
  await expect(footer).toContainText(`© ${new Date().getFullYear()} Copa Junge`);
  const sponsors = footer.getByTestId("footer-sponsors");
  await expect(sponsors.getByRole("img", { name: "ClansBR" })).toBeVisible();
  await expect(sponsors.getByRole("img", { name: "Flabicar Veículos" })).toBeVisible();
  await expect(sponsors.locator("a")).toHaveCount(0);
  await expect(page.locator("#cj7-sponsors:visible")).toHaveCount(0);
  // Ícones Icons8 servidos.
  for (const n of ["calendar", "leaderboard", "shuffle", "help"]) expect((await request.get(`/assets/icons8/${n}.png`)).status()).toBe(200);
  // CTA abre o modal compartilhado.
  await footer.getByTestId("footer-login").click();
  await expectAuthModal(page);
});

test("footer mobile: acordeões de 56px, bottom bar não cobre a linha legal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?season=COPA_JUNGE_7");
  await settle(page, 1500);
  const footer = page.getByTestId("site-footer");
  const nav = footer.getByTestId("footer-nav-mobile");
  await nav.scrollIntoViewIfNeeded();
  await expect(footer.getByTestId("footer-nav-desktop")).toBeHidden();
  const triggers = nav.locator("button[aria-expanded]");
  await expect(triggers).toHaveCount(4);
  for (const t of await triggers.all()) {
    await expect(t).toHaveAttribute("aria-expanded", "false");
    expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  }
  const jogue = nav.getByRole("button", { name: "Jogue junto" });
  await jogue.click();
  await expect(jogue).toHaveAttribute("aria-expanded", "true");
  const panel = page.locator(`#${await jogue.getAttribute("aria-controls")}`);
  const link = panel.getByRole("link", { name: /^Pick'em/ });
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  const cta = footer.getByTestId("footer-login");
  expect((await cta.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await page.waitForTimeout(500); // fim da animação do acordeão (180ms)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  const legal = (await footer.getByText(/© \d{4} Copa Junge/).boundingBox())!;
  const bar = (await page.locator(".cj-bottom-nav").boundingBox())!;
  expect(legal.y + legal.height).toBeLessThanOrEqual(bar.y);
});
