import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cutsAWord, laidOutWhole } from '@/lib/wordBreak';

describe('cutsAWord', () => {
  it('sees a word broken across two lines', () => {
    assert.equal(cutsAWord(['Adult Cont', 'emporary']), true);
  });

  it('accepts breaks between words', () => {
    assert.equal(cutsAWord(['Adult ', 'Contemporary']), false);
    assert.equal(cutsAWord(['Alternative & ', 'Indie']), false);
    assert.equal(cutsAWord(['Hip-', 'Hop']), false);
    assert.equal(cutsAWord(['Alt Rock']), false);
    assert.equal(cutsAWord([]), false);
  });
});

describe('laidOutWhole', () => {
  it('fails a word cut in two or cut off with an ellipsis', () => {
    assert.equal(laidOutWhole(['Adult Cont', 'emporary'], 'Adult Contemporary'), false);
    assert.equal(laidOutWhole(['Adult ', 'Contemp…'], 'Adult Contemporary'), false);
  });

  it('passes a name that fits', () => {
    assert.equal(laidOutWhole(['Adult ', 'Contemporary'], 'Adult Contemporary'), true);
    assert.equal(laidOutWhole(['Alt Rock'], 'Alt Rock'), true);
  });
});
