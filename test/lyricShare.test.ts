/** What sharing some lines of lyrics sends. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lyricsShareText } from '@/lib/lyricShare';

const lines = [
  { value: 'First line' },
  { value: 'Second line ' },
  { value: '' },
  { value: 'Fourth line' },
];

describe('lyricsShareText', () => {
  it('sends the lines in the song order, then who they are by (#315)', () => {
    assert.equal(
      lyricsShareText(lines, [3, 0], 'A Song', 'An Artist'),
      'First line\nFourth line\n\n— A Song · An Artist',
    );
  });

  it('leaves out the empty rows of an instrumental gap', () => {
    assert.equal(lyricsShareText(lines, [1, 2, 3], 'S', 'A'), 'Second line\nFourth line\n\n— S · A');
  });

  it('counts a line picked twice once, and ignores one that is not there', () => {
    assert.equal(lyricsShareText(lines, [0, 0, 9, -1], 'S'), 'First line\n\n— S');
  });

  it('says only what it knows about the song', () => {
    assert.equal(lyricsShareText(lines, [0]), 'First line');
    assert.equal(lyricsShareText(lines, [0], undefined, 'Artist'), 'First line\n\n— Artist');
  });
});
