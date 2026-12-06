/**
 * Settings › Player › Bottom row: the buttons under the player's controls, and
 * in what order. The same draggable list as the Home buttons, with no
 * exemption: every one of them has another way in. Its rows are shared with
 * Customize (see `PlayerButtonsSections`).
 */
import ReorderableList, { type ReorderableListReorderEvent } from 'react-native-reorderable-list';
import { View } from 'react-native';

import { BottomRowOptions, movedButtons, PlayerButtonRow } from '@/components/PlayerButtonsSections';
import { ScreenHeader, SettingsSafeArea } from '@/components/SettingsUI';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { useSettings } from '@/store/settings';
import { spacing, SCREEN_BOTTOM_PADDING, themed, useTheme } from '@/theme';

export default function PlayerButtonsSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const bottomPad = useScreenBottomPadding();
  const { width } = useScreenSize();
  const t = useT();
  const playerButtons = useSettings((s) => s.playerButtons);
  const setPlayerButtons = useSettings((s) => s.setPlayerButtons);
  return (
    <SettingsSafeArea>
      <ScreenHeader title={t('Bottom row')} />
      <View style={{ paddingHorizontal: centredPadding(width, spacing.lg) }}>
        <BottomRowOptions />
      </View>
      <ReorderableList
        data={playerButtons}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => <PlayerButtonRow button={item} />}
        onReorder={({ from, to }: ReorderableListReorderEvent) => {
          setPlayerButtons(movedButtons(playerButtons, from, to));
        }}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: bottomPad, paddingHorizontal: centredPadding(width, spacing.lg) },
        ]}
      />
    </SettingsSafeArea>
  );
}

const styles = themed(() => ({
  list: { paddingHorizontal: spacing.lg, paddingBottom: SCREEN_BOTTOM_PADDING },
}));
