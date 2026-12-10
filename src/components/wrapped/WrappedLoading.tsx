/**
 * What the Wrapped shows while it reads the year off the server, in the
 * stories' own look: the year's tile dancing in the middle with a lime circle
 * and a pink square going round it, and a line that changes every moment or
 * so, with how many songs have been read so far under it.
 *
 * Also the frame for the two ways it can end without stories (nothing played
 * this year, or the server not answering): the same scene, standing still.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/components/Icon';
import { YearTile } from '@/components/WrappedCard';
import { songsLabel, useT } from '@/i18n';
import { useSettings } from '@/store/settings';

import { Glow, LIME } from './stories';

const PINK = '#ff4d8d';
const LINES = [
  'Rewinding your year…',
  'Counting every play…',
  'Asking your server nicely…',
  'Dusting off your albums…',
  'Looking for your song of the year…',
  'Almost there, warming up the speakers…',
] as const;

export function WrappedLoading({
  year,
  read,
  message,
  onClose,
  onRetry,
}: {
  year: number;
  /** Songs read so far. */
  read: number;
  /** A message that ends the waiting (nothing played, an error): the scene stops. */
  message?: string;
  onClose: () => void;
  onRetry?: () => void;
}) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const still = !!message || reduced;
  const [line, setLine] = useState(0);

  useEffect(() => {
    if (message) return;
    const id = setInterval(() => setLine((n) => (n + 1) % LINES.length), 1700);
    return () => clearInterval(id);
  }, [message]);

  const orbit = useSharedValue(0);
  const dance = useSharedValue(0);
  useEffect(() => {
    if (still) {
      orbit.set(0);
      dance.set(0);
      return;
    }
    orbit.set(withRepeat(withTiming(360, { duration: 3200, easing: Easing.linear }), -1));
    dance.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
          withTiming(-1, { duration: 760, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [still, orbit, dance]);

  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${orbit.value}deg` }] }));
  // The shapes keep upright while the ring turns them round.
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-orbit.value}deg` }] }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${orbit.value * 2}deg` }] }));
  const tile = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${dance.value * 10}deg` },
      { scale: 1 + Math.abs(dance.value) * 0.08 },
      { translateY: -Math.abs(dance.value) * 10 },
    ],
  }));

  return (
    <View style={styles.root}>
      <Glow color="rgba(124,58,237,0.75)" x={0.15} y={0.2} size={1.3} phase={0} />
      <Glow color="rgba(255,77,141,0.4)" x={0.9} y={0.8} size={1.1} phase={1700} />
      <Pressable
        hitSlop={10}
        style={[styles.close, { top: insets.top + 12 }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('Close')}
      >
        <Icon name="close" size={26} color="#fff" />
      </Pressable>

      <View style={styles.stage}>
        <Animated.View style={[styles.ring, ring]}>
          <Animated.View style={[styles.circle, upright]} />
          <Animated.View style={[styles.squareSpot, upright]}>
            <Animated.View style={[styles.square, spin]} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={tile}>
          <YearTile year={year} size={110} />
        </Animated.View>
      </View>

      <View style={styles.words}>
        {message ? (
          <Text style={styles.line}>{message}</Text>
        ) : (
          // The line going and the line coming are both on screen for a moment:
          // in the column they stood one over the other and pushed the count
          // down. Stacked in one place instead, over an invisible copy of the
          // current line that gives the place its height.
          <View>
            <Text style={[styles.line, styles.hidden]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{t(LINES[line])}</Text>
            <Animated.Text
              key={line}
              entering={FadeInDown.duration(380)}
              exiting={FadeOutUp.duration(300)}
              style={[styles.line, styles.stacked]}
            >
              {t(LINES[line])}
            </Animated.Text>
          </View>
        )}
        {!message && read > 0 ? <Text style={styles.count}>{songsLabel(read, lang)}</Text> : null}
        {onRetry ? (
          <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button">
            <Text style={styles.retryText}>{t('Retry')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const RING = 230;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1d0a4a', overflow: 'hidden' },
  close: { position: 'absolute', right: 16, zIndex: 2 },
  stage: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '24%',
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { position: 'absolute', width: RING, height: RING },
  circle: {
    position: 'absolute',
    top: 0,
    left: RING / 2 - 22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: LIME,
  },
  squareSpot: { position: 'absolute', bottom: 4, left: RING / 2 - 18, width: 36, height: 36 },
  square: { width: 36, height: 36, borderRadius: 8, backgroundColor: PINK },
  words: {
    position: 'absolute',
    left: 28,
    right: 28,
    top: '62%',
    alignItems: 'center',
    gap: 12,
  },
  line: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  hidden: { opacity: 0 },
  stacked: { position: 'absolute', left: 0, right: 0, top: 0 },
  count: { color: LIME, fontSize: 15, fontWeight: '800' },
  retry: {
    marginTop: 8,
    paddingHorizontal: 26,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    backgroundColor: LIME,
  },
  retryText: { color: '#0b0b0b', fontSize: 16, fontWeight: '800' },
});
