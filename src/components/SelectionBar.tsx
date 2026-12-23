/**
 * Floating action bar for multi-select, in the mini player's place: the mini
 * player steps aside while the bar is up (see `store/selectionBar`), so the
 * end of the list stays clear of both. Shared so every screen with selection shows the same
 * bar in the same place: it lives here rather than in `TrackListView` because
 * screens that build their own list (a genre's songs) need it too.
 *
 * Three slots at most and the last is always ⋯ (#164): the bar keeps the two
 * actions worth a single tap on that screen and the sheet behind ⋯ holds the
 * rest, so a new action no longer has to win its slot off another. Nothing is
 * in both places: a row repeating a button right above it is a row to read and
 * discard.
 *
 * How high is `useMiniPlayerBottom`, the mini player's own line, and the
 * bar is as tall as the mini player. The lists always keep that room free at
 * their end, so the last row clears the bar. It used to float above the mini
 * player, past the room the lists keep, and covered the last row.
 *
 * With nothing marked the actions stay visible but dimmed and disabled: they
 * say what selecting is FOR, which an empty bar wouldn't.
 */
import Icon from '@/components/Icon';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useMiniPlayerBottom } from '@/hooks/useScreenBottomPadding';
import { CONTENT_MAX_WIDTH, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { useSelectionBar } from '@/store/selectionBar';
import { colors, fontSize, MINI_PLAYER_HEIGHT, radius, restyled, spacing, themed } from '@/theme';
import { SheetModal } from './SheetModal';

export interface SelectionAction {
  icon: keyof typeof Icon.glyphMap;
  label: string;
  onPress: () => void;
}

export function SelectionBar({
  actions,
  menu,
  count,
}: {
  /** Buttons on the bar, at most two: the rest of the room goes to ⋯. */
  actions: SelectionAction[];
  /** What goes behind ⋯, `actions` aside. Without any there is no ⋯ button. */
  menu?: SelectionAction[];
  count: number;
}) {
  const bottom = useMiniPlayerBottom();
  const { wide } = useScreenSize();
  const t = useT();
  // While this screen is the one in front, not while it is mounted: a stack
  // keeps a screen left mid-selection alive behind the next one, and the mini
  // player stayed hidden on every screen until you went back to it.
  useFocusEffect(
    useCallback(() => {
      useSelectionBar.getState().add();
      return () => useSelectionBar.getState().remove();
    }, []),
  );
  const openMenu = useRef<() => void>(() => {});
  // Chosen in the sheet, run once it is off screen: an action clears the
  // selection, and that unmounts this bar with the sheet still inside it.
  const chosen = useRef<(() => void) | null>(null);

  const hasMenu = !!menu && menu.length > 0;
  const shown = actions.slice(0, hasMenu ? 2 : 3);
  if (shown.length === 0 && !hasMenu) return null;

  return (
    <>
      <View style={[styles.slot, { bottom }]} pointerEvents="box-none">
      <View style={[styles.bar, wide && styles.narrow]}>
        {shown.map((a) => (
          <BarButton key={a.label} action={a} disabled={count === 0} onPress={a.onPress} />
        ))}
        {hasMenu ? (
          <BarButton
            action={{ icon: 'ellipsis-horizontal', label: t('More') }}
            disabled={count === 0}
            onPress={() => openMenu.current()}
          />
        ) : null}
      </View>
      </View>
      {hasMenu ? (
        <SheetModal
          openRef={openMenu}
          onClosed={() => {
            const run = chosen.current;
            chosen.current = null;
            run?.();
          }}
        >
          {(close) => (
            <>
              {menu.map((a) => (
                <Pressable
                  key={a.label}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  onPress={() => {
                    chosen.current = a.onPress;
                    close();
                  }}
                >
                  <Icon name={a.icon} size={24} color={colors.text} />
                  <Text style={styles.rowText}>{a.label}</Text>
                </Pressable>
              ))}
            </>
          )}
        </SheetModal>
      ) : null}
    </>
  );
}

function BarButton({
  action,
  disabled,
  onPress,
}: {
  action: { icon: keyof typeof Icon.glyphMap; label: string };
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.action, (pressed || disabled) && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      disabled={disabled}
      onPress={onPress}
    >
      <Icon name={action.icon} size={22} color={colors.text} />
      <Text style={styles.label} numberOfLines={1}>
        {action.label}
      </Text>
    </Pressable>
  );
}

const styles = themed((colors) => ({
  slot: { position: 'absolute', left: 0, right: 0 },
  // The mini player's card: its margins, corners, shadow and height, so the
  // bar reads as standing in its place. The colour is the menus'.
  bar: {
    marginHorizontal: spacing.sm,
    minHeight: MINI_PLAYER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: restyled(radius.lg, radius.md),
    boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.3)',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  narrow: { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md,
  },
  rowText: { color: colors.text, fontSize: fontSize.md },
}));
