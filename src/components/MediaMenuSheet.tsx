/**
 * Bottom sheet with quick actions for an album or playlist (opened via
 * long-press on its cards/rows): play, shuffle, queue, download, and
 * favorite, without entering the screen. Songs are fetched when the action
 * is chosen (same query the screen uses, so cache is shared).
 */
import Icon from '@/components/Icon';
import { useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { COVER, coverArtUrl, getAlbum, getPlaylist, exportPlaylistFile, star, unstar, type Song } from '@/api/data';
import { SheetModal } from '@/components/SheetModal';
import { useAlbumDownloads } from '@/hooks/useAlbumDownloads';
import { useCanShare } from '@/hooks/useCanShare';
import { useFavoriteIds } from '@/hooks/useFavoriteIds';
import { useDownloadMessage } from '@/hooks/useDownloadMessage';
import { songsLabel, useT } from '@/i18n';
import { artistTargets } from '@/lib/artistNav';
import { applyStarChange } from '@/lib/favoritesCache';
import { exportManyToFolder, totalBytes } from '@/lib/exportSong';
import { formatBytes } from '@/lib/format';
import { pickFolder } from '@/lib/localLibrary';
import { pushOrReplace } from '@/lib/pushOrReplace';
import { queryClient } from '@/lib/query';
import { heardAt, queueDetail, queueName } from '@/lib/savedQueues';
import { stationOf } from '@/lib/stationLook';
import { useArtistPicker } from '@/store/artistPicker';
import { useAuthStore } from '@/store/auth';
import { anyDownloads, useDownloads } from '@/store/downloads';
import { useMediaMenu, type MediaMenuItem } from '@/store/mediaMenu';
import { MAX_PINS, usePins } from '@/store/pins';
import { useFolderSheet } from '@/store/playlistFolders';
import { usePlayerStore } from '@/store/player';
import { usePlaylistPicker } from '@/store/playlistPicker';
import { useSavedQueues } from '@/store/savedQueues';
import { useSettings } from '@/store/settings';
import { useSharePicker } from '@/store/sharePicker';
import { useToast } from '@/store/toast';
import { colors, fontSize, spacing, themed } from '@/theme';
import { Cover } from './Cover';
import { SavedQueueArt } from './SavedQueueArt';
import { Dialog } from './Dialog';
import { StarRating } from './StarRating';

function Action({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Icon.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
      onPress={onPress}
    >
      <Icon name={icon} size={24} color={colors.text} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

/** Album/playlist songs, sharing cache with its screen. A queue is opened
 *   here too and brings its own: nothing to fetch, the entry holds them. */
async function fetchSongs(item: MediaMenuItem): Promise<Song[]> {
  if (item.kind === 'queue') return item.entry.queue;
  if (item.kind === 'album') {
    const data = await queryClient.fetchQuery({
      queryKey: ['album', item.album.id],
      queryFn: () => getAlbum(item.album.id),
    });
    return data.songs;
  }
  const data = await queryClient.fetchQuery({
    queryKey: ['playlist', item.playlist.id],
    queryFn: () => getPlaylist(item.playlist.id),
  });
  return data.songs;
}

export function MediaMenuSheet() {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const toast = useToast((s) => s.show);
  const offline = useAuthStore((s) => s.offline);
  const local = useAuthStore((s) => s.offline && !s.auth);
  const item = useMediaMenu((s) => s.item);
  const closeNow = useMediaMenu((s) => s.close);
  const pins = usePins((s) => s.pins);
  const togglePin = usePins((s) => s.toggle);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const queueMany = usePlayerStore((s) => s.queueMany);
  const resumeSavedQueue = usePlayerStore((s) => s.resumeSavedQueue);
  // What is on top decides whether detail screens push or replace the modal
  // (see `pushOrReplace`); read before the early return below.
  const top = useSegments()[0];
  const openArtistPicker = useArtistPicker((s) => s.open);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The stars take over the sheet instead of sitting among the actions, as in
  // the song and artist menus: five targets in a row need the width, and a
  // rating is set, not fired and dismissed. Every opening starts on the actions.
  const [mode, setMode] = useState<'actions' | 'rating'>('actions');
  // By what was opened, not the object: rating it rewrites the item.
  const openedKey =
    item
      ? item.kind === 'album'
        ? `a:${item.album.id}`
        : item.kind === 'queue'
          ? `q:${item.entry.id}`
          : `p:${item.playlist.id}`
      : null;
  useEffect(() => setMode('actions'), [openedKey]);
  // Subsonic's `setRating`, which Jellyfin has no answer for. Offline it is
  // recorded and sent on reconnect; a local profile has no account.
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  /** Songs gathered for the download dialog (its size needs them). */
  const [pending, setPending] = useState<Song[] | null>(null);
  /** The downloaded songs and what they weigh, for the export question. */
  const [pendingExport, setPendingExport] = useState<{ songs: Song[]; bytes: number } | null>(
    null,
  );
  const downloadMsg = useDownloadMessage(pending ?? []);
  const downloadAlbum = useDownloads((s) => s.downloadAlbum);
  const downloadPlaylist = useDownloads((s) => s.downloadPlaylist);
  const deleteDownloadsOnDisk = useDownloads((s) => s.deleteDownloadsOnDisk);
  // The answer, not the map: this sheet is always mounted, and the map changes
  // with every song that comes down.
  const profileHasDownloads = useDownloads(anyDownloads);
  const canShare = useCanShare();
  const favAlbumIds = useFavoriteIds(item?.kind === 'album', 'album');
  // Before the early return: hooks can't be conditional. For an album this is
  // exact; a playlist can't be answered without fetching its songs, so there
  // it stays on "the profile has downloads" and its own screen, which does
  // have the songs, decides properly.
  const albumHasDownloads = useAlbumDownloads(
    item?.kind === 'album' ? item.album.id : undefined,
  );
  // Not on the local profile: its songs are files it points at, and the
  // downloads it does have are podcast episodes.
  const hasDownloads =
    !local && (item?.kind === 'album' ? albumHasDownloads : profileHasDownloads);

  // Nothing to open, nothing to draw: this also narrows `item` for everything
  // below, the frame's `visible` is the same question asked where it needs it.
  if (!item) return null;

  const album = item.kind === 'album' ? item.album : null;
  // Not only what the list it came from says: that one is not told of a change.
  const starred = !!album && (favAlbumIds ? favAlbumIds.has(album.id) : !!album.starred);
  const playlist = item.kind === 'playlist' ? item.playlist : null;
  // A queue is the one thing opened here that brings its own songs: its name,
  // its size and its picture are already on the entry, so nothing below asks
  // the server for them.
  const queue = item.kind === 'queue' ? item.entry : null;
  const name = album ? album.name : playlist ? playlist.name : queueName(queue!, t);
  const subtitle = album
    ? album.artist
    : playlist
      ? songsLabel(playlist.songCount ?? 0, lang)
      : queueDetail(queue!, name, stationOf(heardAt(queue!)) ? t('Radio') : songsLabel(queue!.queue.length, lang));
  const cover = queue
    ? undefined
    : coverArtUrl(
        album ? album.coverArt ?? album.id : playlist!.coverArt ?? playlist!.id,
        COVER.thumb,
      );
  // A queue is nobody's media: it has no screen to go to and no pin to keep, so
  // the two read as nothing there, and only the album and playlist branches
  // below look at them.
  const href = album ? `/album/${album.id}` : playlist ? `/playlist/${playlist.id}` : '';
  const pinKey = album ? `album:${album.id}` : playlist ? `playlist:${playlist.id}` : '';
  const pinned = !!pins[pinKey];
  const extraActions = item.kind === 'album' ? item.extraActions ?? [] : [];

  /** Fetches the songs WITHOUT closing, so the dialog has a size to show.
   *  They usually come from the cache: same query key the screens use. */
  async function askDownload() {
    try {
      const songs = await fetchSongs(item!);
      if (songs.length > 0) setPending(songs);
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  /**
   * Gathers what can actually be exported, WITHOUT closing: the question that
   * follows needs the count and the size, and only the downloaded songs are
   * going anywhere. What is not on the phone is not offered as if it were
   * (#57).
   *
   * `close` is the shared frame's, required so no call site can forget it: the
   * frame hands its close to its content, and this is reached from there.
   */
  async function askExport(close: (after?: () => void) => void) {
    try {
      const all = await fetchSongs(item!);
      const { files } = useDownloads.getState();
      const songs = all.filter((s) => files[s.id]);
      if (songs.length === 0) {
        toast(t('Nothing here is downloaded'));
        close();
        return;
      }
      setPendingExport({ songs, bytes: totalBytes(songs.map((s) => files[s.id])) });
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  /** Copies them into a folder of their own, and says how many made it. */
  async function runExport(songs: Song[]) {
    closeNow();
    const folder = await pickFolder();
    if (!folder) return;
    toast(t('Exporting…'));
    const { files } = useDownloads.getState();
    const items = songs.flatMap((s) => (files[s.id] ? [{ song: s, uri: files[s.id] }] : []));
    const { saved, failed } = await exportManyToFolder(items, folder, name);
    toast(
      failed > 0
        ? t('{n} of {m} songs exported', { n: saved, m: songs.length })
        : t('{n} songs exported', { n: saved }),
    );
  }

  /** The playlist as a file other players read (#335). */
  async function exportM3u() {
    closeNow();
    const folder = await pickFolder();
    if (!folder) return;
    try {
      await exportPlaylistFile(playlist!.id, folder);
      toast(t('Playlist exported'));
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  /** Closes, fetches the songs, and runs the action (with toast on failure).
   *  `close` is the shared frame's, threaded through every one of these. */
  async function withSongs(close: (after?: () => void) => void, fn: (songs: Song[]) => void) {
    close();
    try {
      const songs = await fetchSongs(item!);
      if (songs.length > 0) fn(songs);
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  async function toggleFavorite(close: (after?: () => void) => void) {
    if (!album) return;
    close();
    try {
      if (starred) {
        await unstar(album.id, 'album');
        // Without favorite the album no longer appears in the Library, so its
        // pin would be orphaned taking up a slot: we release it on unfavorite.
        if (pins[pinKey]) togglePin(pinKey);
        toast(t('Removed from favorites'));
      } else {
        await star(album.id, 'album');
        toast(t('Added to favorites'));
      }
      applyStarChange('album', album.id, !starred, album);
      void queryClient.invalidateQueries({ queryKey: ['album', album.id] });
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  return (
    <SheetModal
      visible={!!item}
      onClosed={closeNow}
      /* Over the sheet, which stays open behind them: closing the sheet would
         take a dialog that is still asking with it. How many of these songs are
         actually downloaded takes fetching them, so the question is asked before,
         not after. */
      overSheet={(close) => (
        <>
          <Dialog
            visible={!!pending}
            title={t('Download “{name}”?', { name })}
            message={downloadMsg.message}
            confirmLabel={t('Download')}
            onCancel={() => setPending(null)}
            onConfirm={() => {
              const songs = pending ?? [];
              setPending(null);
              close();
              if (album) void downloadAlbum(album, songs);
              else void downloadPlaylist(playlist!, songs);
              toast(t('Downloading…'));
            }}
          />

          {/* Asked before the folder picker, not after: the size is the part worth
              knowing while there is still nothing to undo. */}
          <Dialog
            visible={!!pendingExport}
            title={t('Export “{name}”?', { name })}
            message={
              pendingExport
                ? t('{n} songs, {size}, copied into a folder of their own.', {
                    n: pendingExport.songs.length,
                    size: formatBytes(pendingExport.bytes),
                  })
                : undefined
            }
            confirmLabel={t('Export')}
            onCancel={() => setPendingExport(null)}
            onConfirm={() => {
              const songs = pendingExport?.songs ?? [];
              setPendingExport(null);
              void runExport(songs);
            }}
          />

          <Dialog
            visible={confirmDelete}
            title={t('Remove download?')}
            message={t('“{name}” will no longer be available offline.', { name })}
            confirmLabel={t('Remove')}
            destructive
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => {
              setConfirmDelete(false);
              void withSongs(close, (songs) => void deleteDownloadsOnDisk(songs.map((s) => s.id)));
            }}
          />
        </>
      )}
    >
      {(close) => (
        <>
          <View style={styles.headerRow}>
            {queue ? <SavedQueueArt entry={queue} size={48} /> : <Cover uri={cover} size={48} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {name}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.divider} />

          {mode === 'rating' && album ? (
            <View>
              <Pressable style={styles.action} onPress={() => setMode('actions')}>
                <Icon name="chevron-back" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Rate')}</Text>
              </Pressable>
              <View style={styles.ratingRow}>
                <StarRating
                  kind="album"
                  id={album.id}
                  rating={
                    queryClient.getQueryData<{ album: { userRating?: number } }>(['album', album.id])
                      ?.album.userRating ?? album.userRating
                  }
                  size={34}
                  // Written back where the album screen and the next opening
                  // read it, so the stars keep what was just set.
                  onRated={(r) => {
                    queryClient.setQueryData<{ album: typeof album; songs: Song[] }>(
                      ['album', album.id],
                      (old) => (old ? { ...old, album: { ...old.album, userRating: r } } : old),
                    );
                    useMediaMenu.setState((s) =>
                      s.item?.kind === 'album' && s.item.album.id === album.id
                        ? { item: { ...s.item, album: { ...s.item.album, userRating: r } } }
                        : s,
                    );
                  }}
                />
              </View>
            </View>
          ) : queue ? (
            // The three things a queue on the shelf can be asked of: carry on,
            // hear it again from the first song, or forget it. Both ways of
            // playing it come back paused, like the card's tap and unlike the
            // album sheet, where «Play» starts the music — a queue is a
            // listening someone stopped on purpose, and starting it again at
            // the moment it stopped would lose where they meant to come back to.
            <>
              <Action
                icon="play-outline"
                label={t('Continue queue')}
                onPress={() => {
                  close();
                  void resumeSavedQueue(queue, 'continue');
                }}
              />
              <Action
                icon="play-skip-back"
                label={t('Play queue from beginning')}
                onPress={() => {
                  close();
                  void resumeSavedQueue(queue, 'start');
                }}
              />
              {/* Nothing on the server is touched, so forgetting it goes ahead
                                  optimistically and comes back with one tap. */}
              <Action
                icon="trash-outline"
                label={t('Remove from saved queues')}
                onPress={() => {
                  const undo = useSavedQueues.getState().remove(queue.id);
                  close();
                  if (undo) toast(t('Queue removed'), { label: t('Undo'), run: undo });
                }}
              />
            </>
          ) : (
          <>
          <Action
            icon="play-outline"
            label={t('Play')}
            onPress={() => withSongs(close, (songs) => void playQueue(songs, 0, name, href))}
          />
          <Action
            icon="shuffle-outline"
            label={t('Shuffle')}
            onPress={() =>
              withSongs(close, (songs) => {
                // Same as the screen buttons: the queue comes out dealt and
                // the shuffle mode stays as it was.
                void playQueue(songs, 0, name, href, { shuffled: true });
              })
            }
          />
          {extraActions.map((action) => (
            <Action
              key={action.label}
              icon={action.icon}
              label={action.label}
              onPress={() => {
                close();
                void Promise.resolve(action.onPress()).catch(() => {
                  toast(t("Couldn't complete the action"));
                });
              }}
            />
          ))}
          <Action
            icon="play-forward-outline"
            label={t('Play next')}
            onPress={() =>
              withSongs(close, (songs) => {
                queueMany(songs, 'next');
                toast(t('Playing next'));
              })
            }
          />
          <Action
            icon="list-outline"
            label={t('Add to queue')}
            onPress={() =>
              withSongs(close, (songs) => {
                queueMany(songs, 'end');
                toast(t('Added to queue'));
              })
            }
          />
          <Action
            icon="add-outline"
            label={t('Add to a playlist')}
            onPress={() => withSongs(close, (songs) => usePlaylistPicker.getState().open(songs))}
          />
          {!offline ? (
            <Action
              icon="download-outline"
              label={t('Download')}
              // Asks with the size, like the button on the album's own screen:
              // the same action shouldn't warn down one path and not the other.
              onPress={() => void askDownload()}
            />
          ) : null}
          {/* What is downloaded is what can be exported, and whether these
              songs are among this profile's downloads takes fetching them,
              which is what the press does. */}
          {hasDownloads ? (
            <Action icon="save-outline" label={t('Export')} onPress={() => void askExport(close)} />
          ) : null}
          {playlist && local ? (
            <Action icon="document-text-outline" label={t('Export as M3U')} onPress={() => void exportM3u()} />
          ) : null}
          {/* Moved here from the header row, which had grown to four icons for
              something used now and then. Covers the long press on a card too,
              which never had it. */}
          {canShare ? (
            <Action
              icon="share-social-outline"
              label={t('Share')}
              onPress={() =>
                close(() =>
                  useSharePicker.getState().open({ id: album ? album.id : playlist!.id, name })
                )}
            />
          ) : null}
          {/* Albums only: a hand-picked artwork URL pins the animated
              cover the fuzzy search keeps mismatching. */}
          {album ? (
            <Action
              icon="film-outline"
              label={t('Animated cover')}
              onPress={() =>
                close(() =>
                  pushOrReplace(
                    `/animated-artwork-url?artist=${encodeURIComponent(album.artist ?? '')}&album=${encodeURIComponent(album.name)}`,
                    top,
                  )
                )}
            />
          ) : null}
          {/* Albums only: a playlist is nobody's. The song menu has had this
              since always and an album is the one thing on screen that names
              an artist without offering a way to them. */}
          {album && artistTargets(album).length > 0 ? (
            <Action
              icon="person-outline"
              label={t('Go to artist')}
              onPress={() => {
                const targets = artistTargets(album);
                if (targets.length > 1) {
                  // The sheet goes first and the picker opens after its exit
                  // animation: two Modals visible at once is the thing to
                  // avoid, same as in the song menu.
                  close(() => openArtistPicker(targets));
                  return;
                }
                close(() => pushOrReplace(`/artist/${targets[0].id}`, top));
              }}
            />
          ) : null}
          {album ? (
            <Action
              icon={starred ? 'heart' : 'heart-outline'}
              label={starred ? t('Remove from favorites') : t('Add to favorites')}
              onPress={() => void toggleFavorite(close)}
            />
          ) : null}
          {album && canRate ? (
            <Pressable
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
              onPress={() => setMode('rating')}
            >
              <Icon name="star-outline" size={24} color={colors.text} />
              <Text style={styles.actionText}>{t('Rate')}</Text>
            </Pressable>
          ) : null}
          {playlist ? (
            <Action
              icon="folder-outline"
              label={t('Move to a folder')}
              onPress={() => close(() => useFolderSheet.getState().open({ kind: 'move', playlist }))}
            />
          ) : null}
          {/* Only makes sense if the item can
              appear in the Library: playlists always do, but albums only if
              favorited (the list comes from getStarred). */}
          {playlist || starred ? (
            <Pressable
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
              onPress={() => {
                const ok = togglePin(pinKey);
                close();
                if (!ok) toast(t('You can pin up to {n} items.', { n: MAX_PINS }));
              }}
            >
              <Icon
                name={pinned ? 'pin' : 'pin-outline'}
                size={24}
                color={colors.text}
              />
              <Text style={styles.actionText}>{pinned ? t('Unpin') : t('Pin to top')}</Text>
            </Pressable>
          ) : null}
          {/* Last, because it is the only thing here that takes something
              away, but not in red: the files come back with one tap and red
              is kept for what does not, like deleting a playlist itself.

              The header button on an album's own screen only turns into
              "delete" once EVERYTHING is downloaded, and offline there is no
              header button at all — so a half-downloaded album could only be
              cleared song by song (#47). For an album `hasDownloads` is about
              this album; for a playlist, whose songs are not known without
              fetching them, it is only about the profile. */}
          {hasDownloads ? (
            <Action
              icon="trash-outline"
              label={t('Delete downloads')}
              onPress={() => setConfirmDelete(true)}
            />
          ) : null}
          </>
          )}
        </>
      )}
    </SheetModal>
  );
}

const styles = themed((colors) => ({
  // The sheet's frame (backdrop, sheet, grabber) is not re-declared here: the
  // sheet takes the shared one (see `SheetModal`).
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md,
  },
  actionText: { color: colors.text, fontSize: fontSize.md },
  ratingRow: { alignItems: 'center', paddingVertical: spacing.sm, marginBottom: spacing.sm },
  // The MCI pin comes vertical; rotated 45° it looks like Spotify's.
}));
