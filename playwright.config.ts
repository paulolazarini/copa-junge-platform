import { defineConfig, devices } from "@playwright/test";

/**
 * E2E do portal Copa Junge.
 *   BASE_URL=https://www.copajunge.games npm run e2e
 *   BASE_URL=<preview> VERCEL_SHARE_TOKEN=<_vercel_share> npm run e2e   (preview protegido)
 * Testes públicos são só leitura. Logados (e2e/logged-in.spec.ts) só rodam com CJ_TEST_EMAIL/CJ_TEST_PASSWORD;
 * os que escrevem exigem E2E_ALLOW_WRITES=1 e restauram o valor original.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 1,
  reporter: [["list"], ["json", { outputFile: "e2e-results/results.json" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: process.env.BASE_URL || "https://www.copajunge.games",
    storageState: "e2e-results/storage-state.json",
    trace: "retain-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
