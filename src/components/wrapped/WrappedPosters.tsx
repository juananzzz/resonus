/**
 * The Wrapped's last story: the poster, drawn by make a wrapped (DevMatei)
 * from the same numbers the stories showed, in a row of templates to swipe
 * through, one in view and the next ones peeking. Each is drawn once it comes
 * near and kept, so a swipe lands on one already drawn.
 */
import { useQuery, type QueryClient } from '@tanstack/react-query';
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

import { LIME } from './stories';

/** Always the first of the row, whatever the catalog's order. */
const FIRST_TEMPLATE = 'holo-2026';
const PEEK = 36;
const GAP = 12;
/** How many templates either side of the one in view are drawn ahead. */
const NEAR = 2;
const RATIO = 1920 / 1080;

const posterKey = (stats: WrappedStats, sample: number, slug: string) => [
  'wrappedPoster',
  profileScopeId(),
  stats.year,
  sample,
  slug,
];

/** The catalog, with the template that always goes first put first. */
function inOrder(list: WrappedTemplate[]): WrappedTemplate[] {
  return [...list].sort(
    (a, b) => Number(b.slug === FIRST_TEMPLATE) - Number(a.slug === FIRST_TEMPLATE),
  );
}

/**
 * Starts drawing the posters the last story opens on while the stories are
 * still playing, so it is there when the person gets to it.
 */
export async function prefetchPosters(client: QueryClient, stats: WrappedStats, sample: number) {
  const list = await client.fetchQuery({
    queryKey: ['wrappedTemplates'],
    queryFn: wrappedTemplates,
    staleTime: 60 * 60_000,
  });
  for (const tpl of inOrder(list).slice(0, NEAR + 1))
    void client.prefetchQuery({
      queryKey: posterKey(stats, sample, tpl.slug),
      queryFn: () => renderWrapped(stats, tpl.slug),
      staleTime: Infinity,
      gcTime: 30 * 60_000,
    });
}

function usePoster(stats: WrappedStats, sample: number, slug: string, active: boolean) {
  return useQuery({
    queryKey: posterKey(stats, sample, slug),
    queryFn: () => renderWrapped(stats, slug),
    enabled: active && !!slug,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });
}

export function WrappedPosters({ stats, sample }: { stats: WrappedStats; sample: number }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const catalog = useQuery({
    queryKey: ['wrappedTemplates'],
    queryFn: wrappedTemplates,
    staleTime: 60 * 60_000,
  });
  const templates = useMemo(() => inOrder(catalog.data ?? []), [catalog.data]);
  const current = templates[index];
  const poster = usePoster(stats, sample, current?.slug ?? '', !!current);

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

  // A lime curtain says what comes, then lifts off the poster.
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withDelay(
      1500,
      withTiming(1, { duration: 650, easing: Easing.bezier(0.7, 0, 0.2, 1) }),
    );
  }, [lift]);
  const curtain = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value * height }] }));

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]}>
      <View style={{ height: insets.top + 104 }} />
      {templates.length ? (
        <Animated.View entering={ZoomIn.delay(1650).duration(600)}>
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
                sample={sample}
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
        <Pressable
          disabled={!poster.data}
          onPress={() => void share()}
          style={({ pressed }) => [styles.share, (!poster.data || pressed) && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Icon name="share-social-outline" size={22} color="#0b0b0b" />
          <Text style={styles.shareText}>{t('Share')}</Text>
        </Pressable>
        <Pressable onPress={() => void Linking.openURL(WRAPPED_REPO_URL)} accessibilityRole="link">
          <Text style={styles.credit}>{t('Poster made with make a wrapped, by DevMatei')}</Text>
        </Pressable>
      </View>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.curtain, curtain]}
        pointerEvents="none"
      >
        <Animated.Text entering={FadeInDown.delay(150).duration(500)} style={styles.curtainSmall}>
          {t('Resonus Wrapped')}
        </Animated.Text>
        <Animated.Text entering={ZoomIn.delay(300).duration(500)} style={styles.curtainText}>
          {t('Here is your {year} Wrapped', { year: stats.year })}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

function Page({
  stats,
  sample,
  slug,
  preview,
  active,
  width,
  height,
}: {
  stats: WrappedStats;
  sample: number;
  slug: string;
  preview: string;
  active: boolean;
  width: number;
  height: number;
}) {
  const t = useT();
  const poster = usePoster(stats, sample, slug, active);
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
