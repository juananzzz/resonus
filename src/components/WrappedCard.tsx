/**
 * The card at the top of Home in December and January that opens the year's
 * Wrapped (`app/wrapped`). Loud on purpose: a band of colours that keeps
 * drifting, so it reads as something new and not as one more shelf. Closing
 * it hides it until the next year's.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import Icon from '@/components/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { getItem, setItem } from '@/lib/storage';
import { wrappedYear } from '@/lib/wrapped';
import { useAuthStore } from '@/store/auth';
import { fontSize, radius, spacing, themed, useTheme } from '@/theme';

const HIDDEN_KEY = 'resonus.wrappedHidden';
/** One period of the band; the gradient is two of them side by side. */
const BAND = ['#ff4d8d', '#8b5cf6', '#22d3ee', '#facc15', '#ff4d8d'] as const;
const LOOP = [...BAND, ...BAND.slice(1)] as const;
const DRIFT_MS = 7000;

export function WrappedCard() {
  useTheme();
  const t = useT();
  const router = useRouter();
  const reduced = useReducedMotion();
  const online = useAuthStore((s) => !!s.auth && !s.offline);
  const year = wrappedYear();
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [width, setWidth] = useState(0);
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    void getItem(HIDDEN_KEY).then((v) => setHidden(v === String(year)));
  }, [year]);

  useEffect(() => {
    if (!width || reduced) return;
    const loop = Animated.loop(
      Animated.timing(drift, {
        toValue: 1,
        duration: DRIFT_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [width, reduced, drift]);

  if (!year || !online || hidden !== false) return null;

  const translateX = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -width],
  });
  const hide = () => {
    haptic('light');
    setHidden(true);
    void setItem(HIDDEN_KEY, String(year));
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.wrap, pressed && { transform: [{ scale: 0.98 }] }]}
      onPress={() => {
        haptic('light');
        router.push({ pathname: '/wrapped', params: { year: String(year) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Your {year} Wrapped', { year })}
    >
      <View style={styles.card} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width ? (
          <Animated.View style={[styles.band, { width: width * 2, transform: [{ translateX }] }]}>
            <LinearGradient
              colors={LOOP}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.fill}
            />
          </Animated.View>
        ) : null}
        {/* Darkens the band under the words so white reads on any of its colours. */}
        <LinearGradient
          colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.05)'] as const}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.shade}
        />
        {/* The year as type, stacked in a tile, the way these recaps are
            announced: no icon says "your year" as well as the number does. */}
        <View style={styles.tile} accessible={false}>
          <Text style={styles.year}>{String(year).slice(0, 2)}</Text>
          <Text style={styles.year}>{String(year).slice(2)}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {t('Your {year} Wrapped', { year })}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {t('Your top artists and songs of the year, in one poster')}
          </Text>
        </View>
        <Pressable
          hitSlop={10}
          onPress={hide}
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel={t('Hide')}
        >
          <Icon name="close" size={18} color="#fff" />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = themed(() => ({
  wrap: { marginHorizontal: spacing.lg, marginBottom: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    paddingRight: spacing.xl + spacing.md,
    borderRadius: radius.lg,
    overflow: 'hidden',
    minHeight: 96,
  },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  fill: { flex: 1 },
  shade: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  tile: {
    width: 60,
    height: 60,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0b0b0b',
    transform: [{ rotate: '-6deg' }],
  },
  year: {
    color: '#c6f432',
    fontSize: 24,
    lineHeight: 23,
    fontWeight: '900',
    letterSpacing: -1,
    includeFontPadding: false,
  },
  info: { flex: 1, minWidth: 0 },
  title: { color: '#fff', fontSize: fontSize.lg, fontWeight: '800' },
  subtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  close: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
}));
