/**
 * The Wrapped's stories, one component each, and the list of which ones a
 * year has: a story with nothing to say (no genres tagged, no formats known,
 * a server that dates nothing) is left out rather than shown empty.
 *
 * Every story has its own way in (`enter`), its own song (`song`) and either
 * a colour of its own or one taken from the music it is about.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, type TextStyle, useWindowDimensions, View } from 'react-native';
import Animated, {
  defineAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInLeft,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
  type Animation,
  type SharedValue,
} from 'react-native-reanimated';

import { COVER, coverArtUrl } from '@/api/data';
import Icon from '@/components/Icon';
import { useDominantColor } from '@/hooks/useDominantColor';
import { YearTile } from '@/components/WrappedCard';
import { albumsLabel, artistsLabel, songsLabel, useCountWord, useT } from '@/i18n';
import { formatCount, formatPercent } from '@/lib/format';
import { useSettings } from '@/store/settings';
import type { WrappedStats, WrappedTrack } from '@/lib/wrapped';

export const LIME = '#c6f432';
const PINK = '#ff4d8d';
const CYAN = '#22d3ee';

export interface Story {
  key: string;
  /** What plays under it; the shell fades from one to the next. */
  song?: WrappedTrack;
  /** The last story stays put: it is where the poster is shared from. */
  last?: boolean;
  render: () => ReactNode;
}

/**
 * Whether the stories are paused, for the animations in them: the shell sets
 * it, and every animation run through `usePause` stands still while it is on,
 * then carries on from where it stood.
 */
export const PauseContext = createContext<SharedValue<boolean> | null>(null);

type Inner = Animation<any>;
interface PausableState extends Animation<PausableState> {
  lastTimestamp: number;
  elapsed: number;
}

/** An animation that holds its clock while `paused` is on. */
function withPause<T>(animation: T, paused: SharedValue<boolean>): T {
  'worklet';
  const started = defineAnimation<PausableState, Inner>(animation as unknown as Inner, () => {
    'worklet';
    // Animations made on the JS side come as a function that makes them here.
    const inner = (
      typeof animation === 'function' ? (animation as () => Inner)() : animation
    ) as Inner;
    return {
      isHigherOrder: true,
      lastTimestamp: 0,
      elapsed: 0,
      onStart: (state, value, now, previous) => {
        state.lastTimestamp = now;
        state.elapsed = 0;
        inner.onStart(inner, value, now, previous);
        state.current = inner.current;
      },
      onFrame: (state, now) => {
        if (paused.value) {
          // The time that passes while paused is taken out of the clock.
          state.elapsed = now - state.lastTimestamp;
          return false;
        }
        const t = now - state.elapsed;
        const done = inner.onFrame(inner, t);
        state.current = inner.current;
        state.lastTimestamp = t;
        return done;
      },
      callback: (finished?: boolean) => inner.callback?.(finished),
    } as PausableState;
  });
  return started as unknown as T;
}

/** Wraps an animation so it stops with the stories. */
function usePause() {
  const paused = useContext(PauseContext);
  return useCallback(
    <T,>(animation: T): T => (paused ? withPause(animation, paused) : animation),
    [paused],
  );
}

const cover = (id?: string, size: number = COVER.card) => coverArtUrl(id, size);

/** A number that counts up from zero as its story comes in. */
/**
 * The size a giant line is drawn at so it fits: the asked size, or smaller
 * when the text is too long for the room. Worked out once, from the text,
 * instead of auto-fitting, which Android redoes on any layout nearby and so
 * makes the line jump in size for a frame as other lines come in.
 */
function fitSize(text: string, size: number, screen: number, lines = 1): number {
  // Side margins of the blocks, and how wide the black weight runs per letter.
  const room = (screen - 52) * (lines > 1 ? lines * 0.85 : 1);
  const per = (room / Math.max(1, text.length) + 2) / 0.6;
  return Math.min(size, per);
}

function useCountUp(target: number, delay = 300, duration = 1400): number {
  const [value, setValue] = useState(0);
  const p = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    p.value = 0;
    p.value = pause(
      withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) })),
    );
  }, [p, pause, target, delay, duration]);
  useAnimatedReaction(
    () => Math.round(target * p.value),
    (v, prev) => {
      if (v !== prev) runOnJS(setValue)(v);
    },
  );
  return value;
}

function Count({
  value,
  style,
  prefix = '',
  suffix = '',
}: {
  value: number;
  style: object;
  prefix?: string;
  suffix?: string;
}) {
  const n = useCountUp(value);
  const lang = useSettings((s) => s.language);
  const formatter = useMemo(() => new Intl.NumberFormat(lang, { useGrouping: true }), [lang]);
  const { width } = useWindowDimensions();
  const size = (StyleSheet.flatten(style) as TextStyle).fontSize ?? 64;
  // Sized for the final number, so it holds still while counting up to it.
  const fontSize = fitSize(`${prefix}${formatter.format(value)}${suffix}`, size, width);
  return (
    <Text style={[style, { fontSize }]} numberOfLines={1}>
      {prefix}
      {formatter.format(n)}
      {suffix}
    </Text>
  );
}

/**
 * How a story comes in, over the one before it (the shell keeps that one
 * under for a moment): a wipe from one edge with a lime band on its leading
 * edge, a circle opening from the middle, a push from the side, or a zoom.
 * All quick, so the music and the numbers carry the story, not the cut.
 */
export type Enter =
  'wipeUp' | 'wipeDown' | 'wipeLeft' | 'wipeRight' | 'circle' | 'push' | 'rise' | 'fade' | 'zoom';

const ENTER_MS = 420;
const EASE_OUT = Easing.out(Easing.cubic);
const EASE = Easing.bezier(0.7, 0, 0.2, 1);

function Transition({ kind, children }: { kind: Enter; children: ReactNode }) {
  const { width: W, height: H } = useWindowDimensions();
  const p = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    p.value = pause(withTiming(1, { duration: kind === 'zoom' ? 360 : ENTER_MS, easing: EASE }));
  }, [pause, p, kind]);
  const D = Math.hypot(W, H);
  const outer = useAnimatedStyle(() => {
    const v = p.value;
    switch (kind) {
      case 'wipeUp':
        return { height: v * H };
      case 'wipeDown':
        return { height: v * H };
      case 'wipeLeft':
        return { width: v * W };
      case 'wipeRight':
        return { width: v * W };
      case 'circle':
        return { transform: [{ scale: Math.max(0.02, v) }] };
      case 'push':
        return { transform: [{ translateX: (1 - v) * W }] };
      case 'rise':
        return { transform: [{ translateY: (1 - v) * H }] };
      case 'fade':
        return { opacity: v };
      default:
        return { opacity: v, transform: [{ scale: 1.12 - 0.12 * v }] };
    }
  });
  // Inside a circle that grows, the story is shrunk back so it stays still.
  const inner = useAnimatedStyle(() =>
    kind === 'circle' ? { transform: [{ scale: 1 / Math.max(0.02, p.value) }] } : {},
  );
  const band = useAnimatedStyle(() => ({ opacity: p.value > 0.9 ? (1 - p.value) * 10 : 1 }));

  if (kind === 'circle') {
    return (
      <Animated.View
        style={[
          styles.circle,
          { width: D, height: D, borderRadius: D / 2, left: (W - D) / 2, top: (H - D) / 2 },
          outer,
        ]}
      >
        <Animated.View
          style={[
            { position: 'absolute', width: W, height: H, left: (D - W) / 2, top: (D - H) / 2 },
            inner,
          ]}
        >
          {children}
        </Animated.View>
      </Animated.View>
    );
  }
  const wipe = kind.startsWith('wipe');
  const anchor =
    kind === 'wipeUp'
      ? { bottom: 0, left: 0, right: 0 }
      : kind === 'wipeDown'
        ? { top: 0, left: 0, right: 0 }
        : kind === 'wipeLeft'
          ? { right: 0, top: 0, bottom: 0 }
          : kind === 'wipeRight'
            ? { left: 0, top: 0, bottom: 0 }
            : { left: 0, top: 0, right: 0, bottom: 0 };
  // The story sits where it will end up, the wipe only uncovers it.
  const content = { position: 'absolute' as const, width: W, height: H, ...pick(anchor) };
  const edge =
    kind === 'wipeUp'
      ? { top: 0, left: 0, right: 0, height: 10 }
      : kind === 'wipeDown'
        ? { bottom: 0, left: 0, right: 0, height: 10 }
        : kind === 'wipeLeft'
          ? { left: 0, top: 0, bottom: 0, width: 10 }
          : { right: 0, top: 0, bottom: 0, width: 10 };
  return (
    <Animated.View style={[styles.clip, anchor, outer]}>
      <View style={content}>{children}</View>
      {wipe ? <Animated.View style={[styles.edgeBand, edge, band]} /> : null}
    </Animated.View>
  );
}

/** The corner a wiped story is pinned to. */
function pick(a: { top?: number; bottom?: number; left?: number; right?: number }) {
  return {
    ...(a.bottom === 0 ? { bottom: 0 } : { top: 0 }),
    ...(a.right === 0 && a.left !== 0 ? { right: 0 } : { left: 0 }),
  };
}

/** A soft round light behind a story, drifting slowly. */
export function Glow({
  color,
  x,
  y,
  size,
  phase,
}: {
  color: string;
  x: number;
  y: number;
  size: number;
  phase: number;
}) {
  const { width } = useWindowDimensions();
  const d = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    d.value = pause(
      withDelay(
        phase,
        withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true),
      ),
    );
  }, [pause, d, phase]);
  const s = width * size;
  const a = useAnimatedStyle(() => ({
    transform: [{ translateX: (d.value - 0.5) * 60 }, { translateY: (0.5 - d.value) * 80 }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: s,
          height: s,
          left: x * width - s / 2,
          top: `${y * 100}%`,
          marginTop: -s / 2,
          experimental_backgroundImage: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
        },
        a,
      ]}
    />
  );
}

export type Glows = [color: string, x: number, y: number, size: number][];

/** A story's full-screen frame: its colour with lights behind, or its music blurred behind it. */
function Frame({
  enter,
  color,
  blur,
  glows,
  children,
}: {
  enter: Enter;
  color?: string;
  blur?: string;
  glows?: Glows;
  children: ReactNode;
}) {
  return (
    <Transition kind={enter}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color ?? '#0b0b0b' }]}>
        {blur ? (
          <>
            <Image source={{ uri: blur }} style={styles.blur} blurRadius={60} contentFit="cover" />
            <LinearGradient
              colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.72)'] as const}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : null}
        {glows?.map(([c, x, y, size], k) => (
          <Glow key={k} color={c} x={x} y={y} size={size} phase={k * 1700} />
        ))}
        {glows ? (
          // Darker where the words are, so they read over any light.
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.45)'] as const}
            style={styles.bottomShade}
          />
        ) : null}
        {children}
      </View>
    </Transition>
  );
}

function Kicker({ children, delay = 200 }: { children: string; delay?: number }) {
  return (
    <Animated.Text
      entering={FadeInDown.delay(delay).duration(450).easing(EASE_OUT)}
      style={styles.kicker}
    >
      {children}
    </Animated.Text>
  );
}

function Line({
  children,
  delay = 600,
  center,
}: {
  children: ReactNode;
  delay?: number;
  center?: boolean;
}) {
  return (
    <Animated.Text
      entering={FadeInDown.delay(delay).duration(450).easing(EASE_OUT)}
      style={[styles.line, center && { textAlign: 'center' }]}
    >
      {children}
    </Animated.Text>
  );
}

/** Spins for as long as it is on screen. */
function Spin({ children, ms, style }: { children: ReactNode; ms: number; style?: object }) {
  const r = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    r.value = pause(withRepeat(withTiming(360, { duration: ms, easing: Easing.linear }), -1));
  }, [pause, r, ms]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** A row that scrolls sideways forever: its content twice, moved by one copy. */
function Marquee({
  children,
  reverse,
  ms = 14000,
}: {
  children: ReactNode;
  reverse?: boolean;
  ms?: number;
}) {
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    if (!w) return;
    x.value = reverse ? -w : 0;
    x.value = pause(
      withRepeat(withTiming(reverse ? 0 : -w, { duration: ms, easing: Easing.linear }), -1),
    );
  }, [pause, w, reverse, ms, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[styles.marquee, a]}>
      {/* Never shrunk to the screen: a line of text runs off it instead of wrapping. */}
      <View style={styles.marqueeRow} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {children}
      </View>
      <View style={styles.marqueeRow}>{children}</View>
    </Animated.View>
  );
}

// ── The stories ─────────────────────────────────────────────────────────────

/**
 * The way in: the year in the middle with the year's covers turning slowly
 * round it, picking up where the loading screen left off (its tile grows into
 * the year), and the size of the year in one line under it.
 */
function Intro({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width, height } = useWindowDimensions();
  const covers = [...new Set(stats.played.map((p) => p.coverArt).filter(Boolean))].slice(
    0,
    10,
  ) as string[];
  const R = width * 0.4;
  const size = Math.min(64, width * 0.16);
  const cy = height * 0.42;

  const turn = useSharedValue(0);
  const grow = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    turn.value = pause(withRepeat(withTiming(360, { duration: 40000, easing: Easing.linear }), -1));
    grow.value = pause(withTiming(1, { duration: 650, easing: EASE }));
  }, [pause, turn, grow]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-turn.value}deg` }] }));
  // The loading screen's tile, growing and fading into the year.
  const tile = useAnimatedStyle(() => ({
    opacity: 1 - grow.value,
    transform: [{ scale: 1 + grow.value * 1.6 }, { rotate: `${-6 + grow.value * 6}deg` }],
  }));
  const year = useAnimatedStyle(() => ({
    opacity: grow.value,
    transform: [{ scale: 0.6 + grow.value * 0.4 }],
  }));

  return (
    <Frame
      enter="fade"
      color="#1d0a4a"
      glows={[
        ['rgba(124,58,237,0.75)', 0.15, 0.2, 1.3],
        ['rgba(255,77,141,0.45)', 0.9, 0.75, 1.1],
        ['rgba(198,244,50,0.18)', 0.5, 0.45, 0.9],
      ]}
    >
      <Animated.View
        style={[
          styles.introRing,
          { width: R * 2, height: R * 2, left: width / 2 - R, top: cy - R },
          ring,
        ]}
      >
        {covers.map((c, k) => {
          const a = (k / covers.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <Animated.View
              key={c}
              style={[
                styles.introCover,
                {
                  width: size,
                  height: size,
                  left: R + Math.cos(a) * R - size / 2,
                  top: R + Math.sin(a) * R - size / 2,
                },
                upright,
              ]}
            >
              <Animated.View
                entering={ZoomIn.delay(300 + k * 70)
                  .duration(400)
                  .easing(EASE_OUT)}
              >
                <Image
                  source={{ uri: cover(c, COVER.thumb) }}
                  style={{ width: size, height: size, borderRadius: 10 }}
                />
              </Animated.View>
            </Animated.View>
          );
        })}
      </Animated.View>
      <View style={[styles.introCenter, { top: cy - 120, height: 240 }]}>
        <Animated.View style={[styles.introTile, tile]}>
          <YearTile year={stats.year} size={110} />
        </Animated.View>
        <Animated.View style={[{ alignItems: 'center' }, year]}>
          <Text style={styles.kicker}>{t('Resonus Wrapped')}</Text>
          <Pulse>
            <Text style={[styles.giant, { fontSize: width * 0.22, color: LIME }]}>
              {stats.year}
            </Text>
          </Pulse>
        </Animated.View>
      </View>
      <View style={[styles.bottomBlock, { top: cy + R + size / 2 + 36 }]}>
        <Line delay={900} center>
          {t('{songs} and {artists}. Here we go.', {
            songs: songsLabel(stats.songs, lang, formatCount(stats.songs, lang)),
            artists: artistsLabel(stats.artistCount, lang, formatCount(stats.artistCount, lang)),
          })}
        </Line>
      </View>
    </Frame>
  );
}

function Minutes({ stats, song }: { stats: WrappedStats; song?: WrappedTrack }) {
  const t = useT();
  const word = useCountWord();
  const lang = useSettings((s) => s.language);
  const days = Math.round(stats.minutes / 1440);
  const { width } = useWindowDimensions();
  const art = cover(song?.coverArt, COVER.thumb);
  // The colour of the record on the turntable.
  const tint = useDominantColor(art, true);
  const size = width * 0.74;
  return (
    <Frame
      enter="circle"
      color={tint}
      glows={[
        ['rgba(255,255,255,0.22)', 0.5, 0.3, 1.3],
        ['rgba(0,0,0,0.45)', 0.2, 0.9, 1.4],
      ]}
    >
      <Animated.View
        entering={ZoomIn.delay(120).duration(500)}
        style={[styles.vinylWrap, { width: size, height: size, left: (width - size) / 2 }]}
      >
        <Spin
          ms={2600}
          style={[styles.vinyl, { width: size, height: size, borderRadius: size / 2 }]}
        >
          {[0.92, 0.8, 0.68, 0.56].map((f) => (
            <View
              key={f}
              style={[
                styles.groove,
                { width: size * f, height: size * f, borderRadius: (size * f) / 2 },
              ]}
            />
          ))}
          <Image
            source={{ uri: art }}
            style={{ width: size * 0.34, height: size * 0.34, borderRadius: size * 0.17 }}
          />
        </Spin>
      </Animated.View>
      <View style={[styles.bottomBlock, { bottom: '16%' }]}>
        <Kicker>{t('Minutes listened')}</Kicker>
        <Count
          value={stats.minutes}
          style={[styles.giant, { fontSize: width * 0.25, color: LIME }]}
        />
        {stats.minutes >= 1440 ? (
          <Line delay={900}>
            {t("That's {days} of music", {
              days: `${formatCount(days, lang)} ${word('full day', days)}`,
            })}
          </Line>
        ) : null}
      </View>
    </Frame>
  );
}

function Variety({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const covers = [...new Set(stats.played.map((p) => p.coverArt).filter(Boolean))].slice(
    0,
    24,
  ) as string[];
  const rows = [covers.slice(0, 8), covers.slice(8, 16), covers.slice(16, 24)].map((r) =>
    r.length ? r : covers.slice(0, 8),
  );
  return (
    <Frame
      enter="push"
      color="#062a1e"
      glows={[
        ['rgba(16,185,129,0.5)', 0.2, 0.8, 1.3],
        ['rgba(198,244,50,0.22)', 0.85, 0.95, 1],
      ]}
    >
      <View style={styles.wall}>
        {rows.map((row, k) => (
          <Marquee key={k} reverse={k % 2 === 1} ms={16000 + k * 2000}>
            {row.map((c, j) => (
              <Image
                key={`${c}${j}`}
                source={{ uri: cover(c, COVER.thumb) }}
                style={styles.wallImg}
              />
            ))}
          </Marquee>
        ))}
      </View>
      <LinearGradient
        colors={['rgba(6,42,30,0.95)', 'rgba(6,42,30,0)'] as const}
        style={styles.topShade}
      />
      <View style={[styles.bottomBlock, { bottom: '14%' }]}>
        <Kicker>{t('Songs played')}</Kicker>
        <Count
          value={stats.songs}
          style={[styles.giant, { fontSize: width * 0.28, color: LIME }]}
        />
        <Line>{t('by {artists}', {
            artists: artistsLabel(stats.artistCount, lang, formatCount(stats.artistCount, lang)),
          })}</Line>
      </View>
    </Frame>
  );
}

function Genre({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const word = (stats.genre ?? '').toUpperCase();
  const text = `${word} ${word} ${word} `;
  return (
    <Frame
      enter="rise"
      color="#150231"
      glows={[
        ['rgba(217,70,239,0.55)', 0.85, 0.2, 1.3],
        ['rgba(124,58,237,0.6)', 0.1, 0.85, 1.3],
      ]}
    >
      <View style={styles.bands}>
        {[PINK, LIME, PINK, LIME].map((color, k) => (
          <Marquee key={k} reverse={k % 2 === 1} ms={[12000, 9000, 10500, 13500][k]}>
            <Text style={[styles.band, { color }]} numberOfLines={1}>
              {text}
            </Text>
          </Marquee>
        ))}
      </View>
      <View style={[styles.bottomBlock, { bottom: '14%' }]}>
        <Kicker>{t('Top genre')}</Kicker>
        <Animated.Text
          entering={FadeInDown.delay(350).duration(450).easing(EASE_OUT)}
          style={[
            styles.giant,
            { fontSize: fitSize(stats.genre ?? '', width * 0.2, width), color: LIME },
          ]}
          numberOfLines={1}
        >
          {stats.genre}
        </Animated.Text>
        {stats.genres.length > 1 ? (
          <Line delay={700}>{stats.genres.slice(1, 4).join(' · ')}</Line>
        ) : null}
      </View>
    </Frame>
  );
}

/** Rings of colour at the top of a story, breathing slowly. */
function Rings() {
  const { width } = useWindowDimensions();
  const b = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    b.value = pause(
      withRepeat(withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [pause, b]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 + b.value * 0.06 }] }));
  // Touching bands, each blurring into the next: a rainbow seen through a prism.
  const colors = [
    '#8b5cf6',
    '#ec4899',
    '#f97316',
    '#facc15',
    '#4ade80',
    '#14b8a6',
    '#3b82f6',
    '#8b5cf6',
    '#ec4899',
  ];
  const big = width * 2.2;
  const band = width * 0.1;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.rings,
        { width: big, height: big, left: (width - big) / 2, top: -big * 0.5 },
        a,
      ]}
    >
      {colors.map((c, k) => {
        const d = big - k * band * 2;
        return (
          <View
            key={k}
            style={{
              position: 'absolute',
              width: d,
              height: d,
              borderRadius: d / 2,
              borderWidth: band,
              borderColor: c,
              opacity: 0.7,
            }}
          />
        );
      })}
    </Animated.View>
  );
}

/**
 * The age of the person's taste: the average release year of what they
 * played, weighted by plays, and how many years ago that was.
 */
function TasteAge({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const avg = stats.avgYear!;
  const age = Math.max(0, stats.year - avg);
  const blue = '#a5c8ff';
  return (
    <Frame enter="wipeUp" color="#14142b" glows={[['rgba(59,130,246,0.45)', 0.5, 0.95, 1.5]]}>
      <Rings />
      <LinearGradient
        colors={['transparent', '#14142b'] as const}
        style={[styles.ringsFade, { top: '30%' }]}
      />
      <View style={styles.ageBlock}>
        <Animated.View
          entering={FadeInDown.delay(150).duration(450).easing(EASE_OUT)}
          style={styles.pill}
        >
          <Text style={styles.pillText}>{t('Your {year}', { year: stats.year })}</Text>
        </Animated.View>
        <Animated.Text
          entering={ZoomIn.delay(250).duration(500).easing(EASE_OUT)}
          style={[styles.giant, { fontSize: width * 0.3, color: blue, textAlign: 'center' }]}
        >
          {avg}
        </Animated.Text>
        <Line delay={550} center>
          {t('the average year of what you played')}
        </Line>
        <View style={{ height: 36 }} />
        <Count
          value={age}
          style={[styles.giant, { fontSize: width * 0.22, color: blue, textAlign: 'center' }]}
        />
        <Line delay={1500} center>
          {t('years old: the age of your taste')}
        </Line>
      </View>
    </Frame>
  );
}

function Artist({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const word = useCountWord();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const a = stats.artists[0];
  const fallback = cover(
    stats.played.find((p) => a.id && p.artistIds.includes(a.id))?.coverArt,
    COVER.full,
  );
  const photo = a.image ?? fallback;
  const tint = useDominantColor(photo, true);
  const pct = stats.plays ? Math.round((a.plays / stats.plays) * 100) : 0;
  // The rest of the top five, as the songs story lists its own, each with the
  // cover of something of theirs that was played: only the first has a photo.
  const rest = stats.artists.slice(1, 5).map((x) => ({
    ...x,
    art: cover(stats.played.find((p) => x.id && p.artistIds.includes(x.id))?.coverArt, COVER.thumb),
  }));
  return (
    <Frame enter="fade" color="#0b0b0b">
      <Animated.View entering={FadeIn.duration(400)} style={StyleSheet.absoluteFill}>
        <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, opacity: 0.55 }]} />
      </Animated.View>
      <LinearGradient
        colors={['rgba(0,0,0,0.6)', 'transparent'] as const}
        style={styles.topShade}
      />
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.9)'] as const}
        style={styles.bottomShade}
      />
      <View style={[styles.bottomBlock, { bottom: '11%' }]}>
        <Kicker>{t('Top artist')}</Kicker>
        <Animated.Text
          entering={FadeInLeft.delay(250).duration(500)}
          style={[
            styles.giant,
            {
              fontSize: fitSize(a.name, width * (rest.length ? 0.16 : 0.2), width, 2),
              color: '#fff',
            },
          ]}
          numberOfLines={2}
        >
          {a.name}
        </Animated.Text>
        <Line>
          <Text style={{ color: LIME, fontWeight: '800' }}>{formatCount(a.plays, lang)}</Text> {word('play', a.plays)} ·{' '}
          {formatPercent(pct, lang)}
        </Line>
        {rest.length ? (
          <View style={{ gap: 10, marginTop: 18 }}>
            {rest.map((x, k) => (
              <Animated.View
                key={`${x.id ?? x.name}-${k}`}
                entering={FadeInDown.delay(900 + k * 120)
                  .duration(450)
                  .easing(EASE_OUT)}
                style={styles.songRow}
              >
                <Text style={styles.restNumber}>{k + 2}</Text>
                <Image
                  source={{ uri: x.art }}
                  style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#222' }}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.restTitle} numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text style={styles.restArtist} numberOfLines={1}>
                    {formatCount(x.plays, lang)} {word('play', x.plays)}
                  </Text>
                </View>
              </Animated.View>
            ))}
          </View>
        ) : null}
      </View>
    </Frame>
  );
}

/** A podium step that rises from the floor. */
function Step({
  height,
  delay,
  color,
  children,
}: {
  height: number;
  delay: number;
  color: string;
  children: ReactNode;
}) {
  const h = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    h.value = pause(
      withDelay(delay, withTiming(height, { duration: 600, easing: Easing.out(Easing.back(1.3)) })),
    );
  }, [pause, h, height, delay]);
  const a = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <Animated.View style={[styles.step, { backgroundColor: color }, a]}>{children}</Animated.View>
  );
}

/** The year's top songs: the three most played on a podium, third first, the next two under it. */
function Songs({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const word = useCountWord();
  const lang = useSettings((s) => s.language);
  const { width, height } = useWindowDimensions();
  const [first, second, third, ...rest] = stats.tracks;
  const col = (width - 52 - 20) / 3;
  const tall = Math.min(height * 0.2, 190);
  // Left to right: second, first, third. Revealed third, second, first.
  const places = [
    { tr: second, n: 2, h: tall * 0.72, color: '#ffffff', delay: 550 },
    { tr: first, n: 1, h: tall, color: LIME, delay: 950 },
    { tr: third, n: 3, h: tall * 0.5, color: PINK, delay: 200 },
  ];
  return (
    <Frame enter="circle" blur={cover(first?.coverArt, COVER.thumb)}>
      <View style={styles.topBlock}>
        <Kicker>{t('Top songs')}</Kicker>
      </View>
      <View style={[styles.podium, { bottom: rest.length ? '30%' : '18%' }]}>
        {places.map(({ tr, n, h, color, delay }) =>
          tr ? (
            <View key={n} style={{ width: col, alignItems: 'center' }}>
              <Animated.View
                entering={FadeInDown.delay(delay + 350)
                  .duration(450)
                  .easing(EASE_OUT)}
                style={{ alignItems: 'center', gap: 6, marginBottom: 10 }}
              >
                <Image
                  source={{ uri: cover(tr.coverArt) }}
                  style={{
                    width: n === 1 ? col : col * 0.86,
                    height: n === 1 ? col : col * 0.86,
                    borderRadius: 8,
                  }}
                />
                <Text style={[styles.podiumTitle, n === 1 && { color: LIME }]} numberOfLines={2}>
                  {tr.title}
                </Text>
              </Animated.View>
              <Step height={h} delay={delay} color={color}>
                <Text style={styles.stepNumber}>{n}</Text>
                <Text style={styles.stepPlays} numberOfLines={1}>
                  {formatCount(tr.plays, lang)} {word('play', tr.plays)}
                </Text>
              </Step>
            </View>
          ) : (
            <View key={n} style={{ width: col }} />
          ),
        )}
      </View>
      {rest.length ? (
        <View style={[styles.bottomBlock, { bottom: '11%', gap: 10 }]}>
          {rest.map((tr, k) => (
            <Animated.View
              key={tr.id}
              entering={FadeInDown.delay(1500 + k * 120)
                .duration(450)
                .easing(EASE_OUT)}
              style={styles.songRow}
            >
              <Text style={styles.restNumber}>{k + 4}</Text>
              <Image
                source={{ uri: cover(tr.coverArt, COVER.thumb) }}
                style={{ width: 40, height: 40, borderRadius: 5 }}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.restTitle} numberOfLines={1}>
                  {tr.title}
                </Text>
                <Text style={styles.restArtist} numberOfLines={1}>
                  {tr.artist}
                </Text>
              </View>
            </Animated.View>
          ))}
        </View>
      ) : null}
    </Frame>
  );
}

function Wave({ delay }: { delay: number }) {
  const h = useSharedValue(12);
  const pause = usePause();
  useEffect(() => {
    h.value = pause(
      withDelay(
        delay,
        withRepeat(withTiming(100, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true),
      ),
    );
  }, [pause, h, delay]);
  const a = useAnimatedStyle(() => ({ height: `${h.value}%` }));
  return <Animated.View style={[styles.wave, a]} />;
}

/** One part of the formats bar, growing to its share. */
function Segment({ share, color, delay }: { share: number; color: string; delay: number }) {
  const w = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    w.value = pause(withDelay(delay, withTiming(share * 100, { duration: 700, easing: EASE_OUT })));
  }, [pause, w, share, delay]);
  const a = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: color }, a]} />;
}

const FORMAT_COLORS = [LIME, CYAN, PINK, '#ffffff'];

/**
 * The format most plays came in, and how the rest split. Lossless only gets a
 * word when some of it was played: a library of MP3s is not told it scored 0.
 */
function Formats({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const top = stats.formats[0];
  const pct = (share: number) => Math.max(1, Math.round(share * 100));
  const lossless = Math.round((stats.lossless ?? 0) * 100);
  const quality = [
    stats.bitDepth ? `${stats.bitDepth}-bit` : null,
    stats.sampleRate ? `${formatCount(stats.sampleRate / 1000, lang, { maximumFractionDigits: 1 })}\u00a0kHz` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Frame
      enter="zoom"
      color="#04172a"
      glows={[
        ['rgba(59,130,246,0.55)', 0.2, 0.25, 1.3],
        ['rgba(34,211,238,0.35)', 0.9, 0.6, 1.1],
      ]}
    >
      <View style={[styles.waves, { height: '22%' }]}>
        {Array.from({ length: 24 }, (_, k) => (
          <Wave key={k} delay={(k * 137) % 900} />
        ))}
      </View>
      <View style={[styles.bottomBlock, { bottom: '12%' }]}>
        <Kicker>{t('Your format')}</Kicker>
        <Animated.Text
          entering={ZoomIn.delay(200).duration(450).easing(EASE_OUT)}
          style={[styles.giant, { fontSize: fitSize(top.name, width * 0.3, width), color: LIME }]}
          numberOfLines={1}
        >
          {top.name}
        </Animated.Text>
        <Line delay={450}>{t('{pct}% of your plays', { pct: pct(top.share) })}</Line>
        {stats.formats.length > 1 ? (
          <Animated.View entering={FadeIn.delay(700)} style={{ marginTop: 18, gap: 10 }}>
            <View style={styles.formatBar}>
              {stats.formats.map((f, k) => (
                <Segment
                  key={f.name}
                  share={f.share}
                  color={FORMAT_COLORS[k]}
                  delay={800 + k * 250}
                />
              ))}
            </View>
            <View style={styles.formatLegend}>
              {stats.formats.map((f, k) => (
                <View key={f.name} style={styles.formatItem}>
                  <View style={[styles.formatDot, { backgroundColor: FORMAT_COLORS[k] }]} />
                  <Text style={styles.formatText}>
                    {f.name} {formatPercent(pct(f.share), lang)}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        ) : null}
        {lossless > 0 ? (
          <Animated.Text entering={FadeIn.delay(1500)} style={[styles.small, { marginTop: 10 }]}>
            {quality
              ? t('{pct}% lossless, mostly at {quality}', { pct: lossless, quality })
              : t('{pct}% lossless', { pct: lossless })}
          </Animated.Text>
        ) : null}
      </View>
    </Frame>
  );
}

function ListeningType({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const loyal = stats.topTenShare >= 0.5;
  const faces = stats.artists
    .slice(0, 10)
    .map(
      (a) =>
        a.image ??
        cover(stats.played.find((p) => a.id && p.artistIds.includes(a.id))?.coverArt, COVER.thumb),
    );
  const track = width - 56;
  const knob = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    knob.value = pause(
      withDelay(
        1100,
        withTiming(stats.topTenShare * track - 14, {
          duration: 1500,
          easing: Easing.out(Easing.back(1.2)),
        }),
      ),
    );
  }, [pause, knob, stats.topTenShare, track]);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: knob.value }] }));
  const pct = Math.round(stats.topTenShare * 100);
  return (
    <Frame
      enter="wipeLeft"
      color="#032b27"
      glows={[
        ['rgba(20,184,166,0.5)', 0.85, 0.15, 1.3],
        ['rgba(198,244,50,0.2)', 0.15, 0.9, 1.2],
      ]}
    >
      <View style={[styles.topBlock]}>
        <Kicker>{t('Listening type')}</Kicker>
        <Animated.Text
          entering={ZoomIn.delay(200).duration(450)}
          style={[styles.giant, { fontSize: width * 0.17, color: LIME }]}
        >
          {loyal ? t('The Loyal Fan') : t('The Explorer')}
        </Animated.Text>
      </View>
      <View style={styles.facesBlock}>
        <View style={{ flexDirection: 'row' }}>
          {faces.map((f, k) => (
            <Animated.View
              key={k}
              entering={ZoomIn.delay(500 + k * 70)}
              style={[styles.face, k > 0 && { marginLeft: -16 }]}
            >
              <Image source={{ uri: f }} style={styles.faceImg} />
            </Animated.View>
          ))}
        </View>
        <Line delay={1000}>
          <Text style={{ color: LIME, fontWeight: '800' }}>{formatPercent(pct, lang)}</Text>{' '}
          {t('of your plays went to these ten artists')}
        </Line>
      </View>
      <Animated.View entering={FadeIn.delay(1000)} style={styles.scale}>
        <View style={{ height: 10, borderRadius: 5, overflow: 'hidden' }}>
          <LinearGradient
            colors={[CYAN, LIME] as const}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <Animated.View style={[styles.knob, knobStyle]} />
        <View style={styles.scaleLabels}>
          <Text style={styles.scaleLabel}>{t('Explorer')}</Text>
          <Text style={[styles.scaleLabel, { color: LIME }]}>{t('Loyal Fan')}</Text>
        </View>
      </Animated.View>
    </Frame>
  );
}

/** Slides out from behind the card in the middle to its place, turning as it goes. */
function FanOut({
  children,
  dx,
  angle,
  delay,
  style,
}: {
  children: ReactNode;
  dx: number;
  angle: number;
  delay: number;
  style: object;
}) {
  const p = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    p.value = pause(
      withDelay(delay, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) })),
    );
  }, [pause, p, delay]);
  const a = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 3),
    transform: [
      { translateX: p.value * dx },
      { translateY: (1 - p.value) * 14 },
      { rotate: `${p.value * angle}deg` },
    ],
  }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

function Album({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const word = useCountWord();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const al = stats.albums[0];
  const side = [stats.albums[1], stats.albums[2]];
  const big = width * 0.6;
  const small = width * 0.48;
  return (
    <Frame enter="fade" blur={cover(al.coverArt, COVER.thumb)}>
      <View style={[styles.fan, { height: big + 60 }]}>
        {side.map((al2, k) =>
          al2 ? (
            <FanOut
              key={al2.id}
              dx={(k ? 1 : -1) * width * 0.24}
              angle={k ? 10 : -12}
              delay={420 + k * 90}
              style={[styles.fanSide, { left: (width - small) / 2, top: 46 }]}
            >
              <Image
                source={{ uri: cover(al2.coverArt) }}
                style={{ width: small, height: small, borderRadius: 8 }}
              />
            </FanOut>
          ) : null,
        )}
        <Animated.View
          entering={ZoomIn.delay(120).duration(420).easing(EASE_OUT)}
          style={[styles.fanMain, { left: (width - big) / 2 }]}
        >
          <Image
            source={{ uri: cover(al.coverArt) }}
            style={{ width: big, height: big, borderRadius: 10 }}
          />
        </Animated.View>
      </View>
      <View style={[styles.bottomBlock, { bottom: '14%' }]}>
        <Kicker>{t('Album of the year')}</Kicker>
        <Animated.Text
          entering={FadeInDown.delay(450)}
          style={[
            styles.giant,
            { fontSize: fitSize(al.name, width * 0.15, width, 2), color: '#fff' },
          ]}
          numberOfLines={2}
        >
          {al.name}
        </Animated.Text>
        <Line>
          {al.artist ? `${al.artist} · ` : ''}
          <Text style={{ color: LIME, fontWeight: '800' }}>{formatCount(al.plays, lang)}</Text> {word('play', al.plays)}
        </Line>
      </View>
    </Frame>
  );
}

/** A heart that rises from the bottom and fades, over and over. */
function Rise({
  x,
  size,
  delay,
  color,
}: {
  x: number;
  size: number;
  delay: number;
  color: string;
}) {
  const { height } = useWindowDimensions();
  const p = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    p.value = pause(
      withDelay(
        delay,
        withRepeat(withTiming(1, { duration: 5200, easing: Easing.out(Easing.quad) }), -1),
      ),
    );
  }, [pause, p, delay]);
  const a = useAnimatedStyle(() => ({
    opacity: p.value < 0.15 ? p.value / 0.15 : 1 - (p.value - 0.15) / 0.85,
    transform: [
      { translateY: -p.value * height * 0.8 },
      { translateX: Math.sin(p.value * 9 + x) * 14 },
      { scale: 0.6 + p.value * 0.6 },
    ],
  }));
  return (
    <Animated.View style={[styles.rise, { left: `${x}%` }, a]}>
      <Icon name="heart" size={size} color={color} />
    </Animated.View>
  );
}

/** A soft beat, about the tempo of a song, for as long as it is on screen. */
function Pulse({ children }: { children: ReactNode }) {
  const p = useSharedValue(0);
  const pause = usePause();
  useEffect(() => {
    p.value = pause(
      withDelay(
        700,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) }),
          ),
          -1,
        ),
      ),
    );
  }, [pause, p]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: 1 + p.value * 0.06 }] }));
  return <Animated.View style={a}>{children}</Animated.View>;
}

/** Beats like a heart while it is on screen. */
function Beat({ children, style }: { children: ReactNode; style: object }) {
  const s = useSharedValue(1);
  const pause = usePause();
  useEffect(() => {
    s.value = pause(
      withDelay(
        900,
        withRepeat(
          withSequence(
            withTiming(1.22, { duration: 160 }),
            withTiming(1, { duration: 160 }),
            withTiming(1.12, { duration: 140 }),
            withTiming(1, { duration: 640 }),
          ),
          -1,
        ),
      ),
    );
  }, [pause, s]);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

const RISERS = [
  [6, 26, 0],
  [18, 18, 1400],
  [30, 34, 700],
  [46, 22, 2600],
  [58, 30, 300],
  [70, 20, 1900],
  [80, 36, 1100],
  [90, 24, 3100],
] as const;

/** The songs given a heart this year, the latest ones stacked like a hand of cards. */
function Hearted({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const g = stats.growth!;
  const loved = (g.loved ?? []).filter((s) => s.coverArt);
  const stack = loved.slice(0, 5).reverse();
  const size = width * 0.5;
  const tilt = [-14, 9, -6, 12, 0];
  const shift = [-0.2, 0.18, -0.1, 0.12, 0];
  return (
    <Frame enter="rise" color="#3d0628" blur={cover(loved[0]?.coverArt, COVER.thumb)}>
      <LinearGradient
        colors={['rgba(255,77,141,0.35)', 'rgba(61,6,40,0.85)'] as const}
        style={StyleSheet.absoluteFill}
      />
      {RISERS.map(([x, s, d], k) => (
        <Rise key={k} x={x} size={s} delay={d} color={k % 3 === 2 ? LIME : PINK} />
      ))}
      <View style={[styles.stack, { height: size * 1.3 }]}>
        {stack.map((song, k) => (
          <Animated.View
            key={song.id}
            entering={ZoomIn.delay(250 + k * 260)
              .springify()
              .damping(18)
              .stiffness(200)}
            style={[
              styles.stackCard,
              {
                left: (width - size) / 2 + shift[k + 5 - stack.length] * size,
                top: k * 10,
              },
            ]}
          >
            <View style={{ transform: [{ rotate: `${tilt[k + 5 - stack.length]}deg` }] }}>
              <Image
                source={{ uri: cover(song.coverArt) }}
                style={{ width: size, height: size, borderRadius: 12 }}
              />
            </View>
          </Animated.View>
        ))}
        {stack.length ? (
          <Animated.View
            entering={ZoomIn.delay(250 + stack.length * 260)}
            style={[styles.badgeWrap, { left: (width + size) / 2 - 34, top: size - 30 }]}
          >
            <Beat style={styles.badge}>
              <Icon name="heart" size={34} color="#fff" />
            </Beat>
          </Animated.View>
        ) : null}
      </View>
      <View style={[styles.bottomBlock, { bottom: '15%' }]}>
        <Kicker delay={500}>{t('Hearted')}</Kicker>
        <Count value={g.hearted} style={[styles.giant, { fontSize: width * 0.26, color: PINK }]} />
        <Line delay={900}>{t('songs got a heart from you this year')}</Line>
        {loved[0] ? (
          <Animated.Text entering={FadeIn.delay(1500)} style={styles.small} numberOfLines={1}>
            {t('The latest: {title} · {artist}', {
              title: loved[0].title,
              artist: loved[0].artist ?? '',
            })}
          </Animated.Text>
        ) : null}
        {g.songs > 0 ? (
          <Animated.Text entering={FadeIn.delay(1800)} style={styles.small} numberOfLines={2}>
            {t('And {count} new songs in your library', { count: `+${formatCount(g.songs, lang)}` })}
          </Animated.Text>
        ) : null}
      </View>
    </Frame>
  );
}

function Library({ stats }: { stats: WrappedStats }) {
  const t = useT();
  const word = useCountWord();
  const lang = useSettings((s) => s.language);
  const { width } = useWindowDimensions();
  const g = stats.growth!;
  if (g.hearted > 0) return <Hearted stats={stats} />;
  return (
    <Frame
      enter="wipeUp"
      color="#3d0628"
      glows={[
        ['rgba(255,77,141,0.5)', 0.8, 0.3, 1.3],
        ['rgba(124,58,237,0.4)', 0.1, 0.8, 1.2],
      ]}
    >
      <View style={[styles.topBlock, { top: '30%' }]}>
        <Kicker>{t('New in your library')}</Kicker>
        <Count
          value={g.songs}
          prefix="+"
          style={[styles.giant, { fontSize: width * 0.26, color: LIME }]}
        />
        <Line>{t('{songs}, on {albums}', {
            songs: word('song', g.songs),
            albums: albumsLabel(g.albums, lang, formatCount(g.albums, lang)),
          })}</Line>
      </View>
    </Frame>
  );
}

// ── Which stories a year has ────────────────────────────────────────────────

/** The year's stories in order, with the song each one plays. */
export function buildStories(stats: WrappedStats, poster: () => ReactNode): Story[] {
  const p = stats.played;
  const pick = (find: (t: WrappedTrack) => boolean, fallback: number) =>
    p.find(find) ?? p[fallback] ?? p[0];
  const used = new Set<string>();
  /** A song not yet heard in an earlier story, where there is one. */
  const fresh = (find: (t: WrappedTrack) => boolean, fallback: number) => {
    const s = p.find((t) => find(t) && !used.has(t.id)) ?? pick(find, fallback);
    if (s) used.add(s.id);
    return s;
  };
  const list: Story[] = [];
  const add = (
    key: string,
    song: WrappedTrack | undefined,
    render: (song?: WrappedTrack) => ReactNode,
    last = false,
  ) => list.push({ key, song, last, render: () => render(song) });

  add(
    'intro',
    fresh(() => true, 0),
    () => <Intro stats={stats} />,
  );
  add(
    'minutes',
    fresh(() => true, 1),
    (s) => <Minutes stats={stats} song={s} />,
  );
  add(
    'variety',
    fresh(() => true, 2),
    () => <Variety stats={stats} />,
  );
  if (stats.genre) {
    const g = stats.genre.toLowerCase();
    add(
      'genre',
      fresh((t) => t.genre?.toLowerCase() === g, 3),
      () => <Genre stats={stats} />,
    );
  }
  if (stats.avgYear) {
    const avg = stats.avgYear;
    // A song from around the year the taste averages to.
    const near = [...p]
      .filter((t) => t.year && !used.has(t.id))
      .sort((a, b) => Math.abs(a.year! - avg) - Math.abs(b.year! - avg))[0];
    if (near) used.add(near.id);
    add('age', near ?? fresh(() => true, 4), () => <TasteAge stats={stats} />);
  }
  const artist = stats.artists[0];
  if (artist)
    add(
      'artist',
      fresh((t) => !!artist.id && t.artistIds.includes(artist.id), 0),
      () => <Artist stats={stats} />,
    );
  if (stats.tracks.length) add('songs', p[0], () => <Songs stats={stats} />);
  if (stats.formats.length) {
    const best = [...p]
      .filter((t) => t.bitDepth || t.samplingRate)
      .sort(
        (a, b) =>
          (b.bitDepth ?? 0) * (b.samplingRate ?? 0) - (a.bitDepth ?? 0) * (a.samplingRate ?? 0),
      )[0];
    add('formats', best ?? fresh(() => true, 5), () => <Formats stats={stats} />);
  }
  if (stats.artists.length >= 3)
    add(
      'type',
      fresh(() => true, 6),
      () => <ListeningType stats={stats} />,
    );
  const album = stats.albums[0];
  if (album)
    add(
      'album',
      fresh((t) => t.albumId === album.id, 0),
      () => <Album stats={stats} />,
    );
  const growth = stats.growth;
  if (growth && (growth.hearted > 0 || growth.songs > 0))
    add(
      'library',
      growth.loved?.find((t) => !used.has(t.id) && t.duration > 0) ?? fresh(() => true, 7),
      () => <Library stats={stats} />,
    );
  add('poster', p[0], () => poster(), true);
  return list;
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  circle: { position: 'absolute', overflow: 'hidden' },
  edgeBand: { position: 'absolute', backgroundColor: LIME },
  blur: { position: 'absolute', left: '-25%', top: '-10%', width: '150%', height: '120%' },
  kicker: {
    color: LIME,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  line: { color: '#fff', fontSize: 18, fontWeight: '600', marginTop: 4 },
  giant: { fontWeight: '900', letterSpacing: -2, includeFontPadding: false },
  bottomBlock: { position: 'absolute', left: 26, right: 26, gap: 6 },
  topBlock: { position: 'absolute', left: 26, right: 26, top: '16%', gap: 6 },
  rise: { position: 'absolute', bottom: '6%' },
  stack: { position: 'absolute', left: 0, right: 0, top: '15%' },
  stackCard: {
    position: 'absolute',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  badgeWrap: { position: 'absolute', elevation: 12 },
  badge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600', marginTop: 2 },
  vinylWrap: { position: 'absolute', top: '17%' },
  vinyl: { backgroundColor: '#111', alignItems: 'center', justifyContent: 'center', elevation: 12 },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  wall: {
    position: 'absolute',
    left: -60,
    right: -60,
    top: '14%',
    gap: 12,
    transform: [{ rotate: '-8deg' }],
  },
  wallImg: { width: 120, height: 120, borderRadius: 8, marginRight: 12 },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 130 },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  bands: {
    position: 'absolute',
    left: -40,
    right: -40,
    top: '13%',
    transform: [{ rotate: '-6deg' }],
  },
  // Wide enough that what scrolls is measured whole, not wrapped to the screen.
  marquee: { flexDirection: 'row', width: 8000 },
  marqueeRow: { flexDirection: 'row', flexShrink: 0 },
  band: { flexShrink: 0, fontSize: 84, lineHeight: 90, fontWeight: '900', letterSpacing: -3 },
  photo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // Soft, like light through a prism; Android 12 and up blur it, older ones show it sharp.
  introRing: { position: 'absolute' },
  introCover: {
    position: 'absolute',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  introCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTile: { position: 'absolute' },
  rings: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    filter: [{ blur: 22 }],
  },
  ringsFade: { position: 'absolute', left: 0, right: 0, height: '30%' },
  ageBlock: {
    position: 'absolute',
    left: 26,
    right: 26,
    top: '22%',
    bottom: '12%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: '#a5c8ff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 8,
  },
  pillText: { color: '#0b0b0b', fontSize: 14, fontWeight: '800' },
  formatBar: {
    flexDirection: 'row',
    height: 14,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  formatLegend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
  formatItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  formatDot: { width: 10, height: 10, borderRadius: 5 },
  formatText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  podium: {
    position: 'absolute',
    left: 26,
    right: 26,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  podiumTitle: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  step: {
    width: '100%',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    alignItems: 'center',
    paddingTop: 8,
    overflow: 'hidden',
  },
  stepNumber: { color: '#0b0b0b', fontSize: 40, fontWeight: '900', lineHeight: 44 },
  stepPlays: { color: 'rgba(0,0,0,0.65)', fontSize: 11, fontWeight: '800' },
  restNumber: { color: LIME, fontSize: 18, fontWeight: '900', width: 18 },
  restTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  restArtist: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  waves: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: '20%',
    height: '24%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  wave: { flex: 1, borderRadius: 4, backgroundColor: LIME },
  facesBlock: { position: 'absolute', left: 22, right: 22, top: '45%', gap: 14 },
  face: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 3,
    borderColor: '#032b27',
    overflow: 'hidden',
  },
  faceImg: { width: '100%', height: '100%' },
  scale: { position: 'absolute', left: 28, right: 28, top: '66%' },
  knob: {
    position: 'absolute',
    top: -9,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 5,
    borderColor: 'rgba(198,244,50,0.45)',
  },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  scaleLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    opacity: 0.85,
  },
  fan: { position: 'absolute', left: 0, right: 0, top: '16%' },
  fanSide: { position: 'absolute', elevation: 8 },
  fanMain: { position: 'absolute', top: 0, elevation: 16 },
});
