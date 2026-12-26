/**
 * The Wrapped as stories: full screen, one after another on a timer, with a
 * song of its own under each. Tap the right side for the next, the left for
 * the one before, hold anywhere to stop the clock and the music, let go to
 * carry on. Every change gives a light tap of the phone.
 *
 * Whatever the app was playing is paused on the way in and picked up again on
 * the way out; the stories play through a player of their own
 * (`lib/wrappedAudio`), so the queue is never touched.
 */
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVER, coverArtUrl } from '@/api/data';
import Icon from '@/components/Icon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { WrappedStats } from '@/lib/wrapped';
import { WrappedAudio } from '@/lib/wrappedAudio';
import { useAuthStore } from '@/store/auth';
import { usePlayerStore } from '@/store/player';

import { buildStories, LIME, PauseContext } from './stories';

const APP_ICON = require('../../../assets/images/icon.png');

const STORY_MS = 10000;
/** Held this long, a press is a pause and not a tap. */
const HOLD_MS = 180;

const SERVER_NAMES: Record<string, string> = {
  navidrome: 'Navidrome',
  jellyfin: 'Jellyfin',
  ampache: 'Ampache',
  gonic: 'gonic',
  airsonic: 'Airsonic',
  subsonic: 'Subsonic',
};

export function WrappedStories({
  stats,
  poster,
}: {
  stats: WrappedStats;
  poster: () => ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const auth = useAuthStore((s) => s.auth);
  const stories = useMemo(() => buildStories(stats, poster), [stats, poster]);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [muted, setMuted] = useState(false);
  const paused = held || stopped;
  const story = stories[index];
  const progress = useSharedValue(0);

  // The app's own music steps aside while the stories play, and comes back after.
  const audio = useRef<WrappedAudio | null>(null);
  useEffect(() => {
    const wasPlaying = usePlayerStore.getState().isPlaying;
    if (wasPlaying) usePlayerStore.getState().toggle();
    audio.current = auth ? new WrappedAudio(auth) : null;
    return () => {
      audio.current?.stop();
      audio.current = null;
      if (wasPlaying && !usePlayerStore.getState().isPlaying) usePlayerStore.getState().toggle();
    };
  }, [auth]);

  // The story being left stays under the new one while it comes in, so the
  // wipe uncovers one story from the other instead of starting from black.
  const [under, setUnder] = useState<number | null>(null);
  useEffect(() => {
    if (under == null) return;
    const id = setTimeout(() => setUnder(null), 600);
    return () => clearTimeout(id);
  }, [under, index]);

  const go = (to: number) => {
    const next = Math.max(0, Math.min(stories.length - 1, to));
    if (next === index) return;
    haptic('light');
    progress.set(next);
    setUnder(index);
    setIndex(next);
  };

  // Each story: its song, with the next story's already loading so it sounds
  // the moment that story comes in.
  useEffect(() => {
    if (story.song) audio.current?.play(story.song.id, story.song.duration);
    const next = stories[index + 1]?.song;
    if (next) audio.current?.preload(next.id, next.duration);
  }, [story, stories, index]);

  // The clock runs while nothing holds it; the last story has none. Time is
  // kept on this side: a pause banks what has run, and a new story starts
  // from nothing, whatever the bar on screen last showed.
  const elapsed = useRef(0);
  const clockOf = useRef(-1);
  useEffect(() => {
    if (clockOf.current !== index) {
      clockOf.current = index;
      elapsed.current = 0;
    }
    if (story.last) {
      progress.set(index + 1);
      return;
    }
    progress.set(index + elapsed.current / STORY_MS);
    if (paused) return;
    const startedAt = Date.now();
    progress.set(
      withTiming(
        index + 1,
        {
          duration: STORY_MS - elapsed.current,
          easing: Easing.linear,
          // A clock, not a decoration: with animations off in the system it
          // would be over at once and run through every story (#409).
          reduceMotion: ReduceMotion.Never,
        },
        (done) => {
          if (done) runOnJS(go)(index + 1);
        },
      ),
    );
    return () => {
      cancelAnimation(progress);
      elapsed.current = Math.min(STORY_MS, elapsed.current + Date.now() - startedAt);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, paused, story.last]);

  useEffect(() => audio.current?.setPaused(paused), [paused]);
  // Everything moving in the stories stands still with them.
  const still = useSharedValue(false);
  useEffect(() => still.set(paused), [paused, still]);
  useEffect(() => audio.current?.setMuted(muted), [muted]);

  // A press is a tap or a hold, told apart by how long it lasts.
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasHold = useRef(false);
  const pressIn = () => {
    wasHold.current = false;
    holdTimer.current = setTimeout(() => {
      wasHold.current = true;
      setHeld(true);
    }, HOLD_MS);
  };
  const pressOut = (step: number) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (wasHold.current) setHeld(false);
    else go(index + step);
  };

  const song = story.song;
  const server = SERVER_NAMES[auth?.serverType ?? ''] ?? 'Subsonic';

  return (
    <View style={styles.root}>
      <PauseContext.Provider value={still}>
        {(under != null && under !== index ? [under, index] : [index]).map((k) => (
          <View
            key={stories[k].key}
            style={StyleSheet.absoluteFill}
            pointerEvents={k === index ? 'auto' : 'none'}
          >
            {stories[k].render()}
          </View>
        ))}
      </PauseContext.Provider>

      {/* Tap and hold areas: under the controls, and only at the edge on the poster, which swipes. */}
      <Pressable
        style={[styles.tap, { left: 0, width: story.last ? '12%' : '35%', top: insets.top + 90 }]}
        onPressIn={pressIn}
        onPressOut={() => pressOut(-1)}
        accessibilityRole="button"
        accessibilityLabel={t('Previous story')}
      />
      {story.last ? null : (
        <Pressable
          style={[styles.tap, { right: 0, width: '65%', top: insets.top + 90 }]}
          onPressIn={pressIn}
          onPressOut={() => pressOut(1)}
          accessibilityRole="button"
          accessibilityLabel={t('Next story')}
        />
      )}

      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.bars}>
          {stories.map((s, k) => (
            <Bar key={s.key} k={k} progress={progress} />
          ))}
        </View>
        <View style={styles.chipRow}>
          {song ? (
            <>
              <Image
                source={{ uri: coverArtUrl(song.coverArt, COVER.thumb) }}
                style={styles.chipCover}
              />
              <View style={[styles.chipText, muted && { opacity: 0.55 }]}>
                <Text style={styles.chipTitle} numberOfLines={1}>
                  {song.title}
                </Text>
                <View style={styles.chipArtistRow}>
                  <Eq still={muted || paused} />
                  <Text style={styles.chipArtist} numberOfLines={1}>
                    {song.artist}
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable
            hitSlop={8}
            style={styles.btn}
            onPress={() => setMuted((m) => !m)}
            accessibilityRole="button"
            accessibilityLabel={muted ? t('Unmute') : t('Mute')}
          >
            <Icon
              name={muted ? 'volume-mute-outline' : 'volume-high-outline'}
              size={22}
              color="#fff"
            />
          </Pressable>
          {story.last ? null : (
            <Pressable
              hitSlop={8}
              style={styles.btn}
              onPress={() => setStopped((p) => !p)}
              accessibilityRole="button"
              accessibilityLabel={stopped ? t('Play') : t('Pause')}
            >
              <Icon name={stopped ? 'play' : 'pause'} size={22} color="#fff" />
            </Pressable>
          )}
          <Pressable
            hitSlop={8}
            style={styles.btn}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t('Close')}
          >
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>

      {/* On every story, so a screenshot of any of them says where it came from. */}
      <View style={[styles.foot, { bottom: insets.bottom + 14 }]} pointerEvents="none">
        <View style={styles.brand}>
          <Image source={APP_ICON} style={styles.icon} />
          <Text style={styles.brandText}>Resonus</Text>
        </View>
        <Text style={styles.serverText}>{server}</Text>
      </View>
    </View>
  );
}

/**
 * One story's bar. All of them read one clock, the story's index plus how far
 * it has run, so the bar of a story that just came in never shows the full
 * width the one before it ended on.
 */
function Bar({ k, progress }: { k: number; progress: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({
    width: `${Math.min(1, Math.max(0, progress.value - k)) * 100}%`,
  }));
  return (
    <View style={styles.barTrack}>
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

function EqBar({ still, delay }: { still: boolean; delay: number }) {
  const h = useSharedValue(3);
  useEffect(() => {
    if (still) {
      cancelAnimation(h);
      h.value = 3;
      return;
    }
    const id = setTimeout(() => {
      h.value = withRepeat(withTiming(11, { duration: 480 }), -1, true);
    }, delay);
    return () => clearTimeout(id);
  }, [still, delay, h]);
  const a = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[styles.eqBar, a]} />;
}

function Eq({ still }: { still: boolean }) {
  return (
    <View style={styles.eq}>
      <EqBar still={still} delay={0} />
      <EqBar still={still} delay={200} />
      <EqBar still={still} delay={350} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0b' },
  tap: { position: 'absolute', bottom: 0, zIndex: 5 },
  top: { position: 'absolute', left: 12, right: 12, top: 0, zIndex: 6, gap: 10 },
  bars: { flexDirection: 'row', gap: 4 },
  barTrack: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  barFill: { height: 3, backgroundColor: '#fff' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chipCover: { width: 34, height: 34, borderRadius: 6 },
  chipText: { flex: 1, minWidth: 0 },
  chipTitle: { color: '#fff', fontSize: 13, fontWeight: '700' },
  chipArtistRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipArtist: { color: 'rgba(255,255,255,0.75)', fontSize: 12, flexShrink: 1 },
  btn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  eq: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 11 },
  eqBar: { width: 3, borderRadius: 2, backgroundColor: LIME },
  foot: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  icon: { width: 20, height: 20, borderRadius: 5 },
  brandText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  serverText: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '700' },
});
