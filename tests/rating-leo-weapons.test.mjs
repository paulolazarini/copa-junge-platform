import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('Rating Léo — Visual Weapons Selector & Global Filters Test Suite', async (t) => {
  const seedPath = path.join(rootDir, 'public', 'data', 'rating-leo-seed.json');
  assert.ok(fs.existsSync(seedPath), 'public/data/rating-leo-seed.json must exist');
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

  const weaponsModule = await import('../src/lib/rating-leo/weapons.ts');
  const { extractWeaponKills, getWeaponInfo, WEAPONS_CATALOG, WEAPON_CATEGORIES } = weaponsModule;

  await t.test('Weapon categories and catalog are canonically defined', () => {
    assert.ok(WEAPON_CATEGORIES.length >= 5, 'Must have at least 5 categories');
    const catIds = WEAPON_CATEGORIES.map(c => c.id);
    assert.ok(catIds.includes('all'));
    assert.ok(catIds.includes('rifles'));
    assert.ok(catIds.includes('pistols'));
    assert.ok(catIds.includes('smgs'));
    assert.ok(catIds.includes('heavy'));
    assert.ok(catIds.includes('utility'));

    assert.ok(Object.keys(WEAPONS_CATALOG).length >= 30, 'Catalog must contain all CS2 weapons');
    assert.equal(WEAPONS_CATALOG.weapon_ak47.category, 'rifles');
    assert.equal(WEAPONS_CATALOG.weapon_m4a1_silencer.category, 'rifles');
    assert.equal(WEAPONS_CATALOG.weapon_awp.category, 'rifles');
    assert.equal(WEAPONS_CATALOG.weapon_deagle.category, 'pistols');
    assert.equal(WEAPONS_CATALOG.weapon_usp_silencer.category, 'pistols');
  });

  await t.test('All weapons in catalog have local offline PNG assets', () => {
    const weaponsDir = path.join(rootDir, 'public', 'assets', 'weapons');
    assert.ok(fs.existsSync(weaponsDir), 'public/assets/weapons must exist');

    for (const [key, item] of Object.entries(WEAPONS_CATALOG)) {
      const relPath = item.image.replace(/^\//, '');
      const fullPath = path.join(rootDir, 'public', relPath);
      assert.ok(
        fs.existsSync(fullPath),
        `Asset file must exist locally for weapon ${key}: ${fullPath}`
      );
    }
  });

  await t.test('extractWeaponKills aggregates real kills from demo data without mocks', () => {
    const weaponRows = extractWeaponKills(seed);
    assert.ok(weaponRows.length > 0, 'Must extract weapon kill rows from seed');
    
    // Check known high-fragger weapons
    const akKills = weaponRows
      .filter(r => r.weaponId === 'weapon_ak47')
      .reduce((sum, r) => sum + r.kills, 0);
    assert.ok(akKills > 1000, `AK-47 must have real aggregated kills (>1000), got ${akKills}`);

    const m4a1Kills = weaponRows
      .filter(r => r.weaponId === 'weapon_m4a1_silencer')
      .reduce((sum, r) => sum + r.kills, 0);
    assert.ok(m4a1Kills > 500, `M4A1-S must have real aggregated kills (>500), got ${m4a1Kills}`);

    const awpKills = weaponRows
      .filter(r => r.weaponId === 'weapon_awp')
      .reduce((sum, r) => sum + r.kills, 0);
    assert.ok(awpKills > 200, `AWP must have real aggregated kills (>200), got ${awpKills}`);
  });

  await t.test('getWeaponInfo correctly resolves aliases and default fallbacks', () => {
    const ak = getWeaponInfo('ak47');
    assert.equal(ak.name, 'AK-47');
    assert.equal(ak.category, 'rifles');

    const m4s = getWeaponInfo('m4a1_silencer');
    assert.equal(m4s.name, 'M4A1-S');
    assert.equal(m4s.category, 'rifles');

    const unknown = getWeaponInfo('unknown_laser');
    assert.equal(unknown.name, 'unknown_laser');
    assert.equal(unknown.category, 'utility');
  });

  await t.test('No emojis in weapons definitions and assets', () => {
    for (const [key, item] of Object.entries(WEAPONS_CATALOG)) {
      assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(item.name), `Weapon name ${key} must have zero emojis`);
    }
    for (const cat of WEAPON_CATEGORIES) {
      assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(cat.label), `Category label ${cat.id} must have zero emojis`);
    }
  });
});
