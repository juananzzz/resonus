import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { POSTER_INKS, POSTER_LEADING, posterInks, posterName } from '@/lib/radioPoster';

describe('posterInks', () => {
  const shelf = Array.from({ length: POSTER_INKS.length }, (_, i) => `artist-${i * 7}`);

  it('gives every radio on a shelf its own, up to as many as there are', () => {
    assert.equal(new Set(shelf.map((id) => posterInks(id, shelf))).size, shelf.length);
  });

  it('keeps going past that', () => {
    const long = [...shelf, 'one-more', 'and-another'];
    for (const id of long) assert.ok(posterInks(id, long));
  });

  it('does not depend on the shelf for a radio that is not on it', () => {
    assert.equal(posterInks('x', shelf), posterInks('x'));
  });
});

describe('posterName', () => {
  it('breaks a name where it comes out largest', () => {
    assert.deepEqual(posterName('AC/DC', 136, 56).lines, ['AC/DC']);
    assert.deepEqual(posterName('Carolina Durante', 136, 56).lines, ['CAROLINA', 'DURANTE']);
    assert.deepEqual(posterName('blink-182', 136, 56).lines, ['BLINK-', '182']);
  });

  it('stays in its box', () => {
    for (const name of ['Red Hot Chili Peppers', 'Rage Against the Machine', 'U2', 'Sigur Rós']) {
      const { lines, size } = posterName(name, 136, 56);
      assert.ok(lines.length * size * POSTER_LEADING <= 57, name);
    }
  });

  it('copes with an empty name and with a very long one', () => {
    assert.ok(posterName('', 136, 56).size > 0);
    assert.ok(posterName('A Very Long Name '.repeat(9), 136, 56).size >= 13);
  });
});
