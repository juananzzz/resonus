/**
 * Settings › Android Auto: the tabs the car shows and what its Home holds,
 * each a list to switch and drag (#438).
 */
import { StyleSheet, Text } from 'react-native';
import { ScrollViewContainer } from 'react-native-reorderable-list';

import { DragList, DragRow, ListTitle } from '@/components/DragList';
import type Icon from '@/components/Icon';
import { SettingsPage, settingsStyles } from '@/components/SettingsUI';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useT } from '@/i18n';
import { CAR_TABS_MAX, type CarHomeKey, type CarItem, carTabs, type CarTabKey } from '@/lib/carLayout';
import { useSettings } from '@/store/settings';
import { spacing, useTheme } from '@/theme';

type Look = { label: string; icon: keyof typeof Icon.glyphMap };

const TAB: Record<CarTabKey, Look> = {
  home: { label: 'Home', icon: 'home-outline' },
  recents: { label: 'Recents', icon: 'time-outline' },
  library: { label: 'Library', icon: 'library-outline' },
  favorites: { label: 'Favorites', icon: 'heart-outline' },
  playlists: { label: 'Playlists', icon: 'list' },
  albums: { label: 'Albums', icon: 'disc-outline' },
  artists: { label: 'Artists', icon: 'people-outline' },
};

const HOME: Record<CarHomeKey, Look> = {
  shuffle: { label: 'Shuffle', icon: 'shuffle' },
  favorites: { label: 'Favorites', icon: 'heart-outline' },
  added: { label: 'Recently added', icon: 'sparkles-outline' },
  frequent: { label: 'Most played', icon: 'trending-up-outline' },
  recent: { label: 'Recently played', icon: 'time-outline' },
  playlists: { label: 'Playlists', icon: 'list' },
  albums: { label: 'Albums', icon: 'disc-outline' },
  artists: { label: 'Artists', icon: 'people-outline' },
};

function toggled<K extends string>(items: CarItem<K>[], key: K, enabled: boolean): CarItem<K>[] {
  return items.map((i) => (i.key === key ? { ...i, enabled } : i));
}

export default function CarSettings() {
  useTheme();
  const t = useT();
  const bottomPad = useScreenBottomPadding();
  const tabs = useSettings((s) => s.carTabs);
  const setTabs = useSettings((s) => s.setCarTabs);
  const home = useSettings((s) => s.carHome);
  const setHome = useSettings((s) => s.setCarHome);
  const full = carTabs(tabs).length >= CAR_TABS_MAX;

  return (
    <SettingsPage title={t('Android Auto')}>
      <ScrollViewContainer contentContainerStyle={[settingsStyles.content, { paddingBottom: bottomPad }]}>
        <ListTitle label={t('Tabs in the car')} />
        <Text style={[settingsStyles.rowDescription, styles.note]}>
          {t('Android Auto shows up to {n}. If the car is connected, changes may need it to connect again.', {
            n: CAR_TABS_MAX,
          })}
        </Text>
        <DragList
          all={tabs}
          onReorder={setTabs}
          row={(i) => (
            <DragRow
              label={t(TAB[i.key].label)}
              icon={TAB[i.key].icon}
              enabled={i.enabled}
              fixed={i.key === 'home'}
              disabled={full && !i.enabled && i.key !== 'home'}
              onToggle={(v) => setTabs(toggled(tabs, i.key, v))}
            />
          )}
        />
        <ListTitle label={t('Home in the car')} />
        <DragList
          all={home}
          onReorder={setHome}
          row={(i) => (
            <DragRow
              label={t(HOME[i.key].label)}
              icon={HOME[i.key].icon}
              enabled={i.enabled}
              onToggle={(v) => setHome(toggled(home, i.key, v))}
            />
          )}
        />
      </ScrollViewContainer>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: spacing.xs, marginBottom: spacing.sm },
});
