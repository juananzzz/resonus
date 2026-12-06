import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { auroraTones, toHsl } from '@/lib/radioColors';

describe('auroraTones', () => {
  it('reads #rrggbb as hsl', () => {
    assert.deepEqual(toHsl('#ff0000').map(Math.round), [0, 100, 50]);
    assert.deepEqual(toHsl('#808080').map(Math.round), [0, 0, 50]);
  });

  it('turns the radio colour into four valid hsl colours, with life in a grey', () => {
    const tones = auroraTones('#4c5260');
    for (const c of Object.values(tones)) assert.match(c, /^hsl\(\d+, \d+%, \d+%\)$/);
    assert.match(tones.warm, /, 80%, 52%\)$/);
  });
});
