/**
 * Settings › Appearance › Customize: how lists and album pages look, with an
 * album page beside the settings that draw it (see `CustomizeScreen` and
 * `AlbumPagePreview`). The chips hold the same rows as the Appearance list,
 * from the same components (`AppearanceSettingsSections`); the list is still
 * what the search in Settings finds.
 */
import { useState } from 'react';

import { AlbumPagePreview, type AlbumZone } from '@/components/AppearancePreview';
import {
  AlbumPageSettings,
  CornersSettings,
  GestureSettings,
  ListSettings,
} from '@/components/AppearanceSettingsSections';
import { CustomizePanel, CustomizeScreen } from '@/components/CustomizeScreen';
import { PHONE_H, PHONE_W } from '@/components/PlayerPreview';
import { useT } from '@/i18n';
import { applyLook, currentLook, defaultLook, LIST_LOOK_KEYS } from '@/store/settings';
import { useToast } from '@/store/toast';

type Chip = 'lists' | 'album' | 'corners' | 'gestures';

const CHIPS: { key: Chip; label: string }[] = [
  { key: 'lists', label: 'Lists' },
  { key: 'album', label: 'Album pages' },
  { key: 'corners', label: 'Corners' },
  { key: 'gestures', label: 'Gestures' },
];

/** Which chip a tap on each part of the album page opens, and back. */
const ZONE_CHIP: Record<AlbumZone, Chip> = { cover: 'corners', header: 'album', rows: 'lists' };
const CHIP_ZONE: Record<Chip, AlbumZone> = {
  lists: 'rows',
  album: 'header',
  corners: 'cover',
  gestures: 'rows',
};

const SECTION: Record<Chip, () => React.ReactElement> = {
  lists: () => <ListSettings />,
  album: () => <AlbumPageSettings />,
  corners: () => <CornersSettings />,
  gestures: () => <GestureSettings />,
};

export default function CustomizeLists() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [chip, setChip] = useState<Chip>('lists');
  const title = t('Customize with preview');
  const label = (key: Chip) => t(CHIPS.find((c) => c.key === key)!.label);

  /** Back to how a new install looks, with the way back in the toast. */
  const restore = () => {
    const before = currentLook(LIST_LOOK_KEYS);
    applyLook(defaultLook(LIST_LOOK_KEYS));
    // The label through a name: in place, the settings search reads a
    // `label: t(…)` as a setting of this screen.
    const undo = t('Undo');
    toast(t('Settings restored'), { label: undo, run: () => applyLook(before) });
  };

  return (
    <CustomizeScreen
      // Through a name, not `t(…)` in place: the settings search takes a
      // screen titled in place for one of its own, and these settings are
      // already found on the Appearance list.
      title={title}
      chips={CHIPS}
      chip={chip}
      onChip={setChip}
      previewSize={{ width: PHONE_W, height: PHONE_H }}
      onRestore={restore}
      renderPreview={(scale) => (
        <AlbumPagePreview
          scale={scale}
          // The swipes show on the first two rows, pulled aside, while their
          // chip is open.
          swipes={chip === 'gestures'}
          // Rows carry covers on playlists only, so those settings are shown
          // on one; the album page is what its own and the corners change.
          kind={chip === 'lists' || chip === 'gestures' ? 'playlist' : 'album'}
          zone={CHIP_ZONE[chip]}
          onZone={(z) => setChip(ZONE_CHIP[z])}
          zoneLabel={(z) => label(ZONE_CHIP[z])}
        />
      )}
      renderPanel={({ side, bottomPad }) => (
        <CustomizePanel side={side} bottomPad={bottomPad}>
          {SECTION[chip]()}
        </CustomizePanel>
      )}
    />
  );
}
