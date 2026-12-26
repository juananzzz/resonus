import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { followsOnAlbum } from '@/lib/albumOrder';

const at = (albumId: string, track?: number, discNumber?: number) => ({ albumId, track, discNumber });

describe('followsOnAlbum', () => {
  it('takes the next track, and the first of the next disc', () => {
    assert.ok(followsOnAlbum(at('a', 1), at('a', 2)));
    assert.ok(followsOnAlbum(at('a', 9, 1), at('a', 1, 2)));
  });
  it('refuses jumps, other records and songs with no number', () => {
    assert.ok(!followsOnAlbum(at('a', 1), at('a', 3)));
    assert.ok(!followsOnAlbum(at('a', 2), at('a', 1)));
    assert.ok(!followsOnAlbum(at('a', 1, 1), at('a', 2, 2)));
    assert.ok(!followsOnAlbum(at('a', 1), at('b', 2)));
    assert.ok(!followsOnAlbum(at('a'), at('a')));
  });
});
