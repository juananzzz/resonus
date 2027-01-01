/** What an imported settings file does to the equalizer, pins and folders. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  accountMarks,
  levelsFor,
  mergeFolders,
  mergePins,
  pinsOnMerged,
  readEqualizer,
  readLibrary,
  sameAccount,
} from '@/lib/settingsExtras';

const auth = { username: 'marta', serverUrl: 'https://music.example', urls: ['http://192.168.1.5:4533', 'https://music.example'] };
const folder = (id: string, name: string, playlists: string[]) => ({ id, name, created: 1, playlists });

describe('the account of a file', () => {
  it('is the same through any of its addresses', () => {
    const marks = accountMarks(auth);
    assert.equal(sameAccount(marks, { username: 'marta', serverUrl: 'http://music.example/' }), true);
    assert.equal(sameAccount(marks, { username: 'marta', serverUrl: 'http://192.168.1.5:4533' }), true);
  });
  it('is not another user, another server or the local profile', () => {
    const marks = accountMarks(auth);
    assert.equal(sameAccount(marks, { ...auth, username: 'leo' }), false);
    assert.equal(sameAccount(marks, { username: 'marta', serverUrl: 'https://other.example' }), false);
    assert.equal(sameAccount(marks, null), false);
  });
  it('does not show the address or the name', () => {
    assert.doesNotMatch(accountMarks(auth).join(), /music|192|marta/);
  });
});

describe('reading a file', () => {
  it('an old one has neither', () => {
    assert.equal(readEqualizer(undefined), null);
    assert.equal(readLibrary(undefined), null);
  });
  it('drops what is not what it should be', () => {
    assert.equal(readEqualizer({ enabled: true, bands: [{ freq: 'x', level: 1 }] }), null);
    assert.deepEqual(readLibrary({ account: ['a', 3], pins: { 'album:1': 5, bad: 'x' }, folders: [null, { id: 'f', name: 'F', playlists: ['p', 2] }] }), {
      account: ['a'],
      pins: { 'album:1': 5 },
      folders: [{ id: 'f', name: 'F', created: 0, playlists: ['p'] }],
    });
  });
});

describe('the equalizer on another phone', () => {
  const saved = [{ freq: 100, level: 600 }, { freq: 1000, level: 0 }, { freq: 10000, level: -400 }];
  it('is the same on the same bands', () => {
    assert.deepEqual(levelsFor(saved, [100, 1000, 10000], -1500, 1500), [600, 0, -400]);
  });
  it('follows the curve on others, inside the range', () => {
    assert.deepEqual(levelsFor(saved, [50, 316.2278, 20000], -300, 500), [500, 300, -300]);
  });
});

describe('pins and folders', () => {
  it('pins here stay, and the ones that fit are added', () => {
    assert.deepEqual(mergePins({ a: 9 }, { c: 3, b: 2, a: 1 }, 2), { a: 9, b: 2 });
  });
  it('over an empty phone, the file as it was', () => {
    const saved = [folder('1', 'Rock', ['p1', 'p2']), folder('2', 'Empty', [])];
    assert.deepEqual(mergeFolders([], saved), saved);
  });
  it('none is lost, and a playlist is in one folder only', () => {
    const here = [folder('9', 'Rock', ['p3']), folder('8', 'Mine', ['p1', 'p4'])];
    const out = mergeFolders(here, [folder('1', 'Rock', ['p1', 'p2']), folder('2', 'Jazz', ['p2', 'p5'])]);
    assert.deepEqual(out.map((f) => [f.name, f.playlists]), [
      ['Rock', ['p1', 'p2', 'p3']],
      ['Mine', ['p4']],
      ['Jazz', ['p5']],
    ]);
  });
  it('the pin of a folder joined by name goes to the one here', () => {
    const saved = [folder('1', 'Rock', []), folder('2', 'Jazz', [])];
    const merged = mergeFolders([folder('9', 'Rock', [])], saved);
    const pins = { 'folder:1': 5, 'folder:2': 6, 'album:a': 7 };
    assert.deepEqual(pinsOnMerged(pins, saved, merged), { 'folder:9': 5, 'folder:2': 6, 'album:a': 7 });
  });
  it('importing twice changes nothing', () => {
    const saved = [folder('1', 'Rock', ['p1'])];
    assert.deepEqual(mergeFolders(mergeFolders([], saved), saved), saved);
  });
});
