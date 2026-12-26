/**
 * Global MiniPlayer: shown on ALL screens (not only in tabs), just like
 * Spotify. Sits above the tab bar when on tab screens, and at the bottom on
 * other screens. On full-screen modals (player, queue, lyrics) it fades out
 * instead of disappearing instantly, to avoid flickering while the modal slides up.
 */
import { useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isBareScreen, NO_MINI_PLAYER, useTabBarBottom, useTabBarHeight, useTabBarShown } from '@/hooks/useTabBar';
import { usePlayerLeaving } from '@/store/playerLeaving';
import { useSelectionBarUp } from '@/store/selectionBar';
import { motion } from '@/theme/motion';
import { MINI_PLAYER_GAP, spacing } from '@/theme';
import { MiniPlayer } from './MiniPlayer';

export function GlobalMiniPlayer() {
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const root = segments[0];
  // Above the navigation bar wherever there is one, which with the setting on
  // is nearly everywhere and not only inside the tabs (see `useTabBarShown`).
  const withBar = useTabBarShown();
  const barHeight = useTabBarHeight();
  const barBottom = useTabBarBottom();

  // favorites-add too: its search bar lives at the bottom and the mini would
  // cover it. The list is shared because whatever floats at the bottom (the
  // toast, the multi-select bar) has to know where the mini is not.
  // A multi-select bar takes its place for as long as it is up.
  const selecting = useSelectionBarUp();
  const covered = NO_MINI_PLAYER.includes(root as string);
  const wanted = !covered && !isBareScreen(segments) && !selecting;
  // Back while the player is still sliding away, if it was there before it.
  const leaving = usePlayerLeaving((s) => s.leaving);
  const before = useRef(wanted);
  if (!covered) before.current = wanted;
  const visible = wanted || (covered && leaving && before.current);
  const bottom = withBar ? barHeight + MINI_PLAYER_GAP + barBottom : insets.bottom + spacing.sm;

  // Keep the last visible position so it doesn't jump while fading out
  // when opening a full-screen modal.
  const lastBottom = useRef(bottom);
  if (wanted) lastBottom.current = bottom;

  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: motion.duration.fade,
      useNativeDriver: true,
    }).start();
  }, [visible, opacity]);

  return (
    <Animated.View
      style={{ position: 'absolute', left: 0, right: 0, bottom: lastBottom.current, opacity }}
      pointerEvents={visible ? 'box-none' : 'none'}
    >
      <MiniPlayer active={visible} />
    </Animated.View>
  );
}
