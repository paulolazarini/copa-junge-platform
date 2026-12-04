import { test, expect, type Page } from "@playwright/test";
import { mockLineupIfMissing } from "./pastola-lineup-mock";

/**
 * Fluxos logados com a conta de validação (credenciais só via env: CJ_TEST_EMAIL / CJ_TEST_PASSWORD).
 * O preview grava no banco de produção, então aqui:
 *   - nunca trocamos e-mail/senha, não votamos, não criamos rifa/proposta, não mexemos na FACEIT;
 *   - Pick'em e Pastola só abrem e conferem o estado salvo (sem salvar);
 *   - o único teste que escreve (toggle de e-mails) só roda com E2E_ALLOW_WRITES=1 e devolve o valor original.
 * Traces/screenshots desligados para as credenciais nunca irem para artefatos.
 */
const EMAIL = process.env.CJ_TEST_EMAIL;
const PASSWORD = process.env.CJ_TEST_PASSWORD;
const WRITES = process.env.E2E_ALLOW_WRITES === "1";

test.skip(!EMAIL || !PASSWORD, "CJ_TEST_EMAIL/CJ_TEST_PASSWORD ausentes: testes logados desativados");
test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ mode: "serial" });

async function login(page: Page) {
  await page.goto("/conta");
  const dialog = page.locator("#auth-dialog[open]");
  await page.waitForLoadState("networkidle").catch(() => {});
  await dialog.waitFor({ timeout: 6000 }).catch(() => {});
  if (!(await dialog.count())) await page.locator('[data-auth-open="login"]:visible').first().click();
  await expect(dialog).toBeVisible();
  await dialog.locator("#auth-email").fill(EMAIL!);
  await dialog.locator("#auth-password").fill(PASSWORD!);
  await dialog.locator("#auth-submit-btn").click();
  await expect(page.locator("#account-content")).toBeVisible({ timeout: 30_000 });
}

test("conta: login, perfil, e-mail/senha recolhidos e logout", async ({ page }) => {
  await login(page);
  await expect(page.locator("#account-gate")).toBeHidden();
  const toggle = page.locator("#security-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#security-panel")).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#email-form")).toBeVisible();
  await expect(page.locator("#password-form")).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#security-panel")).toBeHidden();
  // Preferência de e-mails: carregou (ativa) ou informa que o banco ainda não tem a tabela.
  await expect(page.locator("#marketing-email-status")).not.toHaveText("Consultando preferência…", { timeout: 20_000 });

  await page.locator("#account-signout").click();
  await expect(page.locator("#account-gate")).toBeVisible({ timeout: 20_000 });
});

test("conta: toggle 'Receber e-mails do Copa Junge' grava e volta ao valor original", async ({ page }) => {
  test.skip(!WRITES, "escrita desativada por padrão (E2E_ALLOW_WRITES=1 para habilitar)");
  await login(page);
  const sw = page.locator("#marketing-email-toggle");
  const status = page.locator("#marketing-email-status");
  await expect(status).not.toHaveText("Consultando preferência…", { timeout: 20_000 });
  test.skip(await sw.isDisabled(), "preferência indisponível (migration user_email_preferences não aplicada)");
  const original = await sw.getAttribute("aria-checked");
  const flipped = original === "true" ? "false" : "true";
  try {
    await sw.click();
    await expect(status).toContainText("Preferência salva", { timeout: 20_000 });
    await expect(sw).toHaveAttribute("aria-checked", flipped);
    await page.reload();
    await expect(sw).toHaveAttribute("aria-checked", flipped, { timeout: 20_000 });
  } finally {
    await expect(sw).toBeEnabled({ timeout: 20_000 });
    if ((await sw.getAttribute("aria-checked")) !== original) {
      await sw.click();
      await expect(status).toContainText("Preferência salva", { timeout: 20_000 });
    }
    await expect(sw).toHaveAttribute("aria-checked", original!);
  }
});

test("Pick'em e Pastola logados: só leitura do estado salvo", async ({ page }) => {
  await login(page);
  await page.goto("/pickem");
  // Editor React (CJ-010 parte 2): conta logada, sem contexto de login; status do salvamento carregado. Nada é salvo.
  const editor = page.locator("[data-pickem-editor]");
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await expect(editor.getByRole("note")).toHaveCount(0, { timeout: 30_000 });
  await expect(editor.locator("[data-pickem-status]")).not.toBeEmpty({ timeout: 30_000 });
  const react = page.locator("[data-pickem-react]");
  await expect(react.getByRole("tablist", { name: "Visualização do Pick’em" }).getByRole("tab")).toHaveText(["Meus palpites", "Ranking"]);
  await expect(editor.locator('[data-match] [data-pick-option]').first()).toBeVisible({ timeout: 30_000 });
  await expect(editor.locator("[data-pickem-save]").first()).toBeAttached(); // presente, nunca clicado (sem escrita)
  await page.goto("/fantasy");
  await expect(page.locator("#fantasy-main")).toBeVisible();
  await expect(page.locator("#fantasy-entry [data-action=login]")).toHaveCount(0, { timeout: 30_000 });
});

test("pastola logado: campinho com fotos dos jogadores carregadas (só leitura)", async ({ page }) => {
  await login(page);
  await mockLineupIfMissing(page);
  await page.goto("/fantasy?season=COPA_JUNGE_7&area=time");
  const pitch = page.getByTestId("pastola-pitch");
  await expect(pitch).toBeVisible({ timeout: 30_000 });
  await expect(pitch.locator(".fantasy-pitch-node")).toHaveCount(5);
  const avatars = pitch.locator("img.fantasy-pitch-avatar");
  test.skip((await avatars.count()) === 0, "conta de teste sem atletas escalados");
  for (const img of await avatars.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
  }
  const srcs = await avatars.evaluateAll((els) => els.map((el) => (el as HTMLImageElement).currentSrc));
  expect(srcs.some((s) => s.includes("/assets/players/cj7-user-photos/"))).toBe(true);
  await expect(pitch.locator(".fantasy-pitch-armband")).toHaveCount(1);
  await expect(pitch.locator(".fantasy-pitch-price .fantasy-pastuca-coin").first()).toBeVisible();
  await expect(page.getByTestId("pastola-wallet")).toBeVisible();
  // Alvos ≥44px nas ações do campinho (só mede, não clica em nada que grave).
  for (const b of await pitch.locator(".fantasy-pitch-actions button:visible, .fantasy-pitch-more summary").all()) {
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // "Trocar" só navega para o mercado com contexto (nenhuma RPC de escrita).
  const swap = pitch.locator('[data-action="swap"]:enabled').first();
  if (await swap.count()) {
    await swap.click();
    await expect(page.getByTestId("pastola-market-context")).toContainText("Trocando");
  }
});

test("home hub logado: cards Meus Pick'ems e Meu Pastola (só leitura)", async ({ page }) => {
  await login(page);
  await page.goto("/");
  const pick = page.getByTestId("hub-pickem");
  const pas = page.getByTestId("hub-pastola");
  await expect(pick.locator('[data-testid="hub-pickem-list"], [data-testid="hub-pickem-empty"]').first()).toBeVisible({ timeout: 30_000 });
  await expect(pas.locator('[data-testid="hub-pastola-pitch"], [data-testid="hub-pastola-empty"]').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("hub-pickem-teaser")).toHaveCount(0);
  await expect(pick.locator('a[href="/pickem"]')).toBeVisible();
  await expect(pas.locator('a[href^="/fantasy"]')).toBeVisible();
});
