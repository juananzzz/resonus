/** Brief pill-shaped message at the bottom (Spotify style). */
import { useEffect } from 'react';
import { AccessibilityInfo, AppState, Pressable, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { useFloatingBottom } from '@/hooks/useScreenBottomPadding';
import { settleUndo, useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

export function Toast() {
  const id = useToast((s) => s.id);
  const message = useToast((s) => s.message);
  const actionLabel = useToast((s) => s.actionLabel);
  const runAction = useToast((s) => s.runAction);
  const hide = useToast((s) => s.hide);
  // Clear of the mini player while there is one, and of the navigation bar
  // where there is one. The constant this replaces was 24 px short of the mini
  // player with that bar on, so the message sat partly behind it; the same
  // height the multi-select bar uses, so the two never disagree.
  const bottom = useFloatingBottom();

  useEffect(() => {
    if (!message) return;
    // With an action ("Undo") we give more time to react.
    const timer = setTimeout(hide, actionLabel ? 4000 : 2600);
    return () => clearTimeout(timer);
  }, [id, message, actionLabel, hide]);

  // Timers stop in the background, and an app closed from there never came back
  // to do the removal: the song was in the playlist again the next day.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void settleUndo();
    });
    return () => sub.remove();
  }, []);

  // It comes and goes without taking the focus, so a screen reader has to be told.
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [id, message]);

  if (!message) return null;

  return (
    <Animated.View
      key={id}
      entering={FadeInDown.duration(200)}
      exiting={FadeOut.duration(150)}
      style={[styles.pill, actionLabel ? styles.pillRow : null, { bottom }]}
      // Without an action the toast is purely informational and shouldn't steal touches.
      pointerEvents={actionLabel ? 'box-none' : 'none'}
    >
      <Text style={[styles.text, actionLabel ? styles.textLeft : null]} numberOfLines={2}>
        {message}
      </Text>
      {actionLabel ? (
        <Pressable
          hitSlop={12}
          accessibilityRole="button"
          onPress={() => {
            runAction?.();
            hide();
          }}
          style={({ pressed }) => pressed && { opacity: 0.6 }}
        >
          {/* The accent as picked, not the theme's: the pill is dark in both
              appearances, and the light theme darkens the accent for white. */}
          <Text style={[styles.action, { color: colors.accentVivid }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = themed((colors) => ({
  pill: {
    position: 'absolute',
    left: spacing.xl,
    right: spacing.xl,
    backgroundColor: colors.snackbar,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  pillRow: { flexDirection: 'row', gap: spacing.lg },
  text: { color: colors.onSnackbar, fontSize: fontSize.sm, fontWeight: '500' },
  textLeft: { flex: 1 },
  action: { fontSize: fontSize.sm, fontWeight: '600' },
}));
