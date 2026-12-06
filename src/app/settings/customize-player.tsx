/**
 * Settings › Player › Customize: every setting of the player with a preview
 * that never leaves the screen.
 *
 * On the list the preview could only head the page, and most of what it shows
 * is set further down, where it had scrolled away. Here it stays at the top
 * and the settings sit under it in chips, one part of the player each. A tap
 * on a part of the preview opens its chip: the thing to change is where the
 * finger already is.
 *
 * The chips hold every setting the list has, from the same components (see
 * `PlayerSettingsSections`), so the two cannot drift apart; the bottom row's
 * buttons are dragged into order here as on their own screen. The list is
 * still what the search in Settings finds.
 */
import { useState } from 'react';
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
import { applyLook, currentLook, defaultLook, PLAYER_LOOK_KEYS, useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';

type Chip =
  | 'background'
  | 'elements'
  | 'controls'
  | 'bottom'
  | 'cover'
  | 'mini'
  | 'animated'
  | 'queue'
  | 'lyrics';

/** In the order of the player, top to bottom, then what is not on it. */
const CHIPS: { key: Chip; label: string }[] = [
  { key: 'background', label: 'Background' },
  { key: 'cover', label: 'Cover art' },
  { key: 'elements', label: 'Elements' },
  { key: 'controls', label: 'Buttons' },
  { key: 'bottom', label: 'Bottom row' },
  { key: 'mini', label: 'Mini player' },
  { key: 'animated', label: 'Animated covers' },
  { key: 'queue', label: 'Queue' },
  { key: 'lyrics', label: 'Lyrics' },
];

/** Which chip a tap on each part of the preview opens. */
const ZONE_CHIP: Record<PreviewZone, Chip> = {
  screen: 'background',
  cover: 'cover',
  info: 'elements',
  controls: 'controls',
  bottom: 'bottom',
};
const CHIP_ZONE: Partial<Record<Chip, PreviewZone>> = {
  background: 'screen',
  cover: 'cover',
  animated: 'cover',
  elements: 'info',
  controls: 'controls',
  bottom: 'bottom',
};

const SECTION: Record<Exclude<Chip, 'bottom'>, () => React.ReactElement> = {
  background: () => <BackgroundSettings />,
  cover: () => <CoverGestureSettings />,
  elements: () => <ElementsSettings />,
  controls: () => <ButtonsSettings />,
  mini: () => <MiniPlayerSettings />,
  animated: () => <AnimatedCoverSettings />,
  queue: () => <QueueSettings />,
  lyrics: () => <LyricsSettings />,
};

export default function CustomizePlayer() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [chip, setChip] = useState<Chip>('background');
  const playerButtons = useSettings((s) => s.playerButtons);
  const setPlayerButtons = useSettings((s) => s.setPlayerButtons);
  const label = (key: Chip) => t(CHIPS.find((c) => c.key === key)!.label);

  /** Back to how a new install looks, with the way back in the toast. */
  const restore = () => {
    const before = currentLook(PLAYER_LOOK_KEYS);
    applyLook(defaultLook(PLAYER_LOOK_KEYS));
    toast(t('Settings restored'), { label: t('Undo'), run: () => applyLook(before) });
  };

  return (
    <CustomizeScreen
      chips={CHIPS}
      chip={chip}
      onChip={setChip}
      previewSize={{ width: PHONE_W, height: PHONE_H }}
      onRestore={restore}
      renderPreview={(scale) =>
        chip === 'mini' ? (
          <MiniHomePreview scale={scale} />
        ) : chip === 'lyrics' ? (
          <LyricsScreenPreview scale={scale} />
        ) : chip === 'queue' ? (
          <QueuePreview scale={scale} />
        ) : (
          <PlayerScreenPreview
            scale={scale}
            zone={CHIP_ZONE[chip]}
            onZone={(z) => setChip(ZONE_CHIP[z])}
            zoneLabel={(z) => label(ZONE_CHIP[z])}
          />
        )
      }
      renderPanel={({ side, bottomPad }) =>
        chip === 'bottom' ? (
          // The list that drags has to be the scroll itself: one inside
          // another scroll cannot tell a drag from a scroll.
          <ReorderableList
            data={playerButtons}
            keyExtractor={(item) => item.key}
            renderItem={({ item }) => <PlayerButtonRow button={item} />}
            ListHeaderComponent={<BottomRowOptions />}
            onReorder={({ from, to }: ReorderableListReorderEvent) => {
              setPlayerButtons(movedButtons(playerButtons, from, to));
            }}
            contentContainerStyle={{ paddingHorizontal: side, paddingBottom: bottomPad }}
          />
        ) : (
          <CustomizePanel side={side} bottomPad={bottomPad}>
            {SECTION[chip]()}
          </CustomizePanel>
        )
      }
    />
  );
}
