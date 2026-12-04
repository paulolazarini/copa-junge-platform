import { expect, test } from "@playwright/test";
import { expectClean, guard } from "./helpers";

test("/partidas mostra resultados reais (r1-1 com placar e mapas) e rodadas futuras agendadas", async ({ page }) => {
  const g = guard(page);
  await page.goto("/partidas");
  const root = page.getByTestId("partidas-real");
  await expect(root).toBeVisible({ timeout: 30_000 });
  const r11 = root.locator('[data-match-id="r1-1"]');
  await expect(r11).toContainText(/\d–\d/);
  await expect(r11).toContainText("Encerrada");
  await expect(root.locator('[data-match-id="r5-3"]')).toContainText("Agendada");
  await expect(root.getByText("Assistir VOD")).toHaveCount(0);
  expectClean(g);
});

test("/partidas trata mock_fallback como indisponível, não como vazio válido", async ({ page }) => {
  await page.route("**/*", (route) => ["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.fallback() : route.abort());
  await page.route("https://www.statscj.com/api/clips/matches**", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ source: "mock_fallback", season: "COPA_JUNGE_7", matches: [] }),
  }));
  await page.goto("/partidas");
  const clips = page.getByTestId("partidas-clips");
  await expect(clips.getByText("Clipes indisponíveis no momento.")).toBeVisible();
  await expect(clips.getByText("Nenhum clipe associado aos confrontos disponíveis.")).toHaveCount(0);
});
