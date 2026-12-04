import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { entries, getCJ7PlayerPhoto, getCJ7PlayerThumbnail, getCJ7PlayerPhotoSrcSet, getCJ7PlayerPhotoSources } = require('../modules/cj7-player-photos.js');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const roster = JSON.parse(readFileSync(resolve(root, 'data/fantasy-cj7-v3.json'), 'utf8')).players;
const photoDirectory = resolve(root, 'assets/players/cj7-user-photos');

test('maps every current CJ7 player to one local original portrait', () => {
  assert.equal(entries.length, roster.length);
  assert.equal(new Set(entries.map(entry => entry.playerKey)).size, roster.length);

  for (const player of roster) {
    const entry = entries.find(item => item.playerKey === player.player_key);
    assert.ok(entry, 'missing mapping for ' + player.player_key);
    assert.equal(entry.realTeam, player.real_team);
    assert.equal(getCJ7PlayerPhoto(player), entry.src);
    assert.equal(getCJ7PlayerPhotoSources(player).srcSet, entry.srcSet);
    for (const src of [entry.thumbnailSrc, entry.src]) {
      assert.equal(existsSync(resolve(root, src.slice(1))), true, src);
      const bytes = readFileSync(resolve(root, src.slice(1)));
      assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], src + ' is not JPEG');
    }
  }
});

test('resolves portraits by stable ids and documented name aliases, with a team guard', () => {
  const roger = entries.find(entry => entry.playerKey === 'l1ttle-xddd');
  assert.equal(getCJ7PlayerPhoto({id: roger.steamId64}), roger.src);
  assert.equal(getCJ7PlayerPhoto({faceitId: roger.faceitId}), roger.src);
  assert.equal(getCJ7PlayerPhoto('rogeriN-xddd'), roger.src);
  const snalpinha = entries.find(entry => entry.playerKey === 'snalpinha');
  assert.equal(getCJ7PlayerPhoto({player_key:snalpinha.playerKey,real_team:'PINA',team:'Fantasy Squad'}), snalpinha.src);
  assert.equal(getCJ7PlayerPhoto({player_key:snalpinha.playerKey,real_team:'Pina Gaming'}), snalpinha.src);
  assert.equal(getCJ7PlayerThumbnail({player_key:snalpinha.playerKey,real_team:'PINA'}), snalpinha.thumbnailSrc);
  assert.equal(getCJ7PlayerPhotoSrcSet({player_key:snalpinha.playerKey,real_team:'PINA'}), snalpinha.srcSet);
  const junge = entries.find(entry => entry.playerKey === 'jungee-');
  assert.equal(getCJ7PlayerPhoto('junge'), junge.src);
  assert.equal(getCJ7PlayerPhoto({player_key: roger.playerKey, real_team: 'PINA'}), null);
  assert.equal(getCJ7PlayerPhoto({player_key: 'unknown-player'}), null);
});

test('selects preferred named portraits and excludes unused source variants from the public output', () => {
  const expected = {
    r1tzx: 'gnus-gladiators-r1tz.jpg',
    umone1: 'luminoia-umone1.jpg',
    rhandreco: 'navi-rhandres-3.jpg',
    imb4: 'semxocah-imb4-2.jpg',
    leon1d4s: 'semxocah-leonzera.jpg'
  };
  for (const [key, fileName] of Object.entries(expected)) {
    assert.equal(entries.find(entry => entry.playerKey === key)?.fileName, fileName);
  }

  const allFiles = new Set(readdirSync(photoDirectory));
  assert.equal(allFiles.size, entries.length * 2, 'public output should contain only the two used sizes per player');
  for (const entry of entries) {
    for (const src of [entry.thumbnailSrc, entry.src]) {
      assert.ok(allFiles.has(src.split('/').pop()), 'optimized portrait variant is missing: ' + src);
    }
  }
  for (const alternate of ['gnus-gladiators-r1tz22.jpg', 'luminoia-umone2.jpg', 'semxocah-Imb4.jpg', 'navi-rhandres.jpg']) {
    assert.equal(allFiles.has(alternate), false, 'unused source variant must not be public: ' + alternate);
  }
});
