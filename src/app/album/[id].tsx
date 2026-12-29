/** Album detail with its songs. */
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { COVER, coverArtUrl, getAlbum, songCoverUrl } from '@/api/data';
import { type Song } from '@/api/subsonic';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { BleedArtwork } from '@/components/BleedArtwork';
import { useScreenSize } from '@/hooks/useScreenSize';
import { useArtworkEdge } from '@/hooks/useArtworkEdgeColor';
import { BackButton } from '@/components/BackButton';
import { CoverViewer } from '@/components/CoverViewer';
import { Dialog } from '@/components/Dialog';
import { Message } from '@/components/Message';
import { MoreFromArtist } from '@/components/MoreFromArtist';
import { PlaylistPickerSheet } from '@/components/PlaylistPickerSheet';
import { TrackListSkeleton, TrackRowsSkeleton } from '@/components/TrackListSkeleton';
import { TrackListView } from '@/components/TrackListView';
import { useDownloadMessage } from '@/hooks/useDownloadMessage';
import { useFavoriteIds } from '@/hooks/useFavoriteIds';
import { songsLabel, useT } from '@/i18n';
import { albumTitle, splitAlbumVersion } from '@/lib/albumVersion';
import { formatTotalDuration } from '@/lib/format';
import { knownAlbum } from '@/lib/known';
import { useAuthStore } from '@/store/auth';
import { groupDownloadState, useDownloads } from '@/store/downloads';
import { useMediaMenu } from '@/store/mediaMenu';
import { albumGenres, discHeadersFor } from '@/lib/albumHeader';
import { currentSong, usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, spacing, useTheme } from '@/theme';


export default function AlbumScreen() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const { id, song: viaSong } = useLocalSearchParams<{ id: string; song?: string }>();
  const router = useRouter();
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const offline = useAuthStore((s) => s.offline);
  const t = useT();
  const { width: artworkWidth } = useScreenSize();
  const albumFullBleed = useSettings((s) => s.albumFullBleed);
  const albumBlurredCover = useSettings((s) => s.albumBlurredCover);
  const albumCoverColor = useSettings((s) => s.albumCoverColor);
  const lang = useSettings((s) => s.language);
  const showArtistPhoto = useSettings((s) => s.showArtistPhoto);
  const showDiscHeaders = useSettings((s) => s.showDiscHeaders);
  const showGenreChips = useSettings((s) => s.showGenreChips);
  const versionDisplay = useSettings((s) => s.albumVersion);
  const showDescription = useSettings((s) => s.showPlaylistDescription);
  const playing = usePlayerStore(currentSong);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const openMediaMenu = useMediaMenu((s) => s.open);
  const toast = useToast((s) => s.show);
  const [confirmDownload, setConfirmDownload] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  // Songs selected in selection mode pending "add to playlist".
  const [addingSongs, setAddingSongs] = useState<Song[] | null>(null);
  // The heart reads from the central favorites list (refreshes on starring);
  // `data.album.starred` from the detail becomes stale after star/unstar.
  const favAlbumIds = useFavoriteIds(canFetch, 'album');

  const { data: fresh, isLoading, isError, refetch } = useQuery({
    queryKey: ['album', id],
    queryFn: () => getAlbum(id, viaSong),
    enabled: canFetch && !!id,
  });

  // The album ceased to exist while you were looking at it: locally albums are
  // derived from their songs, so removing the last download deletes the entire
  // album. Without this the screen would stay with a made-up header, 0 songs
  // and a play button that did nothing. Exiting is what the playlist screen
  // already does when you delete from within, and here it doesn't feel random
  // either: you just destroyed it yourself.
  // Local only: with server, removing a download doesn't delete anything.
  const vanished = offline && !!fresh && fresh.songs.length === 0;

  // While it's leaving, we keep painting the last good data. `router.back()` is
  // not instant (animates ~300 ms) and the effect runs after painting, so the
  // screen stays mounted for a bit with the album already deleted: without this
  // "Unknown album" and 0 songs would flash before going away. Freezing it, the
  // screen simply slides out as it was.
  const lastGood = useRef(fresh);
  if (fresh && fresh.songs.length > 0) lastGood.current = fresh;
  // Only while it is on screen: from under another one, that one would close.
  useFocusEffect(useCallback(() => {
    if (!vanished) return;
    // Never there to begin with: a tap that only bounced back said nothing.
    if (!lastGood.current?.songs.length) toast(t('Not available offline'));
    if (router.canGoBack()) router.back();
  }, [vanished, router, toast, t]));
  // Until it answers, what the list it was opened from already said: the
  // header is up from the first frame and only the songs are waited for.
  const [preview] = useState(() => {
    const album = fresh ? undefined : knownAlbum(id);
    return album ? { album, songs: [] as Song[] } : undefined;
  });
  const waiting = !fresh && !isError;
  const data = vanished ? (lastGood.current ?? fresh) : (fresh ?? (waiting ? preview : undefined));
  const artworkUri = data ? coverArtUrl(data.album.coverArt ?? data.album.id, albumFullBleed ? COVER.full : COVER.card) : undefined;
  // Off, the album costs what it always did: no sampling, no artwork server.
  // Without the cover's colour this is the page's, and nothing is read.
  const { color: artworkEdge, known: edgeKnown } = useArtworkEdge(albumFullBleed && albumCoverColor ? artworkUri : undefined);
  const animatedArtwork = useAnimatedArtwork(albumFullBleed && fresh ? { artist: fresh.album.artist, album: fresh.album.name } : undefined);
  const animatedCovers = useSettings((s) => s.animatedCovers);

  const discHeaders = useMemo(
    () =>
      discHeadersFor(data?.songs ?? [], data?.album.discTitles, showDiscHeaders, (n) =>
        t('Disc {n}', { n }),
      ),
    [data?.songs, data?.album.discTitles, showDiscHeaders, t],
  );

  const songIds = data?.songs.map((s) => s.id) ?? [];
  const downloadMsg = useDownloadMessage(data?.songs ?? []);
  const download = useDownloads(useShallow((s) => groupDownloadState(s, `album:${id}`, songIds)));
  const downloadAlbum = useDownloads((s) => s.downloadAlbum);
  const cancelDownload = useDownloads((s) => s.cancelDownload);
  const deleteDownloadsOnDisk = useDownloads((s) => s.deleteDownloadsOnDisk);
  const downloadSongs = useDownloads((s) => s.downloadSongs);
  // Stable between progress ticks (only changes with status): if its identity
  // changed on every % update, the Pressable would lose its touch and you'd
  // have to press multiple times.
  const onDownloadPress = useCallback(() => {
    if (download.status === 'none') setConfirmDownload(true);
    else if (download.status === 'done') setConfirmDelete(true);
    else if (download.status === 'active') setConfirmStop(true);
  }, [download.status]);

  if (isLoading && !data) {
    return <TrackListSkeleton />;
  }

  // A refresh that fails leaves what was already loaded.
  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.page, justifyContent: 'center' }}>
        <BackButton />
        <Message text={t("Couldn't load the album.")} onRetry={() => refetch()} />
      </View>
    );
  }

  const labels = (data.album.recordLabels ?? []).map((l) => l.name).filter(Boolean);
  const labelText = labels.length
    ? `℗ ${data.album.year ? `${data.album.year} ` : ''}${labels.join(' · ')}`
    : null;
  // Subsonic has no album description: `comment` is not part of OpenSubsonic's
  // album, only Jellyfin's Overview lands there. What is left is the comment
  // tag of the files, and one track carrying one is a note about that file
  // ("ripped from the CD"), not about the record; a comment every track repeats
  // is what a tagger writes when the text is about the album.
  const firstComment = data.songs[0]?.comment?.trim();
  const sharedComment =
    firstComment && data.songs.every((s) => s.comment?.trim() === firstComment)
      ? firstComment
      : undefined;
  const description = data.album.comment?.trim() || sharedComment;

  const playAlbum = async (startIndex: number, opts?: { shuffled?: boolean }) => {
    try {
      await playQueue(data.songs, startIndex, data.album.name, `/album/${id}`, opts);
    } catch {
      // playQueue already shows a failure toast when it can; keep the UI alive.
    }
  };

  function openAlbumMenu() {
    if (!data) return;
    openMediaMenu({ kind: 'album', album: data.album });
  }

  // What the server says about the album first (OpenSubsonic sends the full
  // list); otherwise gathered from its songs, which is where the tags actually
  // live and works on any server. Deduped case-insensitively so "Rock" and
  // "rock" on different tracks don't both show up.
  const genres = showGenreChips ? albumGenres(data.album, data.songs) : [];

  // The album's own advisory when the server sends one (Navidrome 0.54+), and
  // otherwise whatever its tracks say: an older server, or a profile with no
  // server at all, still has the tag on the files themselves, and one explicit
  // track is what makes a record explicit everywhere else too.
  const explicit =
    data.album.explicitStatus === 'explicit' ||
    data.songs.some((s) => s.explicitStatus === 'explicit');

  const totalSec = data.songs.reduce((acc, s) => acc + (s.duration ?? 0), 0);
  const metaParts = [t('Album')];
  if (data.album.year) metaParts.push(String(data.album.year));
  if (!waiting) metaParts.push(songsLabel(data.songs.length, lang));
  if (totalSec > 0) metaParts.push(formatTotalDuration(totalSec));

  return (
    <>
      <TrackListView
        title={albumTitle(data.album, versionDisplay)}
        titleNote={versionDisplay === 'below' ? splitAlbumVersion(data.album.name, data.album.version).version : undefined}
        subtitle={data.album.artist}
        description={showDescription ? description : undefined}
        artistId={data.album.artistId}
        artists={data.album.artists}
        artistImageUri={
          showArtistPhoto && data.album.artistId
            ? coverArtUrl(data.album.artistId, COVER.thumb)
            : undefined
        }
        meta={metaParts.join(' · ')}
        explicit={explicit}
        genres={genres}
        coverUri={artworkUri}
        // The colour the player will wear for these songs, so opening it from
        // here does not change the disc's colour.
        tintUri={data?.songs[0] ? songCoverUrl(data.songs[0], COVER.card) : undefined}
        coverColor={albumCoverColor}
        accentColor={albumFullBleed && artworkUri ? artworkEdge : undefined}
        accentKnown={edgeKnown}
        blurredBackdrop={albumBlurredCover && !albumFullBleed ? artworkUri : undefined}
        wideCover={albumFullBleed && artworkUri ? {
          height: artworkWidth,
          preserveHeight: true,
          render: (width, height, visible) => <BleedArtwork uri={artworkUri} width={width} height={height} color={artworkEdge}
            video={visible ? animatedArtwork?.square : null} autoplay={animatedCovers && visible} />,
        } : undefined}
        onCoverPress={() => setCoverOpen(true)}
        // Same sheet as the long-press on cards: play, queue, download,
        // favorite and pin, without duplicating the menu.
        onMenu={openAlbumMenu}
        songs={data.songs}
        emptyState={waiting ? <TrackRowsSkeleton /> : undefined}
        currentId={playing?.id}
        numbered
        discHeaders={discHeaders}
        favorite={{
          id: data.album.id,
          type: 'album',
          starred: favAlbumIds ? favAlbumIds.has(data.album.id) : !!data.album.starred,
        }}
        download={!offline && !waiting ? { ...download, groupKey: `album:${id}`, onPress: onDownloadPress } : undefined}
        footer={
          !waiting && (data.album.artistId || labelText) ? (
            <>
              {data.album.artistId ? (
                <MoreFromArtist
                  artistId={data.album.artistId}
                  artistName={data.album.artist ?? ''}
                  currentAlbumId={data.album.id}
                />
              ) : null}
              {labelText ? (
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: fontSize.xs,
                    marginTop: spacing.lg,
                  }}
                >
                  {labelText}
                </Text>
              ) : null}
            </>
          ) : undefined
        }
        // No "Remove": an album's songs can't be taken out of it.
        selection={{
          onAddTo: (sel) => setAddingSongs(sel),
          onDownload: !offline
            ? (sel) => {
                void downloadSongs(sel);
                toast(t('Downloading…'));
              }
            : undefined,
        }}
        onPlay={(start, opts) => playAlbum(start, opts)}
        sourceHref={`/album/${id}`}
      />
      <PlaylistPickerSheet songs={addingSongs} onClose={() => setAddingSongs(null)} />
      <CoverViewer
        visible={coverOpen}
        uri={coverArtUrl(data.album.coverArt ?? data.album.id, COVER.full)}
        onClose={() => setCoverOpen(false)}
      />
      <Dialog
        visible={confirmDownload}
        title={t('Download “{name}”?', { name: data.album.name })}
        message={downloadMsg.message}
        confirmLabel={t('Download')}
        onCancel={() => setConfirmDownload(false)}
        onConfirm={() => {
          setConfirmDownload(false);
          void downloadAlbum(data.album, data.songs);
        }}
      />
      <Dialog
        visible={confirmDelete}
        title={t('Remove download?')}
        message={t('“{name}” will no longer be available offline.', { name: data.album.name })}
        confirmLabel={t('Remove')}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteDownloadsOnDisk(songIds);
        }}
      />
      <Dialog
        visible={confirmStop}
        title={t('Stop download?')}
        message={t('Songs already downloaded will be kept.')}
        confirmLabel={t('Stop')}
        destructive
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => {
          setConfirmStop(false);
          cancelDownload(`album:${id}`);
        }}
      />
    </>
  );
}
