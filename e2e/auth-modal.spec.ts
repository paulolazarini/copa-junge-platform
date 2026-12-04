import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { expectAuthModal, settle } from "./helpers";

const R2_VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
] as const;

function captureRuntimeProblems(page: Page) {
  const consoleErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
    if (message.type() === "warning") consoleWarnings.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  return { consoleErrors, consoleWarnings, pageErrors };
}

async function expectCleanRuntime(problems: ReturnType<typeof captureRuntimeProblems>) {
  expect(problems.pageErrors, "pageerror").toEqual([]);
  expect(problems.consoleErrors, "console errors").toEqual([]);
  expect(problems.consoleWarnings.filter((message) => !/detected as the Largest Contentful Paint \(LCP\)/i.test(message)), "unexpected console warnings").toEqual([]);
  expect([...problems.pageErrors, ...problems.consoleErrors, ...problems.consoleWarnings].filter((message) => /hydrated|hydration|did not match/i.test(message)), "hydration regressions").toEqual([]);
}

async function expectFocusInsideDialog(page: Page) {
  await expect.poll(() => page.evaluate(() => document.querySelector("#auth-dialog")?.contains(document.activeElement) ?? false)).toBe(true);
}

type FocusProbeEntry = {
  phase: string;
  time: number;
  dialogOpen: boolean;
  active: FocusProbeElement;
  target?: FocusProbeElement;
  candidates: FocusProbeElement[];
};

type FocusProbeElement = {
  tag: string;
  id: string;
  text: string;
  authOpen: string | null;
  connected: boolean;
  visible: boolean;
  inDialog: boolean;
};

async function armNaturalFocusProbe(page: Page) {
  await page.addInitScript(() => {
    localStorage.removeItem("cj7_supabase_auth_session");
    const target = window as typeof window & { __r21FocusTimeline?: FocusProbeEntry[] };
    const timeline = target.__r21FocusTimeline = [];
    const describe = (element: Element | null): FocusProbeElement => {
      const html = element instanceof HTMLElement ? element : null;
      const style = html ? getComputedStyle(html) : null;
      return {
        tag: element?.tagName || "",
        id: html?.id || "",
        text: html?.innerText?.trim().replace(/\s+/g, " ").slice(0, 80) || "",
        authOpen: html?.getAttribute("data-auth-open") ?? null,
        connected: Boolean(html?.isConnected),
        visible: Boolean(html && !html.hidden && html.getClientRects().length && style?.visibility !== "hidden" && style?.display !== "none"),
        inDialog: Boolean(html?.closest("#auth-dialog")),
      };
    };
    const snapshot = (phase: string, focusTarget?: Element | null) => timeline.push({
      phase,
      time: performance.now(),
      dialogOpen: Boolean((document.querySelector("#auth-dialog") as HTMLDialogElement | null)?.open),
      active: describe(document.activeElement),
      ...(focusTarget ? { target: describe(focusTarget) } : {}),
      candidates: [...document.querySelectorAll("[data-auth-open], #auth-nav-btn")].map(describe),
    });
    document.addEventListener("focusin", (event) => snapshot("focusin", event.target as Element));
    document.addEventListener("focusout", (event) => snapshot("focusout", event.target as Element));
    document.addEventListener("close", (event) => {
      if ((event.target as Element | null)?.id !== "auth-dialog") return;
      snapshot("close");
      queueMicrotask(() => snapshot("microtask"));
      requestAnimationFrame(() => {
        snapshot("rAF1");
        requestAnimationFrame(() => {
          snapshot("rAF2");
          requestAnimationFrame(() => {
            snapshot("rAF3");
            requestAnimationFrame(() => snapshot("rAF4"));
          });
        });
      });
    }, true);
  });
}

async function runNaturalAccountClose(page: Page, closeWith: "Escape" | "Fechar", testInfo: TestInfo) {
  await armNaturalFocusProbe(page);
  await page.goto("/conta");
  const dialog = page.getByRole("dialog", { name: "Entrar na Conta" });
  await expect(dialog).toBeVisible();
  await expect(page.locator("#auth-dialog")).toHaveCount(1);
  await expect(page.locator("#auth-email")).toBeFocused();

  if (closeWith === "Escape") await page.keyboard.press("Escape");
  else await page.getByRole("button", { name: "Fechar" }).click();

  await expect(dialog).not.toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))));
  const timeline = await page.evaluate(() => (window as typeof window & { __r21FocusTimeline?: FocusProbeEntry[] }).__r21FocusTimeline || []);
  await testInfo.attach("focus-timeline", { body: JSON.stringify(timeline, null, 2), contentType: "application/json" });

  const final = timeline.findLast((entry) => entry.phase === "rAF4");
  expect(final, "timeline deve alcançar rAF4").toBeDefined();
  expect(final?.active, "foco final deve estar conectado, visível e fora do modal").toMatchObject({ connected: true, visible: true, inDialog: false });
  expect(final?.active, "fallback lógico da conta").toMatchObject({ tag: "BUTTON", authOpen: "login", text: "Entrar ou criar conta" });
}

test("R2.1 autoopen natural /conta restaura foco após Escape em 390", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await runNaturalAccountClose(page, "Escape", testInfo);
});

test("R2.1 autoopen natural /conta restaura foco após Fechar em 390", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await runNaturalAccountClose(page, "Fechar", testInfo);
});

test("R2.1 autoopen natural /conta restaura foco após Escape em 1440", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await runNaturalAccountClose(page, "Escape", testInfo);
});

test("R2.1 autoopen natural /conta restaura foco após Fechar em 1440", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await runNaturalAccountClose(page, "Fechar", testInfo);
});

// Ações/páginas que exigem login abrem o modal padrão "Entrar na Conta" (sem logar de fato).
const CASES: { name: string; path: string; click?: string }[] = [
  { name: "header Entrar (Home Next)", path: "/", click: "#auth-nav-btn" },
  { name: "header Entrar (design-system)", path: "/design-system", click: "#auth-nav-btn" },
  { name: "Pick'em · tocar num time", path: "/pickem", click: "[data-pickem-editor] [role=note] button" },
  { name: "Pastola · Entrar na Conta", path: "/fantasy", click: '[data-testid="footer-login"]' },
  { name: "Rifas · criar rifa", path: "/rifas", click: "#btn-create-raffle" },
  { name: "Apostuca · meu histórico", path: "/apostuca", click: '[data-area="mine"]' },
  { name: "Conta", path: "/conta" },
  { name: "Admin sem login", path: "/admin" },
  { name: "Votação /v/<poll>", path: "/v/e2e-inexistente" },
  { name: "Suporte · Entrar", path: "/suporte", click: "#auth-nav-btn" },
  { name: "Stats · Entrar", path: "/stats", click: "#auth-nav-btn" },
];

for (const c of CASES) {
  test(`modal de login: ${c.name}`, async ({ page }) => {
    await page.goto(c.path);
    await settle(page, 2000);
    if (c.click) {
      const dialogOpen = await page.locator("#auth-dialog[open]").count();
      if (!dialogOpen) await page.locator(c.click).first().click();
    }
    await expectAuthModal(page);
  });
}

test("cadastro: checkbox de e-mails do Copa Junge desmarcado por padrão", async ({ page }) => {
  await page.goto("/conta");
  await settle(page, 2000);
  if (!(await page.locator("#auth-dialog[open]").count())) await page.locator('[data-auth-open="login"]').first().click();
  await expectAuthModal(page);
  await page.locator("#auth-tab-signup").click();
  const cb = page.locator("#auth-marketing-email");
  await expect(cb).toBeVisible();
  await expect(cb).not.toBeChecked();
  await expect(page.locator('label[for="auth-marketing-email"]')).toContainText("Quero receber e-mails do Copa Junge (novidades e lembretes de rodada)");
});

for (const viewport of R2_VIEWPORTS) {
  test(`R2 auth acessível preserva foco e estados em ${viewport.name}`, async ({ page }, testInfo) => {
    const runtime = captureRuntimeProblems(page);
    await page.setViewportSize(viewport);
    await page.goto("/");
    await settle(page, 500);

    const opener = page.locator("#auth-nav-btn");
    await opener.click();
    const dialog = page.locator("#auth-dialog");
    await expect(dialog).toHaveAttribute("role", "dialog");
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(page.getByRole("dialog", { name: "Entrar na Conta" })).toBeVisible();
    await expect(page.locator("#auth-email")).toBeFocused();

    const close = page.getByRole("button", { name: "Fechar" });
    const last = page.locator("#auth-toggle-link");
    await close.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(last).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press(index % 3 === 0 ? "Shift+Tab" : "Tab");
      await expectFocusInsideDialog(page);
    }

    await page.locator("#auth-tab-signup").click();
    await expect(page.getByRole("dialog", { name: "Criar Nova Conta" })).toBeVisible();
    await expect(page.locator("#auth-signup-fields")).toBeVisible();
    await page.locator("#auth-tab-login").click();
    await expect(page.getByRole("dialog", { name: "Entrar na Conta" })).toBeVisible();

    if (viewport.width < 680) {
      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) - viewport.height)).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: testInfo.outputPath(`auth-${viewport.width}.png`) });

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(page.locator("#auth-email")).toBeFocused();
    await page.locator("#auth-forgot-link").click();
    await expect(page).toHaveURL(/\/conta\?forgot=1$/);
    await expect(page.locator("#reset-email")).toBeFocused();

    const recoveryOpener = page.getByRole("button", { name: "Entrar ou criar conta" });
    await recoveryOpener.click();
    await expect(page.getByRole("dialog", { name: "Entrar na Conta" })).toBeVisible();
    await expect(page.locator("#auth-email")).toBeFocused();
    await page.evaluate(() => {
      Object.assign(window, {
        __r2AuthSubmits: 0,
        CJ7AuthSubmit: async () => {
          const target = window as typeof window & { __r2AuthSubmits: number };
          target.__r2AuthSubmits += 1;
          return { message: "Validação local concluída." };
        },
      });
    });
    await page.locator("#auth-email").fill("r2-local@example.test");
    await page.locator("#auth-password").fill("invalid-local-only");
    await page.locator("#auth-submit-btn").click();
    await expect(page.locator("#auth-msg")).toHaveText("Validação local concluída.");
    await expect.poll(() => page.evaluate(() => (window as typeof window & { __r2AuthSubmits: number }).__r2AuthSubmits)).toBe(1);
    await page.getByRole("button", { name: "Fechar" }).click();
    await expect(recoveryOpener).toBeFocused();

    await page.goto("/conta");
    await expect(page.getByRole("dialog", { name: "Entrar na Conta" })).toBeVisible();
    await expect(page.locator("#auth-email")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Entrar ou criar conta" })).toBeFocused();
    await expectCleanRuntime(runtime);
  });
}

test("R2 auth devolve foco à ação protegida Minha Conta", async ({ page }) => {
  const runtime = captureRuntimeProblems(page);
  await page.route("**/rest/v1/rpc/cj7_stats", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ total: 0, players: [], formations: [] }),
  }));
  await page.goto("/draft?view=community&season=COPA_JUNGE_7");
  const opener = page.getByRole("button", { name: "Minha Conta" });
  await expect(opener).toBeVisible();
  await opener.click();
  await expect(page.getByRole("dialog", { name: "Entrar na Conta" })).toBeVisible();
  await expect(page.locator("#auth-email")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await expectCleanRuntime(runtime);
});
