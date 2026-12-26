/**
 * The song's position as a shared value that moves on its own, in ms. The store
 * only hears it twice a second, so between beats it glides ahead at the speed
 * of the song and each beat puts it right. No timer, and no render per frame.
 */
import { useLayoutEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { usePlaying } from '@/store/jam';
import { usePlayerStore } from '@/store/player';

/** How far it may run without a beat: past two of them, and then it waits. */
const RUNWAY_MS = 1200;

/** `heldSec` pins it to a position instead, such as the one under a finger. */
export function usePositionClock(heldSec: number | null = null, stalled = false): SharedValue<number> {
  const positionSec = usePlayerStore((s) => s.positionSec);
  const isPlaying = usePlaying();
  const speed = usePlayerStore((s) => s.speed);
  const start = (heldSec ?? positionSec) * 1000;
  const running = isPlaying && !stalled && heldSec == null;
  const clockMs = useSharedValue(start);

  // Before the paint, so a new song never shows the old one's place.
  useLayoutEffect(() => {
    cancelAnimation(clockMs);
    clockMs.value = start;
    if (running) {
      clockMs.value = withTiming(start + RUNWAY_MS * (speed || 1), {
        duration: RUNWAY_MS,
        easing: Easing.linear,
        // It says where the song is, so it is not decoration to be turned off.
        reduceMotion: ReduceMotion.Never,
      });
    }
  }, [clockMs, running, start, speed]);

  return clockMs;
}
