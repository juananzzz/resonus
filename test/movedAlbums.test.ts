/** Albums held under an old and a new id at once (src/lib/movedAlbums.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { movedAlbums, sharedSongs } from '@/lib/movedAlbums';

const old = { id: 'old', songIds: ['a', 'b'] };
const now = { id: 'new', songIds: ['a', 'b'] };
const other = { id: 'other', songIds: ['c'] };
const says = (o: Record<string, string>) => new Map(Object.entries(o));

describe('movedAlbums', () => {
  it('looks up only the songs held twice', () => {
    assert.deepEqual(sharedSongs([old, now, other]), ['a', 'b']);
    assert.deepEqual(sharedSongs([old, other]), []);
    assert.deepEqual(sharedSongs([{ id: 'x', songIds: ['a', 'a'] }]), []);
  });

  it('finds the old id, whichever was stored first', () => {
    const albumOf = says({ a: 'new', b: 'new' });
    assert.deepEqual([...movedAlbums([old, now, other], albumOf)], [['old', 'new']]);
    assert.deepEqual([...movedAlbums([now, old], albumOf)], [['old', 'new']]);
  });

  it('follows songs added to the album since', () => {
    const grown = { id: 'new', songIds: ['a', 'b', 'd'] };
    assert.equal(movedAlbums([old, grown], says({ a: 'new', b: 'new' })).get('old'), 'new');
  });

  it('leaves an album that only lost some songs', () => {
    const part = { id: 'new', songIds: ['a'] };
    assert.equal(movedAlbums([old, part], says({ a: 'new' })).size, 0);
  });

  it('leaves it when the new album is not held, or nothing is known', () => {
    assert.equal(movedAlbums([old], says({ a: 'new', b: 'new' })).size, 0);
    assert.equal(movedAlbums([old, now], new Map()).size, 0);
  });
});
