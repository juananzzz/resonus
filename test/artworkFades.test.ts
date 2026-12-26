/** The full-bleed cover: the ink over its top edge and the fades into its edges. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inkOnArtwork } from '@/lib/artworkColors';
import { easedFade } from '@/lib/fade';

describe('inkOnArtwork', () => {
  it('is dark on a light cover and light on a dark one', () => {
    assert.equal(inkOnArtwork('#e8f0f8'), '#171717');
    assert.equal(inkOnArtwork('#ffd800'), '#171717');
    assert.equal(inkOnArtwork('#5b0a68'), '#ffffff');
    assert.equal(inkOnArtwork('transparent'), '#ffffff');
  });
});

describe('easedFade', () => {
  it('holds the first quarter unless told not to', () => {
    assert.equal(easedFade('#102030', 'transparent').locations[1], 0.25);
    const { colors, locations } = easedFade('#102030', 'transparent', { hold: 0 });
    assert.equal(locations[1], 0);
    assert.equal(colors.at(-1), 'rgba(16, 32, 48, 0)');
    assert.ok(locations.every((l, i) => i === 0 || l >= locations[i - 1]));
  });
});
