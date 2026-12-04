import { chromium, type FullConfig } from "@playwright/test";
import fs from "node:fs";

// Preview protegido: visita /?_vercel_share=<token> uma vez e guarda o cookie de bypass.
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL as string;
  fs.mkdirSync("e2e-results", { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const token = process.env.VERCEL_SHARE_TOKEN;
  if (token) {
    const page = await context.newPage();
    await page.goto(`${baseURL}/?_vercel_share=${encodeURIComponent(token)}`);
    await page.close();
  }
  await context.storageState({ path: "e2e-results/storage-state.json" });
  await browser.close();
}
