/**
 * A Customize screen: a preview that never leaves the top, and the settings
 * under it in chips, one part each. The Player's and the Appearance's are
 * this same screen with their own chips, preview and rows.
 *
 * No title bar: the name sits in one slim row with the way back and "Restore
 * defaults" at its ends, and the preview takes the rest of the top. The mini player and the navigation bar
 * stay off these screens (`isBareScreen`), so the rows get the rest.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { BackChevron } from '@/components/BackChevron';
import { nextPreviewVisit, prefetchPreviewSong, previewSongQuery, PreviewVisit } from '@/components/PlayerPreview';
import Icon from '@/components/Icon';
import { SettingsSafeArea, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { CHIP_PAD_H, CHIP_PAD_V, colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** The preview's share of the screen; the chips and their rows get the rest. */
const STAGE_SHARE = 0.38;
/** The row the name sits in, with the way back and "Restore defaults" at its ends. */
const TITLE_ROW = 52;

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
  /** The screen's name, at the top, and what the settings search calls the
   *  screen (see `scripts/settings-index.mjs`). */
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
  // This visit: the previews draw a new song for each one (see `usePreviewSong`).
  const [visit] = useState(() => nextPreviewVisit());
  // The preview waits for this visit's song (drawn ahead, see
  // `prefetchPreviewSong`): a stand-in swapped for it a moment later looked
  // broken. With nothing to ask, or once asking failed, it shows anyway.
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const scope = useAuthStore((s) => `${s.auth?.serverUrl ?? ''}|${s.auth?.username ?? ''}|${s.offline}`);
  const { isPending } = useQuery({ ...previewSongQuery(scope, visit), enabled: canFetch });
  const ready = !canFetch || !isPending;
  // And the one after this, while this one is looked at.
  useEffect(() => {
    prefetchPreviewSong();
  }, []);
  const stageH = (bodyH - TITLE_ROW) * STAGE_SHARE;
  // As tall as its share allows, less a hairline of air, and never wider
  // than the screen.
  const scale =
    bodyH > 0
      ? Math.min((stageH - spacing.xs * 2) / previewSize.height, (width - spacing.lg * 2) / previewSize.width)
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
    <PreviewVisit.Provider value={visit}>
      <SettingsSafeArea>
        <View style={{ flex: 1 }} onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}>
          <View style={styles.head}>
            {/* The screen's name, between the way back and "Restore defaults". */}
            <View style={styles.titleRow} pointerEvents="none">
              <Text accessibilityRole="header" style={settingsStyles.headerTitle} numberOfLines={1}>
                {title}
              </Text>
            </View>
            <View style={[styles.stage, { height: stageH }]}>
              {scale > 0 && ready
                ? renderPreview(scale, {
                    width: width - spacing.lg * 2,
                    height: stageH - spacing.xs * 2,
                  })
                : null}
            </View>
            <ScrollView
              ref={chipRow}
              horizontal
              showsHorizontalScrollIndicator={false}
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
          </View>
          <View style={styles.panel}>
            <View key={chip} style={styles.flex}>
              {renderPanel({ side, bottomPad })}
            </View>
          </View>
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
    </PreviewVisit.Provider>
  );
}

/**
 * The usual body of a chip: its rows in a settings scroll, which only moves
 * when they do not fit, and which brings up and lights the row a search
 * result was opened for.
 */
export function CustomizePanel({ children }: { side?: number; bottomPad?: number; children: React.ReactNode }) {
  return <SettingsScroll>{children}</SettingsScroll>;
}

const styles = themed((colors) => ({
  flex: { flex: 1 },
  head: { backgroundColor: colors.background },
  // Against the chips, so the card reads as theirs; any room left over is above.
  stage: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: spacing.xs },
  titleRow: { height: TITLE_ROW, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 72 },
  back: { position: 'absolute', top: (TITLE_ROW - 28) / 2, left: spacing.lg, zIndex: 1 },
  restore: { position: 'absolute', top: (TITLE_ROW - 24) / 2, right: spacing.lg, zIndex: 1 },
  // The page's own ground, as on every settings screen: the rows' cards are
  // the surface colour and would vanish into a panel of the same one.
  panel: { flex: 1, backgroundColor: colors.background },
  // Never shrunk: a scroll gives way by default, and a chip with more rows
  // under it (animated covers turned on) squeezed the row and cut the chips.
  chipRow: { flexGrow: 0, flexShrink: 0, marginVertical: spacing.sm },
  chips: { gap: spacing.sm },
  chip: {
    paddingVertical: CHIP_PAD_V,
    paddingHorizontal: CHIP_PAD_H,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  chipText: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500' },
  chipTextOn: { color: colors.onAccent },
}));
