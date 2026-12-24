/** What a Jam puts on the player: who is there, and what a follower has instead of the skips. */
import { useEffect, useReducer, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import Icon from '@/components/Icon';
import { JamAvatars } from '@/components/jam/JamAvatars';
import { useT } from '@/i18n';
import { formatDuration } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { listeners, REACTIONS, targetPosition } from '@/lib/jam';
import { type JamFloat, jamName, jamNow, useJam } from '@/store/jam';
import { openJamSheet } from '@/store/jamSheet';
import { currentSong, usePlayerStore } from '@/store/player';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** What was asked of the leader and is on its way, in words; null when nothing is. */
export function useJamWaiting(): string | null {
  const t = useT();
  const waiting = useJam((s) => s.waiting);
  if (!waiting) return null;
  return waiting === 'pause' ? t('Pausing…') : waiting === 'play' ? t('Resuming…') : t('Skipping…');
}

/** Open without a tap for this long, the emojis go away on their own. */
const PICKER_MS = 5000;

/** Over the cover's bottom edge, or `inside` it where there is no room below. */
export function JamCoverPeople({ ring, inside }: { ring: string; inside: boolean }) {
  const t = useT();
  const members = useJam((s) => s.state?.members);
  /** When the emojis were opened or last used; null while they are closed. */
  const [picking, setPicking] = useState<number | null>(null);
  useEffect(() => {
    if (picking === null) return;
    const id = setTimeout(() => setPicking(null), PICKER_MS);
    return () => clearTimeout(id);
  }, [picking]);
  if (!members?.length) return null;
  const place = inside && { bottom: spacing.md };
  if (picking !== null) {
    return (
      <View style={[styles.picker, { borderColor: ring }, place]}>
        {REACTIONS.map((emoji, which) => (
          <Pressable
            key={emoji}
            style={({ pressed }) => [styles.pick, pressed && { transform: [{ scale: 1.25 }] }]}
            accessibilityRole="button"
            accessibilityLabel={emoji}
            onPress={() => {
              haptic('light');
              useJam.getState().react(which);
              setPicking(Date.now());
            }}
          >
            <Text style={styles.pickText}>{emoji}</Text>
          </Pressable>
        ))}
        <Pressable
          style={styles.pick}
          accessibilityRole="button"
          accessibilityLabel={t('Close')}
          onPress={() => setPicking(null)}
        >
          <Icon name="close" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
    );
  }
  return (
    <>
    <Pressable
      style={[styles.react, { borderColor: ring }, place]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('React')}
      onPress={() => {
        haptic('light');
        setPicking(Date.now());
      }}
    >
      <Icon name="happy-outline" size={22} color={colors.text} />
    </Pressable>
    <Pressable
      style={[styles.people, inside && { bottom: spacing.md, right: spacing.md }]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('{count} listening', { count: listeners(members) })}
      onPress={openJamSheet}
    >
      <JamAvatars users={members.map((m) => m.user)} size={38} ring={ring} />
    </Pressable>
    </>
  );
}

/** Everybody's reactions, on their way up the cover. */
export function JamFloats({ height }: { height: number }) {
  const floats = useJam((s) => s.floats);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {floats.map((f) => (
        <Float key={f.id} float={f} height={height} />
      ))}
    </View>
  );
}

const FLOAT_MS = 2800;
let lanes = 0;

function Float({ float, height }: { float: JamFloat; height: number }) {
  const done = useJam((s) => s.floated);
  const go = useSharedValue(0);
  // Its own lane, so several at once do not cover each other.
  const [lane] = useState(() => 8 + ((lanes++ * 0.382) % 1) * 70);
  useEffect(() => {
    go.value = withTiming(1, { duration: FLOAT_MS, easing: Easing.out(Easing.quad) }, () => scheduleOnRN(done, float.id));
  }, [go, done, float.id]);
  const moving = useAnimatedStyle(() => ({
    opacity: go.value < 0.7 ? Math.min(1, go.value * 12) : (1 - go.value) / 0.3,
    transform: [
      { translateY: -go.value * height * 0.75 },
      { translateX: Math.sin(go.value * 9) * 8 },
      { scale: Math.min(1, 0.5 + go.value * 4) },
    ],
  }));
  return (
    <Animated.View style={[styles.float, { left: `${lane}%` }, moving]}>
      <Text style={styles.floatEmoji}>{REACTIONS[float.which]}</Text>
      <Text style={styles.floatName} numberOfLines={1}>
        {jamName(float.user)}
      </Text>
    </Animated.View>
  );
}

/** Paused on this phone alone: how far the others are, and the way back. */
export function JamCatchUp() {
  const t = useT();
  const state = useJam((s) => s.state);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  const player = usePlayerStore.getState();
  const here = currentSong(player)?.id;
  // A different song by now: how many seconds ahead means nothing.
  const ahead =
    state?.cur?.[0] === here && state?.playing ? targetPosition(state, jamNow()) - player.positionSec : 0;
  return (
    <View style={styles.veil}>
      <Text style={styles.veilTitle}>{t('You paused')}</Text>
      <Text style={styles.veilText}>
        {ahead > 1
          ? t('The Jam is {time} ahead', { time: formatDuration(ahead) })
          : t('The Jam goes on without you')}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.catchUp, { backgroundColor: colors.accent }, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        onPress={() => useJam.getState().catchUp()}
      >
        <Text style={[styles.catchUpText, { color: colors.onAccent }]}>{t('Catch up')}</Text>
      </Pressable>
    </View>
  );
}

/** One of the two buttons beside a follower's play button. */
export function JamControl({
  icon,
  label,
  color,
  onPress,
}: {
  icon: keyof typeof Icon.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.control} hitSlop={8} accessibilityRole="button" onPress={onPress}>
      <Icon name={icon} size={26} color={color} />
      <Text style={[styles.controlText, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = themed((colors) => ({
  people: { position: 'absolute', right: spacing.lg, bottom: -20 },
  react: {
    position: 'absolute',
    left: spacing.lg,
    bottom: -20,
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    borderWidth: 2,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picker: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: -24,
    height: 50,
    borderRadius: radius.pill,
    borderWidth: 2,
    backgroundColor: colors.surfaceHighlight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  pick: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  pickText: { fontSize: 24, color: '#000' },
  float: { position: 'absolute', bottom: 24, width: 80, marginLeft: -20, alignItems: 'center' },
  floatEmoji: { fontSize: 44, color: '#000' },
  floatName: {
    color: '#fff',
    fontSize: fontSize.xs,
    fontWeight: '600',
    textShadowColor: '#000000a0',
    textShadowRadius: 4,
  },
  veil: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: '#141619c0',
  },
  veilTitle: { color: '#fff', fontSize: fontSize.xl, fontWeight: '500' },
  veilText: { color: '#ffffffcc', fontSize: fontSize.sm, marginTop: spacing.xs },
  catchUp: { marginTop: spacing.lg, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.pill },
  catchUpText: { fontSize: fontSize.md, fontWeight: '500' },
  control: { width: 92, alignItems: 'center', gap: spacing.xs },
  controlText: { fontSize: fontSize.xs, fontWeight: '500' },
}));
