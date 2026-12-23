/** What a password change renews in a profile, and what it leaves alone. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SubsonicAuth } from '@/api/subsonic';
import { renewedCredentials } from '@/lib/renewCredentials';

const base: SubsonicAuth = {
  serverUrl: 'https://music.example.org',
  username: 'juan',
  token: 'old-token',
  salt: 'old-salt',
};

describe('renewedCredentials', () => {
  it('replaces the token and salt of a plain Subsonic profile (#380)', () => {
    const fresh = { ...base, token: 'new-token', salt: 'new-salt' };
    const out = renewedCredentials(base, fresh, 'n3w');
    assert.equal(out.token, 'new-token');
    assert.equal(out.salt, 'new-salt');
    assert.equal(out.password, undefined);
  });

  it('renews the cleartext a proxy or Ampache profile signs in with', () => {
    const current = { ...base, password: 'old', plainAuth: true };
    const fresh = { ...base, token: 't', salt: 's', password: 'n3w', plainAuth: true };
    assert.equal(renewedCredentials(current, fresh, 'n3w').password, 'n3w');
  });

  it('renews the native Navidrome password with the rest', () => {
    const current = { ...base, serverType: 'navidrome', ndPassword: 'old' };
    const fresh = { ...base, serverType: 'navidrome', token: 't', salt: 's', ndPassword: 'n3w' };
    assert.equal(renewedCredentials(current, fresh, 'n3w').ndPassword, 'n3w');
  });

  it('brings a Navidrome password saved by hand along, though sign-in made none', () => {
    // A profile from before sign-in stored it, its type never recorded: the
    // password saved for covers is the old one unless it is renewed here too.
    const current = { ...base, ndPassword: 'old' };
    const fresh = { ...base, token: 't', salt: 's' };
    assert.equal(renewedCredentials(current, fresh, 'n3w').ndPassword, 'n3w');
  });

  it('does not invent a Navidrome password a profile never had', () => {
    const fresh = { ...base, token: 't', salt: 's' };
    assert.equal(renewedCredentials(base, fresh, 'n3w').ndPassword, undefined);
  });

  it('takes the new Jellyfin session whole', () => {
    const current = { ...base, serverType: 'jellyfin', token: '', salt: '', jfToken: 'old', jfUserId: 'u', jfDeviceId: 'd1' };
    const fresh = { ...base, serverType: 'jellyfin', token: '', salt: '', jfToken: 'new', jfUserId: 'u', jfDeviceId: 'd2' };
    const out = renewedCredentials(current, fresh, 'n3w');
    assert.deepEqual([out.jfToken, out.jfUserId, out.jfDeviceId], ['new', 'u', 'd2']);
  });

  it('holds credentials only, so nothing that makes the profile can change', () => {
    const fresh = { ...base, serverUrl: 'https://elsewhere', username: 'someone', token: 't', salt: 's' };
    const out = renewedCredentials(base, fresh, 'n3w');
    assert.deepEqual(Object.keys(out).sort(), [
      'jfDeviceId',
      'jfToken',
      'jfUserId',
      'ndPassword',
      'password',
      'salt',
      'token',
    ]);
  });
});
