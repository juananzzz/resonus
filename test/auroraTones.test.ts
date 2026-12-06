import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { auroraTones, hslToHex, toHsl } from '@/lib/radioColors';

describe('auroraTones', () => {
  it('reads #rrggbb as hsl', () => {
    assert.deepEqual(toHsl('#ff0000').map(Math.round), [0, 100, 50]);
    assert.deepEqual(toHsl('#808080').map(Math.round), [0, 0, 50]);
  });

  it('goes back from hsl to hex', () => {
    assert.equal(hslToHex(0, 100, 50), '#ff0000');
    assert.equal(hslToHex(120, 100, 25), '#008000');
    assert.equal(hslToHex(0, 0, 50), '#808080');
  });

  it('turns the radio colour into four hex colours, with life in a grey', () => {
    const tones = auroraTones('#4c5260');
    for (const c of Object.values(tones)) assert.match(c, /^#[0-9a-f]{6}$/);
    const [, s, l] = toHsl(tones.warm);
    assert.ok(Math.abs(s - 80) < 2 && Math.abs(l - 52) < 2);
  });
});
