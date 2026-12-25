/** A playlist folder: what is in it, and all of it played as one. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getPlaylist, getPlaylists, type Song } from '@/api/data';
import { BackChevron } from '@/components/BackChevron';
import { EmptyState } from '@/components/EmptyState';
import { FolderArt } from '@/components/FolderArt';
import Icon from '@/components/Icon';
import { PlaylistRow } from '@/components/PlaylistRow';
import { useDownloadedPlaylists } from '@/hooks/useDownloadedPlaylists';
import { useIsSource } from '@/hooks/useIsSource';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useListPadding } from '@/hooks/useScreenSize';
import { playlistsLabel, songsLabel, useT } from '@/i18n';
import { byCodepoint, sortItems } from '@/lib/librarySort';
import { listPerf } from '@/lib/listPerf';
import { folderHref } from '@/lib/playlistFolders';
import { queryClient } from '@/lib/query';
import { useAuthStore } from '@/store/auth';
import { usePlaying } from '@/store/jam';
import { useLastPlayed } from '@/store/lastPlayed';
import { usePins } from '@/store/pins';
import { usePlayerStore } from '@/store/player';
import { useFolderSheet, usePlaylistFolders } from '@/store/playlistFolders';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, tracking, useTheme } from '@/theme';

/** Playlists asked for together when the folder plays. */
const AT_ONCE = 4;

export default function PlaylistFolderScreen() {
  useTheme();
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lang = useSettings((s) => s.language);
  const sort = useSettings((s) => s.librarySort);
  const hideUnavailable = useSettings((s) => s.hideUnavailableOffline);
  const times = useLastPlayed((s) => s.times);
  const pins = usePins((s) => s.pins);
  const toast = useToast((s) => s.show);
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const folder = usePlaylistFolders((s) => s.folders.find((f) => f.id === id));
  const downloaded = useDownloadedPlaylists();
  const bottomPad = useScreenBottomPadding();
  const listPad = useListPadding(spacing.lg);
  const [gathering, setGathering] = useState(false);
  // As in the other lists: this folder in the player is paused and carried on.
  const current = useIsSource(folderHref(id));
  const dealt = usePlayerStore((s) => s.shuffle || s.queueDealt);
  const showPause = usePlaying() && current;
  const { data } = useQuery({ queryKey: ['playlists'], queryFn: () => getPlaylists(), enabled: canFetch });

  const lists = useMemo(() => {
    const inside = new Set(folder?.playlists);
    const sorted = sortItems(
      (data ?? []).filter((p) => inside.has(p.id) && !(hideUnavailable && p.availableOffline === false)),
      sort,
      (p) => p.name,
      sort === 'recent' ? (p) => times[`/playlist/${p.id}`] ?? 0 : (p) => Date.parse(p.created ?? '') || 0,
      byCodepoint,
    );
    const pin = (p: { id: string }) => pins[`playlist:${p.id}`] ?? 0;
    return [...sorted.filter(pin).sort((a, b) => pin(a) - pin(b)), ...sorted.filter((p) => !pin(p))];
  }, [folder, data, sort, times, pins, hideUnavailable]);

  // Deleted from its own menu.
  const gone = !folder;
  useEffect(() => {
    if (gone && router.canGoBack()) router.back();
  }, [gone, router]);
  if (!folder) return <View style={styles.safe} />;

  const songCount = lists.reduce((n, p) => n + (p.songCount ?? 0), 0);

  async function play(shuffled: boolean) {
    if (gathering || !folder) return;
    setGathering(true);
    try {
      const parts: Song[][] = [];
      let failed = 0;
      for (let i = 0; i < lists.length; i += AT_ONCE) {
        const got = await Promise.allSettled(
          lists.slice(i, i + AT_ONCE).map((p) =>
            queryClient.fetchQuery({ queryKey: ['playlist', p.id], queryFn: () => getPlaylist(p.id) }),
          ),
        );
        for (const r of got) {
          if (r.status === 'fulfilled') parts.push(r.value.songs);
          else failed += 1;
        }
      }
      // One list that does not answer leaves the rest to play.
      if (failed > 0 && parts.length === 0) throw new Error('no playlist answered');
      // A song in two of them plays once.
      const songs = new Map<string, Song>();
      for (const s of parts.flat()) if (!songs.has(s.id)) songs.set(s.id, s);
      if (songs.size > 0) {
        await usePlayerStore.getState().playQueue([...songs.values()], 0, folder.name, folderHref(folder.id), { shuffled });
      }
    } catch {
      toast(t("Couldn't complete the action"));
    } finally {
      setGathering(false);
    }
  }

  const add = () => useFolderSheet.getState().open({ kind: 'add', folderId: folder.id });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.bar}>
        <BackChevron size={28} />
        <View style={{ flex: 1 }} />
        <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Choose playlists')} onPress={add}>
          <Icon name="add" size={28} color={colors.text} />
        </Pressable>
        <Pressable
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('More')}
          onPress={() => useFolderSheet.getState().open({ kind: 'menu', folderId: folder.id })}
        >
          <Icon name="ellipsis-horizontal" size={24} color={colors.text} />
        </Pressable>
      </View>
      <FlatList
        {...listPerf}
        data={lists}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ gap: spacing.md, paddingBottom: bottomPad, paddingHorizontal: listPad }}
        ListHeaderComponent={
          <View style={styles.header}>
            <FolderArt id={folder.id} playlists={lists} size={132} />
            <View style={styles.headerInfo}>
              <Text style={styles.title} numberOfLines={3}>
                {folder.name}
              </Text>
              <Text style={styles.meta}>
                {playlistsLabel(lists.length, lang)}
                {songCount > 0 ? ` · ${songsLabel(songCount, lang)}` : ''}
              </Text>
              {songCount > 0 ? (
                <View style={styles.buttons}>
                  <Pressable
                    style={[styles.play, { backgroundColor: colors.accent }]}
                    accessibilityRole="button"
                    accessibilityLabel={showPause ? t('Pause') : t('Play')}
                    onPress={() => (current ? usePlayerStore.getState().toggle() : void play(false))}
                  >
                    {gathering ? (
                      <ActivityIndicator color={colors.onAccent} />
                    ) : (
                      <Icon name={showPause ? 'pause' : 'play'} size={24} color={colors.onAccent} />
                    )}
                  </Pressable>
                  <Pressable
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('Shuffle')}
                    onPress={() => void play(true)}
                  >
                    <Icon name="shuffle" size={26} color={current && dealt ? colors.accent : colors.textSecondary} />
                  </Pressable>
                </View>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={
          data ? (
            <EmptyState
              icon="folder-outline"
              title={t('This folder is empty')}
              subtitle={t('Put playlists in it to keep them together.')}
              action={{ label: t('Choose playlists'), onPress: add }}
            />
          ) : null
        }
        renderItem={({ item }) => (
          <PlaylistRow
            playlist={item}
            sub={songsLabel(item.songCount ?? 0, lang)}
            pinned={!!pins[`playlist:${item.id}`]}
            dimmed={item.availableOffline === false}
            downloaded={downloaded?.has(item.id)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = themed((colors) => ({
  safe: { flex: 1, backgroundColor: colors.page },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingBottom: spacing.md },
  headerInfo: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: fontSize.xl, letterSpacing: tracking.heading, fontWeight: '500' },
  meta: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: spacing.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  play: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
