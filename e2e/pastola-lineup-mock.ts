import type { Page } from "@playwright/test";

/**
 * Só leitura: a conta de teste não tem time (criar seria escrita no banco de produção).
 * Interceptamos a resposta REAL de fantasy_state e, se não houver time, injetamos no cliente
 * um time fictício com 5 atletas reais do mercado (capitão no índice 4). Nada é enviado ao servidor.
 */
export async function mockLineupIfMissing(page: Page) {
  await page.route(/\/rest\/v1\/rpc\/fantasy_state/, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    if (!body?.team && Array.isArray(body?.players) && body.players.length >= 5) {
      const picks = [...body.players].sort((a, b) => Number(a.price) - Number(b.price)).slice(0, 5);
      const value = picks.reduce((s, p) => s + Number(p.price), 0);
      body.team = { username: "e2e_preview", balance: 90 - value, roster_value: value, patrimony: 90 };
      body.roster = picks.map((p, i) => ({ player_key: p.player_key, slot: i + 1, is_captain: i === 4 }));
    }
    await route.fulfill({ response: res, json: body });
  });
}
