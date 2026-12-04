// CJ-010: extrai blocos ESTÁTICOS (texto de regras etc.) do HTML legado para os ports React.
// Roda no fim do sync-legacy; saída: src/legacy/static.generated.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = JSON.parse(fs.readFileSync(path.join(root, 'src/legacy/pages.generated.json'), 'utf8'));
const section = (body, id) => {
  const i = body.indexOf(`<section id="${id}"`);
  if (i < 0) return '';
  const open = body.indexOf('>', i) + 1;
  return body.slice(open, body.indexOf('</section>', open)).replace(/<h2[^>]*>[\s\S]*?<\/h2>/, '').trim();
};
const between = (body, start, end) => {
  const i = body.indexOf(start);
  if (i < 0) return '';
  return body.slice(i, body.indexOf(end, i) + end.length).trim();
};
const out = {
  statsMethod: between(pages.stats?.body || '', '<details class="stats-method">', '</details>').replace(/^<details class="stats-method">\s*<summary>[^<]*<\/summary>/, '').replace(/<\/details>$/, '').trim(),
  fantasyRules: section(pages.fantasy?.body || '', 'fantasy-regras'),
};
fs.writeFileSync(path.join(root, 'src/legacy/static.generated.json'), JSON.stringify(out));
console.log('[extract-static]', Object.keys(out).map(k => `${k}:${out[k].length}`).join(' '));
