import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { commaArtists, commaArtistsIn } from '@/lib/artistSeparators';

describe('commaArtists', () => {
  it('turns Navidrome separators into commas', () => {
    assert.equal(commaArtists('Gorillaz • De La Soul'), 'Gorillaz, De La Soul');
    assert.equal(commaArtists('A • B • C'), 'A, B, C');
  });

  it('leaves single names and missing ones alone', () => {
    assert.equal(commaArtists('Nirvana'), 'Nirvana');
    assert.equal(commaArtists(undefined), undefined);
  });

  it('rewrites every display name in an answer, leaving lists of artists as they are', () => {
    const answer = {
      album: {
        artist: 'Milky • Mall Grab',
        displayArtist: 'Milky • Mall Grab',
        artists: [{ id: '1', name: 'Milky' }, { id: '2', name: 'Mall Grab' }],
        song: [{ title: 'x', artist: 'Milky • Mall Grab', displayAlbumArtist: 'Milky' }],
      },
      // An artist list (getArtists) names a single artist per entry.
      artist: [{ id: '3', name: 'Ene' }],
    };
    commaArtistsIn(answer);
    assert.equal(answer.album.artist, 'Milky, Mall Grab');
    assert.equal(answer.album.displayArtist, 'Milky, Mall Grab');
    assert.equal(answer.album.song[0].artist, 'Milky, Mall Grab');
    assert.equal(answer.album.song[0].displayAlbumArtist, 'Milky');
    assert.deepEqual(answer.album.artists[1], { id: '2', name: 'Mall Grab' });
    assert.deepEqual(answer.artist, [{ id: '3', name: 'Ene' }]);
  });
});
