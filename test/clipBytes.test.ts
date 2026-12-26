import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { clipBytes } from '@/lib/clipBytes';

describe('clipBytes', () => {
  it('leaves what fits as it is', () => assert.equal(clipBytes('Señorita', 9), 'Señorita'));

  it('counts bytes and never splits a character', () => {
    for (const text of ['a'.repeat(300), 'ñ'.repeat(300), '夜'.repeat(300), '🎧'.repeat(300)]) {
      const cut = clipBytes(text, 121);
      const size = Buffer.byteLength(cut);
      assert.ok(size <= 121 && size > 117);
      assert.ok(text.startsWith(cut));
      assert.ok(!cut.includes('\ufffd') && Buffer.from(cut).toString() === cut);
    }
  });
});
