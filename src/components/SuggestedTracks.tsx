/**
 * "Suggested tracks": a short list of similar songs drawn beside a list -
 * a playlist's own, or a radio's - that play on a tap, and a button that
 * hands the song to wherever it is being shown.
 *
 * The suggestions come two seeds at a time (see `fetchSuggestions`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { COVER, getSimilarSongs, songCoverUrl } from '@/api/data';
import type { Song } from '@/api/subsonic';
import { Cover } from './Cover';
import Icon from './Icon';
import { useT } from '@/i18n';
import { usePlayerStore } from '@/store/player';
import { colors, fontSize, spacing, themed, tracking } from '@/theme';

/** How many of the list's own songs are drawn from, and how many songs each
 *  seed is asked for. */
const SEED_COUNT = 5;
const SIMILAR_PER_SEED = 6;
/** How many suggestions are shown at most. */
const SUGGESTION_MAX = 5;
const SEEDS_AT_ONCE = 2;

/** Lowercase and trimmed, so "Hip-Hop " and "hip-hop" are one genre. */
const norm = (v: string) => v.trim().toLowerCase();

/** Every genre a song says it is: the OpenSubsonic list, or the one field. */
function genresOf(song: Song): string[] {
  const list = song.genres?.map((g) => g.name) ?? [];
  return (list.length ? list : song.genre ? [song.genre] : []).map(norm).filter(Boolean);
}

/**
 * What a suggestion has to have in common with the list to be offered.
 *
 * `getSimilarSongs2` answers with whatever the server has, and a server with
 * no Last.fm behind it, or an artist Last.fm barely knows, sends songs from
 * anywhere in the library: a Spanish pop song under a rap radio. So a
 * suggestion is kept when it is by an artist of the list (or one the caller
 * names as related), or when it shares a genre with the list. A list that
 * carries no genres at all has nothing to compare against, and only then
 * is everything let through, as before.
 */
function neighbourhood(songs: Song[], related: string[]): (song: Song) => boolean {
  const artists = new Set<string>(related.map(norm));
  const genres = new Set<string>();
  for (const s of songs) {
    if (s.artist) artists.add(norm(s.artist));
    for (const a of s.artists ?? []) artists.add(norm(a.name));
    for (const g of genresOf(s)) genres.add(g);
  }
  if (genres.size === 0) return () => true;
  return (song) =>
    (!!song.artist && artists.has(norm(song.artist))) ||
    !!song.artists?.some((a) => artists.has(norm(a.name))) ||
    genresOf(song).some((g) => genres.has(g));
}

/**
 * Two seeds at a time, and only until there are enough.
 *
 * `getSimilarSongs2` can take seconds a call on a server that asks Last.fm, and
 * Android sends at most five requests to one host at once: the five seeds in
 * parallel took every slot, so the next list opened sat on its placeholder
 * behind suggestions nobody was looking at. Two usually bring enough and leave
 * the rest free. `stale` says the screen has gone or asked again.
 */
async function fetchSuggestions(
  songs: Song[],
  existingIds: Set<string>,
  related: string[],
  stale: () => boolean,
): Promise<Song[]> {
  if (songs.length === 0) return [];
  const fits = neighbourhood(songs, related);
  const shuffled = songs.slice().sort(() => Math.random() - 0.5);
  const seeds = shuffled.slice(0, SEED_COUNT);
  const seen = new Set<string>();
  const out: Song[] = [];
  for (let i = 0; i < seeds.length; i += SEEDS_AT_ONCE) {
    if (stale()) return out;
    const lists = await Promise.all(
      seeds
        .slice(i, i + SEEDS_AT_ONCE)
        .map((seed) => getSimilarSongs(seed.id, SIMILAR_PER_SEED).catch(() => [] as Song[])),
    );
    for (const song of lists.flat()) {
      if (!seen.has(song.id) && !existingIds.has(song.id) && fits(song)) {
        seen.add(song.id);
        out.push(song);
        if (out.length >= SUGGESTION_MAX) return out;
      }
    }
  }
  return out;
}

export function SuggestedTracks({
  songs,
  subtitle,
  addLabel,
  onAdd,
  related,
}: {
  songs: Song[];
  /** Artists that belong with the list without being in it (a radio's
   *  similar artists): their songs are always fair suggestions. */
  related?: string[];
  /** Under the heading: what the suggestions are drawn from. */
  subtitle: string;
  /** Accessibility label on the add button, for where this is being shown. */
  addLabel: string;
  /** Hands the song to wherever this list is shown. Resolve `true` when it
   *  was taken - the row then leaves the suggestions. */
  onAdd: (song: Song) => Promise<boolean>;
}) {
  const t = useT();
  const [suggestions, setSuggestions] = useState<Song[]>([]);
  const existingIds = useMemo(() => new Set(songs.map((s) => s.id)), [songs]);
  // Read by `refresh` without being a dependency: adding a suggestion refetches
  // the list, and that must not throw away and redraw the other suggestions.
  const songsRef = useRef(songs);
  songsRef.current = songs;
  const existingRef = useRef(existingIds);
  existingRef.current = existingIds;
  const relatedRef = useRef(related ?? []);
  relatedRef.current = related ?? [];
  // Only the latest request may land; an older one finishing late is dropped.
  const requestRef = useRef(0);

  useEffect(() => {
    return () => {
      requestRef.current++;
    };
  }, []);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    const result = await fetchSuggestions(
      songsRef.current,
      existingRef.current,
      relatedRef.current,
      () => request !== requestRef.current,
    );
    if (request !== requestRef.current) return;
    setSuggestions(result);
  }, []);

  // Once, when the list's songs are first known. Refresh asks again.
  const hasSongs = songs.length > 0;
  useEffect(() => {
    if (hasSongs) void refresh();
  }, [hasSongs, refresh]);

  const addOne = useCallback(
    async (song: Song) => {
      try {
        if (await onAdd(song)) setSuggestions((prev) => prev.filter((s) => s.id !== song.id));
      } catch {
        // Wherever it is being added has already said what went wrong; the
        // row stays put so the try isn't spent.
      }
    },
    [onAdd],
  );

  // A tap plays the song for real (#381): straight after the one playing, and
  // on to it, so the queue that was going carries on behind it.
  const playSong = useCallback((song: Song) => {
    const player = usePlayerStore.getState();
    player.playNext(song);
    const st = usePlayerStore.getState();
    const at = st.queue.findIndex((q, i) => i > st.index && q.id === song.id);
    if (at >= 0) st.jumpTo(at);
  }, []);

  // What was added some other way meanwhile is no longer a suggestion.
  const visible = suggestions.filter((s) => !existingIds.has(s.id));
  if (visible.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{t('Suggested tracks')}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {visible.map((song) => (
        <Pressable key={song.id} style={styles.row} onPress={() => playSong(song)}>
          <View style={styles.artwork}>
            <Cover uri={songCoverUrl(song, COVER.thumb)} size={48} />
          </View>
          <View style={styles.info}>
            <Text style={styles.songTitle} numberOfLines={1}>
              {song.title}
            </Text>
            {song.artist ? (
              <Text style={styles.artist} numberOfLines={1}>
                {song.artist}
              </Text>
            ) : null}
          </View>
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={addLabel}
            onPress={() => void addOne(song)}
            style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.6 }]}
          >
            <Icon name="add-circle-outline" size={26} color={colors.text} />
          </Pressable>
        </Pressable>
      ))}
      <Pressable
        onPress={() => void refresh()}
        style={({ pressed }) => [styles.refreshButton, pressed && { opacity: 0.6 }]}
      >
        <Text style={styles.refreshText}>{t('Refresh')}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed((colors) => ({
  section: {
    marginTop: spacing.xl,
    paddingBottom: spacing.xl,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    letterSpacing: tracking.heading,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  artwork: {
    width: 48,
    height: 48,
  },
  info: { flex: 1 },
  songTitle: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  artist: { color: colors.textSecondary, fontSize: fontSize.xs },
  addButton: { padding: spacing.xs },
  refreshButton: {
    alignSelf: 'center',
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: 999,
    backgroundColor: colors.surfaceHighlight,
  },
  refreshText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
}));
