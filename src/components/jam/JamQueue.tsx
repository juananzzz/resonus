/** The queue while in a Jam: who added each song, its votes, and what waits for a yes. */
import { FlatList, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { COVER, songCoverUrl } from '@/api/data';
import type { Song } from '@/api/subsonic';
import { Cover } from '@/components/Cover';
import Icon from '@/components/Icon';
import { PlayingBars } from '@/components/PlayingBars';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { JamSong } from '@/lib/jam';
import { useAuthStore } from '@/store/auth';
import { jamName, useJam } from '@/store/jam';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** "Added by Marta", or the artist for what was in the leader's queue. */
export function useAddedBy(): (by: string | undefined, song: Song) => string {
  const t = useT();
  const self = useAuthStore((s) => s.auth?.username);
  return (by, song) =>
    !by ? (song.artist ?? '') : by === self ? t('Added by you') : t('Added by {name}', { name: jamName(by) });
}

/** The heart is the vote, the number everybody's. */
export function VotePill({ id }: { id: string }) {
  const t = useT();
  const mine = useJam((s) => s.votes.includes(id));
  const votes = useJam((s) => s.state?.next.find((x) => x[0] === id)?.[2] ?? 0);
  const ink = mine ? colors.onAccent : colors.text;
  return (
    <Pressable
      style={[styles.vote, mine && { backgroundColor: colors.accent }]}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityState={{ selected: mine }}
      accessibilityLabel={`${t('Vote')}, ${votes}`}
      onPress={() => {
        haptic('light');
        useJam.getState().vote(id);
      }}
    >
      <Icon name={mine ? 'heart' : 'heart-outline'} size={16} color={ink} />
      {votes > 0 ? <Text style={[styles.voteText, { color: ink }]}>{votes}</Text> : null}
    </Pressable>
  );
}

/** Songs asked for that wait for the leader. */
export function JamPending() {
  const t = useT();
  const pending = useJam((s) => s.state?.pending);
  const songs = useJam((s) => s.songs);
  const { height } = useWindowDimensions();
  if (!pending?.length) return null;
  return (
    // Many at once scroll on their own, and leave the queue its place.
    <ScrollView
      style={{ flexGrow: 0, maxHeight: height * 0.38, marginBottom: spacing.md }}
      contentContainerStyle={styles.pendingList}
    >
      {pending.map(([id, by]) => {
        const song = songs[id];
        if (!song) return null;
        return (
          <View key={id} style={styles.pending}>
            <Text style={styles.sub}>{t('{name} wants to add', { name: jamName(by) })}</Text>
            <View style={styles.row}>
              <Cover uri={songCoverUrl(song, COVER.thumb)} size={44} />
              <View style={styles.info}>
                <Text style={styles.title} numberOfLines={1}>
                  {song.title}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {song.artist}
                </Text>
              </View>
              <Pressable
                style={styles.round}
                accessibilityRole="button"
                accessibilityLabel={t('No')}
                onPress={() => useJam.getState().answer(id, by, false)}
              >
                <Icon name="close" size={20} color={colors.text} />
              </Pressable>
              <Pressable
                style={[styles.round, { backgroundColor: colors.accent }]}
                accessibilityRole="button"
                accessibilityLabel={t('Add')}
                onPress={() => useJam.getState().answer(id, by, true)}
              >
                <Icon name="checkmark" size={20} color={colors.onAccent} />
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

/** A follower's queue: the Jam's, to vote on but not to move. */
export function JamGuestQueue({ padding }: { padding: number }) {
  const t = useT();
  const state = useJam((s) => s.state);
  const songs = useJam((s) => s.songs);
  const addedBy = useAddedBy();
  const self = useAuthStore((s) => s.auth?.username);
  if (!state) return null;
  const waiting = state.pending.filter(([, by]) => by === self);
  const line = ([id, by]: JamSong | [string, string], kind: 'playing' | 'next' | 'waiting') => {
    const playing = kind === 'playing';
    const song = songs[id];
    return (
      <View style={styles.row}>
        <Cover uri={song ? songCoverUrl(song, COVER.thumb) : undefined} size={44} />
        <View style={styles.info}>
          <Text style={[styles.title, playing && { color: colors.accent }]} numberOfLines={1}>
            {song === null ? t('Not in your libraries') : (song?.title ?? ' ')}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {song ? (playing ? song.artist : addedBy(by, song)) : ' '}
          </Text>
        </View>
        {playing ? <PlayingBars size={18} /> : null}
        {kind === 'next' ? <VotePill id={id} /> : null}
      </View>
    );
  };
  return (
    <FlatList
      data={state.next}
      keyExtractor={([id], i) => `${id}-${i}`}
      contentContainerStyle={{ paddingHorizontal: padding, paddingBottom: 96 }}
      ListHeaderComponent={
        <>
          <Text style={styles.header}>{t('Now playing')}</Text>
          {state.cur ? line(state.cur, 'playing') : <Text style={styles.sub}>{t('Nothing is playing')}</Text>}
          {state.next.length > 0 ? (
            <Text style={[styles.header, { marginTop: spacing.lg }]}>{t('Next, most voted first')}</Text>
          ) : state.add !== 'me' ? (
            <Text style={[styles.sub, { marginTop: spacing.lg }]}>
              {t('Nothing else is coming. Add a song so the music goes on.')}
            </Text>
          ) : null}
        </>
      }
      ListFooterComponent={
        <>
          {state.total > state.next.length ? (
            <Text style={[styles.sub, { marginTop: spacing.md }]}>
              {t('And {count} more', { count: state.total - state.next.length })}
            </Text>
          ) : null}
          {waiting.length > 0 ? (
            <Text style={[styles.header, { marginTop: spacing.lg }]}>{t('Waiting for approval')}</Text>
          ) : null}
          {waiting.map((song) => (
            <View key={song[0]}>{line(song, 'waiting')}</View>
          ))}
        </>
      }
      renderItem={({ item }) => line(item, 'next')}
    />
  );
}

const styles = themed((colors) => ({
  header: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500', marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  info: { flex: 1 },
  title: { color: colors.text, fontSize: fontSize.md },
  sub: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: 2 },
  vote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
    minWidth: 54,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  voteText: { fontSize: fontSize.sm, fontWeight: '500' },
  pendingList: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  pending: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  round: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
