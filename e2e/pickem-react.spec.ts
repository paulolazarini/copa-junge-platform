import { expect, test } from "@playwright/test";
import { expectClean, guard } from "./helpers";

// Pick'em React (somente leitura): abas e ranking iguais à produção (www.copajunge.games). Nenhum clique salva nada.
test("Pick'em React: abas Meus palpites/Ranking e ranking no mesmo lugar e regra da produção", async ({ page }) => {
  const g = guard(page);
  await page.goto("/pickem");
  const root = page.locator("[data-pickem-react]");
  await expect(root).toBeVisible({ timeout: 30_000 });
  await expect(root.getByRole("tab")).toHaveText(["Meus palpites", "Ranking"]);
  await root.getByRole("tab", { name: "Ranking" }).click();
  const table = root.locator("[data-pickem-ranking]");
  const gate = root.locator("[data-pickem-ranking-gate]");
  await expect(table.or(gate)).toBeVisible({ timeout: 30_000 });
  if (await gate.count()) await expect(gate).toHaveText("O ranking estará disponível após o fechamento dos palpites da fase de grupos.");
  else await expect(table.locator("thead th")).toHaveText(["Participante", "Acertos", "Classificados previstos", "Campeão previsto", "Previsão completa"]);
  await expect(root).not.toContainText(/Pastola|mercado/i);
  expectClean(g);
});

// Anúncio de fechamento no padrão antigo da produção, sem citar Pastola/mercado.
test("Pick'em React: anúncio 'Fechamento das escolhas' com contagem regressiva", async ({ page }) => {
  const g = guard(page);
  await page.goto("/pickem");
  const box = page.locator("[data-pickem-deadline]");
  await expect(box).toBeVisible({ timeout: 30_000 });
  await expect(box).toContainText(/Fechamento das escolhas/i);
  await expect(box).toContainText(/Rodada \d fecha em breve|Pick’ems bloqueados/);
  await expect(box.locator("[data-pickem-countdown] strong")).toHaveText(/^\d{2}d \d{2}h \d{2}m \d{2}s$/);
  await expect(box).not.toContainText(/Pastola|mercado/i);
  expectClean(g);
});

// Contenção: nenhuma opção (ex.: "GNUS GLADIATORS") vaza do card, em desktop e mobile.
for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`Pick'em React: opções contidas no card · ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto("/pickem");
    const cards = page.locator("[data-pickem-editor] [data-match]");
    await expect(cards.first()).toBeVisible({ timeout: 30_000 });
    const bad = await cards.evaluateAll((els) => els.flatMap((card) => {
      const c = card.getBoundingClientRect();
      return [...card.querySelectorAll("[data-pick-option]")].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < c.left - 0.5 || r.right > c.right + 0.5 || b.scrollWidth > b.clientWidth + 1;
      }).map((b) => `${card.getAttribute("data-match")}:${b.getAttribute("title")}`);
    }));
    expect(bad).toEqual([]);
  });
}

// Edição React (CJ-010 parte 2) sem escrita: deslogado, tocar num time de rodada aberta abre o modal compartilhado;
// rodada encerrada fica desabilitada; nada é salvo.
test("Pick'em React edição: rodada encerrada travada e login exigido ao tocar num time", async ({ page }) => {
  const g = guard(page);
  await page.goto("/pickem");
  const editor = page.locator("[data-pickem-editor]");
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await expect(editor.locator('[data-match="r1-1"] [data-pick-option]').first()).toBeDisabled();
  const open = editor.locator('[data-match^="r5-"] [data-pick-option]:not([aria-disabled])').first();
  if (await open.count()) {
    await open.click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
  }
  await expect(editor.locator("[data-pickem-save]").first()).toBeAttached();
  expectClean(g);
});
