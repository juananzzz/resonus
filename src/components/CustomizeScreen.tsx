/**
 * A Customize screen: a preview that never leaves the top, and the settings
 * under it in chips, one part each. The Player's and the Appearance's are
 * this same screen with their own chips, preview and rows.
 *
 * No title bar: the preview is the page, and the height a header took is what
 * it needs. The way back and "Restore defaults" float in the corners, beside
 * the preview, where nothing else is. The mini player and the navigation bar
 * stay off these screens (`isBareScreen`), so the rows get the rest.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { BackChevron } from '@/components/BackChevron';
import Icon from '@/components/Icon';
import { SettingsSafeArea, SettingsScroll } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** The preview's share of the screen; the chips and their rows get the rest. */
const STAGE_SHARE = 0.45;
/** Its share once the rows are scrolled: a strip with just the part. */
const STAGE_SHARE_SCROLLED = 0.24;

/**
 * What a chip's scroll shares with the screen: how far down it is, read on
 * the UI thread so the preview shrinks with the finger, and the room it
 * leaves at the top for the preview and the chips floating over the rows.
 */
interface FoldContextValue {
  scrollY: SharedValue<number>;
  top: number;
}
const FoldContext = createContext<FoldContextValue | null>(null);

/** For a chip's scroll: its Reanimated `onScroll` and the room to leave at the top. */
export function useFold() {
  const ctx = useContext(FoldContext);
  const scrollY = ctx?.scrollY;
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY?.set(e.contentOffset.y);
    },
  });
  return { onScroll, top: ctx?.top ?? 0 };
}
/** The room the corner buttons take, beside the stage. */
const CORNER_BUTTON = 40;

export function CustomizeScreen<C extends string>({
  title,
  chips,
  chip,
  onChip,
  previewSize,
  renderPreview,
  renderPanel,
  onRestore,
}: {
  /** The screen's name: not drawn, but said by a screen reader, and what the
   *  settings search calls the screen (see `scripts/settings-index.mjs`). */
  title: string;
  chips: { key: C; label: string }[];
  chip: C;
  onChip: (chip: C) => void;
  /** The preview's own size, in points, before it is scaled to fit. */
  previewSize: { width: number; height: number };
  /** `stage` is the whole room the preview has, for one that fills it
   *  rather than scaling a phone into it (see `ZoomStage`). */
  renderPreview: (scale: number, stage: { width: number; height: number }) => React.ReactNode;
  /** The rows of the open chip, as a scroll (see `CustomizePanel`). */
  renderPanel: (layout: { side: number; bottomPad: number }) => React.ReactNode;
  onRestore: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const { width } = useScreenSize();
  const bottomPad = useScreenBottomPadding();
  const [bodyH, setBodyH] = useState(0);
  const [chipsH, setChipsH] = useState(0);
  const openH = bodyH * STAGE_SHARE;
  const gain = bodyH * (STAGE_SHARE - STAGE_SHARE_SCROLLED);
  // The preview and the chips float over the rows; the rows start below them
  // and, as they scroll, the preview gives up its room one point for each
  // point scrolled, down to a strip, so it moves with the finger.
  const scrollY = useSharedValue(0);
  useEffect(() => {
    scrollY.set(0);
  }, [chip, scrollY]);
  const fold = useMemo(() => ({ scrollY, top: openH + chipsH }), [scrollY, openH, chipsH]);
  const stageStyle = useAnimatedStyle(() => {
    const lost = Math.min(Math.max(scrollY.value, 0), gain);
    return { height: openH - lost };
  });
  // The card shrinks with its room rather than being cut, from the top down.
  const shrinkStyle = useAnimatedStyle(() => {
    const lost = Math.min(Math.max(scrollY.value, 0), gain);
    return { transform: [{ scale: openH > 0 ? (openH - lost) / openH : 1 }] };
  });
  const stageH = openH;
  // As tall as its share allows, less a hairline of air, and never wider
  // than the screen.
  const scale =
    bodyH > 0
      ? Math.min(
          (stageH - spacing.xs * 2) / previewSize.height,
          (width - spacing.lg * 2) / previewSize.width,
        )
      : 0;
  const side = centredPadding(width, spacing.lg);
  // Where each chip sits in its row, so the one a tap on the preview opens is
  // brought into view rather than left cut off at the edge. A chip already in
  // view leaves the row where it is: a row that slides under the finger that
  // just tapped it loses the place.
  const chipRow = useRef<ScrollView>(null);
  const chipAt = useRef<Partial<Record<C, { x: number; w: number }>>>({});
  const rowX = useRef(0);
  useEffect(() => {
    const at = chipAt.current[chip];
    if (!at) return;
    const left = at.x - side;
    const right = at.x + at.w + side - width;
    if (left < rowX.current) chipRow.current?.scrollTo({ x: Math.max(0, left), animated: true });
    else if (right > rowX.current) chipRow.current?.scrollTo({ x: right, animated: true });
  }, [chip, side, width]);

  return (
    <SettingsSafeArea>
      <View style={{ flex: 1 }} onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <View style={styles.panel}>
          <FoldContext.Provider value={fold}>
            <View key={chip} style={styles.flex}>
              {renderPanel({ side, bottomPad })}
            </View>
          </FoldContext.Provider>
        </View>
        <Animated.View style={styles.head} pointerEvents="box-none">
          <Animated.View style={[styles.stage, stageStyle]}>
            <Animated.View style={[styles.shrink, { height: openH }, shrinkStyle]}>
              {scale > 0
                ? renderPreview(scale, {
                    // Clear of the back and restore buttons in the corners.
                    width: width - (spacing.lg + CORNER_BUTTON) * 2,
                    height: stageH - spacing.xs * 2,
                  })
                : null}
            </Animated.View>
          </Animated.View>
          <ScrollView
            ref={chipRow}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={(e) => setChipsH(e.nativeEvent.layout.height + spacing.sm * 2)}
            onScroll={(e) => {
              rowX.current = e.nativeEvent.contentOffset.x;
            }}
            scrollEventThrottle={32}
            style={styles.chipRow}
            contentContainerStyle={[styles.chips, { paddingHorizontal: side }]}
          >
            {chips.map((c) => {
              const on = c.key === chip;
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && { backgroundColor: accent }]}
                  onLayout={(e) => {
                    const { x, width: w } = e.nativeEvent.layout;
                    chipAt.current[c.key] = { x, w };
                  }}
                  onPress={() => onChip(c.key)}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{t(c.label)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
        <BackChevron size={28} style={styles.back} />
        <Pressable
          hitSlop={12}
          style={styles.restore}
          accessibilityRole="button"
          accessibilityLabel={t('Restore defaults')}
          onPress={onRestore}
        >
          <Icon name="refresh" size={24} color={colors.text} />
        </Pressable>
      </View>
    </SettingsSafeArea>
  );
}

/**
 * The usual body of a chip: its rows in a settings scroll, which only moves
 * when they do not fit, and which brings up and lights the row a search
 * result was opened for.
 */
export function CustomizePanel({ children }: { side?: number; bottomPad?: number; children: React.ReactNode }) {
  const { onScroll, top } = useFold();
  return (
    <SettingsScroll animatedOnScroll={onScroll} contentTop={top}>
      {children}
    </SettingsScroll>
  );
}

const styles = themed((colors) => ({
  flex: { flex: 1 },
  // Over the rows, in the page's colour, so what scrolls under it is hidden.
  head: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.background },
  stage: { alignItems: 'center', overflow: 'hidden' },
  shrink: { width: '100%', alignItems: 'center', justifyContent: 'center', transformOrigin: 'top center' },
  // Read out, not drawn: zero-sized and see-through, off the layout.
  title: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  back: { position: 'absolute', top: spacing.md, left: spacing.lg, zIndex: 1 },
  restore: { position: 'absolute', top: spacing.md + 2, right: spacing.lg, zIndex: 1 },
  // The page's own ground, as on every settings screen: the rows' cards are
  // the surface colour and would vanish into a panel of the same one.
  panel: { flex: 1, backgroundColor: colors.background },
  // Never shrunk: a scroll gives way by default, and a chip with more rows
  // under it (animated covers turned on) squeezed the row and cut the chips.
  chipRow: { flexGrow: 0, flexShrink: 0, marginVertical: spacing.sm },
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
