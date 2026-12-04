import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {
  createInMemoryFaceitConnectStore,
  getPublicFaceitProfileByUserId,
  getPublicFaceitProfileByPlayerId
} from '../services/cj7-faceit-connect.mjs';

test('migration 20261022000100 applies strict public view security and revokes public unlink', () => {
  const migrationPath = 'supabase/migrations/20261022000100_cj7_fix_faceit_public_view_security.sql';
  assert.ok(existsSync(migrationPath), 'Migration file must exist');

  const sql = readFileSync(migrationPath, 'utf8');
  assert.ok(sql.includes('drop policy if exists "Public can view linked faceit badges" on public.user_faceit_profiles;'));
  assert.ok(sql.includes('create or replace view public.public_user_faceit_profiles'));
  assert.ok(sql.includes('security_barrier = true'));
  assert.ok(sql.includes('revoke execute on function public.unlink_faceit_account() from public;'));
  assert.ok(sql.includes('revoke execute on function public.unlink_faceit_account() from anon;'));
  assert.ok(sql.includes('grant execute on function public.unlink_faceit_account() to authenticated, service_role;'));
  assert.ok(sql.includes('get_public_faceit_profile'));
});

test('getPublicFaceitProfileByUserId returns only public fields and hides raw_userinfo', async () => {
  const dummyProfile = {
    user_id: 'user-sec-123',
    faceit_player_id: 'faceit-player-456',
    faceit_nickname: 'coldzera',
    faceit_avatar_url: 'https://avatar.url/pic.jpg',
    raw_userinfo: { email: 'secret@private.com', birthdate: '1990-01-01', guid: 'private-123' },
    linked_at: new Date().toISOString()
  };

  const store = createInMemoryFaceitConnectStore([dummyProfile]);
  const pubProfile = await getPublicFaceitProfileByUserId('user-sec-123', store);

  assert.ok(pubProfile);
  assert.equal(pubProfile.user_id, 'user-sec-123');
  assert.equal(pubProfile.faceit_nickname, 'coldzera');
  assert.equal(pubProfile.faceit_avatar_url, 'https://avatar.url/pic.jpg');
  assert.equal(pubProfile.raw_userinfo, undefined, 'raw_userinfo MUST NOT be exposed publicly');
});

test('getPublicFaceitProfileByPlayerId returns only public fields and hides raw_userinfo', async () => {
  const dummyProfile = {
    user_id: 'user-sec-789',
    faceit_player_id: 'faceit-player-789',
    faceit_nickname: 'fallen',
    faceit_avatar_url: 'https://avatar.url/fallen.jpg',
    raw_userinfo: { email: 'professor@private.com', ip: '127.0.0.1' },
    linked_at: new Date().toISOString()
  };

  const store = createInMemoryFaceitConnectStore([dummyProfile]);
  const pubProfile = await getPublicFaceitProfileByPlayerId('faceit-player-789', store);

  assert.ok(pubProfile);
  assert.equal(pubProfile.user_id, 'user-sec-789');
  assert.equal(pubProfile.faceit_nickname, 'fallen');
  assert.equal(pubProfile.raw_userinfo, undefined, 'raw_userinfo MUST NOT be exposed publicly');
});
