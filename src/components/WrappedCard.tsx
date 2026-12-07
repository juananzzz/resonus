/**
 * The card at the top of Home, all year round, that opens the year's
 * Wrapped (`app/wrapped`). Loud on purpose, in the stories' own look: purple,
 * with a lime circle and a pink square drifting behind the words, so it reads
 * as something new and not as one more shelf. Closing it hides it until the
 * next year's; Settings keeps a row that opens it (`WrappedSettingsRow`),
 * which the toast on closing says.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import Icon from '@/components/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { getItem, setItem } from '@/lib/storage';
import { wrappedYear } from '@/lib/wrapped';
import { useAuthStore } from '@/store/auth';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

const HIDDEN_KEY = 'resonus.wrappedClosed';

export function WrappedCard() {
  useTheme();
  const t = useT();
  const router = useRouter();
  const reduced = useReducedMotion();
  const online = useAuthStore((s) => !!s.auth && !s.offline);
  const year = wrappedYear();
  const [hidden, setHidden] = useState<boolean | null>(null);
  const bob = useSharedValue(0);
  const turn = useSharedValue(0);

  useEffect(() => {
    // A storage that fails to read shows the card: hiding it is what needs saying.
    getItem(HIDDEN_KEY)
      .then((v) => setHidden(v === String(year)))
      .catch(() => setHidden(false));
  }, [year]);

  useEffect(() => {
    if (reduced) return;
    bob.value = withRepeat(
      withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    turn.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1);
  }, [reduced, bob, turn]);

  const circle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -10 * bob.value },
      { translateY: 14 * bob.value },
      { scale: 1 + 0.08 * bob.value },
    ],
  }));
  const square = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  if (!online || hidden !== false) return null;

  const hide = () => {
    haptic('light');
    setHidden(true);
    void setItem(HIDDEN_KEY, String(year));
    useToast.getState().show(t('Hidden. Your Wrapped is still in Settings.'), {
      label: t('Undo'),
      run: () => {
        setHidden(false);
        void setItem(HIDDEN_KEY, '');
      },
    });
  };

  return (
    <Pressable
      style={({ pressed }) => [styles.wrap, pressed && { transform: [{ scale: 0.98 }] }]}
      onPress={() => {
        haptic('light');
        router.push({ pathname: '/wrapped', params: { year: String(year) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Your {year} Wrapped is here', { year })}
    >
      <View style={styles.card}>
        <Animated.View style={[styles.circle, circle]} />
        <Animated.View style={[styles.square, square]} />
        {/* Keeps the words readable over the shapes. */}
        <LinearGradient
          colors={['rgba(30,10,60,0.6)', 'rgba(30,10,60,0)'] as const}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.85, y: 0 }}
          style={styles.shade}
        />
        {/* The year as type, stacked in a tile, the way these recaps are
            announced: no icon says "your year" as well as the number does. */}
        <YearTile year={year} />
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>
            {t('Your {year} Wrapped is here', { year })}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {t('See your year in music')}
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

/** The year stacked in a dark tile, tilted: the mark of the Wrapped wherever it is offered. */
export function YearTile({ year, size = 60 }: { year: number; size?: number }) {
  const k = size / 60;
  const text = [styles.year, { fontSize: 24 * k, lineHeight: 23 * k }];
  return (
    <View style={[styles.tile, { width: size, height: size }]} accessible={false}>
      <Text style={text}>{String(year).slice(0, 2)}</Text>
      <Text style={text}>{String(year).slice(2)}</Text>
    </View>
  );
}

/**
 * The way into the Wrapped from Settings, under the profile card, whenever a
 * server is connected; there whether or not the card was closed.
 */
export function WrappedSettingsRow() {
  useTheme();
  const t = useT();
  const router = useRouter();
  const online = useAuthStore((s) => !!s.auth && !s.offline);
  const year = wrappedYear();
  if (!online) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/wrapped', params: { year: String(year) } })}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceHighlight }]}
    >
      <YearTile year={year} size={40} />
      <View style={styles.info}>
        <Text style={styles.rowTitle}>{t('Your {year} Wrapped', { year })}</Text>
        <Text style={styles.rowHint} numberOfLines={1}>
          {t('Your top artists and songs of the year, in one poster')}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = themed((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: -spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  rowTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  rowHint: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: 2 },
  wrap: { marginHorizontal: spacing.lg, marginBottom: spacing.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    // The shapes live in this strip, clear of the words.
    paddingRight: 92,
    borderRadius: radius.lg,
    overflow: 'hidden',
    minHeight: 96,
    backgroundColor: '#5b21b6',
  },
  circle: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#c6f432',
    right: -38,
    top: -46,
  },
  square: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 18,
    backgroundColor: '#ff4d8d',
    right: 18,
    bottom: -44,
  },
  shade: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  tile: {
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
