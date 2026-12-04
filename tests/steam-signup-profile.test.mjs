import assert from 'node:assert/strict';
import {
  createAuthSignupMetadata,
  createSteamSignupMetadata,
  normalizeCopaJungeUsername,
  normalizeSteamProfileUrl,
  normalizeSteamUsername,
} from '../services/steam-signup-profile.mjs';

assert.equal(normalizeSteamUsername('  Júnior 🎮  '), 'Júnior 🎮');
assert.equal(normalizeSteamUsername(''), '');
assert.throws(() => normalizeSteamUsername('x'.repeat(65)), /steam-username/);
assert.throws(() => normalizeSteamUsername('Jogador\nFalso'), /steam-username/);
assert.equal(normalizeCopaJungeUsername('  Júnior_7  '), 'Júnior_7');
assert.equal(normalizeCopaJungeUsername('Joa\u0303o'), 'João');
for (const input of ['', 'a', 'username com espaço', 'nome@invalido', 'x'.repeat(25)]) {
  assert.throws(() => normalizeCopaJungeUsername(input), /copa-username/);
}

for (const [input, expected] of [
  ['steamcommunity.com/id/Junge_7', 'https://steamcommunity.com/id/Junge_7'],
  ['http://www.steamcommunity.com/id/Junge_7/?l=portuguese#about', 'https://steamcommunity.com/id/Junge_7'],
  ['https://steamcommunity.com/profiles/76561198002148532/', 'https://steamcommunity.com/profiles/76561198002148532'],
  ['//steamcommunity.com/profiles/76561198002148532', 'https://steamcommunity.com/profiles/76561198002148532'],
]) assert.equal(normalizeSteamProfileUrl(input), expected);

for (const input of [
  'https://steamcommunity.com.evil.example/id/player',
  'https://evil.example/steamcommunity.com/id/player',
  'ftp://steamcommunity.com/id/player',
  'https://user@steamcommunity.com/id/player',
  'https://steamcommunity.com:444/id/player',
  'steamcommunity.com/profiles/7656119800214853',
  'steamcommunity.com/id/one/extra',
  'steamcommunity.com/id/a',
  'steamcommunity.com/id/a%2Fb',
]) assert.throws(() => normalizeSteamProfileUrl(input), /steam-url/);

assert.deepEqual(createSteamSignupMetadata('', ''), {});
assert.deepEqual(createSteamSignupMetadata('Junge', 'steamcommunity.com/id/Junge'), {
  steam_username: 'Junge',
  steam_profile_url: 'https://steamcommunity.com/id/Junge',
});
assert.deepEqual(createSteamSignupMetadata('Junge', ''), {steam_username: 'Junge'});
assert.deepEqual(createAuthSignupMetadata('  Júnior_7 ', 'Junge', 'steamcommunity.com/id/Junge'), {
  username: 'Júnior_7',
  steam_username: 'Junge',
  steam_profile_url: 'https://steamcommunity.com/id/Junge',
});
assert.deepEqual(createAuthSignupMetadata('Junge', '', ''), {username:'Junge'});
console.log('PASS: Steam username and profile URL normalize safely for optional signup metadata.');
