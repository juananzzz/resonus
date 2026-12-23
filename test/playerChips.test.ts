import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chipForSetting, PLAYER_CHIPS } from '@/lib/playerChips';
import { SETTINGS_INDEX } from '@/lib/settingsIndex.generated';

describe('player chips', () => {
  it('put every setting the search knows on the Player screen under a chip', () => {
    const chipped = new Set(PLAYER_CHIPS.flatMap((c) => [c.label, ...c.settings]));
    const missing = SETTINGS_INDEX.filter(
      (e) => e.screen === 'player' && e.path.length > 0 && !chipped.has(e.label),
    ).map((e) => e.label);
    assert.deepEqual(missing, []);
  });

  it('finds the chip for a label as it reads on screen', () => {
    const es: Record<string, string> = { 'Show previous tracks': 'Mostrar anteriores' };
    const tr = (s: string) => es[s] ?? s;
    assert.equal(chipForSetting('Mostrar anteriores', tr), 'queue');
    assert.equal(chipForSetting('Lyrics size', tr), 'lyrics');
    assert.equal(chipForSetting('Nothing like it', tr), undefined);
    assert.equal(chipForSetting(undefined, tr), undefined);
  });
});
