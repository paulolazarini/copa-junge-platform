// Conta React: lógica pura idêntica a modules/account.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as c from '../src/lib/account/core.mjs';
const legacy = readFileSync(new URL('../modules/account.js', import.meta.url), 'utf8');

test('mensagens FACEIT e OTP são as mesmas strings do legado', () => {
  for (const q of ['faceit_status=linked', 'faceit_status=cancelled', 'faceit_error=already_linked', 'faceit_error=player_banned', 'faceit_error=missing_code_or_state', 'faceit_error=invalid_cookie', 'faceit_error=misconfigured', 'faceit_error=token_exchange_failed']) {
    const r = c.faceitParamMessage(new URLSearchParams(q));
    assert.ok(legacy.includes(r.message.slice(0, 28)), r.message);
  }
  assert.equal(c.faceitParamMessage(new URLSearchParams('')), null);
  for (const k of ['rate', 'captcha', 'network', 'email', 'otp-format', 'x']) assert.ok(legacy.includes(c.otpErrorMessage({message: k})));
  for (const k of ['steam-url', 'copa-username', 'steam-username', 'network', 'x']) assert.ok(legacy.includes(c.profileErrorMessage({message: k})));
});

test('metadata do perfil (saveProfile)', () => {
  const old = {username: 'a', steam_username: 's', steam_profile_url: 'https://steamcommunity.com/id/x', steam_id: '1'.repeat(17), steam_avatar_url: 'https://avatars.steamstatic.com/a.jpg', marketing_email_opt_in: true};
  assert.deepEqual(c.buildProfileMetadata(old, {username: 'b', steamUsername: '', steamUrl: ''}, null), {username: 'b', marketing_email_opt_in: true});
  const changed = c.buildProfileMetadata(old, {username: 'b', steamUsername: 'n', steamUrl: 'https://steamcommunity.com/id/y'}, null);
  assert.equal(changed.steam_id, undefined); assert.equal(changed.steam_profile_url, 'https://steamcommunity.com/id/y');
  const same = c.buildProfileMetadata(old, {username: 'b', steamUsername: 'n', steamUrl: old.steam_profile_url}, null);
  assert.equal(same.steam_id, old.steam_id);
  assert.equal(c.needsSteamLookup(old.steam_profile_url, old), false);
  assert.equal(c.needsSteamLookup('https://steamcommunity.com/id/y', old), true);
});

test('callback de auth: limpa credenciais e valida tipo', () => {
  assert.deepEqual(c.parseAuthCallback('', '?x=1'), {callback: false});
  const r = c.parseAuthCallback('#access_token=t&refresh_token=r&type=recovery&expires_in=60', '?code=1&a=b');
  assert.equal(r.valid, true); assert.equal(r.cleanQuery, '?a=b&recovery=1'); assert.equal(r.expiresIn, 60);
  assert.equal(c.parseAuthCallback('#error=x', '').valid, false);
  assert.equal(c.parseAuthCallback('#access_token=t&type=invite', '').valid, false);
  assert.match(legacy, /\['recovery', 'email_change', 'signup', 'magiclink'\]/);
});
