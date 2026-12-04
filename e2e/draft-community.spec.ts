import { expect, test, type Page } from "@playwright/test";
import { guard } from "./helpers";

const RPC = /\/rest\/v1\/rpc\/cj7_stats(?:\?.*)?$/;

function fixture(mode = "all") {
  const firstCount = mode === "all" ? 4 : mode === "pr" ? 3 : 2;
  return {
    total: 4,
    players: [{ team: 0, player: 0, count: firstCount }, { team: 1, player: 1, count: 2 }],
    formations: [
      ...Array.from({ length: 6 }, (_, team) => ({ team, players: [0, 18, 6, 7], count: team === 0 ? 3 : 2 })),
      { team: 0, players: [1, 19, 8, 9], count: 2 },
      { team: 0, players: [2, 20, 10, 11], count: 1 },
      { team: 1, players: [1, 19, 8, 9], count: 2 },
    ],
  };
}

async function mockCommunityStats(page: Page, requests: Array<{ p_mode?: string; p_user_id?: string }> = []) {
  await page.route(RPC, async (route) => {
    const body = route.request().postDataJSON() as { p_mode?: string; p_user_id?: string };
    requests.push(body);
    expect(["all", "pr", "manual"]).toContain(body.p_mode);
    expect(body).not.toHaveProperty("p_user_id");
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(fixture(body.p_mode)),
    });
  });
}

test("legacy alias renders visible CJ7 community without a legacy dashboard or hydration errors", async ({ page }) => {
  const errors = guard(page);
  await mockCommunityStats(page);

  await page.goto("/?tab=community&season=SEASON_2&ref=qa#captains");

  await expect.soft(page).toHaveURL(/\/draft\?view=community&season=COPA_JUNGE_7&ref=qa#captains$/, { timeout: 5_000 });
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tendências da comunidade" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Dashboard da competição", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Carregando temporadas", { exact: false })).toHaveCount(0);
  await expect(page.locator("header.portal-header")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator('[data-legacy-id="draft"]')).toHaveCount(0);
  await expect(page.locator("header.portal-header").getByText("Tendências da comunidade", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
  await expect(page).toHaveURL(/\/draft\?view=community&season=COPA_JUNGE_7&ref=qa#captains$/);
  expect(errors.consoleErrors.filter((message) => /hydration|exception/i.test(message))).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});

test("internal view control preserves URL state and follows browser history", async ({ page }) => {
  const errors = guard(page);
  await mockCommunityStats(page);
  await page.goto("/draft?view=community&season=COPA_JUNGE_7&ref=qa&x=1#captains");
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();

  await page.getByRole("button", { name: "Simular draft" }).click();
  await expect(page).toHaveURL(/\/draft\?season=COPA_JUNGE_7&ref=qa&x=1#captains$/);
  await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();

  await page.getByRole("button", { name: "Tendências da comunidade" }).click();
  await expect(page).toHaveURL(/\/draft\?season=COPA_JUNGE_7&ref=qa&x=1&view=community#captains$/);
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
  expect(errors.consoleErrors.filter((message) => /hydration|exception/i.test(message))).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});

test("community data, filters, captain detail and anonymous account scope follow the RPC contract", async ({ page }) => {
  const requests: Array<{ p_mode?: string; p_user_id?: string }> = [];
  const errors = guard(page);
  await mockCommunityStats(page, requests);
  await page.goto("/draft?view=community&season=COPA_JUNGE_7");

  await expect(page.getByText("4", { exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-testid="likely-teams-grid"] > article')).toHaveCount(6);
  await expect(page.locator('[data-captain="1"]')).toContainText("Empatado no topo");
  await expect(page.locator('[data-testid="player-frequencies"]')).toContainText("100%");
  await expect(page.locator('[data-testid="player-frequencies"]')).toContainText("0%");
  await expect(page.locator('[data-testid="top-formations"] > article')).toHaveCount(3);

  await page.getByLabel("Capitão").selectOption("1");
  await expect(page.getByRole("heading", { name: "Quem aparece com iAgoLas?" })).toBeVisible();
  await expect(page.locator('[data-testid="likely-teams-grid"] > article')).toHaveCount(6);

  await page.getByLabel("Capitão").selectOption("0");
  await page.getByRole("button", { name: "Sorteio por PR" }).click();
  await expect.poll(() => requests.at(-1)?.p_mode).toBe("pr");
  await expect(page.locator('[data-testid="player-frequencies"]')).toContainText("75%");
  await page.getByRole("button", { name: "Ordem manual" }).click();
  await expect.poll(() => requests.at(-1)?.p_mode).toBe("manual");
  await expect(page.locator('[data-testid="player-frequencies"]')).toContainText("50%");

  const beforeAccount = requests.length;
  await page.getByRole("button", { name: "Minha Conta" }).click();
  await expect(page.locator("#auth-dialog")).toBeVisible();
  expect(requests).toHaveLength(beforeAccount);
  expect(errors.consoleErrors.filter((message) => /hydration|exception/i.test(message))).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});

test("loading, empty and error states never retain percentages", async ({ page }) => {
  let response: "data" | "empty" | "error" = "data";
  await page.route(RPC, async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    if (response === "error") return route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(response === "empty" ? { total: 0, players: [], formations: [] } : fixture()) });
  });
  await page.goto("/draft?view=community&season=COPA_JUNGE_7");
  await expect(page.getByText("Reunindo os palpites...", { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid="player-frequencies"]')).toContainText("100%");

  response = "error";
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(page.getByText("Não foi possível carregar os palpites.", { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid="player-frequencies"]')).toHaveCount(0);

  response = "empty";
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(page.getByText("Seu palpite pode ser o primeiro.", { exact: true })).toBeVisible();
  await expect(page.locator('[data-testid="player-frequencies"]')).toHaveCount(0);
});

test("default draft is visible and hydrated", async ({ page }) => {
  const errors = guard(page);
  await mockCommunityStats(page);

  await page.goto("/draft?season=COPA_JUNGE_7&ref=qa");

  await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
  await expect(page.getByText("6 Capitães · 24 Escolhas", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Iniciar Draft" }).click();
  await expect(page.getByText("Rodada 1 de 4", { exact: true })).toBeVisible();
  await expect(page.getByText("Dashboard da competição", { exact: true })).toHaveCount(0);
  expect(errors.consoleErrors.filter((message) => /hydration|exception/i.test(message))).toEqual([]);
  expect(errors.pageErrors).toEqual([]);
});
