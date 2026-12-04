// Copies the legacy (main) runtime — modules/, services/, styles/, data/, assets/ and
// per-route configs — into public/ and extracts each legacy page (body markup, CSS,
// scripts) into src/legacy/pages.generated.json so the Next routes mount the REAL
// legacy behaviour (same Supabase client/RLS, same tables, same API calls).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');

function copyDir(src, dst, overwrite = true) {
  if (!fs.existsSync(src)) return;
  fs.cpSync(src, dst, { recursive: true, force: overwrite, errorOnExist: false });
}
for (const d of ['modules', 'services', 'styles', 'data']) copyDir(path.join(root, d), path.join(pub, d));
copyDir(path.join(root, 'assets'), path.join(pub, 'assets'), false);
for (const f of ['scout-cj7.json', 'scripts/all-seasons-consolidated.json', 'rifas/config.json', 'fantasy/config.json', 'apostuca/config.json']) {
  const s = path.join(root, f);
  if (fs.existsSync(s)) { fs.mkdirSync(path.dirname(path.join(pub, f)), { recursive: true }); fs.copyFileSync(s, path.join(pub, f)); }
}

const PAGES = {
  rifas: 'rifas/index.html', suporte: 'suporte/index.html', conta: 'conta/index.html',
  fantasy: 'fantasy/index.html', apostuca: 'apostuca/index.html', admin: 'admin.html',
  v: 'v/index.html', wrapped: 'wrapped.html',
  stats: 'stats/index.html', historico: 'historico.html', player: 'player/index.html',
  'ranking-oficial': 'ranking-oficial.html', scout: 'scout.html', match: 'match.html', times: 'times/index.html',
};
const SKIP_SCRIPT = /sentry/i;
const out = {};
for (const [key, file] of Object.entries(PAGES)) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const headEnd = html.search(/<body[\s>]/i);
  const head = html.slice(0, headEnd);
  const bodyTag = html.slice(headEnd).match(/^<body([^>]*)>/i);
  const bodyClass = (bodyTag?.[1].match(/class="([^"]*)"/) || [])[1] || '';
  let body = html.slice(headEnd + bodyTag[0].length).replace(/<\/body>[\s\S]*$/i, '');
  const styles = [...head.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/gi)].map((m) => m[1]);
  const inlineStyles = [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  // The legacy header is kept: legacy modules import /modules/portal-header.js,
  // which binds to this exact markup (the Next PortalHeader is hidden via CSS).
  const scripts = [];
  body = body.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (_, attrs, code) => {
    const src = (attrs.match(/src="([^"]*)"/) || [])[1];
    const type = (attrs.match(/type="([^"]*)"/) || [])[1] || '';
    if (src && SKIP_SCRIPT.test(src)) return '';
    scripts.push(src ? { src: src.startsWith('/') || src.startsWith('http') ? src : '/' + src, type } : { inline: code, type });
    return '';
  });
  const title = (head.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || 'Copa Junge';
  out[key] = { source: file, title: title.trim(), bodyClass, styles, inlineStyles, body, scripts };
}
fs.mkdirSync(path.join(root, 'src/legacy'), { recursive: true });
fs.writeFileSync(path.join(root, 'src/legacy/pages.generated.json'), JSON.stringify(out));
console.log('[sync-legacy] pages:', Object.keys(out).join(', '));
await import('./extract-static.mjs');
