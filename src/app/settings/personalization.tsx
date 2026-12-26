/**
 * Settings › Appearance: everything about how the app looks, with an album
 * page in sight (see `CustomizeScreen` and `AlbumPagePreview`). Theme and
 * font change the whole app the moment they are picked, the preview with
 * it; lists, album pages, corners and swipes are seen on the album as they
 * change. The search in Settings reads every row here as this screen's, and
 * a result opens its chip (`appearanceChips`).
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AlbumPagePreview, type AlbumZone } from '@/components/AppearancePreview';
import { AccentSettings, BackgroundSettings, FontSettings, ThemeSettings } from '@/components/ThemeSettingsSections';
import {
  AlbumPageSettings,
  CornersSettings,
  GestureSettings,
  ListSettings,
} from '@/components/AppearanceSettingsSections';
import { CustomThemeNotice, CustomThemeSettings } from '@/components/CustomThemeSettings';
import { CustomizePanel, CustomizeScreen } from '@/components/CustomizeScreen';
import { PHONE_H, PHONE_W } from '@/components/PlayerPreview';
import { useT } from '@/i18n';
import { APPEARANCE_CHIPS, appearanceChipForSetting, type AppearanceChip as Chip } from '@/lib/appearanceChips';
import { applyLook, currentLook, defaultLook, LIST_LOOK_KEYS, useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';

const CHIPS = APPEARANCE_CHIPS;

/** Which chip a tap on each part of the album page opens, and back. */
const ZONE_CHIP: Record<AlbumZone, Chip> = { cover: 'corners', header: 'album', rows: 'lists' };
// Album pages and Corners change the cover and the header both, so both show.
const CHIP_ZONE: Partial<Record<Chip, AlbumZone | readonly AlbumZone[]>> = {
  // Its description switch is in the header, over the rows.
  lists: ['header', 'rows'],
  album: ['cover', 'header'],
  corners: ['cover', 'header'],
  gestures: 'rows',
};

const LISTS_WITH_COVER: readonly AlbumZone[] = ['cover', 'header', 'rows'];

const SECTION: Record<Chip, () => React.ReactElement> = {
  theme: () => <ThemeSettings />,
  background: () => <BackgroundSettings />,
  accent: () => <AccentSettings />,
  font: () => <FontSettings />,
  lists: () => <ListSettings />,
  album: () => <AlbumPageSettings />,
  corners: () => <CornersSettings />,
  gestures: () => <GestureSettings />,
  custom: () => <CustomThemeSettings />,
};

/** The chips a custom theme has the say in while one is on. */
const THEMED: Chip[] = ['theme', 'background', 'accent', 'font', 'corners'];

export default function AppearanceSettings() {
  const t = useT();
  const toast = useToast((s) => s.show);
  // A search result names the setting it was asked for: its chip opens.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [chip, setChip] = useState<Chip>(() => appearanceChipForSetting(focus, t) ?? 'theme');
  // The colour is at the top of the page, past what the lists' zoom shows.
  const playlistCoverColor = useSettings((s) => s.playlistCoverColor);
  const zone = chip === 'lists' && playlistCoverColor ? LISTS_WITH_COVER : CHIP_ZONE[chip];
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
      title={t('Appearance')}
      chips={CHIPS}
      chip={chip}
      onChip={setChip}
      previewSize={{ width: PHONE_W, height: PHONE_H }}
      onRestore={restore}
      renderPreview={(scale, stage) => (
        <AlbumPagePreview
          scale={scale}
          stage={stage}
          // The swipes show on the first two rows, pulled aside, while their
          // chip is open.
          swipes={chip === 'gestures'}
          // Rows carry covers on playlists only, so those settings are shown
          // on one; the album page is what its own and the corners change.
          kind={chip === 'lists' || chip === 'gestures' ? 'playlist' : 'album'}
          zone={zone}
          onZone={(z) => setChip(ZONE_CHIP[z])}
          zoneLabel={(z) => label(ZONE_CHIP[z])}
        />
      )}
      renderPanel={({ side, bottomPad }) => (
        <CustomizePanel side={side} bottomPad={bottomPad}>
          {THEMED.includes(chip) ? <CustomThemeNotice /> : null}
          {SECTION[chip]()}
        </CustomizePanel>
      )}
    />
  );
}
