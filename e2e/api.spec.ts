import { test, expect } from "@playwright/test";

// Somente GET (sem escrita). Compara com produção quando COMPARE_PROD=1.
const CASES: { path: string; status: number; body?: RegExp; location?: RegExp }[] = [
  { path: "/api/polls", status: 200, body: /"success":true/ },
  { path: "/api/polls?edition=COPA_JUNGE_7", status: 200, body: /"polls"/ },
  { path: "/api/polls/participants", status: 403, body: /FORBIDDEN/ },
  { path: "/api/polls/e2e-inexistente", status: 404, body: /POLL_NOT_FOUND/ },
  { path: "/api/faceit/connect/status", status: 401, body: /UNAUTHORIZED/ },
  { path: "/api/faceit/connect/start?format=json", status: 401, body: /UNAUTHORIZED/ },
  { path: "/api/faceit/hub-stats?season=SEASON_1", status: 200, body: /"ok":true/ },
  { path: "/api/faceit/cron", status: 401 },
  { path: "/api/faceit/connect/callback?error=access_denied&error_description=e2e", status: 302, location: /\/conta\?faceit_status=cancelled/ },
  { path: "/api/faceit/connect/callback", status: 302, location: /\/conta\?faceit_error=missing_code_or_state/ },
];

for (const c of CASES) {
  test(`API GET ${c.path} → ${c.status}`, async ({ request, baseURL }) => {
    const res = await request.get(c.path, { maxRedirects: 0 });
    expect(res.status()).toBe(c.status);
    if (c.body) expect(await res.text()).toMatch(c.body);
    if (c.location) {
      const loc = res.headers()["location"] || "";
      expect(loc).toMatch(c.location);
      // O callback volta para o mesmo domínio que recebeu a requisição.
      if (loc.startsWith("http")) expect(new URL(loc).host).toBe(new URL(baseURL!).host);
    }
    if (process.env.COMPARE_PROD === "1") {
      const prod = await request.get(`https://www.copajunge.games${c.path}`, { maxRedirects: 0 });
      expect(prod.status(), "mesmo status em produção").toBe(res.status());
    }
  });
}
