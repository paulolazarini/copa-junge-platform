import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { expectClean, guard } from "./helpers";
import {
  applyDraftPick, createDraftState, deriveDraft, encodeLegacySimulation, materializeSimulation,
  setDraftMode, simulationIdToToken, startDraft,
} from "../modules/cj7-draft.mjs";
import type { DraftSimulation } from "../src/lib/draft-simulation-client";

type TransportOptions = { simulation?: DraftSimulation; failSaves?: number };
type TransportState = { posts: DraftSimulation[]; simulationGets: number; unexpectedWrites: string[]; setSimulation: (simulation?: DraftSimulation) => void };

function completedSimulation(id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd"): DraftSimulation {
  let state = startDraft(setDraftMode(createDraftState(), "manual"));
  while (state.picks.length < 24) {
    const draft = deriveDraft(state);
    state = applyDraftPick(state, draft.currentTeam, draft.availablePlayers[0]);
  }
  return materializeSimulation(state, id) as DraftSimulation;
}

const HISTORICAL_V1 = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", version: "cj7-v1", mode: "manual", initial_order: [5, 3, 2, 1, 4, 0],
  picks: [{ team: 5, player: 0 }, { team: 3, player: 1 }, { team: 2, player: 2 }, { team: 1, player: 3 }, { team: 4, player: 4 }, { team: 0, player: 5 }, { team: 0, player: 18 }, { team: 4, player: 19 }, { team: 1, player: 20 }, { team: 2, player: 21 }, { team: 3, player: 22 }, { team: 5, player: 23 }, { team: 0, player: 6 }, { team: 4, player: 7 }, { team: 2, player: 8 }, { team: 1, player: 9 }, { team: 3, player: 10 }, { team: 5, player: 11 }, { team: 1, player: 12 }, { team: 3, player: 13 }, { team: 2, player: 14 }, { team: 0, player: 15 }, { team: 4, player: 16 }, { team: 5, player: 17 }],
} as DraftSimulation;

function runtimeGuard(page: Page, allow: RegExp[] = []) {
  const base = guard(page, allow);
  const warnings: string[] = [];
  page.on("console", message => { if (message.type() === "warning") warnings.push(message.text()); });
  return { base, warnings };
}

async function guardDraftTransport(page: Page, options: TransportOptions = {}): Promise<TransportState> {
  let stored = options.simulation;
  const state: TransportState = { posts: [], simulationGets: 0, unexpectedWrites: [], setSimulation: simulation => { stored = simulation; } };
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    const method = request.method();
    const url = request.url();
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization,apikey,content-type,prefer",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Content-Type": "application/json",
    };
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors, body: "" });
    if (/\/rpc\/cj7_stats(?:\?|$)/.test(url)) return route.fulfill({ headers: cors, body: JSON.stringify({ total: 0, players: [], formations: [] }) });
    if (/\/cj7_simulations(?:\?|$)/.test(url) && method === "POST") {
      const body = request.postDataJSON() as DraftSimulation;
      state.posts.push(body);
      if (state.posts.length <= (options.failSaves ?? 0)) return route.fulfill({ status: 503, headers: cors, body: "{}" });
      stored = body;
      return route.fulfill({ status: 201, headers: cors, body: JSON.stringify([body]) });
    }
    if (/\/cj7_simulations(?:\?|$)/.test(url) && method === "GET") {
      state.simulationGets++;
      return route.fulfill({ headers: cors, body: JSON.stringify(stored ? [stored] : []) });
    }
    if (method !== "GET" && method !== "HEAD") {
      state.unexpectedWrites.push(`${method} ${new URL(url).pathname}`);
      return route.abort("blockedbyclient");
    }
    return route.fulfill({ headers: cors, body: "[]" });
  });
  return state;
}

async function chooseFirstAvailable(page: Page, count: number) {
  for (let index = 0; index < count; index++) await page.locator("[data-draft-player]").first().click();
}

function expectRuntimeClean(runtime: ReturnType<typeof runtimeGuard>, transport: TransportState) {
  expect(transport.unexpectedWrites).toEqual([]);
  expect(runtime.warnings).toEqual([]);
  expectClean(runtime.base);
}

test.beforeEach(async ({ page }) => {
  await page.context().clearCookies();
  await page.addInitScript(() => localStorage.clear());
});

test("manual flow covers 24 unique picks, boundaries, result, Undo and a new UUID", async ({ page }, testInfo: TestInfo) => {
  const runtime = runtimeGuard(page);
  const transport = await guardDraftTransport(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/draft?season=COPA_JUNGE_7");

  await expect(page.getByRole("radio", { name: "Sorteio por PR" })).toBeChecked();
  await page.getByRole("radio", { name: "Ordem manual" }).check();
  const selects = page.locator("select.input[data-draft-order]");
  await expect(selects).toHaveCount(6);
  await selects.first().selectOption("5");
  await expect.poll(() => selects.evaluateAll(elements => elements.map(element => (element as HTMLSelectElement).value))).toEqual(["5", "1", "2", "3", "4", "0"]);
  await page.getByRole("button", { name: "Iniciar Draft" }).click();
  await expect(page.locator('[aria-label="Fila da rodada"] li').first()).toContainText("imb4");

  await chooseFirstAvailable(page, 6);
  await expect(page.getByText("Rodada 2 de 4", { exact: false })).toBeVisible();
  await expect(page.getByRole("region", { name: "Atletas disponíveis" }).getByText("Pote 5", { exact: true }).first()).toBeVisible();
  await chooseFirstAvailable(page, 6);
  await expect(page.getByText("Rodada 3 de 4", { exact: false })).toBeVisible();
  await chooseFirstAvailable(page, 6);
  await expect(page.getByText("Rodada 4 de 4", { exact: false })).toBeVisible();
  await chooseFirstAvailable(page, 6);

  await expect(page.getByRole("heading", { name: "Resultado da simulação" })).toBeVisible();
  await expect(page.locator("[data-draft-result-team]")).toHaveCount(6);
  for (const card of await page.locator("[data-draft-result-team]").all()) await expect(card.locator("li")).toHaveCount(5);
  await expect.poll(() => transport.posts.length).toBe(1);
  expect(new Set(transport.posts[0].picks.map(pick => pick.player)).size).toBe(24);
  expect(transport.posts[0].initial_order).toEqual([5, 1, 2, 3, 4, 0]);
  const firstId = transport.posts[0].id;

  await page.getByRole("button", { name: "Desfazer última escolha" }).click();
  await expect(page.getByText("23 / 24", { exact: true })).toBeVisible();
  await expect(page.locator("[data-draft-player]")).toHaveCount(1);
  await page.locator("[data-draft-player]").click();
  await expect.poll(() => transport.posts.length).toBe(2);
  expect(transport.posts[1].id).not.toBe(firstId);
  await page.screenshot({ path: testInfo.outputPath("draft-desktop-result.png"), fullPage: true });
  expectRuntimeClean(runtime, transport);
});

test("PR draw, checkpoints, Undo and restart confirmation restore the derived state", async ({ page }) => {
  const runtime = runtimeGuard(page);
  const transport = await guardDraftTransport(page);
  await page.goto("/draft?season=COPA_JUNGE_7");
  await page.getByRole("button", { name: "Iniciar Draft" }).click();
  await expect(page.locator('[aria-label="Fila da rodada"] li')).toHaveCount(6);
  const queue = await page.locator('[aria-label="Fila da rodada"] li').allTextContents();
  expect(new Set(queue).size).toBe(6);
  const undo = page.getByRole("button", { name: "Desfazer última escolha" });
  await expect(undo).toBeDisabled();
  await chooseFirstAvailable(page, 13);
  await undo.click();
  await expect(page.getByText("12 / 24", { exact: true })).toBeVisible();
  await expect(page.getByText("Rodada 3 de 4", { exact: false })).toBeVisible();

  await page.getByText("Histórico e checkpoints").click();
  await page.getByRole("button", { name: "Voltar após esta escolha" }).nth(5).click();
  await expect(page.getByText("6 / 24", { exact: true })).toBeVisible();
  await expect(page.getByText("Rodada 2 de 4", { exact: false })).toBeVisible();

  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect(page.getByText("6 / 24", { exact: true })).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect(page.getByRole("radio", { name: "Sorteio por PR" })).toBeChecked();
  await expect(page.getByText("0 / 24", { exact: true })).toBeVisible();
  expect(transport.posts).toHaveLength(0);
  expectRuntimeClean(runtime, transport);
});

test("save failure keeps result and PDF, retry is idempotent by UUID, then share and copy work", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "__printCalls", { value: 0, writable: true });
    window.print = () => { (window as typeof window & { __printCalls: number }).__printCalls++; };
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { (window as typeof window & { __sharedUrl?: string }).__sharedUrl = String(data.url); } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => { (window as typeof window & { __copiedUrl?: string }).__copiedUrl = value; } } });
  });
  const runtime = runtimeGuard(page, [/cj7_simulations/i, /503/]);
  const transport = await guardDraftTransport(page, { failSaves: 1 });
  await page.goto("/draft?season=COPA_JUNGE_7");
  await page.getByRole("button", { name: "Iniciar Draft" }).click();
  await chooseFirstAvailable(page, 24);

  await expect(page.getByText("Não foi possível salvar agora", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Compartilhar simulação" })).toBeDisabled();
  await page.getByRole("button", { name: "Salvar PDF" }).click();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { __printCalls: number }).__printCalls)).toBe(1);
  await page.getByRole("button", { name: "Tentar salvar novamente" }).click();
  await expect(page.getByText("Simulação salva. O link está pronto.", { exact: false })).toBeVisible();
  expect(transport.posts).toHaveLength(2);
  expect(transport.posts[1].id).toBe(transport.posts[0].id);

  await page.getByRole("button", { name: "Compartilhar simulação" }).click();
  await page.getByRole("button", { name: "Copiar link" }).click();
  const urls = await page.evaluate(() => ({ shared: (window as typeof window & { __sharedUrl?: string }).__sharedUrl, copied: (window as typeof window & { __copiedUrl?: string }).__copiedUrl }));
  expect(urls.shared).toBe(urls.copied);
  expect(urls.shared).toMatch(/\/draft\?s=[A-Za-z0-9_-]{22}&season=COPA_JUNGE_7$/);
  await page.waitForTimeout(200);
  expect(transport.posts).toHaveLength(2);
  expectRuntimeClean(runtime, transport);
});

test("compact shared view is read-only across reload/back and errors fail closed", async ({ page }) => {
  const simulation = completedSimulation();
  const runtime = runtimeGuard(page);
  const transport = await guardDraftTransport(page, { simulation });
  const token = simulationIdToToken(simulation.id);
  await page.goto(`/?s=${token}&ref=qa`);
  await expect(page).toHaveURL(new RegExp(`/draft\\?s=${token}&ref=qa&season=COPA_JUNGE_7`));
  await expect(page.getByRole("heading", { name: "Simulação compartilhada" })).toBeVisible();
  await expect(page.locator("[data-draft-result-team]")).toHaveCount(6);
  await expect(page.getByRole("heading", { name: "Pastola" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Desfazer última escolha" })).toHaveCount(0);
  expect(transport.posts).toHaveLength(0);
  const getsAfterOpen = transport.simulationGets;
  expect(getsAfterOpen).toBeGreaterThanOrEqual(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Simulação compartilhada" })).toBeVisible();
  expect(transport.posts).toHaveLength(0);
  expect(transport.simulationGets).toBeGreaterThan(getsAfterOpen);
  await page.goto("/");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Simulação compartilhada" })).toBeVisible();
  expect(transport.posts).toHaveLength(0);

  await page.goto("/draft?s=not-a-valid-token&season=COPA_JUNGE_7");
  await expect(page.getByRole("alert").filter({ hasText: "Link de simulação inválido" })).toBeVisible();
  await expect(page.locator("[data-draft-result-team]")).toHaveCount(0);

  transport.setSimulation(undefined);
  await page.goto(`/draft?s=${token}&season=COPA_JUNGE_7&case=empty`);
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível carregar" })).toBeVisible();
  const tampered = { ...completedSimulation("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"), picks: simulation.picks.slice(0, 23) } as DraftSimulation;
  transport.setSimulation(tampered);
  await page.goto(`/draft?s=${simulationIdToToken(tampered.id)}&season=COPA_JUNGE_7&case=tampered`);
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível carregar" })).toBeVisible();
  await expect(page.locator("[data-draft-result-team]")).toHaveCount(0);
  expect(transport.posts).toHaveLength(0);
  expectRuntimeClean(runtime, transport);
});

test("legacy hash opens historical v1 offline and seven picks survive Community history", async ({ page }) => {
  const runtime = runtimeGuard(page);
  const transport = await guardDraftTransport(page);
  const legacy = encodeLegacySimulation(HISTORICAL_V1);
  await page.goto(`/#s=${legacy}`);
  await expect(page).toHaveURL(/\/draft\?season=COPA_JUNGE_7#s=/);
  await expect(page.getByRole("heading", { name: "Simulação compartilhada" })).toBeVisible();
  await expect(page.locator("[data-draft-result-team]")).toHaveCount(6);
  expect(transport.simulationGets).toBe(0);
  expect(transport.posts).toHaveLength(0);

  await page.goto("/draft?season=COPA_JUNGE_7");
  await page.getByRole("button", { name: "Iniciar Draft" }).click();
  await chooseFirstAvailable(page, 7);
  await expect(page.getByText("7 / 24", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tendências da comunidade" }).click();
  await expect(page.getByRole("heading", { name: "Como os times podem ficar?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByText("7 / 24", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("0 / 24", { exact: true })).toBeVisible();
  expect(transport.posts).toHaveLength(0);
  expectRuntimeClean(runtime, transport);
});

test("390px keyboard path has focus transfer, 44px targets and no document overflow", async ({ page }, testInfo: TestInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const runtime = runtimeGuard(page);
  const transport = await guardDraftTransport(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/draft?season=COPA_JUNGE_7");
  const manual = page.getByRole("radio", { name: "Ordem manual" });
  await manual.focus();
  await page.keyboard.press("Space");
  await expect(manual).toBeChecked();
  await expect(page.locator("select.input[data-draft-order]")).toHaveCount(6);
  const start = page.getByRole("button", { name: "Iniciar Draft" });
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-draft-player]").first()).toBeFocused();
  const box = await page.locator("[data-draft-player]").first().boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-draft-player]").first()).toBeFocused();
  const overflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
  await page.screenshot({ path: testInfo.outputPath("draft-mobile-390.png"), fullPage: true });
  expectRuntimeClean(runtime, transport);
});
