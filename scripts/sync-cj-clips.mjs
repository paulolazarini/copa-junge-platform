/**
 * Snapshot do catálogo CJ Clips para o histórico local.
 * Grava data/ e public/data/ só se o merge mudar o JSON.
 * Não faz commit. Falha do catálogo sai 0 e não apaga nada.
 */
import { readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { loadCjClipsCatalog, mergeCatalogIntoHistory, resetCjClipsCache } from "../modules/cj-clips.mjs";

const root = resolve(import.meta.dirname, "..");
const targets = [
  resolve(root, "data/copa-junge-history.json"),
  resolve(root, "public/data/copa-junge-history.json"),
];

function writeAtomic(path, text) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, text);
  try { unlinkSync(path); } catch { /* primeiro write */ }
  renameSync(tmp, path);
}

resetCjClipsCache();
const catalog = await loadCjClipsCatalog({ useProxy: false });
if (!catalog) {
  console.log("cj-clips: catálogo indisponível, histórico intacto");
  process.exit(0);
}

let changed = 0;
for (const path of targets) {
  const before = readFileSync(path, "utf8");
  const history = JSON.parse(before);
  mergeCatalogIntoHistory(history, catalog);
  const after = `${JSON.stringify(history, null, 2)}\n`;
  if (after === before) continue;
  writeAtomic(path, after);
  changed += 1;
}

console.log(changed ? `cj-clips: ${changed} arquivo(s) atualizado(s)` : "cj-clips: sem mudança");
if (changed) console.log("cj-clips: diff não commitado. Se for grande ou o catálogo oscilar, segure e avise o Chefe.");
