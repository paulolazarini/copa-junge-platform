import { test, expect } from "@playwright/test";
import { settle } from "./helpers";

const RIFA_01 = "10000000-0000-4000-8000-000000000001";

test("Pick'em: rodada passada travada, futuras abertas (CJ-009)", async ({ page }) => {
  await page.goto("/pickem");
  await settle(page, 1500);
  const r = await page.evaluate(async () => {
    const src = "/modules/pickem-core.mjs";
    const core = await import(/* webpackIgnore: true */ src);
    const now = Date.now();
    const rounds = [1, 2, 3, 4, 5].map((n) => ({ n, deadline: core.getRoundDeadline(n), locked: core.isRoundLocked(n) }));
    return { now, rounds };
  });
  for (const round of r.rounds) {
    expect(round.locked, `rodada ${round.n} (${round.deadline})`).toBe(r.now >= Date.parse(round.deadline));
  }
  expect(r.rounds[0].locked, "rodada 1 (18/10) travada").toBe(true);
  expect(r.rounds[4].locked, "rodada 5 aberta").toBe(false);
  await expect(page.locator("[data-pickem-react]")).toContainText(/Pick’em CJ7/i);
  await expect(page.locator('[data-pickem-editor] [data-match="r1-1"] [data-pick-option]').first()).toBeDisabled();
});

test("Pastola: mercado com jogadores reais e prazo", async ({ page }) => {
  await page.goto("/fantasy?area=mercado");
  await expect(page.locator("#fantasy-main")).toBeVisible();
  await expect(page.locator("#fantasy-main")).toContainText(/CINCO AO MESMO TEMPO/i);
  await expect(page.locator("#fantasy-main")).not.toContainText("Carregando mercado CJ7…", { timeout: 30_000 });
});

test("Rifas: rifa #01 com 70 números e histórico de sorteio", async ({ page }) => {
  await page.goto(`/rifas?id=${RIFA_01}`);
  await expect(page.locator(".raffle-num-cell")).toHaveCount(70, { timeout: 30_000 });
  await expect(page.locator("#raffle-pix-box")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/checkout/i);
});

test("Apostuca: lista pública carrega", async ({ page }) => {
  await page.goto("/apostuca");
  await expect(page.locator("#apostuca-list")).not.toContainText("Consultando propostas…", { timeout: 30_000 });
});

test("/v/<poll> inexistente mostra erro amigável", async ({ page }) => {
  await page.goto("/v/e2e-inexistente");
  await expect(page.locator("#poll-error-banner, #poll-title").first()).toBeVisible();
  await expect(page.locator("#poll-main-section")).toContainText(/não encontrada|indispon/i, { timeout: 20_000 });
});

test("Suporte: formulário presente (sem enviar)", async ({ page }) => {
  await page.goto("/suporte");
  await expect(page.locator("#support-description")).toBeVisible();
  await expect(page.locator("#support-files")).toBeAttached();
});

test("Stats / times / ranking / scout / histórico com dados", async ({ page }) => {
  await page.goto("/stats");
  await expect(page.locator("#stats-main")).toContainText(/Stats CJ7/i);
  await page.goto("/times/imb4");
  await expect(page.locator("#cj7-team-page")).not.toBeEmpty({ timeout: 20_000 });
  await page.goto("/ranking-oficial");
  await expect(page.locator("#total-players-val")).not.toHaveText(/^\s*(0|—|-)?\s*$/, { timeout: 20_000 });
  await page.goto("/scout");
  await expect(page.locator("#kpi-total")).not.toHaveText(/^\s*(0|—|-)?\s*$/, { timeout: 20_000 });
  await page.goto("/historico");
  await expect(page.locator("#history-app")).toContainText(/Copa Junge/i, { timeout: 20_000 });
});

test("Match: sala de partida sai do estado de carregamento", async ({ page }) => {
  await page.goto("/match");
  await expect(page.locator("body")).not.toContainText("Carregando sala de partida", { timeout: 25_000 });
});

test("/conta sem login: gate de entrada e recuperação, sem dados privados renderizados", async ({ page }) => {
  // React (CJ-010): a área privada (#account-content, com o toggle de segurança e de e-mails) só é montada com sessão;
  // o recolhimento do painel e o switch são verificados no teste logado.
  await page.goto("/conta");
  await expect(page.locator("#account-gate")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#reset-request-form")).toBeVisible();
  await expect(page.locator("#account-content")).toHaveCount(0);
});

test("/v: QR code só no desktop e só com enquete válida", async ({ page }) => {
  await page.goto("/v/e2e-inexistente");
  await expect(page.locator("#poll-main-section")).toContainText(/não encontrada|indispon/i, { timeout: 20_000 });
  await expect(page.getByTestId("poll-qr")).toHaveCount(0);
  const res = await page.request.get("/api/polls?edition=COPA_JUNGE_7");
  const body = res.ok() ? await res.json().catch(() => null) : null;
  const list = (body?.polls || body?.data || body || []) as Array<{ slug?: string; code?: string; id?: string; status?: string }>;
  const open = Array.isArray(list) ? list.find((p) => p.slug || p.code || p.id) : null;
  test.skip(!open, "nenhuma enquete pública para conferir o QR");
  await page.goto(`/v/${encodeURIComponent(String(open!.slug || open!.code || open!.id))}`);
  await expect(page.getByTestId("poll-qr")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("poll-qr").locator("svg")).toBeVisible();
});
