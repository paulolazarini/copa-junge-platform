import { expect, test, type Page } from "@playwright/test";

const valid = "1-00000000-0000-0000-0000-000000000000";

async function readOnly(page: Page) {
  await page.route("**/*", (route) => ["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.fallback() : route.abort());
}

test("/match rejeita id vazio e malformado sem consultar StatsCJ", async ({ page }) => {
  await readOnly(page);
  const lookups: string[] = [];
  page.on("request", (request) => { if (request.url().includes("/api/faceit/match-results")) lookups.push(request.url()); });
  for (const query of ["?id=", "?id=invalid"]) {
    await page.goto(`/match${query}`);
    await expect(page.getByText("Partida não encontrada")).toBeVisible();
  }
  expect(lookups).toEqual([]);
});

test("/match mostra indisponibilidade quando uma fonte necessária falha", async ({ page }) => {
  await readOnly(page);
  await page.route("https://www.statscj.com/api/faceit/match-results**", (route) => route.abort());
  await page.goto(`/match?id=${valid}`);
  await expect(page.getByText("Erro de carregamento")).toBeVisible();
  await expect(page.getByText("Partida não encontrada")).toHaveCount(0);
});

test("/match só confirma ausência após respostas negativas verificadas", async ({ page }) => {
  await readOnly(page);
  await page.route("https://www.statscj.com/api/faceit/match-results**", (route) => route.fulfill({ json: { matches: [] } }));
  await page.route("**/data/copa-junge-stream-audit.json", (route) => route.fulfill({ json: { associations: [] } }));
  await page.goto(`/match?id=${valid}`);
  await expect(page.getByText("Partida não encontrada")).toBeVisible();
});

test("/match mantém fixture FACEIT válida no alias de path", async ({ page }) => {
  await readOnly(page);
  await page.route("https://www.statscj.com/api/faceit/match-results**", (route) => route.fulfill({ json: { matches: [{ matchId: valid, teamA: "Time A", teamB: "Time B", maps: [] }] } }));
  await page.route(`https://www.statscj.com/api/faceit/match/${valid}/stats`, (route) => route.fulfill({ json: { data: { matchId: valid, teamA: "Time A", teamB: "Time B", scoreA: 13, scoreB: 10, maps: [{ map: "de_nuke", scoreA: 13, scoreB: 10, teamA: [], teamB: [] }] } } }));
  await page.route("https://www.statscj.com/api/clips**", (route) => route.fulfill({ json: { clips: [] } }));
  await page.goto(`/match/${valid}`);
  await expect(page.getByText("Time A", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Time B", { exact: true }).first()).toBeVisible();
});
