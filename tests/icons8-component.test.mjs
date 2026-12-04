import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {ICONS8_FAMILY, ICONS8_ICONS, createIconElement, renderIconHTML} from '../modules/icons.js';

test('icons8 uses a single consistent family', () => {
  assert.equal(ICONS8_FAMILY, 'ios7');
  const expectedIcons = [
    'trophy', 'swords', 'git-branch', 'list-checks', 'users-round',
    'user-round', 'rotate-ccw-clock', 'chevron-down', 'bell',
    'chart-column', 'clipboard-list', 'messages-square', 'shield', 'target'
  ];
  for (const name of expectedIcons) {
    assert.ok(ICONS8_ICONS[name], `Missing icon: ${name}`);
    assert.ok(ICONS8_ICONS[name].url.startsWith('https://img.icons8.com/'));
    assert.ok(ICONS8_ICONS[name].url.includes('&format=png'));
    // Local fallback exists
    const localRel = ICONS8_ICONS[name].local.replace(/^\//, '');
    assert.ok(existsSync(localRel), `Local file does not exist: ${localRel}`);
  }
});

test('renderIconHTML renders accessible currentColor mask markup', () => {
  const html = renderIconHTML('trophy');
  assert.ok(html.includes('class="cj-icon cj-icon-trophy"'));
  assert.ok(html.includes('mask-image:url(\'https://img.icons8.com/?id=2073&format=png&size=48\')'));
  assert.ok(html.includes('aria-hidden="true"'));
  assert.ok(html.includes('focusable="false"'));

  const labeledHtml = renderIconHTML('bell', {ariaLabel: 'Notificações'});
  assert.ok(labeledHtml.includes('role="img"'));
  assert.ok(labeledHtml.includes('aria-label="Notificações"'));
  assert.ok(!labeledHtml.includes('aria-hidden="true"'));
});

test('renderIconHTML handles custom image URLs like /assets/pastuca.png', () => {
  const html = renderIconHTML('/assets/pastuca.png', {ariaLabel: 'Apostuca'});
  assert.ok(html.includes('portal-pastuca-icon'));
  assert.ok(html.includes('src="/assets/pastuca.png"'));
  assert.ok(html.includes('alt="Apostuca"'));
});
