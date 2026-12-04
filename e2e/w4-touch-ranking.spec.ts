import { expect, test, type Page } from "@playwright/test";

type RuntimeGuard = { mutations: string[]; statsCJ: string[]; consoleErrors: string[]; devDiagnostics: string[]; pageErrors: string[] };

async function installGuard(page: Page): Promise<RuntimeGuard> {
  const state: RuntimeGuard = { mutations: [], statsCJ: [], consoleErrors: [], devDiagnostics: [], pageErrors: [] };
  page.on("console", message => {
    if (message.type() !== "error") return;
    if (message.text() === "useInsertionEffect must not schedule updates.") {
      state.devDiagnostics.push(message.text());
      return;
    }
    const url = message.location().url;
    if (/\/(scout-cj7|scripts\/all-seasons-consolidated)\.json$/.test(url) || url.startsWith("https://www.statscj.com/")) return;
    state.consoleErrors.push(message.text());
  });
  page.on("pageerror", error => state.pageErrors.push(error.message));
  await page.route("**/*", route => {
    const method = route.request().method();
    if (["GET", "HEAD", "OPTIONS"].includes(method)) return route.fallback();
    state.mutations.push(`${method} ${route.request().url()}`);
    return route.abort();
  });
  await page.route("**/__nextjs_original-stack-frames", route => route.fulfill({ status: 204, body: "" }));
  await page.route("https://www.statscj.com/**", route => {
    state.statsCJ.push(route.request().url());
    return route.abort();
  });
  return state;
}

function expectClean(guard: RuntimeGuard) {
  expect(guard.mutations, "nenhuma mutação de rede").toEqual([]);
  expect(guard.consoleErrors, "console limpo").toEqual([]);
  expect(guard.devDiagnostics.every(message => message === "useInsertionEffect must not schedule updates."), "somente diagnóstico literal conhecido do next dev").toBe(true);
  expect(guard.pageErrors, "sem pageerror").toEqual([]);
}

async function expectTargets(locator: ReturnType<Page["locator"]>) {
  const boxes = await locator.evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return { label: element.textContent?.trim(), width: box.width, height: box.height };
  }));
  expect(boxes.length).toBeGreaterThan(0);
  expect(boxes.filter(box => box.width < 44 || box.height < 44)).toEqual([]);
}

async function expectNoDocumentOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

test("Scout em 390px oferece os controles apontados com 44px e teclado", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const guard = await installGuard(page);
  await page.goto("/scout");
  await expect(page.locator("#players-container .player-card")).toHaveCount(30);

  await expectTargets(page.locator("#pote-filters button, #archetype-filters button, #map-filters button, #timeframe-selector button, .player-card button").filter({ hasText: /Comparar 1v1|No Duelo|Todos|Capitães|Pote|Entry|Star|Clutcher|Suporte|Rifler|Mapa|Mirage|Inferno|Nuke|Ancient|Anubis|Dust II|Cache|Meses|Ano/ }));
  const captains = page.getByRole("button", { name: /Capitães \(6\)/ });
  await captains.focus();
  await page.keyboard.press("Enter");
  await expect(captains).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#players-container .player-card")).toHaveCount(6);
  await expect(captains.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");

  const threeMonths = page.locator('#timeframe-selector button[data-timeframe="3m"]');
  await threeMonths.focus();
  await page.keyboard.press("Space");
  await expect(threeMonths).toHaveAttribute("aria-pressed", "true");
  const compare = page.locator(".player-card").first().locator("button[aria-pressed]");
  await compare.focus();
  await page.keyboard.press("Enter");
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await expectNoDocumentOverflow(page);
  expect(guard.statsCJ).toEqual([]);
  expectClean(guard);
});

test("Power Ranking canônico preserva dados, touch targets e ordenação", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const guard = await installGuard(page);
  await page.goto("/ranking-oficial");
  const root = page.locator("[data-ranking-react]");
  await expect(root).toHaveAttribute("data-ranking-source", "canonical");
  await expect(page.locator("#pr-tbody tr")).toHaveCount(30);
  await expect(page.locator("#top-pr-player")).toHaveText("rhandreco");
  await expect(page.getByText("Homologado ✓", { exact: true })).toBeVisible();
  await expect(page.getByText("Auditado com histórico de 5 edições", { exact: true })).toBeVisible();
  await expectTargets(root.locator('button[aria-pressed], button[data-sort-col]'));

  const adr = page.locator('button[data-sort-col="adr"]');
  await adr.focus();
  await page.keyboard.press("Enter");
  await expect(adr.locator("xpath=..")).toHaveAttribute("aria-sort", "descending");
  await page.keyboard.press("Enter");
  await expect(adr.locator("xpath=..")).toHaveAttribute("aria-sort", "ascending");
  await expect(adr.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await expectNoDocumentOverflow(page);
  expect(guard.statsCJ).toEqual([]);
  expectClean(guard);
});

test("Power Ranking sem consolidado mostra CJ7 parcial e nenhum histórico sintético", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const guard = await installGuard(page);
  await page.route("**/scripts/all-seasons-consolidated.json", route => route.fulfill({ status: 404, body: "missing" }));
  await page.goto("/ranking-oficial");
  await expect(page.locator("[data-ranking-react]")).toHaveAttribute("data-ranking-source", "cj7-partial");
  await expect(page.locator("#pr-tbody tr")).toHaveCount(30);
  await expect(page.locator("#top-pr-player")).toHaveText("rhandreco");
  await expect(page.getByText("CJ7 parcial", { exact: true })).toBeVisible();
  await expect(page.getByText("Histórico indisponível", { exact: true })).toHaveCount(30);
  await expect(page.getByText("Homologado ✓", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/histórico de 5 edições/i)).toHaveCount(0);
  await expectNoDocumentOverflow(page);
  expect(guard.statsCJ).toEqual([]);
  expectClean(guard);
});

test("fallback de quatro atletas é amostra local e nunca parece homologado", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const guard = await installGuard(page);
  await page.route("**/scout-cj7.json", route => route.fulfill({ status: 404, body: "missing" }));
  await page.route("**/scripts/all-seasons-consolidated.json", route => route.fulfill({ status: 404, body: "missing" }));
  await page.goto("/ranking-oficial");
  await expect(page.locator("[data-ranking-react]")).toHaveAttribute("data-ranking-source", "sample");
  await expect(page.locator("#pr-tbody tr")).toHaveCount(4);
  await expect(page.locator("#top-pr-player")).toHaveText("LEON1D4S");
  await expect(page.getByText("Amostra local", { exact: true })).toBeVisible();
  await expect(page.getByText("Histórico indisponível", { exact: true })).toHaveCount(4);
  await expect(page.getByText("Homologado ✓", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/30 participantes homologados|histórico de 5 edições/i)).toHaveCount(0);
  await expect(page.getByText("Líder da fonte disponível", { exact: true })).toBeVisible();
  await expectNoDocumentOverflow(page);
  expect(guard.statsCJ.some(url => url.includes("/api/faceit/hub-stats"))).toBe(true);
  expectClean(guard);
});

test("Scout e Power Ranking não criam overflow nos limites 320, 768 e 1440", async ({ page }) => {
  const guard = await installGuard(page);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    for (const path of ["/scout", "/ranking-oficial"]) {
      await page.goto(path);
      await expect(page.locator(path === "/scout" ? "#players-container" : "[data-ranking-react]")).toBeVisible();
      await expectNoDocumentOverflow(page);
    }
  }
  expect(guard.statsCJ).toEqual([]);
  expectClean(guard);
});
