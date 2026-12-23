/**
 * Settings › Player: every setting of the player, with a preview that never
 * leaves the screen (see `CustomizeScreen`). The settings sit under it in
 * chips, one part of the player each (`playerChips`), and a tap on a part of
 * the preview opens its chip: the thing to change is where the finger
 * already is. A search result opens the chip its setting is under.
 *
 * The rows come from `PlayerSettingsSections` and `PlayerButtonsSections`;
 * the settings search reads them as this screen's.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import ReorderableList, { type ReorderableListReorderEvent } from 'react-native-reorderable-list';

import { CustomizePanel, CustomizeScreen } from '@/components/CustomizeScreen';
import { BottomRowOptions, movedButtons, PlayerButtonRow } from '@/components/PlayerButtonsSections';
import {
  LyricsScreenPreview,
  MiniHomePreview,
  PHONE_H,
  PHONE_W,
  PlayerScreenPreview,
  type PreviewZone,
  QueuePreview,
} from '@/components/PlayerPreview';
import {
  AnimatedCoverSettings,
  BackgroundSettings,
  ButtonsSettings,
  CoverGestureSettings,
  ElementsSettings,
  LyricsSettings,
  MiniPlayerSettings,
  QueueSettings,
} from '@/components/PlayerSettingsSections';
import { useT } from '@/i18n';
import { chipForSetting, PLAYER_CHIPS, type PlayerChip as Chip } from '@/lib/playerChips';
import { applyLook, currentLook, defaultLook, PLAYER_LOOK_KEYS, useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { spacing } from '@/theme';

/** Which chip a tap on each part of the preview opens. */
const ZONE_CHIP: Record<PreviewZone, Chip> = {
  screen: 'background',
  header: 'controls',
  cover: 'cover',
  info: 'elements',
  controls: 'controls',
  bottom: 'controls',
};
const CHIP_ZONE: Partial<Record<Chip, readonly PreviewZone[]>> = {
  background: ['screen'],
  cover: ['cover'],
  animated: ['cover'],
  // Down to the row under the controls, so the card ends below the play
  // button instead of through it.
  elements: ['info', 'bottom'],
  // From the title row, where the heart and the menu trade places, down to
  // the row under the controls: a card from the controls down left that swap
  // out of sight (#392).
  controls: ['info', 'controls', 'bottom'],
};

const SECTION: Record<Exclude<Chip, 'controls'>, () => React.ReactElement> = {
  background: () => <BackgroundSettings />,
  cover: () => <CoverGestureSettings />,
  animated: () => <AnimatedCoverSettings />,
  elements: () => <ElementsSettings />,
  mini: () => <MiniPlayerSettings />,
  queue: () => <QueueSettings />,
  lyrics: () => <LyricsSettings />,
};

export default function PlayerSettings() {
  const t = useT();
  const toast = useToast((s) => s.show);
  // A search result names the setting it was asked for: its chip opens.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [chip, setChip] = useState<Chip>(() => chipForSetting(focus, t) ?? 'background');
  const label = (key: Chip) => t(PLAYER_CHIPS.find((c) => c.key === key)!.label);

  /** Back to how a new install looks, with the way back in the toast. */
  const restore = () => {
    const before = currentLook(PLAYER_LOOK_KEYS);
    applyLook(defaultLook(PLAYER_LOOK_KEYS));
    // The label through a name: in place, the settings search reads a
    // `label: t(…)` as a setting of this screen.
    const undo = t('Undo');
    toast(t('Settings restored'), { label: undo, run: () => applyLook(before) });
  };

  return (
    <CustomizeScreen
      title={t('Player')}
      chips={PLAYER_CHIPS}
      chip={chip}
      onChip={setChip}
      previewSize={{ width: PHONE_W, height: PHONE_H }}
      onRestore={restore}
      renderPreview={(scale, stage) =>
        chip === 'mini' ? (
          <MiniHomePreview scale={scale} stage={stage} />
        ) : chip === 'lyrics' ? (
          <LyricsScreenPreview scale={scale} stage={stage} />
        ) : chip === 'queue' ? (
          <QueuePreview scale={scale} stage={stage} />
        ) : (
          <PlayerScreenPreview
            scale={scale}
            stage={stage}
            zone={CHIP_ZONE[chip]}
            onZone={(z) => setChip(ZONE_CHIP[z])}
            zoneLabel={(z) => label(ZONE_CHIP[z])}
          />
        )
      }
      renderPanel={({ side, bottomPad }) =>
        chip === 'controls' ? (
          // The list that drags has to be the scroll itself: one inside
          // another scroll cannot tell a drag from a scroll. The other button
          // settings ride above it, in its header.
          <ControlsPanel side={side} bottomPad={bottomPad} />
        ) : (
          <CustomizePanel side={side} bottomPad={bottomPad}>
            {SECTION[chip]()}
          </CustomizePanel>
        )
      }
    />
  );
}

/** The buttons' chip: the list that drags is the scroll itself. */
function ControlsPanel({ side, bottomPad }: { side: number; bottomPad: number }) {
  const playerButtons = useSettings((s) => s.playerButtons);
  const setPlayerButtons = useSettings((s) => s.setPlayerButtons);
  return (
    <ReorderableList
      data={playerButtons}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => <PlayerButtonRow button={item} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
          <ButtonsSettings />
          <BottomRowOptions />
        </View>
      }
      onReorder={({ from, to }: ReorderableListReorderEvent) => {
        setPlayerButtons(movedButtons(playerButtons, from, to));
      }}
      contentContainerStyle={{ paddingHorizontal: side, paddingBottom: bottomPad }}
    />
  );
}
