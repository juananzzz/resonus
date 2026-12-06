import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HOME_TABS_CHIPS, homeTabsChipForSetting } from '@/lib/homeTabsChips';
import { SETTINGS_INDEX } from '@/lib/settingsIndex.generated';

describe('home and tabs chips', () => {
  it('put every setting the search knows on Home & tabs under a chip', () => {
    const chipped = new Set(HOME_TABS_CHIPS.flatMap((c) => [c.label, ...c.settings]));
    const onScreen = SETTINGS_INDEX.filter((e) => e.screen === 'home-navigation' && e.path.length > 0);
    assert.ok(onScreen.length > 0, 'the search knows the screen');
    assert.deepEqual(onScreen.filter((e) => !chipped.has(e.label)).map((e) => e.label), []);
  });

  it('finds the chip for a label as it reads on screen', () => {
    const es: Record<string, string> = { 'Show tab names': 'Mostrar nombres de pestañas' };
    const tr = (s: string) => es[s] ?? s;
    assert.equal(homeTabsChipForSetting('Mostrar nombres de pestañas', tr), 'bar');
    assert.equal(homeTabsChipForSetting('Radios on Home', tr), 'sections');
    assert.equal(homeTabsChipForSetting('Explore', tr), 'explore');
    assert.equal(homeTabsChipForSetting(undefined, tr), undefined);
  });
});
