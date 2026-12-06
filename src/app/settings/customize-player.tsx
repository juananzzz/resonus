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
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import ReorderableList, { type ReorderableListReorderEvent } from 'react-native-reorderable-list';

import { BackChevron } from '@/components/BackChevron';
import Icon from '@/components/Icon';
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
import { SettingsSafeArea } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { applyPlayerLook, currentPlayerLook, defaultPlayerLook, useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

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

/**
 * Share of the screen the preview takes; the chips get the rest, which holds
 * a chip's rows on a phone at a size a thumb can hit without care. The mini
 * player and the navigation bar stay off this screen (`isBareScreen`) so that
 * rest is all theirs.
 */
const STAGE_SHARE = 0.5;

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
  useTheme();
  const t = useT();
  const accent = useAccent();
  const toast = useToast((s) => s.show);
  const { width } = useScreenSize();
  const bottomPad = useScreenBottomPadding();
  const [chip, setChip] = useState<Chip>('background');
  const [bodyH, setBodyH] = useState(0);
  const playerButtons = useSettings((s) => s.playerButtons);
  const setPlayerButtons = useSettings((s) => s.setPlayerButtons);
  // As tall as its share allows, less a hairline of air, and never wider
  // than the screen.
  const scale =
    bodyH > 0
      ? Math.min((bodyH * STAGE_SHARE - spacing.xs * 2) / PHONE_H, (width - spacing.lg * 2) / PHONE_W)
      : 0;
  const side = centredPadding(width, spacing.lg);
  // Where each chip sits in its row, so the one a tap on the preview opens is
  // brought into view rather than left cut off at the edge.
  const chipRow = useRef<ScrollView>(null);
  const chipX = useRef<Partial<Record<Chip, number>>>({});
  useEffect(() => {
    const x = chipX.current[chip];
    if (x != null) chipRow.current?.scrollTo({ x: Math.max(0, x - side), animated: true });
  }, [chip, side]);
  const label = (key: Chip) => t(CHIPS.find((c) => c.key === key)!.label);

  /** Back to how a new install looks, with the way back in the toast. */
  const restore = () => {
    const before = currentPlayerLook();
    applyPlayerLook(defaultPlayerLook());
    toast(t('Settings restored'), { label: t('Undo'), run: () => applyPlayerLook(before) });
  };

  return (
    <SettingsSafeArea>
      {/* No title bar: the preview is the page, and the height a header took
          is what it needs. The way back and the reset float in the corners,
          beside the phone, where nothing else is. */}
      <View style={{ flex: 1 }} onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}>
        <BackChevron size={28} style={styles.back} />
        <Pressable
          hitSlop={12}
          style={styles.restore}
          accessibilityRole="button"
          accessibilityLabel={t('Restore defaults')}
          onPress={restore}
        >
          <Icon name="refresh" size={24} color={colors.text} />
        </Pressable>
        <View style={[styles.stage, { height: bodyH * STAGE_SHARE }]}>
          {scale > 0 ? (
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
          ) : null}
        </View>
        <View style={styles.panel}>
          <ScrollView
            ref={chipRow}
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipRow}
            contentContainerStyle={[styles.chips, { paddingHorizontal: side }]}
          >
            {CHIPS.map((c) => {
              const on = c.key === chip;
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && { backgroundColor: accent }]}
                  onLayout={(e) => {
                    chipX.current[c.key] = e.nativeEvent.layout.x;
                  }}
                  onPress={() => setChip(c.key)}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{t(c.label)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {chip === 'bottom' ? (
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
            <ScrollView contentContainerStyle={{ paddingHorizontal: side, paddingBottom: bottomPad }}>
              {SECTION[chip]()}
            </ScrollView>
          )}
        </View>
      </View>
    </SettingsSafeArea>
  );
}

const styles = themed((colors) => ({
  stage: { alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', top: spacing.md, left: spacing.lg, zIndex: 1 },
  restore: { position: 'absolute', top: spacing.md + 2, right: spacing.lg, zIndex: 1 },
  // The page's own ground, as on every settings screen: the rows' cards are
  // the surface colour and would vanish into a panel of the same one.
  panel: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: spacing.sm,
  },
  // Never shrunk: a scroll gives way by default, and a chip with more rows
  // under it (animated covers turned on) squeezed the row and cut the chips.
  chipRow: { flexGrow: 0, flexShrink: 0, marginBottom: spacing.sm },
  chips: { gap: spacing.sm },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  chipText: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500' },
  chipTextOn: { color: colors.onAccent },
}));
