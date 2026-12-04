import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Rewind Share View: dedicated clean view and verified athlete share', () => {
  const rewindAppTsx = fs.readFileSync(path.join(ROOT, 'src/components/rewind/Cj7RewindApp.tsx'), 'utf-8');
  const rewindCss = fs.readFileSync(path.join(ROOT, 'src/styles/rewind.css'), 'utf-8');
  const portalHeaderTsx = fs.readFileSync(path.join(ROOT, 'src/components/portal/PortalHeader.tsx'), 'utf-8');
  const siteFooterTsx = fs.readFileSync(path.join(ROOT, 'src/components/site/SiteFooter.tsx'), 'utf-8');

  // Verify Share View detection and component structure
  assert.ok(rewindAppTsx.includes('isShareView'), 'Cj7RewindApp tracks isShareView state');
  assert.ok(rewindAppTsx.includes('rewind-share-view-root'), 'Cj7RewindApp renders dedicated rewind-share-view-root');
  assert.ok(rewindAppTsx.includes('viewParam === "share"'), 'Cj7RewindApp parses view=share query parameter');
  assert.ok(rewindAppTsx.includes('u.searchParams.set("view", "share")'), 'Share link generates view=share');

  // Verify athlete unlinked bypass when player is in query param
  assert.ok(
    rewindAppTsx.includes('isFaceitLinked: hasFaceit || isPublicShared') ||
    rewindAppTsx.includes('isPublicShared = Boolean(playerParam && athlete)'),
    'Shared player parameter unlocks the athlete rewind view'
  );
  assert.ok(
    rewindAppTsx.includes('if (mode === "pessoal" && !matchedAthlete && !isFaceitLinked)'),
    'Unlinked box only shows if no athlete was matched'
  );

  // Verify PortalHeader & SiteFooter hide on share view
  assert.ok(
    portalHeaderTsx.includes("route.search.get('view') === 'share'"),
    'PortalHeader hides when view=share'
  );
  assert.ok(
    siteFooterTsx.includes('route.search.get("view") === "share"'),
    'SiteFooter hides when view=share'
  );

  // Verify CSS styles for share view
  assert.ok(rewindCss.includes('.rewind-share-view-root'), 'CSS defines .rewind-share-view-root');
  assert.ok(rewindCss.includes('.rewind-share-standalone-frame'), 'CSS defines .rewind-share-standalone-frame');
  assert.ok(rewindCss.includes('.rewind-share-actions-bar'), 'CSS defines .rewind-share-actions-bar');
  assert.ok(
    rewindCss.includes('body:has(.rewind-share-view-root) .portal-header'),
    'CSS hides external portal header for share view'
  );

  // Verify Zero Emojis policy
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.ok(!emojiRegex.test(rewindAppTsx), 'Zero emojis in Cj7RewindApp.tsx');
  assert.ok(!emojiRegex.test(rewindCss), 'Zero emojis in rewind.css');
});
