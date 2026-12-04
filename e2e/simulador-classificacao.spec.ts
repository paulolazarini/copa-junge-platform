import { expect, test, type Page } from "@playwright/test";

type RuntimeGuard = { mutations: string[]; consoleErrors: string[]; pageErrors: string[] };

async function installGuard(page: Page): Promise<RuntimeGuard> {
  const state: RuntimeGuard = { mutations: [], consoleErrors: [], pageErrors: [] };
  page.on("console", message => {
    if (message.type() !== "error") return;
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
  return state;
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  expect(overflow).toBe(true);
}

async function roundDiffMetas(page: Page) {
  return page.evaluate(() => {
    const section = document.getElementById("simulador-tabela")?.closest("section");
    if (!section) return [];
    return [...section.querySelectorAll("span")]
      .map(el => (el.textContent ?? "").trim())
      .filter(text => text.startsWith("Saldo de rounds"));
  });
}

test("simulador abre na rodada 3, trava o oficial e guarda o palpite", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const guard = await installGuard(page);
  await page.goto("/simulador?season=COPA_JUNGE_7");

  await expect(page.getByRole("heading", { name: "Simulador", level: 1 })).toBeVisible();
  await expect(page.getByRole("status").first()).toHaveText("Nenhuma série definida nas rodadas abertas.");
  await expect(page.getByRole("button", { name: "R3" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "R1 oficial" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Limpar palpites" })).toBeDisabled();
  await expect(page.getByText("A final não entra nesta simulação.")).toBeVisible();
  await expect(page.getByRole("button", { name: /campeão/i })).toHaveCount(0);
  await expect(page.getByText("Na vaga")).toHaveCount(4);
  await expect(page.getByText("Saldo de rounds", { exact: true })).toHaveCount(4);
  expect(await roundDiffMetas(page)).toEqual(["Saldo de rounds", "Saldo de rounds", "Saldo de rounds", "Saldo de rounds"]);
  await expect(page.getByText("Empate em 2 pts")).toHaveCount(0);
  await expect(page.locator("li", { hasText: "PINA" }).first()).toContainText("pt");
  await expect(page.locator("li", { hasText: "PINA" }).first()).not.toContainText("pts");

  await page.getByRole("button", { name: "R1 oficial" }).click();
  const roundOne = page.locator("#rodada-1");
  await expect(roundOne.getByText("Resultado oficial").first()).toBeVisible();
  await expect(roundOne.getByText("Anubis").first()).toBeVisible();
  await expect(roundOne.getByRole("radio")).toHaveCount(0);

  await page.getByRole("button", { name: "R3" }).click();
  const roundThree = page.locator("#rodada-3");
  const radios = roundThree.getByRole("radiogroup").first().getByRole("radio");
  await radios.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(radios.nth(1)).toBeFocused();
  await expect.poll(() => radios.nth(1).evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
  const pina = roundThree.getByRole("radio", { name: /PINA/ });
  await pina.click();
  await expect(pina).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("status").first()).toHaveText("1 de 9 séries definidas.");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cj7-simulador-classificacao"))).toContain("lbasqueira");

  await page.reload();
  const pinaAgain = page.locator("#rodada-3").getByRole("radio", { name: /PINA/ });
  await expect(pinaAgain).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Limpar palpites" }).click();
  await expect(pinaAgain).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Apagar os palpites?" }).click();
  await expect(pinaAgain).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("status").nth(1)).toHaveText("Palpites apagados. Os resultados oficiais continuam.");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cj7-simulador-classificacao"))).not.toContain("lbasqueira");
  await expect(page.locator("abbr[title='Vitórias']").first()).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("abbr[title='Vitórias']").first()).toBeVisible();
  const table = page.locator("section").filter({ has: page.locator("#simulador-tabela") });
  await expect(table.getByText("+13", { exact: true })).toBeVisible();
  await expect(table.getByText("+5", { exact: true })).toBeVisible();
  await expect(table.getByText("+2", { exact: true })).toBeVisible();
  await expect(table.getByText("-6", { exact: true })).toBeVisible();
  await expect(table.getByText("-10", { exact: true })).toBeVisible();
  await expect(table.getByText("Saldo de rounds", { exact: true })).toHaveCount(4);
  const columns = await page.evaluate(() => {
    const cards = document.querySelector("#rodada-3")?.getBoundingClientRect();
    const table = document.querySelector("#simulador-tabela")?.getBoundingClientRect();
    return { cardsLeft: cards?.left ?? 0, tableLeft: table?.left ?? 0 };
  });
  expect(columns.tableLeft).toBeGreaterThan(columns.cardsLeft + 40);

  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await noHorizontalScroll(page);
    const namesFit = await page.locator("#rodada-3").getByRole("radio").evaluateAll(nodes =>
      nodes.every(node => node.scrollWidth <= node.clientWidth + 1),
    );
    expect(namesFit, `radios em ${width}`).toBe(true);
    const teamNames = await page.evaluate(() => {
      const section = document.getElementById("simulador-tabela")?.closest("section");
      if (!section) return [];
      return [...section.querySelectorAll("ol > li .leading-5")].map(el => {
        const style = getComputedStyle(el);
        const line = parseFloat(style.lineHeight) || 20;
        return {
          text: el.textContent ?? "",
          lines: Math.round(el.getBoundingClientRect().height / line),
          overflow: el.scrollWidth > el.clientWidth + 1,
          wrap: style.overflowWrap,
          truncate: el.className.includes("truncate"),
        };
      });
    });
    expect(teamNames.length, `nomes em ${width}`).toBe(6);
    for (const row of teamNames) {
      expect(row.lines, `${row.text} em ${width}`).toBeLessThanOrEqual(2);
      expect(row.overflow, `${row.text} em ${width}`).toBe(false);
      expect(row.wrap, `${row.text} em ${width}`).toBe("normal");
      expect(row.truncate, `${row.text} em ${width}`).toBe(false);
    }
  }
  expect(guard.mutations, "nenhuma mutação de rede").toEqual([]);
  expect(guard.pageErrors, "sem pageerror").toEqual([]);
  expect(guard.consoleErrors, "console limpo").toEqual([]);
});

test("abertura separa o corte pelo saldo oficial e o palpite não cria o bloco", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/simulador?season=COPA_JUNGE_7");
  await expect(page.getByText("Na vaga")).toHaveCount(4);
  await expect(page.getByText("Saldo de rounds", { exact: true })).toHaveCount(4);
  expect(await roundDiffMetas(page)).toEqual(["Saldo de rounds", "Saldo de rounds", "Saldo de rounds", "Saldo de rounds"]);
  await expect(page.locator("li", { hasText: "PINA" }).first()).not.toContainText("pts");
  const moveSize = await page.evaluate(() => {
    const sample = document.querySelector("[data-testid='simulador-tie-move-sample']");
    if (!(sample instanceof HTMLElement)) return [];
    sample.hidden = false;
    sample.style.position = "absolute";
    sample.style.left = "-240px";
    sample.style.display = "flex";
    const boxes = [...sample.querySelectorAll("button")].map(button => {
      const rect = button.getBoundingClientRect();
      return {
        label: button.textContent,
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        fits: button.scrollWidth <= button.clientWidth + 1,
      };
    });
    sample.hidden = true;
    sample.style.display = "";
    return boxes;
  });
  expect(moveSize).toEqual([
    { label: "Subir", w: 44, h: 44, fits: true },
    { label: "Descer", w: 44, h: 44, fits: true },
  ]);
  await expect(page.getByText("GNUS GLADIATORS × NATUS VINTCHERE")).toBeVisible();
  await expect(page.getByText("REFLUXO × LUMINOIA")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Subir / })).toHaveCount(0);
  await expect(page.getByText("Classificado indefinido")).toHaveCount(0);

  await page.locator("#rodada-3").getByRole("radiogroup").first().getByRole("radio", { name: /Empate/ }).click();
  const afterPick = await roundDiffMetas(page);
  expect(afterPick.length).toBeGreaterThan(0);
  expect(afterPick.every(text => text === "Saldo de rounds")).toBe(true);
  await expect(page.getByRole("heading", { name: "Empate em 2 pts" })).toHaveCount(0);
  await expect(page.getByText("Classificado indefinido")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  const wide = page.locator("section").filter({ has: page.locator("#simulador-tabela") });
  await expect(wide.getByText("-6", { exact: true })).toBeVisible();
  await expect(wide.getByText("+13", { exact: true })).toBeVisible();
  await expect(wide.getByText("+5", { exact: true })).toBeVisible();
  const wideMetas = await roundDiffMetas(page);
  expect(wideMetas.length).toBeGreaterThan(0);
  expect(wideMetas.every(text => text === "Saldo de rounds")).toBe(true);
});

test("placar dos mapas entra no saldo e o rádio apaga o placar", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/simulador?season=COPA_JUNGE_7");
  const round = page.locator("#rodada-3");
  const gnusMap1 = round.getByRole("textbox", { name: "GNUS GLADIATORS, mapa 1" });
  const refluxoMap1 = round.getByRole("textbox", { name: "REFLUXO, mapa 1" });
  const gnusMap2 = round.getByRole("textbox", { name: "GNUS GLADIATORS, mapa 2" });
  const refluxoMap2 = round.getByRole("textbox", { name: "REFLUXO, mapa 2" });
  await gnusMap1.fill("13");
  await refluxoMap1.fill("0");
  await gnusMap2.fill("13");
  await refluxoMap2.fill("0");
  await expect(round.getByText("Saldo de GNUS GLADIATORS neste jogo: +26.")).toBeVisible();
  const series = round.getByRole("radiogroup", { name: "GNUS GLADIATORS contra REFLUXO" });
  await expect(series.getByRole("radio", { name: /GNUS GLADIATORS/ })).toHaveAttribute("aria-checked", "true");
  await noHorizontalScroll(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  const table = page.locator("section").filter({ has: page.locator("#simulador-tabela") });
  await expect(table.getByText("+28", { exact: true })).toBeVisible();
  await expect(table.getByText("-13", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cj7-simulador-classificacao"))).toContain("r3-2");

  await series.getByRole("radio", { name: /Empate/ }).click();
  await expect(gnusMap1).toHaveValue("");
  await expect(refluxoMap1).toHaveValue("");
  await expect(gnusMap2).toHaveValue("");
  await expect(refluxoMap2).toHaveValue("");
  await expect(table.getByText("+13", { exact: true })).toBeVisible();
  await expect(table.getByText("+28", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Empate em 2 pts" })).toHaveCount(0);
});

test("classificação e pick'em apontam para o simulador", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/classificacao?season=COPA_JUNGE_7");
  await expect(page.getByRole("link", { name: "Simulador" })).toHaveAttribute("href", "/simulador?season=COPA_JUNGE_7");

  await page.goto("/pickem?season=COPA_JUNGE_7");
  await expect(page.getByRole("link", { name: "Simulador" })).toHaveAttribute("href", "/simulador?season=COPA_JUNGE_7");
});

test("menu Outros abre o simulador de classificação", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const header = page.locator("header.portal-header").first();
  await header.locator(".portal-menu-toggle", { hasText: "Outros" }).click();
  const link = page.locator("#portal-cj7-menu").getByRole("link", { name: "Simulador" });
  await expect(link).toHaveAttribute("href", "/simulador?season=COPA_JUNGE_7");
  await link.click();
  await expect(page).toHaveURL(/\/simulador\?season=COPA_JUNGE_7/);
  await expect(page.getByRole("heading", { name: "Simulador", level: 1 })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: /Navegação do portal/ }).click();
  const outros = page.locator("header.portal-header .portal-menu-toggle", { hasText: "Outros" });
  await outros.click();
  const mobileLink = page.locator("#portal-cj7-menu").getByRole("link", { name: "Simulador" });
  try {
    await expect(mobileLink).toBeVisible({ timeout: 1000 });
  } catch {
    await outros.click();
  }
  await expect(mobileLink).toBeVisible();
  await expect(mobileLink).toHaveAttribute("href", "/simulador?season=COPA_JUNGE_7");
  await noHorizontalScroll(page);
  await mobileLink.click();
  await expect(page.getByRole("heading", { name: "Simulador", level: 1 })).toBeVisible();
});
