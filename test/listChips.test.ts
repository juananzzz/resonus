import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIST_CHIPS, listChipForSetting } from '@/lib/listChips';
import { SETTINGS_INDEX } from '@/lib/settingsIndex.generated';

describe('list chips', () => {
  it('put every setting the search knows on Lists and albums under a chip', () => {
    const chipped = new Set(LIST_CHIPS.flatMap((c) => c.settings));
    const onScreen = SETTINGS_INDEX.filter((e) => e.screen === 'customize-lists' && e.path.length > 0);
    assert.ok(onScreen.length > 0, 'the search knows the screen');
    assert.deepEqual(onScreen.filter((e) => !chipped.has(e.label)).map((e) => e.label), []);
  });

  it('finds the chip for a label as it reads on screen', () => {
    const es: Record<string, string> = { 'Swipe left': 'Deslizar a la izquierda' };
    const tr = (s: string) => es[s] ?? s;
    assert.equal(listChipForSetting('Deslizar a la izquierda', tr), 'gestures');
    assert.equal(listChipForSetting('Covers', tr), 'corners');
    assert.equal(listChipForSetting(undefined, tr), undefined);
  });
});
