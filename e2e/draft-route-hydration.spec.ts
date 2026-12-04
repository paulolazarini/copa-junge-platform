import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

const RPC = /\/rest\/v1\/rpc\/cj7_stats(?:\?.*)?$/;
const VIEWPORTS = [{ name: "desktop", width: 1440, height: 1000 }, { name: "mobile", width: 390, height: 844 }] as const;

function captureRuntime(page: Page) {
  const hydration: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (["error", "warning"].includes(message.type()) && /hydration|hydrated|did not match/i.test(message.text())) hydration.push(message.text());
  });
  page.on("pageerror", error => pageErrors.push(error.message));
  return { hydration, pageErrors };
}

async function mockEmptyStats(page: Page) {
  await page.route(RPC, route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ total: 0, players: [], formations: [] }) }));
}

async function expectDraftActiveState(page: Page) {
  const footerDraftLinks = page.locator('[data-testid="site-footer"] a[href="/draft"]');
  await expect(footerDraftLinks).toHaveCount(1);
  await expect(footerDraftLinks).toHaveAttribute("aria-current", "page");
  await expect(page.locator('.cj-bottom-nav__item[href="/"]')).not.toHaveAttribute("aria-current", "page");
  await expect(page.locator('.cj-bottom-nav__item[href="/"]')).not.toHaveClass(/is-active/);
  await expect(page.getByTestId("bottom-more")).toHaveClass(/is-active/);
}

test("alias destination winning before hydration keeps the shared shell deterministic", async ({ page }) => {
  const runtime = captureRuntime(page);
  await page.addInitScript(() => {
    if (new URLSearchParams(location.search).get("tab") === "community") {
      history.replaceState(null, "", "/draft?view=community&season=COPA_JUNGE_7&ref=hydration#captains");
    }
  });
  await page.goto("/?tab=community&season=SEASON_2&ref=hydration#captains");
  await page.waitForLoadState("networkidle");
  expect(runtime).toEqual({ hydration: [], pageErrors: [] });
});

test("direct Draft and reload hydrate with stable active navigation", async ({ page }) => {
  const runtime = captureRuntime(page);
  await page.setViewportSize(VIEWPORTS[0]);
  await page.goto("/draft?season=COPA_JUNGE_7&ref=hydration");
  await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
  await expectDraftActiveState(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
  await expectDraftActiveState(page);
  expect(runtime).toEqual({ hydration: [], pageErrors: [] });
});

for (const viewport of VIEWPORTS) {
  test(`Community alias and history hydrate cleanly at ${viewport.name}`, async ({ page }) => {
    const runtime = captureRuntime(page);
    await page.setViewportSize(viewport);
    await mockEmptyStats(page);
    await page.goto("/?tab=community&season=SEASON_2&ref=hydration#captains");
    await expect(page).toHaveURL(/\/draft\?view=community&season=COPA_JUNGE_7&ref=hydration#captains$/);
    await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
    await expectDraftActiveState(page);
    await page.getByRole("button", { name: "Simular draft" }).click();
    await expect(page).not.toHaveURL(/view=community/);
    await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
    await page.getByRole("button", { name: "Tendências da comunidade" }).click();
    await expect(page).toHaveURL(/view=community/);
    await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Sala de Draft Interativa" })).toBeVisible();
    await expectDraftActiveState(page);
    await page.goForward();
    await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
    await expectDraftActiveState(page);
    expect(runtime).toEqual({ hydration: [], pageErrors: [] });
  });

  test(`hidden /v route has no initial or hydrated footer/bottom frame at ${viewport.name}`, async ({ page }) => {
    const runtime = captureRuntime(page);
    await page.setViewportSize(viewport);
    const response = await page.goto("/v");
    const serverHtml = await response?.text();
    expect(serverHtml).not.toContain("cj-site-footer");
    expect(serverHtml).not.toContain("cj-bottom-nav");
    await expect(page.locator('[data-testid="site-footer"]')).toHaveCount(0);
    await expect(page.locator(".cj-bottom-nav")).toHaveCount(0);
    expect(runtime).toEqual({ hydration: [], pageErrors: [] });
  });
}

