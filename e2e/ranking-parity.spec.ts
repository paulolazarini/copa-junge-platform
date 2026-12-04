import { test, expect, type Page } from "@playwright/test";

// Somente leitura: a "Classificação geral de jogadores" da Home deve exibir exatamente
// os mesmos números da tabela de /stats?season=COPA_JUNGE_7 (ordem padrão).
async function cells(page: Page, rowSel: string) {
  return page.locator(rowSel).evaluateAll((trs) => trs.map((tr) => {
    const name = (tr.querySelector("th a") as HTMLElement | null)?.innerText.trim() || "";
    const nums = [...tr.querySelectorAll("td[data-metric]")].map((td) => (td as HTMLElement).innerText.trim());
    return [name, ...nums].join("|");
  }));
}

test("Home ranking = /stats?season=COPA_JUNGE_7", async ({ page }) => {
  await page.goto("/stats?season=COPA_JUNGE_7&view=table");
  await expect(page.locator(".stats-table tbody tr:not(.stats-detail)")).toHaveCount(30, { timeout: 30_000 });
  await page.waitForTimeout(1500); // overlay Rating Léo
  const stats = await cells(page, ".stats-table tbody tr:not(.stats-detail)");
  await page.goto("/");
  const home = page.locator('[data-testid="home-cj7-ranking"] tbody tr');
  await expect(home).toHaveCount(30, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  expect(await cells(page, '[data-testid="home-cj7-ranking"] tbody tr')).toEqual(stats);
});
