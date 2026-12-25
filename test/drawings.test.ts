import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { folderColors } from '@/lib/folderColors';
import { GENRE_COLORS, genreTints } from '@/lib/genreTints';
import { stationLook, stationOf } from '@/lib/stationLook';

describe('genreTints', () => {
  const names = Array.from({ length: 300 }, (_, i) => `Genre ${i}`);
  for (const columns of [2, 3, 5]) {
    it(`never repeats a color side by side with ${columns} columns`, () => {
      const all = names.map((n) => genreTints(names, columns).get(n));
      all.forEach((c, i) => {
        assert.ok(c && (GENRE_COLORS as readonly string[]).includes(c));
        if (i % columns) assert.notEqual(c, all[i - 1]);
        if (i >= columns) assert.notEqual(c, all[i - columns]);
      });
    });
  }
});

describe('stationLook', () => {
  it('is the same for the same station and tells others apart', () => {
    assert.deepEqual(stationLook('a1'), stationLook('a1'));
    const looks = new Set(Array.from({ length: 40 }, (_, i) => stationLook(`s${i}`).body));
    assert.ok(looks.size >= 6);
  });
});

describe('stationOf', () => {
  it('is only for live stations', () => {
    assert.equal(stationOf({ id: 'r', url: 'http://a/live' }), 'r');
    assert.equal(stationOf({ id: 'e', url: 'http://a/e.mp3', vod: true, podcastChannelId: 'c' }), undefined);
    assert.equal(stationOf({ id: 's' }), undefined);
    assert.equal(stationOf(null), undefined);
  });
});

describe('folderColors', () => {
  it('gives a folder the same colors each time, the back always a full hex', () => {
    assert.deepEqual(folderColors('f1'), folderColors('f1'));
    for (let i = 0; i < 40; i++) assert.match(folderColors(`f${i}`).back, /^#[0-9a-f]{6}$/);
  });
});
