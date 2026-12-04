import { test, expect } from "@playwright/test";

// A Home virou hub: sem faixa de abas legada em nenhuma rota; ?tab=X redireciona.
const STRIP = /Ranking & Pódio|Stats Globais\s+Classificação & Playoffs\s+Partidas & Clipes\s+Pick'em CJ7/i;
const ROUTES = ["/", "/pickem", "/partidas", "/classificacao", "/draft", "/times", "/fantasy", "/rifas", "/conta", "/stats", "/historico", "/scout", "/ranking-oficial", "/apostuca", "/suporte", "/wrapped"];

for (const path of ROUTES) {
  test(`sem faixa de abas legada em ${path}`, async ({ page }) => {
    await page.goto(path, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    const text = await page.locator("main, body").first().innerText();
    expect(text).not.toMatch(STRIP);
    expect(await page.locator('[role="tablist"]:has-text("Partidas & Clipes")').count()).toBe(0);
    // Links legados "/?tab=X" (header/breadcrumbs dos módulos antigos) levam à rota nova ao interagir.
    const tabLinks = await page.locator('a[href^="/?"]').evaluateAll((as) => as
      .filter((a) => (a as HTMLElement).offsetParent && /[?&]tab=/.test(a.getAttribute("href") || ""))
      .map((a) => { a.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return a.getAttribute("href"); })
      .filter((h) => /[?&]tab=/.test(h || "")));
    expect(tabLinks).toEqual([]);
  });
}

const REDIRECTS: [string, RegExp][] = [
  ["pickem", /\/pickem/],
  ["matches", /\/partidas/],
  ["grupos-playoffs", /\/classificacao/],
  ["times", /\/times/],
  ["draft", /\/draft/],
];
for (const [tab, re] of REDIRECTS) {
  test(`?tab=${tab} redireciona`, async ({ page }) => {
    await page.goto(`/?tab=${tab}`, { waitUntil: "load" });
    await expect(page).toHaveURL(re, { timeout: 20_000 });
  });
}

test("?tab=ranking leva à seção Ranking da Home", async ({ page }) => {
  await page.goto("/?tab=ranking", { waitUntil: "load" });
  await expect(page).not.toHaveURL(/[?&]tab=/, { timeout: 20_000 });
  await expect(page.locator("#ranking")).toBeInViewport({ timeout: 20_000 });
});

test("hub deslogado: hero e teasers de Pick'em e Pastola", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByTestId("home-hub")).toBeVisible();
  await expect(page.getByTestId("hub-pickem-teaser")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("hub-pastola-teaser")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#ranking")).toBeAttached();
});

test("header desktop tem Pick'em, Draft e Times como itens principais", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  const nav = page.locator("#portal-primary-navigation");
  await expect(nav.locator('a.portal-tab[href^="/pickem"]')).toBeVisible();
  await expect(nav.locator('a.portal-tab[href="/draft"]')).toBeVisible();
  await expect(nav.locator('[data-portal-tab="times"]').first()).toBeVisible();
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("bottom bar com Pick'em e menu Mais com Draft e Times", async ({ page }) => {
    await page.goto("/", { waitUntil: "load" });
    const bar = page.locator("nav.cj-bottom-nav");
    await expect(bar.locator('a[href="/pickem"]')).toBeVisible();
    await page.getByTestId("bottom-more").click();
    const menu = page.getByTestId("bottom-more-menu");
    await expect(menu.locator('a[href="/draft"]')).toBeVisible();
    await expect(menu.locator('a[href="/times"]')).toBeVisible();
    const box = await menu.locator('a[href="/draft"]').boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});
