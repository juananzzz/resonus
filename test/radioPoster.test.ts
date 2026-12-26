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

describe('POSTER_INKS', () => {
  const light = (hex: string) =>
    [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => {
      const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return sum + w * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
  it('prints a name that reads on its paper', () => {
    for (const { paper, ink } of POSTER_INKS) {
      const [a, b] = [light(paper), light(ink)].sort((x, y) => y - x);
      assert.ok((a + 0.05) / (b + 0.05) >= 3, `${ink} on ${paper}: ${((a + 0.05) / (b + 0.05)).toFixed(2)}`);
    }
  });
});
