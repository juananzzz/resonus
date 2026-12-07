/**
 * The Wrapped's last story: the poster, drawn by make a wrapped (DevMatei)
 * from the same numbers the stories showed, in a row of templates to swipe
 * through, one in view and the next ones peeking. Each is drawn once it comes
 * near and kept, so a swipe lands on one already drawn.
 *
 * Each poster sits in a card signed with Resonus, and that card is what gets
 * shared, drawn again off screen at the poster's full size.
 */
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  PixelRatio,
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
import { captureRef } from 'react-native-view-shot';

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

import { LIME } from './stories';

/** Always the first of the row, whatever the catalog's order. */
const FIRST_TEMPLATE = 'holo-2026';
const PEEK = 36;
const GAP = 12;
/** How many templates either side of the one in view are drawn ahead. */
const NEAR = 2;
const RATIO = 1920 / 1080;
/** The card around a poster this wide; it scales with the poster. */
const BASE = 300;
const PAD = 8;
const BAND = 52;
/** The poster's own width in pixels, which the shared card is drawn at. */
const FULL = 1080;
const CURTAIN_EASE = Easing.bezier(0.7, 0, 0.2, 1);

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
  const posterW = Math.min(width - (PEEK + GAP + PAD) * 2, (room - PAD * 2 - BAND) / RATIO);
  const posterH = posterW * RATIO;
  const card = cardSize(posterW);
  const step = card.width + GAP;
  const side = (width - card.width) / 2;

  // Sharing draws the card again off screen at the poster's full size, waits
  // for the poster to show in it, and shares a picture of it.
  const [shot, setShot] = useState<string | null>(null);
  const shotRef = useRef<View>(null);
  const share = async () => {
    if (!poster.data || shot || !(await Sharing.isAvailableAsync())) return;
    setShot(poster.data);
  };
  const capture = async () => {
    try {
      const uri = await captureRef(shotRef, { format: 'png', result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // Nothing to tell: the share sheet simply does not open.
    } finally {
      setShot(null);
    }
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
        {templates.length ? (
          <Animated.View entering={ZoomIn.delay(2500).duration(600)}>
            <View
              pointerEvents="none"
              style={[
                styles.halo,
                { width: width * 1.3, height: posterH * 1.2, left: -width * 0.15 },
              ]}
            />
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
                  year={stats.year}
                  width={posterW}
                />
              ))}
            </ScrollView>
          </Animated.View>
        ) : (
          <View style={[styles.loading, { height: card.height }]}>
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
            disabled={!poster.data || !!shot}
            onPress={() => void share()}
            style={({ pressed }) => [
              styles.share,
              (!poster.data || !!shot || pressed) && { opacity: 0.6 },
            ]}
            accessibilityRole="button"
          >
            <Icon name="share-social-outline" size={22} color="#0b0b0b" />
            <Text style={styles.shareText}>{t('Share')}</Text>
          </Pressable>
          <Pressable
            onPress={() => void Linking.openURL(WRAPPED_REPO_URL)}
            accessibilityRole="link"
          >
            <Text style={styles.credit}>{t('Poster made with make a wrapped, by DevMatei')}</Text>
          </Pressable>
        </View>
      </Animated.View>
      {shot ? (
        <View style={styles.offscreen} pointerEvents="none">
          <View ref={shotRef} collapsable={false}>
            <Card
              year={stats.year}
              width={FULL / PixelRatio.get()}
              flat
              poster={
                <Image
                  source={{ uri: shot }}
                  style={styles.fill}
                  contentFit="contain"
                  onDisplay={() => void capture()}
                />
              }
            />
          </View>
        </View>
      ) : null}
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

/** The card's size around a poster this wide. */
function cardSize(posterW: number) {
  const k = posterW / BASE;
  return { width: posterW + PAD * 2 * k, height: posterW * RATIO + (PAD * 2 + BAND) * k };
}

/**
 * A poster in a dark card, with Resonus and the year on a band under it, so a
 * shared poster says where it came from. `flat` drops the rounded corners, for
 * the picture that is shared.
 */
function Card({
  year,
  width,
  flat,
  poster,
}: {
  year: number;
  width: number;
  flat?: boolean;
  poster: ReactNode;
}) {
  const k = width / BASE;
  return (
    <View style={[styles.card, { padding: PAD * k, borderRadius: flat ? 0 : 22 * k }]}>
      <View style={[styles.page, { width, height: width * RATIO, borderRadius: 14 * k }]}>
        {poster}
      </View>
      <View style={[styles.band, { height: BAND * k, gap: 10 * k }]}>
        <View style={[styles.tile, { width: 24 * k, height: 24 * k, borderRadius: 6 * k }]}>
          <Text style={[styles.tileText, { fontSize: 11 * k }]}>{String(year).slice(2)}</Text>
        </View>
        <Text style={[styles.bandText, { fontSize: 15 * k, letterSpacing: 2 * k }]}>
          {`RESONUS · WRAPPED ${year}`}
        </Text>
      </View>
    </View>
  );
}

function Page({
  stats,
  sample,
  slug,
  preview,
  active,
  year,
  width,
}: {
  stats: WrappedStats;
  sample: number;
  slug: string;
  preview: string;
  active: boolean;
  year: number;
  width: number;
}) {
  const t = useT();
  const poster = usePoster(stats, sample, slug, active);
  return (
    <Card
      year={year}
      width={width}
      poster={
        poster.data ? (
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
        )
      }
    />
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
  page: { overflow: 'hidden', backgroundColor: '#1a1a1a' },
  card: {
    backgroundColor: '#161616',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  tile: {
    backgroundColor: LIME,
    transform: [{ rotate: '-6deg' }],
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { color: '#0b0b0b', fontWeight: '900' },
  bandText: { color: '#fff', fontWeight: '800' },
  halo: {
    position: 'absolute',
    top: '-10%',
    experimental_backgroundImage:
      'radial-gradient(ellipse, rgba(198,244,50,0.22) 0%, transparent 65%)',
  },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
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
