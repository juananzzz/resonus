import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { artistsOfAlbums } from '@/lib/artistAlbums';

describe('Artists read off albums', () => {
  it('gives each artist once, and every one of a shared album', () => {
    const artists = artistsOfAlbums([
      { id: '1', name: 'One', artist: 'A • B', artistId: 'a', artists: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] },
      { id: '2', name: 'Two', artist: 'A', artistId: 'a' },
      { id: '3', name: 'Three', artist: 'C', artistId: 'c' },
    ]);
    assert.deepEqual(artists, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]);
  });

  it('leaves out compilations and albums with no artist to open', () => {
    assert.deepEqual(
      artistsOfAlbums([
        { id: '1', name: 'Hits', artist: 'Various Artists', artistId: 'va' },
        { id: '2', name: 'Loose', artist: 'Someone' },
      ]),
      [],
    );
  });
});
