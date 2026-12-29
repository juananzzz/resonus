/**
 * The Wrapped's last story: the posters, drawn on the phone (`PosterArt`) from
 * the same numbers the stories showed, one design per page. A full-size copy of
 * the one on screen sits out of sight, and that is the one shared, as a
 * 1080×1920 PNG.
 */
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState } from 'react';
import {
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
import type { WrappedStats } from '@/lib/wrapped';

import {
  PosterArt,
  POSTER_DESIGNS,
  POSTER_H,
  POSTER_W,
  posterArtwork,
  usePosterFonts,
  type PosterDesign,
} from './PosterArt';
import { LIME } from './stories';

const CURTAIN_EASE = Easing.bezier(0.7, 0, 0.2, 1);

/** Fetches the poster's picture while the stories play, so it is there at the end. */
export function prefetchPoster(stats: WrappedStats) {
  const art = posterArtwork(stats);
  if (art) void Image.prefetch(art).catch(() => {});
}

export function WrappedPosters({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const fonts = usePosterFonts();
  const [design, setDesign] = useState<PosterDesign>(POSTER_DESIGNS[0]);
  // The full-size copy that is complete: only that one can be shared.
  const [drawn, setDrawn] = useState<PosterDesign | null>(null);
  const ready = fonts && drawn === design;
  const full = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  // Between the controls on top and the share button under it.
  const room = height - insets.top - 110 - insets.bottom - 154;
  const posterW = Math.min(width - 48, room / (POSTER_H / POSTER_W));

  const syncDot = (offsetX: number) => {
    const page = Math.round(offsetX / width);
    // This could previously crash the app when accessing POSTER_DESIGNS[undefined].
    // We now strictly check before updating the design.
    if (!Number.isFinite(page)) {
      return
    };
    setDesign(POSTER_DESIGNS[Math.max(0, Math.min(POSTER_DESIGNS.length - 1, page))]);
  };

  const share = async () => {
    if (!ready || sharing || !(await Sharing.isAvailableAsync())) return;
    setSharing(true);
    try {
      const uri = await captureRef(full, {
        format: 'png',
        result: 'tmpfile',
        width: POSTER_W,
        height: POSTER_H,
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } finally {
      setSharing(false);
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
      {fonts ? (
        <View ref={full} collapsable={false} style={styles.offscreen} pointerEvents="none">
          <PosterArt
            key={design}
            design={design}
            stats={stats}
            scale={1 / PixelRatio.get()}
            onReady={() => setDrawn(design)}
          />
        </View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, styles.root, behind]}>
        <View style={{ height: insets.top + 104 }} />
        <Animated.View entering={ZoomIn.delay(2500).duration(600)}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(e) => syncDot(e.nativeEvent.contentOffset.x)}
            onMomentumScrollEnd={(e) => syncDot(e.nativeEvent.contentOffset.x)}
          >
            {POSTER_DESIGNS.map((d) => (
              <View key={d} style={[styles.center, { width }]}>
                <View style={[styles.page, { width: posterW }]}>
                  {fonts ? <PosterArt design={d} stats={stats} scale={posterW / POSTER_W} /> : null}
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={styles.dots}>
            {POSTER_DESIGNS.map((d) => (
              <View key={d} style={[styles.dot, d === design && styles.dotOn]} />
            ))}
          </View>
        </Animated.View>
        <View style={[styles.actions, { bottom: insets.bottom + 46 }]}>
          <Pressable
            disabled={!ready || sharing}
            onPress={() => void share()}
            style={({ pressed }) => [styles.share, (!ready || sharing || pressed) && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Icon name="share-social-outline" size={22} color="#0b0b0b" />
            <Text style={styles.shareText}>{t('Share')}</Text>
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
  center: { alignItems: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: 14 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { width: 20, backgroundColor: '#fff' },
  page: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#1a1a1a' },
  // Drawn, so it can be captured, but nowhere on screen.
  offscreen: { position: 'absolute', left: -10000, top: 0 },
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
});
