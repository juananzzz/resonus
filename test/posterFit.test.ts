/** Names that have to fit one line of the Wrapped poster (src/lib/posterFit.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fitSize, slantParts, twoLines } from '@/lib/posterFit';

describe('fitSize', () => {
  it('leaves a short name at its size', () => {
    assert.equal(fitSize('Jazz', 100, 420, -0.05), 100);
    assert.equal(fitSize('', 100, 420), 100);
  });
  it('shrinks a long one, never past the minimum', () => {
    const long = fitSize('Progressive Metal', 100, 420, -0.05);
    assert.ok(long < 100 && long > 40, String(long));
    assert.equal(fitSize('x'.repeat(200), 100, 420), 40);
  });
  it('counts a square per ideograph', () => {
    assert.ok(fitSize('宇多田ヒカル', 100, 420) < fitSize('utadah', 100, 420));
  });
});

describe('twoLines', () => {
  it('breaks where the lines are most alike', () => {
    assert.deepEqual(twoLines('Progressive Metal'), ['Progressive', 'Metal']);
    assert.deepEqual(twoLines('New Wave of Heavy Metal'), ['New Wave of', 'Heavy Metal']);
    assert.deepEqual(twoLines('Jazz'), ['Jazz']);
  });
});

describe('slantParts', () => {
  it('gives back the slant and stretch it was asked for', () => {
    for (const [deg, tall] of [[-10, 1.32], [-8, 1.2], [0, 1.5], [12, 1]]) {
      const { outer: o, scaleX: sx, scaleY: sy, inner: i } = slantParts(deg, tall);
      const m = [
        Math.cos(o) * sx * Math.cos(i) - Math.sin(o) * sy * Math.sin(i),
        -Math.cos(o) * sx * Math.sin(i) - Math.sin(o) * sy * Math.cos(i),
        Math.sin(o) * sx * Math.cos(i) + Math.cos(o) * sy * Math.sin(i),
        -Math.sin(o) * sx * Math.sin(i) + Math.cos(o) * sy * Math.cos(i),
      ];
      const want = [1, Math.tan((deg * Math.PI) / 180) * tall, 0, tall];
      m.forEach((v, k) => assert.ok(Math.abs(v - want[k]) < 1e-9, `${deg} ${tall}: ${m}`));
    }
  });
});
