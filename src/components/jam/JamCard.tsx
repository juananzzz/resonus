/** At the top of Home, the Jams open on this server: joined with a tap, no code. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { COVER, songCoverUrl } from '@/api/data';
import { getSong } from '@/api/subsonic';
import { Cover } from '@/components/Cover';
import { JamAvatars } from '@/components/jam/JamAvatars';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { Room } from '@/lib/jam';
import { pushOnce } from '@/lib/pushOnce';
import { useAuthStore } from '@/store/auth';
import { jamAvailable, jamName, leaderOf, openJams, useJam } from '@/store/jam';
import { useToast } from '@/store/toast';
import { fontSize, radius, spacing, themed, tracking, useTheme } from '@/theme';

/** It asks for every playlist there is, so not too often. */
const POLL_MS = 60_000;
const STALE_MS = 15_000;
const HEIGHT = 176;

export function JamCards() {
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const off = useJam((s) => s.role === 'off');
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setAwake(st === 'active'));
    return () => sub.remove();
  }, []);
  const on = jamAvailable(auth, offline) && off;
  // After a Jam the list is from before it, and may show the one that ended.
  const client = useQueryClient();
  useEffect(() => {
    if (!off) client.removeQueries({ queryKey: ['openJams'] });
  }, [off, client]);
  const { data } = useQuery({
    queryKey: ['openJams'],
    queryFn: () => openJams(auth!),
    // Asked again on coming back to Home, or to the app.
    enabled: on && focused && awake,
    staleTime: STALE_MS,
    retry: false,
    refetchInterval: POLL_MS,
  });
  if (!on || !data) return null;
  return data.slice(0, 3).map((room) => <JamCard key={room.code} room={room} />);
}

function JamCard({ room }: { room: Room }) {
  useTheme();
  const t = useT();
  const auth = useAuthStore((s) => s.auth);
  const [busy, setBusy] = useState<'here' | 'remote' | null>(null);
  const id = room.state.cur?.[0];
  const { data: song } = useQuery({
    queryKey: ['jamSong', id],
    queryFn: () => getSong(auth!, id!),
    enabled: !!id && !!auth,
    staleTime: Infinity,
  });
  // The whole card, also on a phone on its side: narrower, its edge showed.
  const wide = Math.max(400, useWindowDimensions().width);
  const name = t("{name}'s Jam", { name: jamName(leaderOf(room.state)?.user ?? room.host) });
  const join = async (remote = false) => {
    if (busy) return;
    haptic('light');
    setBusy(remote ? 'remote' : 'here');
    const problem = await useJam.getState().join(room.code, remote);
    setBusy(null);
    if (problem) useToast.getState().show(problem);
    else pushOnce('/player');
  };
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${t('Join')}`}
      // A button inside a button is not one for a screen reader.
      accessibilityActions={[{ name: 'remote', label: t('Remote only') }]}
      onAccessibilityAction={() => void join(true)}
      onPress={() => void join()}
    >
      {song ? (
        <View style={[styles.back, { top: (HEIGHT - wide) / 2 }]}>
          <Cover uri={songCoverUrl(song, COVER.card)} size={wide} />
        </View>
      ) : null}
      <LinearGradient
        colors={['#17171cf2', '#17171c80']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <Text style={styles.heading}>{t('HAPPENING NOW')}</Text>
      <Text style={styles.title} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.song} numberOfLines={1}>
        {song ? [song.title, song.artist].filter(Boolean).join(' · ') : ' '}
      </Text>
      <View style={styles.foot}>
        <JamAvatars users={room.state.members.map((m) => m.user)} size={30} max={3} ring="#17171c" />
        <View style={styles.ways}>
          <Pressable
            style={({ pressed }) => [styles.join, styles.remote, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityHint={t('Add songs and vote without playing them on this phone.')}
            onPress={() => void join(true)}
          >
            {busy === 'remote' ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={[styles.joinText, { color: '#fff' }]} numberOfLines={1}>{t('Remote only')}</Text>
            )}
          </Pressable>
          <View style={styles.join}>
            {busy === 'here' ? (
              <ActivityIndicator size="small" color="#141619" />
            ) : (
              <Text style={styles.joinText}>{t('Join')}</Text>
            )}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

// White on dark whatever the theme: it sits on a darkened cover.
const styles = themed(() => ({
  card: {
    height: HEIGHT,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: spacing.lg,
    backgroundColor: '#17171c',
  },
  back: { position: 'absolute', right: 0 },
  heading: { color: '#ffffffb3', fontSize: fontSize.xs, fontWeight: '500', letterSpacing: 1.2 },
  title: { color: '#fff', fontSize: fontSize.xl, fontWeight: '500', letterSpacing: tracking.title, marginTop: 2 },
  song: { color: '#ffffffd9', fontSize: fontSize.sm, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
  ways: { flexDirection: 'row', gap: spacing.sm, flexShrink: 1, marginLeft: spacing.sm },
  remote: { backgroundColor: '#ffffff2e', flexShrink: 1, paddingHorizontal: spacing.md },
  join: {
    minWidth: 84,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  joinText: { color: '#141619', fontSize: fontSize.sm, fontWeight: '600' },
}));
