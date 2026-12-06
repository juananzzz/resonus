import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { APPEARANCE_CHIPS, appearanceChipForSetting } from '@/lib/appearanceChips';
import { SETTINGS_INDEX } from '@/lib/settingsIndex.generated';

describe('appearance chips', () => {
  it('put every setting the search knows on Appearance under a chip', () => {
    const chipped = new Set(APPEARANCE_CHIPS.flatMap((c) => [c.label, ...c.settings]));
    const onScreen = SETTINGS_INDEX.filter((e) => e.screen === 'personalization' && e.path.length > 0);
    assert.ok(onScreen.length > 0, 'the search knows the screen');
    assert.deepEqual(onScreen.filter((e) => !chipped.has(e.label)).map((e) => e.label), []);
  });

  it('finds the chip for a label as it reads on screen', () => {
    const es: Record<string, string> = { 'Swipe left': 'Deslizar a la izquierda' };
    const tr = (s: string) => es[s] ?? s;
    assert.equal(appearanceChipForSetting('Deslizar a la izquierda', tr), 'gestures');
    assert.equal(appearanceChipForSetting('Covers', tr), 'corners');
    assert.equal(appearanceChipForSetting('Pure black', tr), 'theme');
    assert.equal(appearanceChipForSetting(undefined, tr), undefined);
  });
});
