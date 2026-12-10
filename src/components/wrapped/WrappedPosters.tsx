/**
 * The Wrapped's last story: the poster, drawn by make a wrapped (DevMatei)
 * from the same numbers the stories showed, in a row of templates to swipe
 * through, one in view and the next ones peeking. Each is drawn once it comes
 * near and kept, so a swipe lands on one already drawn.
 */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/components/Icon';
import { YearTile } from '@/components/WrappedCard';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import {
  renderWrapped,
  WRAPPED_REPO_URL,
  wrappedTemplates,
  type WrappedStats,
  type WrappedTemplate,
} from '@/lib/wrapped';
import { profileScopeId } from '@/store/auth';
import { useSettings } from '@/store/settings';

import { LIME } from './stories';

/** Always the first of the row, whatever the catalog's order. */
const FIRST_TEMPLATE = 'holo-2026';
const PEEK = 36;
const GAP = 12;
/** How many templates either side of the one in view are drawn ahead. */
const NEAR = 2;
const RATIO = 1920 / 1080;
const CURTAIN_EASE = Easing.bezier(0.7, 0, 0.2, 1);

const posterKey = (stats: WrappedStats, slug: string) => [
  'wrappedPoster',
  profileScopeId(),
  stats.year,
  slug,
];

/** The catalog, with the template that always goes first put first. */
function inOrder(list: WrappedTemplate[]): WrappedTemplate[] {
  return [...list].sort(
    (a, b) => Number(b.slug === FIRST_TEMPLATE) - Number(a.slug === FIRST_TEMPLATE),
  );
}

function usePoster(stats: WrappedStats, slug: string, active: boolean) {
  return useQuery({
    queryKey: posterKey(stats, slug),
    queryFn: () => renderWrapped(stats, slug),
    enabled: active && !!slug,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });
}

export function WrappedPosters({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  // The poster is drawn on make a wrapped's server, so nothing goes there,
  // not even the request for its templates, until the person agrees (#396).
  const consent = useSettings((s) => s.wrappedPosterConsent);
  const setConsent = useSettings((s) => s.setWrappedPosterConsent);
  const catalog = useQuery({
    queryKey: ['wrappedTemplates'],
    queryFn: wrappedTemplates,
    staleTime: 60 * 60_000,
    enabled: consent,
  });
  const templates = useMemo(() => inOrder(catalog.data ?? []), [catalog.data]);
  const current = templates[index];
  const poster = usePoster(stats, current?.slug ?? '', !!current);

  // Between the controls on top and the share button under it.
  const room = height - insets.top - 110 - insets.bottom - 190;
  const posterW = Math.min(width - (PEEK + GAP) * 2, room / RATIO);
  const posterH = posterW * RATIO;
  const step = posterW + GAP;
  const side = (width - posterW) / 2;

  const share = async () => {
    if (!poster.data || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(poster.data, { mimeType: 'image/png', UTI: 'public.png' });
  };

  // A lime curtain rises over the last story, says what comes, holds a
  // moment and lifts off the poster, its words going up a little faster.
  const rise = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    rise.value = withTiming(1, { duration: 550, easing: CURTAIN_EASE });
    lift.value = withDelay(2400, withTiming(1, { duration: 700, easing: CURTAIN_EASE }));
  }, [rise, lift]);
  const curtain = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - rise.value) * height - lift.value * height }],
  }));
  const words = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift.value * height * 0.35 }],
  }));
  // The poster side shows only once the curtain covers the story under it.
  const behind = useAnimatedStyle(() => ({ opacity: rise.value > 0.98 ? 1 : 0 }));

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.root, behind]}>
        <View style={{ height: insets.top + 104 }} />
        {!consent ? (
          <View style={[styles.ask, { minHeight: posterH }]}>
            <Text style={styles.askText}>
              {t(
                'The poster is drawn by make a wrapped, on wrapped.devmatei.com. To draw it, Resonus sends your top artists, songs and albums, your minutes, your top genre and one picture. Nothing else leaves your phone.',
              )}
            </Text>
            <Pressable
              onPress={() => setConsent(true)}
              style={({ pressed }) => [styles.share, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Text style={styles.shareText}>{t('Draw the poster')}</Text>
            </Pressable>
          </View>
        ) : templates.length ? (
          <Animated.View entering={ZoomIn.delay(2500).duration(600)}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={step}
              decelerationRate="fast"
              disableIntervalMomentum
              contentContainerStyle={{ paddingHorizontal: side, gap: GAP, alignItems: 'center' }}
              onMomentumScrollEnd={(e) => {
                const i = Math.max(
                  0,
                  Math.min(templates.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)),
                );
                if (i === index) return;
                setIndex(i);
                haptic('light');
              }}
            >
              {templates.map((tpl, i) => (
                <Page
                  key={tpl.slug}
                  stats={stats}
                  slug={tpl.slug}
                  preview={tpl.preview}
                  active={Math.abs(i - index) <= NEAR}
                  width={posterW}
                  height={posterH}
                />
              ))}
            </ScrollView>
          </Animated.View>
        ) : (
          <View style={[styles.loading, { height: posterH }]}>
            <ActivityIndicator color="#fff" />
          </View>
        )}
        <View style={styles.under}>
          <Text style={styles.name} numberOfLines={1}>
            {current?.name ?? ' '}
          </Text>
          <View style={styles.dots}>
            {templates.map((tpl, i) => (
              <View key={tpl.slug} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
        </View>
        <View style={[styles.actions, { bottom: insets.bottom + 46 }]}>
          {consent ? (
            <Pressable
              disabled={!poster.data}
              onPress={() => void share()}
              style={({ pressed }) => [styles.share, (!poster.data || pressed) && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Icon name="share-social-outline" size={22} color="#0b0b0b" />
              <Text style={styles.shareText}>{t('Share')}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => void Linking.openURL(WRAPPED_REPO_URL)}
            accessibilityRole="link"
          >
            <Text style={styles.credit}>{t('Poster made with make a wrapped, by DevMatei')}</Text>
          </Pressable>
        </View>
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.curtain, curtain]}
        pointerEvents="none"
      >
        <Animated.View style={[styles.curtainWords, words]}>
          <Animated.View entering={ZoomIn.delay(500).duration(450)}>
            <View style={{ transform: [{ rotate: '-6deg' }] }}>
              <YearTile year={stats.year} size={84} />
            </View>
          </Animated.View>
          <Animated.Text entering={FadeInDown.delay(800).duration(450)} style={styles.curtainSmall}>
            {t('Resonus Wrapped')}
          </Animated.Text>
          <Animated.Text entering={FadeInDown.delay(950).duration(500)} style={styles.curtainText}>
            {t('Here is your {year} Wrapped', { year: stats.year })}
          </Animated.Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Page({
  stats,
  slug,
  preview,
  active,
  width,
  height,
}: {
  stats: WrappedStats;
  slug: string;
  preview: string;
  active: boolean;
  width: number;
  height: number;
}) {
  const t = useT();
  const poster = usePoster(stats, slug, active);
  return (
    <View style={[styles.page, { width, height }]}>
      {poster.data ? (
        <Image
          source={{ uri: poster.data }}
          style={styles.fill}
          contentFit="contain"
          transition={250}
        />
      ) : (
        <>
          <Image
            source={{ uri: preview }}
            style={[styles.fill, { opacity: 0.35 }]}
            contentFit="cover"
          />
          <View style={styles.overlay}>
            {poster.isError ? (
              <Pressable
                onPress={() => void poster.refetch()}
                style={styles.retry}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>{t('Retry')}</Text>
              </Pressable>
            ) : poster.isFetching ? (
              <ActivityIndicator size="large" color="#fff" />
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#0b0b0b' },
  curtain: {
    backgroundColor: LIME,
    zIndex: 8,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  curtainWords: { alignItems: 'center', gap: 12 },
  curtainSmall: {
    color: '#0b0b0b',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  curtainText: {
    color: '#0b0b0b',
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: -1.5,
    textAlign: 'center',
  },
  loading: { alignItems: 'center', justifyContent: 'center' },
  ask: { justifyContent: 'center', gap: 28, paddingHorizontal: 32 },
  askText: { color: 'rgba(255,255,255,0.85)', fontSize: 16, lineHeight: 23, textAlign: 'center' },
  page: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#1a1a1a' },
  fill: { width: '100%', height: '100%' },
  overlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  under: { alignItems: 'center', gap: 8, marginTop: 14 },
  name: { color: '#fff', fontSize: 15, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { width: 18, backgroundColor: LIME },
  actions: { position: 'absolute', left: 24, right: 24, gap: 10, zIndex: 7 },
  share: {
    height: 54,
    borderRadius: 27,
    backgroundColor: LIME,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  shareText: { color: '#0b0b0b', fontSize: 17, fontWeight: '800' },
  credit: { color: 'rgba(255,255,255,0.6)', fontSize: 11, textAlign: 'center' },
  retry: {
    paddingHorizontal: 24,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
