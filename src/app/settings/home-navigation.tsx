/**
 * Settings › Home & tabs: how Home, the navigation bar, Explore and Your
 * library are laid out, with the screen they change drawn above the rows
 * (see `CustomizeScreen` and `HomeTabsPreview`). What used to be nine screens
 * is five chips; a tap on a part of the preview opens the chip for it, and a
 * settings search result opens the chip its setting is under.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollViewContainer } from 'react-native-reorderable-list';

import { CustomThemeNotice } from '@/components/CustomThemeSettings';
import { CustomizeScreen } from '@/components/CustomizeScreen';
import { HomeTabsPreview, type HomeTabsPage, type HomeTabsZone } from '@/components/HomeTabsPreview';
import {
  ExploreSettings,
  HomeSectionsSettings,
  HomeChipsSettings,
  HomeTopSettings,
  QuickGridSettings,
  LibrarySettings,
  NavigationBarSettings,
} from '@/components/HomeTabsSettingsSections';
import { PHONE_H, PHONE_W } from '@/components/PlayerPreview';
import { settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { HOME_TABS_CHIPS, homeTabsChipForSetting, type HomeTabsChip as Chip } from '@/lib/homeTabsChips';
import { applyLook, currentLook, defaultLook, HOME_TABS_LOOK_KEYS } from '@/store/settings';
import { useToast } from '@/store/toast';
import { look } from '@/theme';

const ZONE_CHIP: Record<HomeTabsZone, Chip> = {
  top: 'home',
  chips: 'chips',
  grid: 'grid',
  sections: 'sections',
  bar: 'bar',
  explore: 'explore',
  library: 'library',
};
const CHIP_ZONE: Record<Chip, HomeTabsZone> = {
  home: 'top',
  chips: 'chips',
  grid: 'grid',
  sections: 'sections',
  bar: 'bar',
  explore: 'explore',
  library: 'library',
};
/** The screen drawn for each chip: the bar's is shown under Home. */
const CHIP_PAGE: Record<Chip, HomeTabsPage> = {
  home: 'home',
  chips: 'home',
  grid: 'home',
  sections: 'home',
  bar: 'home',
  explore: 'explore',
  library: 'library',
};

const SECTION: Record<Chip, () => React.ReactElement> = {
  home: () => <HomeTopSettings />,
  chips: () => <HomeChipsSettings />,
  grid: () => <QuickGridSettings />,
  sections: () => <HomeSectionsSettings />,
  bar: () => <NavigationBarSettings />,
  explore: () => <ExploreSettings />,
  library: () => <LibrarySettings />,
};

export default function HomeNavigationSettings() {
  const t = useT();
  const toast = useToast((s) => s.show);
  // A search result names the setting it was asked for: its chip opens.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [chip, setChip] = useState<Chip>(() => homeTabsChipForSetting(focus, t) ?? 'home');
  const label = (key: Chip) => t(HOME_TABS_CHIPS.find((c) => c.key === key)!.label);

  /** Back to how a new install lays things out, with the way back in the toast. */
  const restore = () => {
    const before = currentLook(HOME_TABS_LOOK_KEYS);
    applyLook(defaultLook(HOME_TABS_LOOK_KEYS));
    // The label through a name: in place, the settings search reads a
    // `label: t(…)` as a setting of this screen.
    const undo = t('Undo');
    toast(t('Settings restored'), { label: undo, run: () => applyLook(before) });
  };

  // The chips the theme that is on has the say in, when it brings a layout.
  const { home, tabs } = look().layout;
  const themed: Chip[] = [
    ...(home.length > 0 ? (['chips', 'grid', 'sections'] as const) : []),
    ...(tabs.length > 0 ? (['bar'] as const) : []),
  ];

  return (
    <CustomizeScreen
      title={t('Home & tabs')}
      chips={HOME_TABS_CHIPS}
      chip={chip}
      onChip={setChip}
      previewSize={{ width: PHONE_W, height: PHONE_H }}
      onRestore={restore}
      renderPreview={(scale, stage) => (
        <HomeTabsPreview
          scale={scale}
          stage={stage}
          page={CHIP_PAGE[chip]}
          zone={CHIP_ZONE[chip]}
          onZone={(z) => setChip(ZONE_CHIP[z])}
          zoneLabel={(z) => label(ZONE_CHIP[z])}
        />
      )}
      renderPanel={({ side, bottomPad }) => (
        // The scroll the chips' lists drag inside: one that knows them, so a
        // drag on a grip is a drag and anywhere else a scroll.
        <ChipPanel key={chip} side={side} bottomPad={bottomPad}>
          {themed.includes(chip) ? <CustomThemeNotice /> : null}
          {SECTION[chip]()}
        </ChipPanel>
      )}
    />
  );
}

/**
 * The scroll the chips' lists drag inside: one that knows them, so a drag on
 * a grip is a drag and anywhere else a scroll.
 */
function ChipPanel({ side, bottomPad, children }: { side: number; bottomPad: number; children: React.ReactNode }) {
  return (
    <ScrollViewContainer
      contentContainerStyle={[
        settingsStyles.content,
        { paddingHorizontal: side, paddingBottom: bottomPad },
      ]}
    >
      {children}
    </ScrollViewContainer>
  );
}
