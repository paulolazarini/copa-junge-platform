import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(".");

test("Colecionáveis: INITIAL_USER_EMBLEMS não possui mocks de itens desbloqueados ou equipados", () => {
  const code = fs.readFileSync(path.join(root, "src/types/emblems.ts"), "utf8");
  assert.match(
    code,
    /export const INITIAL_USER_EMBLEMS:\s*UserEmblem\[\]\s*=\s*\[\s*\];/,
    "INITIAL_USER_EMBLEMS deve ser um array vazio por padrão, sem mocks desbloqueados"
  );
});

test("Colecionáveis: AccountApp não possui fallback hardcoded para ring_champion_steam", () => {
  const code = fs.readFileSync(path.join(root, "src/components/conta/AccountApp.tsx"), "utf8");
  assert.doesNotMatch(
    code,
    /\|\|\s*["']ring_champion_steam["']/,
    "AccountApp não pode usar fallback forçado para ring_champion_steam"
  );
  assert.match(
    code,
    /sync_user_collectibles/,
    "AccountApp deve integrar a chamada RPC sync_user_collectibles do Supabase"
  );
  assert.match(
    code,
    /user_collectibles\?select=\*/,
    "AccountApp deve consultar a tabela user_collectibles do Supabase para o usuário"
  );
});

test("Colecionáveis: CANONICAL_EMBLEMS possui os 6 pins oficiais de equipes da CJ7", () => {
  const code = fs.readFileSync(path.join(root, "src/types/emblems.ts"), "utf8");
  const expectedTeams = [
    "badge_team_refluxo",
    "badge_team_luminoia",
    "badge_team_pina",
    "badge_team_gnus",
    "badge_team_semxocah",
    "badge_team_natus",
  ];
  for (const teamId of expectedTeams) {
    assert.match(code, new RegExp(`\\b${teamId}\\b`), `CANONICAL_EMBLEMS deve conter ${teamId}`);
  }
});

test("Colecionáveis: todos os assets de colecionáveis possuem canal alfa transparente", async () => {
  const emblemsDir = path.join(root, "public/assets/emblems");
  const files = fs.readdirSync(emblemsDir).filter((f) => f.endsWith(".png") && !f.includes("reference"));

  for (const file of files) {
    const filePath = path.join(emblemsDir, file);
    const { data, info } = await sharp(filePath).raw().toBuffer({ resolveWithObject: true });

    assert.equal(info.channels, 4, `${file} deve possuir 4 canais (RGBA)`);

    // Contar pixels transparentes
    let transparentCount = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 10) transparentCount++;
    }
    const percent = (transparentCount / (info.width * info.height)) * 100;
    assert.ok(percent > 15, `${file} deve possuir fundo transparente (encontrado ${percent.toFixed(1)}%)`);
  }
});
