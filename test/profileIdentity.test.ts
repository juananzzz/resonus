/** Which profile is the one in use, which removing it has to leave first. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SubsonicAuth } from '@/api/subsonic';
import { accountChanged, isActiveProfile } from '@/lib/profileIdentity';
import type { Profile } from '@/store/auth';

const juan: SubsonicAuth = { serverUrl: 'https://a.example', username: 'juan', token: 't', salt: 's' };
const server: Profile = { ...juan, _type: 'server' };
const phone: Profile = { _type: 'offline', name: 'Offline', source: { mode: 'device' } };
const folder: Profile = { _type: 'offline', name: 'Music', source: { mode: 'folder', uris: ['x', 'y'] } };

describe('isActiveProfile', () => {
  it('the local profile, while in it', () => {
    const s = { auth: null, offline: true, offlineSource: { mode: 'device' as const } };
    assert.equal(isActiveProfile(phone, s), true);
    assert.equal(isActiveProfile(folder, s), false);
    assert.equal(isActiveProfile(server, s), false);
  });
  it('folders in another order are the same source', () => {
    const s = { auth: null, offline: true, offlineSource: { mode: 'folder' as const, uris: ['y', 'x'] } };
    assert.equal(isActiveProfile(folder, s), true);
    assert.equal(isActiveProfile(phone, s), false);
  });
  it('a server account that is offline is not the local profile', () => {
    // The source of the last local session can still be around.
    const s = { auth: juan, offline: true, offlineSource: { mode: 'device' as const } };
    assert.equal(isActiveProfile(phone, s), false);
    assert.equal(isActiveProfile(server, s), true);
  });
  it('the account through another of its addresses', () => {
    const both = ['https://a.example', 'https://b.example'];
    const s = { auth: { ...juan, serverUrl: both[1], urls: both }, offline: false, offlineSource: null };
    assert.equal(isActiveProfile(server, s), true);
    assert.equal(isActiveProfile({ ...server, username: 'other' }, s), false);
  });
  it('signed out, none', () => {
    const s = { auth: null, offline: false, offlineSource: null };
    for (const p of [server, phone, folder]) assert.equal(isActiveProfile(p, s), false);
  });
});

describe('accountChanged', () => {
  const ana: SubsonicAuth = { ...juan, username: 'ana', token: 'ta' };
  const anas: Profile = { ...ana, _type: 'server' };
  const change = () => ({ token: 'new' });

  it('changes the session and its profile', () => {
    const next = accountChanged(juan, [server, anas, phone], juan, change);
    assert.equal(next.auth?.token, 'new');
    assert.deepEqual(next.profiles, [{ ...server, token: 'new' }, anas, phone]);
  });
  it('leaves the session alone when the profile was switched meanwhile', () => {
    const next = accountChanged(ana, [anas, server], juan, change);
    assert.equal(next.auth, ana);
    assert.deepEqual(next.profiles, [anas, { ...server, token: 'new' }]);
  });
  it('and when signed out', () => {
    assert.equal(accountChanged(null, [server], juan, change).auth, null);
  });
});
