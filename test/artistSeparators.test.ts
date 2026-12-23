import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { commaArtists, commaArtistsIn, guestsLine } from '@/lib/artistSeparators';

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

describe('guestsLine', () => {
  const gorillaz = 'Gorillaz';
  it('drops the line when the track is by the page artist alone', () => {
    assert.equal(guestsLine('Gorillaz', undefined, gorillaz), undefined);
    assert.equal(guestsLine('gorillaz ', undefined, gorillaz), undefined);
  });

  it('keeps only the guests, from the list when there is one', () => {
    const artists = [{ name: 'Gorillaz' }, { name: 'De La Soul' }];
    assert.equal(guestsLine('Gorillaz, De La Soul', artists, gorillaz), 'De La Soul');
    assert.equal(guestsLine('Gorillaz, Shaun Ryder, Roses Gabor', undefined, gorillaz), 'Shaun Ryder, Roses Gabor');
  });

  it('leaves other artists, and names with a comma of their own, whole', () => {
    assert.equal(guestsLine('Blur', undefined, gorillaz), 'Blur');
    assert.equal(guestsLine('Earth, Wind & Fire', undefined, gorillaz), 'Earth, Wind & Fire');
    assert.equal(guestsLine('Earth, Wind & Fire', undefined, 'Earth, Wind & Fire'), undefined);
  });

  it('shows everything where the screen names no artist', () => {
    assert.equal(guestsLine('A, B', undefined, undefined), 'A, B');
  });
});
