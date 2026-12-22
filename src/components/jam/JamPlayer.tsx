/** What a Jam puts on the player: who is there, and what a follower has instead of the skips. */
import { useEffect, useReducer } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { JamAvatars } from '@/components/jam/JamAvatars';
import { useT } from '@/i18n';
import { formatDuration } from '@/lib/format';
import { targetPosition } from '@/lib/jam';
import { jamNow, useJam } from '@/store/jam';
import { openJamSheet } from '@/store/jamSheet';
import { currentSong, usePlayerStore } from '@/store/player';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** Over the cover's bottom edge, or `inside` it where there is no room below. */
export function JamCoverPeople({ ring, inside }: { ring: string; inside: boolean }) {
  const t = useT();
  const members = useJam((s) => s.state?.members);
  if (!members?.length) return null;
  return (
    <Pressable
      style={[styles.people, inside && { bottom: spacing.md, right: spacing.md }]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('{count} listening', { count: members.length })}
      onPress={openJamSheet}
    >
      <JamAvatars users={members.map((m) => m.user)} size={38} ring={ring} />
    </Pressable>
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
