/** Counted nouns: the form each language picks for a number. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { artistsLabel, countWord, songsLabel } from '@/i18n/messages';

describe('plurals', () => {
  it('Polish uses the singular for exactly 1', () => {
    assert.deepEqual([1, 2, 5, 12, 21, 22, 101].map((n) => songsLabel(n, 'pl')), [
      '1 utwór', '2 utwory', '5 utworów', '12 utworów', '21 utworów', '22 utwory', '101 utworów',
    ]);
  });
  it('Russian uses it for 21 too', () => {
    assert.equal(songsLabel(21, 'ru'), '21 композиция');
    assert.equal(songsLabel(11, 'ru'), '11 композиций');
  });
  it('Turkish and Hungarian leave the noun alone after a number', () => {
    assert.equal(songsLabel(5, 'tr'), '5 şarkı');
    assert.equal(songsLabel(5, 'hu'), '5 dal');
  });
  it('counts are not left in English', () => {
    assert.equal(artistsLabel(5, 'de'), '5 Künstler');
    assert.equal(countWord('play', 3, 'fr'), 'écoutes');
    assert.equal(songsLabel(3, 'zh-CN'), '3 首歌曲');
  });
});
