/**
 * The progress bar and the two times under it, for the player and the lyrics
 * screen.
 *
 * A component of its own, and not markup repeated on both screens, for what it
 * has to hold: while the thumb is being dragged the numbers follow IT and not
 * the song. The left one is where you are about to land, which is the whole
 * point of dragging it, and the song goes on playing underneath — so its
 * position has to stop reaching the slider until the finger lifts, or the thumb
 * is pulled back out from under it twice a second.
 *
 * It subscribes to the position itself, which is what keeps a tick from
 * repainting the screen around it: the player is one large component (#50) and
 * the lyrics screen is following the song word by word.
 *
 * On Android the bar you see is drawn here, over the system's own, which still
 * takes the finger and speaks to TalkBack. That one cuts any song into 128
 * steps, so it stood still for a couple of seconds and then jumped.
 */
import Slider from '@react-native-community/slider';
import { useEffect, useRef, useState } from 'react';
import {
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { usePositionClock } from '@/hooks/usePositionClock';
import { useT } from '@/i18n';
import { formatDuration } from '@/lib/format';
import { currentSong, usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { colors, fontSize, hasCustomTheme, look, radius, themed, useTheme } from '@/theme';
import { motion } from '@/theme/motion';
import { ThemedProgress } from './ThemedProgress';

const DRAWN = Platform.OS === 'android';
/** Finer than the bar has pixels, so the finger is not held to the 128 either. */
const STEPS = 2000;
const THUMB = 12;
const HELD_SCALE = 1.4;

/** The bar itself, moved on the UI thread. */
function DrawnBar({ duration, held, color }: { duration: number; held: number | null; color: string }) {
  const stalled = usePlayerStore((s) => s.isBuffering);
  const clockMs = usePositionClock(held, stalled);
  const width = useSharedValue(0);
  const scale = useSharedValue(1);
  const holding = held != null;

  useEffect(() => {
    scale.value = withTiming(holding ? HELD_SCALE : 1, { duration: motion.duration.exit });
  }, [holding, scale]);

  const totalMs = duration * 1000;
  const density = PixelRatio.get();
  // In percentages, which need no measuring: the first frame is already right.
  // Once the width is known it goes to the whole pixel, since between two of
  // them there is nothing new to draw.
  const share = useDerivedValue(() => {
    const at = totalMs > 0 ? Math.min(1, Math.max(0, clockMs.value / totalMs)) : 0;
    const pixels = width.value * density;
    return pixels > 0 ? Math.round(at * pixels) / pixels : at;
  });
  const fill = useAnimatedStyle(() => ({ transform: [{ translateX: `${(share.value - 1) * 100}%` }] }));
  const carrier = useAnimatedStyle(() => ({ transform: [{ translateX: `${share.value * 100}%` }] }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View
      style={styles.drawn}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
      }}
    >
      <View style={styles.track} />
      <View style={styles.fillClip}>
        <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
      </View>
      <Animated.View style={[styles.carrier, carrier]}>
        <Animated.View style={[styles.thumb, { backgroundColor: color }, thumb]} />
      </Animated.View>
    </View>
  );
}

export function SeekBar({
  duration,
  style,
  tint,
}: {
  duration: number;
  style?: StyleProp<ViewStyle>;
  /** The played part and the thumb, the text colour if not given. */
  tint?: string;
}) {
  // Its own subscription to the theme: the screens around it have one, but a
  // component that reads a colour is the one that has to be told to paint again.
  useTheme();
  const t = useT();
  const positionSec = usePlayerStore((s) => s.positionSec);
  const seekTo = usePlayerStore((s) => s.seekTo);
  // Null while nobody is touching it, which is when the song is in charge.
  const [held, setHeld] = useState<number | null>(null);
  const shown = held ?? positionSec;
  /** The song the finger went down on. */
  const heldSong = useRef<string | undefined>(undefined);
  // Tapping the right-hand time switches it between the length and what is
  // left, and the choice is kept.
  const remaining = useSettings((s) => s.showRemainingTime);
  const setRemaining = useSettings((s) => s.setShowRemainingTime);

  const { progress, colors: byHand } = look();
  const color = byHand.progress ?? (hasCustomTheme() ? colors.accent : (tint ?? colors.text));
  const own = progress !== 'app';
  const drawn = DRAWN && !own;

  return (
    <View style={style}>
      <View style={own && styles.own}>
        {own ? (
          <ThemedProgress
            kind={progress}
            share={duration > 0 ? Math.min(1, Math.max(0, shown / duration)) : 0}
            color={color}
            track={colors.mediaTrack}
            corner={radius.sm}
          />
        ) : null}
        <Slider
          style={[
            styles.slider,
            Platform.OS === 'ios' && styles.sliderIos,
            // Unseen and still the one that takes the finger.
            own && styles.unseen,
          ]}
          thumbSize={Platform.OS === 'ios' ? 12 : undefined}
          minimumValue={0}
          maximumValue={duration}
          step={DRAWN ? duration / STEPS : 0}
          value={shown}
          // Held down without moving yet: the thumb is already the finger's, so
          // the position stops being sent to it from here on.
          onSlidingStart={() => {
            heldSong.current = currentSong(usePlayerStore.getState())?.id;
            setHeld(positionSec);
          }}
          onValueChange={setHeld}
          onSlidingComplete={(value) => {
            // Let go before the store is told, since `seekTo` writes the new
            // position straight away: there is no moment showing the old one.
            setHeld(null);
            // It ended while the finger was down: the place was in that one.
            if (currentSong(usePlayerStore.getState())?.id === heldSong.current) seekTo(value);
          }}
          minimumTrackTintColor={DRAWN ? 'transparent' : color}
          maximumTrackTintColor={DRAWN ? 'transparent' : colors.mediaTrack}
          thumbTintColor={DRAWN ? 'transparent' : color}
        />
        {drawn ? <DrawnBar duration={duration} held={held} color={color} /> : null}
      </View>
      <View style={[styles.times, look().layout.hide.includes('playerTimes') && { display: 'none' }]}>
        <Text style={styles.time}>{formatDuration(shown)}</Text>
        <Pressable
          // Not upward: that is the end of the bar, which has to seek.
          hitSlop={{ top: 0, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={remaining ? t('Show total time') : t('Show remaining time')}
          onPress={() => setRemaining(!remaining)}
        >
          <Text style={styles.time}>
            {remaining ? `-${formatDuration(Math.max(0, duration - shown))}` : formatDuration(duration)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themed((colors) => ({
  // The visible track edge to edge of the content, like Spotify: the slider
  // brings padding of its own and the thumb extends into the gap without being
  // clipped. On iOS it pads differently and draws a fatter thumb, so there the
  // negative margin overshoots and the knob is pinned to the Android size.
  slider: { marginHorizontal: -15 },
  sliderIos: { marginHorizontal: 0 },
  own: { height: 40, justifyContent: 'center' },
  unseen: { opacity: 0, height: 40 },
  // Where the system draws its own: 16 of padding, less the margin above.
  drawn: { ...StyleSheet.absoluteFill, left: 1, right: 1, justifyContent: 'center' },
  track: { height: 1, backgroundColor: colors.mediaTrack },
  fillClip: { position: 'absolute', left: 0, right: 0, height: 3.5, overflow: 'hidden' },
  fill: { flex: 1 },
  carrier: { position: 'absolute', left: 0, right: 0, height: THUMB },
  thumb: { marginLeft: -THUMB / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  // Snug against the bar: the slider brings lots of vertical space (touch area).
  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -2,
  },
  time: { color: colors.textTime, fontSize: fontSize.xs },
}));
