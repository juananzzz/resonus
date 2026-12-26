import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { reelSizes } from '@/lib/coverStyle';

describe('cassette reels', () => {
  it('pass the tape from the left one to the right one', () => {
    assert.deepEqual(reelSizes(0), [160, 90]);
    assert.deepEqual(reelSizes(1), [90, 160]);
    const [l, r] = reelSizes(0.5);
    assert.equal(l, r);
  });

  it('stay whole past either end, and without a duration', () => {
    assert.deepEqual(reelSizes(1.4), reelSizes(1));
    assert.deepEqual(reelSizes(-1), reelSizes(0));
    assert.deepEqual(reelSizes(NaN), reelSizes(0));
  });
});
