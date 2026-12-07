/**
 * A Customize screen: a preview that never leaves the top, and the settings
 * under it in chips, one part each. The Player's and the Appearance's are
 * this same screen with their own chips, preview and rows.
 *
 * A slim bar on top, with the way back, the screen's name and "Restore
 * defaults", the same three every other settings screen has, so these do not
 * read as a different kind of page. The preview takes what is left above the
 * rows. The mini player and the navigation bar stay off these screens
 * (`isBareScreen`), so the rows get the rest.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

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
  renderPreview: (scale: number) => React.ReactNode;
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
  // As tall as its share allows, less a hairline of air, and never wider
  // than the screen.
  const scale =
    bodyH > 0
      ? Math.min(
          ((bodyH - BAR_H) * STAGE_SHARE - spacing.xs * 2) / previewSize.height,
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
        <View style={styles.bar}>
          <BackChevron size={28} />
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('Restore defaults')}
            onPress={onRestore}
          >
            <Icon name="refresh" size={24} color={colors.text} />
          </Pressable>
        </View>
        <View style={[styles.stage, { height: (bodyH - BAR_H) * STAGE_SHARE }]}>
          {scale > 0 ? renderPreview(scale) : null}
        </View>
        <View style={styles.panel}>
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
          {renderPanel({ side, bottomPad })}
        </View>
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
  return <SettingsScroll>{children}</SettingsScroll>;
}

/** The slim bar over the preview. */
const BAR_H = 48;

const styles = themed((colors) => ({
  stage: { alignItems: 'center', justifyContent: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: BAR_H,
    paddingHorizontal: spacing.lg,
  },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  // The page's own ground, as on every settings screen: the rows' cards are
  // the surface colour and would vanish into a panel of the same one.
  panel: { flex: 1, backgroundColor: colors.background, paddingTop: spacing.sm },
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
