import { test, expect } from "@playwright/test";
import { settle } from "./helpers";

for (const path of ["/", "/fantasy", "/rifas", "/stats"]) {
  test(`header ${path}: Draft em "Outros" e botão "Copa Junge" escondido`, async ({ page }) => {
    await page.goto(path);
    await settle(page, 1500);
    // Páginas que exigem login (Pastola) abrem o modal sozinhas: fecha para testar o header.
    if (await page.locator("#auth-dialog[open]").count()) await page.keyboard.press("Escape");
    const header = page.locator("header.portal-header:visible").first();
    await expect(header).toBeVisible();
    // Seletor de contexto CJ League / Copa Junge fica oculto.
    const contextButtons = header.locator('[data-competition-context="tournament"]');
    for (const b of await contextButtons.all()) await expect(b).toBeHidden();
    // Menu "Outros" contém o Simulador (draft).
    const outros = header.locator(".portal-menu-toggle", { hasText: "Outros" }).first();
    await expect(outros).toBeVisible();
    await outros.click();
    const panelId = await outros.getAttribute("aria-controls");
    const panel = panelId ? page.locator(`#${panelId}`) : header.locator(".portal-menu-panel:visible").first();
    await expect(panel.locator('[data-portal-tab="draft"], a[href="/draft"]').first()).toBeVisible();
    // "Drafter" é só texto, como os demais itens de "Outros".
    await expect(panel.locator('[data-portal-tab="draft"] .cj-icon')).toHaveCount(0);
  });
}

for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "mobile", width: 390, height: 844 }]) {
  for (const path of ["/", "/stats", "/historico", "/rifas"]) {
    test(`header ${path} (${vp.name}): sem pill de status, sem ponto do seletor, "Mais" com chevron inline`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(path);
      await settle(page, 1500);
      if (await page.locator("#auth-dialog[open]").count()) await page.keyboard.press("Escape");
      const header = page.locator("header.portal-header").first();
      await expect(header).toBeVisible();
      await expect(header.locator("#portal-season-status, .portal-status")).toHaveCount(0);
      await expect(header.getByText("Em andamento", { exact: true })).toHaveCount(0);
      for (const s of await header.locator(".portal-context-switcher").all()) {
        expect(await s.locator(".portal-context-option:visible").count()).toBeGreaterThan(0);
      }
      const mais = header.locator(".portal-utilities .portal-menu-toggle", { hasText: "Mais" }).first();
      if (await mais.isVisible()) {
        const label = await mais.evaluate(el => {
          const r = document.createRange(); r.selectNodeContents(el.firstChild!); return r.getBoundingClientRect().toJSON();
        });
        const chev = await mais.locator(".portal-menu-chevron").boundingBox();
        expect(chev).not.toBeNull();
        expect(chev!.x).toBeGreaterThanOrEqual(label.right - 1);
        expect(Math.abs((chev!.y + chev!.height / 2) - (label.top + label.height / 2))).toBeLessThanOrEqual(3);
      }
    });
  }
}

test("menu Mais: todos os itens com ícone Icons8", async ({ page }) => {
  await page.goto("/");
  await settle(page, 1500);
  const mais = page.locator("header.portal-header .portal-utilities .portal-menu-toggle", { hasText: "Mais" }).first();
  await mais.click();
  const items = page.locator("#portal-more-menu .portal-menu-item:visible");
  expect(await items.count()).toBeGreaterThan(3);
  for (const item of await items.all()) await expect(item.locator(".cj-icon.portal-mask-icon")).toHaveCount(1);
});
