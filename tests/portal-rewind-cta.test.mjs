import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('CJ Rewind header CTA is present in PortalHeader and portal-data', () => {
  const portalHeaderTsx = fs.readFileSync(path.join(ROOT, 'src/components/portal/PortalHeader.tsx'), 'utf-8');
  const portalDataTs = fs.readFileSync(path.join(ROOT, 'src/components/portal/portal-data.ts'), 'utf-8');
  const portalHeaderCss = fs.readFileSync(path.join(ROOT, 'src/styles/portal-header.css'), 'utf-8');

  // Verify PortalHeader has the CTA button
  assert.ok(portalHeaderTsx.includes('portal-rewind-cta'), 'PortalHeader contains .portal-rewind-cta');
  assert.ok(portalHeaderTsx.includes("linkHref('/rewind')"), 'PortalHeader links to /rewind');
  assert.ok(portalHeaderTsx.includes('CJ REWIND'), 'PortalHeader renders CJ REWIND title');
  assert.ok(portalHeaderTsx.includes('FASE DE GRUPOS'), 'PortalHeader renders FASE DE GRUPOS badge');

  // Verify portal-data has /rewind and /wrapped in CJ7_PATHS
  assert.ok(portalDataTs.includes("'/rewind'"), 'portal-data includes /rewind in CJ7_PATHS');
  assert.ok(portalDataTs.includes("'/wrapped'"), 'portal-data includes /wrapped in CJ7_PATHS');

  // Verify CSS styles
  assert.ok(portalHeaderCss.includes('.portal-rewind-cta'), 'CSS defines .portal-rewind-cta');
  assert.ok(portalHeaderCss.includes('cj-rewind-pulse'), 'CSS defines cj-rewind-pulse animation');
  assert.ok(portalHeaderCss.includes('cj-rewind-shimmer'), 'CSS defines cj-rewind-shimmer animation');
  assert.ok(portalHeaderCss.includes('@media (max-width: 480px)'), 'CSS includes mobile responsive rules');

  // Verify Zero Emojis policy
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.ok(!emojiRegex.test(portalHeaderTsx), 'Zero emojis in PortalHeader.tsx');
  assert.ok(!emojiRegex.test(portalHeaderCss), 'Zero emojis in portal-header.css');
});
