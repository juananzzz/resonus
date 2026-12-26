/** Artist detail, Spotify-style: large header, actions, sections. */
import { DownloadButton, DownloadMeta } from '@/components/HeaderDownload';
import Icon from '@/components/Icon';
import { OnDot } from '@/components/OnDot';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Fragment, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
// gesture-handler ScrollView: needed so the "Popular" row swipe-to-queue
// coexists with scrolling (see TrackRow).
import { ScrollView } from 'react-native-gesture-handler';

import {
  coverArtUrl,
  getAppearsOn,
  getArtist,
  getArtistInfo,
  getTopSongs,
  COVER,
} from '@/api/data';
import { type Album, type Artist, type Song } from '@/api/subsonic';
import { songsOfAlbums } from '@/lib/albumSongs';
import { AlbumCard } from '@/components/AlbumCard';
import { Cover } from '@/components/Cover';
import { CoverViewer } from '@/components/CoverViewer';
import { Dialog } from '@/components/Dialog';
import { FavoriteButton } from '@/components/FavoriteButton';
import { TopBarBackground } from '@/components/BarBlur';
import { BackButton } from '@/components/BackButton';
import { Message } from '@/components/Message';
import { SheetModal } from '@/components/SheetModal';
import { StarRating } from '@/components/StarRating';
import { TrackRow } from '@/components/TrackRow';
import { useDominantColor } from '@/hooks/useDominantColor';
import { useDownloadMessage } from '@/hooks/useDownloadMessage';
import { useFavoriteIds } from '@/hooks/useFavoriteIds';
import { useInsets } from '@/hooks/useInsets';
import { useT } from '@/i18n';
import { useIsSource } from '@/hooks/useIsSource';
import { splitArtistAlbums } from '@/lib/artistAlbums';
import { knownArtist } from '@/lib/known';
import { groupArtistAlbums, RELEASE_GROUP_TITLE } from '@/lib/releaseGroups';
import { listPerf } from '@/lib/listPerf';
import { useAuthStore } from '@/store/auth';
import { anyDownloads, groupDownloadState, useDownloads } from '@/store/downloads';
import { usePlaying } from '@/store/jam';
import { currentSong, usePlayerStore } from '@/store/player';
import { usePlaylistPicker } from '@/store/playlistPicker';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, look, radius, spacing, themed, themeMode, useTheme, useThemeMode, tracking, transparentOf } from '@/theme';
import { BackChevron } from '@/components/BackChevron';
import { easedFade } from '@/lib/fade';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useScreenSize } from '@/hooks/useScreenSize';

/**
 * How tall the picture across the top is.
 *
 * A square as wide as the screen, capped: the cap is what keeps it from being
 * the entire page on a tablet, and the share of the height is what keeps it
 * from being the entire page on a phone lying on its side, where 360 points is
 * everything there is (#131).
 */
/** The picture of an artist when a theme makes it round. */
const ROUND_PHOTO = 150;
function headerHeight(width: number, height: number): number {
  return Math.round(Math.min(width, height * 0.6, 360));
}
/**
 * The page, with its scroll wired straight to the animations it drives.
 *
 * The header moves and fades with the scroll, and until this existed every
 * frame of that went through JS: the list scrolled natively while the photo,
 * the name and the top bar waited their turn behind whatever else the thread
 * was doing. With music playing there is always something else, twice a second
 * at least, and what it looks like is a header that stutters against a list
 * that does not (#154). Handing the scroll to the native side takes the whole
 * thing off the thread: it cannot be late any more, whatever JS is up to.
 *
 * What it costs is that only opacity and transforms can be animated this way,
 * which is all four of the ones below.
 */
const AnimatedPage = Animated.createAnimatedComponent(ScrollView);

const CARD_W = 140;
/**
 * Cards per album row. The rows are for a look around, not for the whole
 * catalogue — that's what "Show all" is for — but ten was short enough that
 * regular discographies didn't fit (#69). The row is virtualized, so what this
 * really caps is how far you can swipe before being sent to the full list.
 */
const ROW_LIMIT = 50;

/**
 * The play button, the same 56 the album and playlist headers use: the copy
 * that docks under the bar has to land on the same circle the header lays out.
 */
const PLAY_SIZE = 56;
/** The bar's height below the status bar (the same 48 as every other bar). */
const BAR_H = 48;

export default function ArtistScreen() {
  const bottomPad = useScreenBottomPadding();
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useInsets();
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const t = useT();
  const playing = usePlayerStore(currentSong);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const showListArtwork = useSettings((s) => s.showListArtwork);
  const isPlaying = usePlaying();
  const isCurrentArtistQueue = useIsSource(`/artist/${id}`);
  const togglePlay = usePlayerStore((s) => s.toggle);
  const playerShuffle = usePlayerStore((s) => s.shuffle);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [songsExpanded, setSongsExpanded] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  // ⋯ menu (imperative: opening/closing doesn't re-render the screen).
  const menuRef = useRef<() => void>(() => {});
  // The stars take over the sheet rather than sitting among the actions, the
  // same way the song menu does it: five targets in a row need the width, and
  // a rating is a thing you set, not an action you fire and dismiss.
  const [menuMode, setMenuMode] = useState<'actions' | 'rating'>('actions');
  // Rating is Subsonic's `setRating`, which Jellyfin has no answer for. Offline
  // it is recorded and sent on reconnect, so it stays; a local profile has no
  // account and never gets here.
  const serverType = useAuthStore((s) => s.auth?.serverType);
  const radiosEnabled = useSettings((s) => s.radiosEnabled);
  const canRate = useAuthStore((s) => !!s.auth) && serverType !== 'jellyfin';

  // ── Download the discography ────────────────────────────────────────────
  // With `songIds` intentionally empty: `groupDownloadState` can only say
  // "downloaded" by comparing ids against disk, and this screen doesn't have
  // the songs — only the albums. So here the state is two-valued ('none' /
  // 'active'), and songs are fetched on press.
  const offline = useAuthStore((s) => s.offline);
  const download = useDownloads(useShallow((s) => groupDownloadState(s, `artist:${id}`, [])));
  const downloadArtist = useDownloads((s) => s.downloadArtist);
  const cancelDownload = useDownloads((s) => s.cancelDownload);
  const deleteDownloadsOnDisk = useDownloads((s) => s.deleteDownloadsOnDisk);
  // The boolean, not the map: it is replaced with every song that finishes
  // downloading, so subscribing to it re-rendered the screen on each one (#50).
  const hasDownloads = useDownloads(anyDownloads);
  const [confirmDownload, setConfirmDownload] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [confirmDeleteDl, setConfirmDeleteDl] = useState(false);
  /** While fetching each album's songs, before downloading anything. */
  const [gathering, setGathering] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  /** Gathering the discography for a play button that has no popular tracks. */
  const [starting, setStarting] = useState(false);
  /** Songs already gathered, awaiting dialog confirmation. */
  const [pending, setPending] = useState<Song[] | null>(null);
  const downloadMsg = useDownloadMessage(pending ?? []);
  const queryClient = useQueryClient();
  const toast = useToast((s) => s.show);

  // Read while rendering, so a turn re-measures the header instead of keeping
  // the one the app started with.
  const { width: screenW, height: screenH } = useScreenSize();
  const { artist: page } = look().layout;
  const photo = page.header === 'photo';
  const photoH = Math.round((headerHeight(screenW, screenH) * page.photoHeight) / 100);
  // Without the photo behind it the header is the room its picture and name take.
  const roundSize = Math.round((ROUND_PHOTO * page.photoHeight) / 100);
  const headerH = photo ? photoH : insets.top + BAR_H + spacing.xl * 2 + (page.header === 'round' ? roundSize : 0);

  const scrollY = useRef(new Animated.Value(0)).current;
  // The bar reaching the docked play button hands the taps (and the screen
  // reader) over to the copy drawn above it (see `playOverlay`).
  const lightMode = useThemeMode() === 'light';
  const lightHero = lightMode && photo;
  // Light theme: the clock and icons are dark, and over the photo (dark more
  // often than not) they vanish. White while the photo is under them, dark
  // again once the bar has its own pale colour, and back to the app's own
  // the moment this screen is left, or the page opened over it would keep
  // white icons on white.
  const [photoUnderStatus, setPhotoUnderStatus] = useState(true);
  const photoUnderStatusRef = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (!lightHero) return;
      setStatusBarStyle(photoUnderStatus ? 'light' : 'dark');
      // The app's own for the theme it is in by then, not dark regardless: a
      // scheduled switch to dark runs this on the way, and left dark icons on
      // the black page.
      return () => setStatusBarStyle(themeMode() === 'light' ? 'dark' : 'light');
    }, [lightHero, photoUnderStatus]),
  );
  const [overBar, setOverBar] = useState(false);
  const overBarRef = useRef(false);
  const behindAtRef = useRef(Infinity);
  const lastOffsetY = useRef(0);
  const barContentOpacity = scrollY.interpolate({
    inputRange: [headerH * 0.45, headerH * 0.75],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const barBgOpacity = scrollY.interpolate({
    inputRange: [0, headerH * 0.75],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const discOpacity = barBgOpacity.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const nameOpacity = scrollY.interpolate({
    inputRange: [0, headerH * 0.55],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const imgTranslate = scrollY.interpolate({
    inputRange: [-headerH, 0, headerH],
    outputRange: [headerH / 2, 0, -headerH / 3],
    extrapolate: 'clamp',
  });

  // Where the play button rides. Its top in the scroll content: the header
  // photo is the first thing in it and has the fixed `headerH` height, the
  // actions row comes straight after and starts with its own `spacing.md` top
  // padding - no measurement needed, the layout is all fixed sizes.
  const playContentTop = headerH + spacing.md;
  // The line it holds on: centred on the bar's lower edge, so half of it is in
  // the bar and half of it is under it. Below it the button tracks the header
  // 1:1 (the interpolation's slope is the scroll's own), from there on it does
  // not move at all.
  const dockTop = insets.top + BAR_H - PLAY_SIZE / 2;
  // The scroll at which the button's top reaches the bar's lower edge: from
  // there the bar is between it and the eye (and between it and the hand).
  const behindAt = Math.max(playContentTop - (insets.top + BAR_H), 1);
  const dockAt = Math.max(playContentTop - dockTop, 1);
  const playDockY = scrollY.interpolate({
    inputRange: [0, dockAt],
    outputRange: [playContentTop, dockTop],
    // Left extends, right clamps: once docked the button goes no further, but
    // while the list is rubber-banded past the top the header keeps moving down
    // and the button has to move with it instead of sitting still.
    extrapolateLeft: 'extend',
    extrapolateRight: 'clamp',
  });
  // Which circle shows: the actions row's own until the bar reaches it, so
  // Android's overscroll stretch takes it along with the row, then the copy
  // over the bar, on the same spot at the switch and whole before
  // the other starts to go (see TrackListView).
  const slotOpacity = scrollY.interpolate({
    inputRange: [behindAt, behindAt + 1],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const dockOpacity = scrollY.interpolate({
    inputRange: [behindAt - 1, behindAt],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // The threshold the listener reads, kept with what it depends on.
  useLayoutEffect(() => {
    behindAtRef.current = behindAt;
    const should = lastOffsetY.current >= behindAt;
    if (should !== overBarRef.current) {
      overBarRef.current = should;
      setOverBar(should);
    }
  }, [behindAt]);

  const { data: fresh, isLoading, isError, refetch } = useQuery({
    queryKey: ['artist', id],
    queryFn: () => getArtist(id),
    enabled: canFetch && !!id,
  });
  // Until it answers, what the list it was opened from already said: the
  // photo and the name are up from the first frame.
  const [preview] = useState(() => {
    const artist = fresh ? undefined : knownArtist(id);
    return artist ? { artist, albums: [] as Album[] } : undefined;
  });
  const data = fresh ?? (isError ? undefined : preview);
  const name = data?.artist.name;

  // The artist's own `coverArt`, not their id, and it is worth the wait for
  // `data`. Navidrome 0.64 stopped treating the two as interchangeable: an
  // artwork id carries a hash of the picture, and only a request that asks for
  // the current hash is answered `immutable`. A bare id gets `no-cache` and is
  // revalidated on every single load. Worse, while the server is still
  // resolving the artwork in the background it answers with a placeholder, and
  // `expo-image` on Android caches by URL without consulting the headers that
  // say not to. Asking by bare id means that grey square is what this screen's
  // colour is taken from, and the URL never changes to shake it off. Until
  // `data` arrives there is nothing to ask for, which is a frame or two of no
  // tint rather than a wrong one.
  const dominant = useDominantColor(
    canFetch && data ? coverArtUrl(data.artist.coverArt ?? id, COVER.thumb) : undefined
  );

  // Keyed by id as well as name, and both are load-bearing. The id is what
  // tells two artists who share a name apart, which is the whole reason it is
  // sent (see `getTopSongs`); keeping only the name in the key would hand the
  // second one the first one's songs out of the cache, whatever the server
  // answered. The name stays because it is what older servers answer by, so a
  // rename has to miss.
  const { data: topSongs } = useQuery({
    queryKey: ['topSongs', id, name],
    queryFn: () => getTopSongs(name!, 20, id),
    enabled: canFetch && !!name,
  });

  const { data: info } = useQuery({
    queryKey: ['artistInfo', id],
    queryFn: () => getArtistInfo(id),
    enabled: canFetch && !!id,
  });

  const { data: appearsOn } = useQuery({
    queryKey: ['appearsOn', id],
    queryFn: () => getAppearsOn(id, name!),
    enabled: canFetch && !!id && !!name,
  });

  // Like in the album: the heart reads from the central favorites list, which
  // does refresh on starring (getArtist's `starred` becomes stale).
  const favArtistIds = useFavoriteIds(canFetch, 'artist');

  if (isLoading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  // Offline, somebody with nothing of theirs on the phone comes back with no
  // name and no records: a blank page whose play button had nothing to play.
  const absent = !!fresh && !fresh.artist.name && fresh.albums.length === 0;
  // A refresh that fails leaves what was already loaded.
  if (!data || absent) {
    return (
      <View style={styles.center}>
        <BackButton />
        <Message
          text={absent ? t('Not available offline') : t("Couldn't load the artist.")}
          onRetry={absent ? undefined : () => refetch()}
        />
      </View>
    );
  }

  const top = topSongs ?? [];
  // The header play button doubles as play/pause when the queue currently
  // playing is this artist's (Spotify-style); otherwise it starts the popular
  // tracks (`isCurrentArtistQueue`).
  // Read out here rather than inside `onPressPlay`: the queue takes a name, and
  // `data` is only known to be there in this scope.
  const artistName = data.artist.name;
  const showPause = isCurrentArtistQueue && isPlaying;
  // Shuffle icon lights up (accent) while this artist's queue is the one playing
  // and it's shuffled — same "reflects the live state" idea as the play button.
  const shuffleActive = isCurrentArtistQueue && playerShuffle;
  const { own: albums, guest: guestAlbums } = splitArtistAlbums(data.albums, appearsOn ?? []);
  const releaseGroups = groupArtistAlbums(albums);
  const headerUri =
    info?.imageUrl ?? coverArtUrl( data.artist.coverArt ?? data.artist.id, COVER.full);

  async function shufflePlay() {
    if (shuffling) return;
    // Shuffle the artist's whole discography (own albums only; "Appears on" is
    // excluded so unrelated tracks don't land in the queue). Falls back to the
    // top tracks when there are no albums to gather.
    // The queue goes in dealt and the shuffle mode is left alone: it used to be
    // turned on here, and the mode is remembered, so it came back on for the
    // next album played from anywhere else.
    if (albums.length === 0) {
      if (top.length === 0) return;
      await playQueue(top, 0, name, `/artist/${id}`, { shuffled: true });
      return;
    }
    setShuffling(true);
    try {
      const songs = await fetchAlbumSongs(albums, false);
      if (!songs || songs.length === 0) return;
      await playQueue(songs, 0, name, `/artist/${id}`, { shuffled: true });
    } finally {
      setShuffling(false);
    }
  }

  /**
   * Fetches the songs of every album in the discography. Not the "Appears on"
   * ones: those albums belong to another artist, and pulling another artist's
   * full album because this one sings on a track is not what was asked. Shared
   * by download, add-to-playlist and shuffle-all.
   */
  async function fetchAlbumSongs(list: typeof albums = albums, whole = true): Promise<Song[] | null> {
    try {
      const { songs, missed } = await songsOfAlbums(list);
      // To play, an album that did not answer is a gap; to keep, it is not.
      if (missed > 0 && whole) throw new Error('albums missing');
      return songs;
    } catch {
      toast(t("Couldn't load albums."));
      return null;
    }
  }

  /**
   * `gatherSongs` wraps the fetch in the download button's `gathering` spinner.
   * It covers ONLY this phase: if it stretched to cover the download, the button
   * would be deaf while downloading and couldn't be stopped.
   */
  async function gatherSongs(list: typeof albums = albums, whole = true) {
    setGathering(true);
    try {
      return await fetchAlbumSongs(list, whole);
    } finally {
      setGathering(false);
    }
  }

  async function addToPlaylist() {
    const songs = await gatherSongs();
    if (songs && songs.length > 0) usePlaylistPicker.getState().open(songs);
  }

  /**
   * ⋯ menu action: play the whole discography in chronological order (earliest
   * album first, undated ones last; track order preserved within each album).
   * The header Play button stays Spotify-like (popular tracks); this is the
   * tucked-away way to hear the catalogue in order (#36). Only reachable when
   * there are albums (the ⋯ button itself is gated on that).
   */
  /** Removes every downloaded song of the discography. The songs come from the
   *  same fetch the download uses, which offline reads the local catalog. */
  async function deleteDiscography() {
    const songs = await gatherSongs();
    if (!songs) return;
    await deleteDownloadsOnDisk(songs.map((s) => s.id));
  }

  async function playDiscography() {
    const chrono = [...albums].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity));
    const songs = await gatherSongs(chrono, false);
    if (songs && songs.length > 0) await playQueue(songs, 0, name, `/artist/${id}`);
  }

  async function startDownload() {
    if (!pending) return;
    await downloadArtist(id, pending, albums, name);
    // Without this notice the download ends silently: the button goes back to
    // its normal icon (here there's no "downloaded" state to show it) and, if
    // everything was already downloaded, `downloadGroup` exits without doing
    // absolutely nothing. If songs remain it means it was stopped, and the
    // store already notifies about that.
    const files = useDownloads.getState().files;
    const left = pending.filter((s) => !files[s.id] && !s.url && !s.localUri);
    if (left.length === 0) toast(t('Downloaded'));
  }

  // Songs are gathered BEFORE asking, not after: so the dialog counts real
  // songs and can estimate the size, like the album and list screens. Counting
  // by `songCount` would have left this screen —the one with the heaviest
  // downloads— as the only one asking blindly.
  async function onDownloadPress() {
    if (gathering) return;
    if (download.status === 'active') {
      setConfirmStop(true);
      return;
    }
    const songs = await gatherSongs();
    if (!songs || songs.length === 0) return;
    setPending(songs);
    setConfirmDownload(true);
  }

  // What the button does, wherever the button currently is: the place in the
  // header and the copy docked under the bar both call this.
  function onPressPlay() {
    if (isCurrentArtistQueue) togglePlay();
    else if (top.length > 0) playQueue(top, 0, artistName, `/artist/${id}`);
    // Nothing popular to play: rather than the button doing nothing at all
    // (#79), it falls back to what the ⋯ menu offers, the discography from the
    // earliest album on. A server that tracks no plays has no popular tracks
    // for anybody, so on those this is the button's normal behaviour and not a
    // corner case.
    else if (albums.length > 0 && !starting) {
      setStarting(true);
      void playDiscography().finally(() => setStarting(false));
    }
  }

  const playGlyph = starting ? (
    <ActivityIndicator size="small" color={colors.onAccent} />
  ) : (
    // Optical centring only for the play triangle; pause is symmetric.
    <Icon name={showPause ? 'pause' : 'play'} size={28} color={colors.onAccent} />
  );

  // The play button over the bar. It follows the place laid out for it in the
  // actions row until it reaches the bar's line, and holds there - half in the
  // bar, half below its lower edge. Drawn after the bar (below), so it is in
  // front of it. Until the bar reaches it, the row's own circle is the one
  // that shows (see `slotOpacity`), with the taps and the screen reader.
  const playOverlay = (
    <Animated.View
      pointerEvents={overBar ? 'auto' : 'none'}
      accessibilityElementsHidden={!overBar}
      importantForAccessibility={overBar ? 'auto' : 'no-hide-descendants'}
      style={[
        styles.playDock,
        { right: spacing.lg, opacity: dockOpacity, transform: [{ translateY: playDockY }] },
      ]}
    >
      <Pressable
        style={styles.playButton}
        accessibilityRole="button"
        accessibilityLabel={showPause ? t('Pause') : t('Play')}
        onPress={onPressPlay}
      >
        {playGlyph}
      </Pressable>
    </Animated.View>
  );

  // The page under its header, in pieces a theme can move and leave out.
  const pieces = {
    popular: top.length > 0 ? (
          <View style={styles.section}>
            {/* "All songs" and not "Show all": what is above is the twenty the
                server thinks are worth hearing first, and what the link opens
                is every song there is. "Show all" beside "Popular" would read
                as all the popular ones. */}
            <Link href={`/artist/songs/${id}`} asChild>
              <Pressable style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderTitle}>{t('Popular')}</Text>
                <Text style={styles.showAll}>{t('All songs')}</Text>
              </Pressable>
            </Link>
            {/* Same horizontal margin as the lists (album/playlist) so the
                rows —and the three-dot button— don't stick to the edge. */}
            <View style={styles.popularRows}>
              {top.slice(0, songsExpanded ? 10 : 5).map((song, i) => (
                <TrackRow
                  key={song.id}
                  song={song}
                  position={i + 1}
                  isCurrent={playing?.id === song.id}
                  showArtwork={showListArtwork}
                  pageArtist={data.artist.name}
                  onPress={() => playQueue(top, i, data.artist.name, `/artist/${id}`)}
                />
              ))}
            </View>
            {top.length > 5 ? (
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                onPress={() => setSongsExpanded((v) => !v)}
              >
                <Text style={styles.bioToggle}>
                  {songsExpanded ? t('Show less') : t('Show more')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null,
    // One shelf per kind of record where the library says what they are,
    // one named shelf where it says they are all the same kind, and the
    // single undivided discography where it says nothing. See
    // `groupArtistAlbums`: it answers with nothing rather than with a
    // heading it cannot stand behind.
    albums: releaseGroups.length > 0 ? (
          releaseGroups.map((g) => (
            <AlbumRow
              key={g.key}
              title={t(RELEASE_GROUP_TITLE[g.key])}
              albums={g.albums}
              href={`/artist/discography/${id}?group=${g.key}`}
            />
          ))
        ) : albums.length > 0 ? (
          <AlbumRow title={t('Discography')} albums={albums} href={`/artist/discography/${id}`} />
        ) : null,
    appearsOn: guestAlbums.length > 0 ? (
          <AlbumRow
            title={t('Appears on')}
            albums={guestAlbums}
            href={`/artist/discography/${id}?section=appears-on`}
          />
        ) : null,
    about: info?.biography ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('About::artist')}</Text>
            <Text style={styles.bio} numberOfLines={bioExpanded ? undefined : 4}>
              {info.biography}
            </Text>
            {info.biography.length > 220 ? (
              <Pressable
                hitSlop={8}
                accessibilityRole="button"
                onPress={() => setBioExpanded((v) => !v)}
              >
                <Text style={styles.bioToggle}>
                  {bioExpanded ? t('Show less') : t('Show more')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null,
    similar: info && info.similarArtists.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('Similar artists')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.row}
            >
              {info.similarArtists.map((a) => (
                <Link key={a.id} href={`/artist/${a.id}`} asChild>
                  <Pressable style={styles.similar}>
                    <Cover uri={coverArtUrl( a.coverArt ?? a.id, COVER.thumb)} size={110} rounded />
                    <Text style={styles.similarName} numberOfLines={1}>
                      {a.name}
                    </Text>
                  </Pressable>
                </Link>
              ))}
            </ScrollView>
          </View>
        ) : null,
  };

  return (
    <View style={styles.root}>
      <View style={{ flex: 1 }}>
      <AnimatedPage
        contentContainerStyle={{ paddingBottom: bottomPad }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          // The listener still runs on this side: a native event is delivered to
          // JS as well, it just no longer has to be for the animation to move.
          useNativeDriver: true,
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const y = e.nativeEvent.contentOffset.y;
            lastOffsetY.current = y;
            const under = y < headerH * 0.6;
            if (under !== photoUnderStatusRef.current) {
              photoUnderStatusRef.current = under;
              setPhotoUnderStatus(under);
            }
            const should = y >= behindAtRef.current;
            if (should !== overBarRef.current) {
              overBarRef.current = should;
              setOverBar(should);
            }
          },
        })}
      >
        {/* The photo runs into the flat background, and over a backdrop that
            has to run into it in turn. */}
        {photo && colors.page === 'transparent' && !lightHero ? (
          <LinearGradient
            pointerEvents="none"
            {...easedFade(colors.background, colors.page)}
            style={[styles.underPhoto, { top: headerH }]}
          />
        ) : null}
        <View style={[styles.headerWrap, { width: screenW, height: headerH }]}>
          {photo ? (
            <>
          {/* The header fills its space, so a photo that isn't the shape of
              the header loses its edges. Rather than trying to hold every
              shape up there, tapping it opens the whole thing, like a cover. */}
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('View image')}
            onPress={() => setPhotoOpen(true)}
          >
            <Animated.View
              style={[
                styles.headerImg,
                { width: screenW, height: headerH, transform: [{ translateY: imgTranslate }] },
              ]}
            >
              {/* The small one from the list it was opened from, already on
                  the phone, until the large one is over it. */}
              {data.artist.coverArt ? (
                <ExpoImage
                  source={{ uri: coverArtUrl(data.artist.coverArt, COVER.card) }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : null}
              <Image source={{ uri: headerUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            </Animated.View>
          </Pressable>
          {/* Both sit on top of the photo and neither is there to be touched:
              without this they take the tap and it never reaches the image. */}
          {/* Dark: the photo runs into the page's black, which it was mostly
              heading towards anyway. Light: running a photo into white turns
              its shadows a milky grey, so the foot of the photo darkens
              instead, the name goes white on it, and the white page starts
              under it with a clean edge. */}
          <LinearGradient
            pointerEvents="none"
            colors={lightHero ? LIGHT_HERO_SHADE.colors : ([transparentOf(colors.background), transparentOf(colors.background), colors.background] as const)}
            locations={lightHero ? LIGHT_HERO_SHADE.locations : undefined}
            style={StyleSheet.absoluteFill}
          />
            </>
          ) : page.header === 'round' ? (
            <Pressable
              style={{ alignSelf: page.align === 'center' ? 'center' : 'flex-start', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
              accessibilityRole="imagebutton"
              accessibilityLabel={t('View image')}
              onPress={() => setPhotoOpen(true)}
            >
              <Cover uri={headerUri} size={roundSize} rounded />
            </Pressable>
          ) : null}
          {/* ...and its top a little too, for the white clock and icons over
              a pale photo. */}
          {lightHero ? (
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0)']}
              style={[styles.topShade, { height: insets.top + BAR_H + spacing.lg }]}
            />
          ) : null}
          <Animated.Text
            pointerEvents="none"
            style={[styles.name, page.align === 'center' && { textAlign: 'center' }, lightHero && styles.nameOnPhoto, { opacity: nameOpacity }]}
            numberOfLines={2}
          >
            {data.artist.name}
          </Animated.Text>
        </View>

        <View style={styles.actions}>
          <FavoriteButton
            id={data.artist.id}
            type="artist"
            starred={favArtistIds ? favArtistIds.has(data.artist.id) : !!data.artist.starred}
            size={30}
          />
          {/* Locally no: what's here is already on the device. Same criteria
              (and same look) as the album and playlist header. */}
          {!offline && albums.length > 0 ? (
            <DownloadButton
              status={download.status}
              progress={download.progress}
              gathering={gathering}
              onPress={onDownloadPress}
            />
          ) : null}
          {albums.length > 0 ? (
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('More options')}
              onPress={() => {
                // Always on the actions: a sheet reopening on the stars because
                // that is where it was left reads as the wrong menu.
                setMenuMode('actions');
                menuRef.current();
              }}
            >
              <Icon name="ellipsis-horizontal" size={26} color={colors.text} />
            </Pressable>
          ) : null}
          {/* Last, so nothing moves to make room: there is no line of text up here. */}
          <DownloadMeta groupKey={`artist:${id}`} style={styles.downloadFigures} short />
          <View style={{ flex: 1 }} />
          {/* Shuffle sits right next to Play, both on the right (Spotify-style). */}
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Shuffle')}
            onPress={shufflePlay}
          >
            {shuffling ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : (
              <>
                <Icon name="shuffle" size={26} color={shuffleActive ? colors.accent : colors.text} />
                <OnDot on={shuffleActive} />
              </>
            )}
          </Pressable>
          {/* What the button does while it is still in the header: laid out
              where it goes, transparent because the circle is drawn above the
              bar (it is always above it now), and taking the taps from there
              down - a dragger that starts on it is the scroll's, as it was. */}
          <Pressable
            style={styles.playSlot}
            collapsable={false}
            accessibilityElementsHidden={overBar}
            importantForAccessibility={overBar ? 'no-hide-descendants' : 'auto'}
            accessibilityRole="button"
            accessibilityLabel={showPause ? t('Pause') : t('Play')}
            onPress={onPressPlay}
          >
            <Animated.View style={[styles.playButton, { opacity: slotOpacity }]}>
              {playGlyph}
            </Animated.View>
          </Pressable>
        </View>

        {page.order.map((p) =>
          page.hidden.includes(p) ? null : <Fragment key={p}>{pieces[p]}</Fragment>,
        )}
      </AnimatedPage>
      </View>

      {/* Fixed bar: the back button always; background + title on collapse. */}
      <View style={[styles.bar, { height: insets.top + BAR_H, paddingTop: insets.top }]}>
        <TopBarBackground color={look().pages === 'theme' ? colors.background : dominant} opacity={barBgOpacity} />
        {/* The same chevron, at the same size, as the album and playlist bars.
            What it keeps of its own is the disc behind it: those screens open
            on a cover of the app's own making, and this one on a photo from
            the server that may be pale, or missing entirely, leaving the way
            out to be guessed at. */}
        {/* White on its own dark disc, in both appearances: the disc is what
            makes it visible over a photo, and it stays there once the bar has
            gone solid. */}
        {lightHero ? (
          // Light theme: the bar goes a pale tint, and a dark disc on it read
          // as a stain. The disc and its white chevron fade out as the bar
          // fills in, and the plain dark chevron of the album and playlist
          // bars fades in on top (it takes the touch all along: a view at
          // opacity 0 still answers it).
          <View style={styles.backSlot}>
            <Animated.View pointerEvents="none" style={[styles.back, StyleSheet.absoluteFill, { opacity: discOpacity }]}>
              <Icon name="chevron-back" size={28} color={colors.onArtwork} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.backPlain, { opacity: barBgOpacity }]}>
              <BackChevron size={28} color={colors.text} label={t('Close')} />
            </Animated.View>
          </View>
        ) : (
          <BackChevron size={28} color={colors.onArtwork} style={styles.back} label={t('Close')} />
        )}
        {/* The play button is wider than the chevron, so the right end takes
            more room than the left leaves: the same extra on the left puts the
            name back in the middle of the screen, and it still stops short of
            the circle rather than running under it. */}
        <Animated.Text
          style={[
            styles.barTitle,
            {
              opacity: barContentOpacity,
              marginLeft: PLAY_SIZE - 28,
              marginRight: PLAY_SIZE + spacing.md,
            },
          ]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {data.artist.name}
        </Animated.Text>
      </View>

      {playOverlay}

      {/* The same URL as the header, not a larger one: it is already on the
          device, so it opens at once instead of downloading the photo twice. */}
      <CoverViewer
        visible={photoOpen}
        uri={headerUri}
        square={false}
        onClose={() => setPhotoOpen(false)}
      />
      <Dialog
        visible={confirmDownload}
        title={t('Download “{name}”?', { name: data.artist.name })}
        message={downloadMsg.message}
        confirmLabel={t('Download')}
        onCancel={() => setConfirmDownload(false)}
        onConfirm={() => {
          setConfirmDownload(false);
          void startDownload();
        }}
      />
      <Dialog
        visible={confirmDeleteDl}
        title={t('Remove download?')}
        message={t('“{name}” will no longer be available offline.', { name: data.artist.name })}
        confirmLabel={t('Remove')}
        destructive
        onCancel={() => setConfirmDeleteDl(false)}
        onConfirm={() => {
          setConfirmDeleteDl(false);
          void deleteDiscography();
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
          cancelDownload(`artist:${id}`);
        }}
      />

      <SheetModal openRef={menuRef}>
        {(close) =>
          menuMode === 'rating' ? (
            <View>
              <Pressable style={styles.action} onPress={() => setMenuMode('actions')}>
                <Icon name="chevron-back" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Rate')}</Text>
              </Pressable>
              <View style={styles.ratingRow}>
                <StarRating
                  kind="artist"
                  id={data.artist.id}
                  rating={data.artist.userRating}
                  size={34}
                  // Written back where the screen reads it from, so the stars
                  // keep what was just set instead of springing back to what
                  // the server said when the page was opened.
                  onRated={(r) =>
                    queryClient.setQueryData<{ artist: Artist; albums: Album[] }>(
                      ['artist', id],
                      (old) =>
                        old ? { ...old, artist: { ...old.artist, userRating: r } } : old,
                    )
                  }
                />
              </View>
            </View>
          ) : (
            <>
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close();
                  void playDiscography();
                }}
              >
                <Icon name="play" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Play discography')}</Text>
              </Pressable>
              {/* The radio is built from the server (similar artists, top
                  songs), so offline it is not offered. */}
              {offline || !radiosEnabled ? null : (
                <Pressable
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                  onPress={() => close(() => router.push(`/artist-radio/${id}`))}
                >
                  <Icon name="radio-outline" size={24} color={colors.text} />
                  <Text style={styles.actionText}>{t('Go to artist radio')}</Text>
                </Pressable>
              )}
              {/* The way back to the one undivided list the discography was
                  before it was split into shelves (#138): the same screen the
                  shelves open, with no kind asked for.

                  It used to appear only where there were shelves to undo,
                  which meant the menu held a different set of things depending
                  on how the artist happened to be tagged. A menu is somewhere
                  you go looking, so it says the same everywhere, and on an
                  artist with one shelf it still opens the whole list rather
                  than the handful of covers the row has room for. Only an
                  artist with no records of their own has nothing to open. */}
              {albums.length > 0 ? (
                <Pressable
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close(() => router.push(`/artist/discography/${id}`));
                }}
                >
                  <Icon name="albums-outline" size={24} color={colors.text} />
                  <Text style={styles.actionText}>{t('All releases')}</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close();
                  void addToPlaylist();
                }}
              >
                <Icon name="add" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Add to a playlist')}</Text>
              </Pressable>
              {canRate ? (
                <Pressable
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                  onPress={() => setMenuMode('rating')}
                >
                  <Icon name="star-outline" size={24} color={colors.text} />
                  <Text style={styles.actionText}>{t('Rate')}</Text>
                </Pressable>
              ) : null}
              {/* Last, because it is the only thing here that takes something
                  away, but not in red: a download comes back with one tap, and
                  red is kept for what does not come back, like deleting a
                  playlist or a station.

                  Clearing a whole discography had no path at all offline, where
                  the download button isn't there — nor online for a partially
                  downloaded artist, since that button only offers to delete once
                  everything is in (#47). */}
              {hasDownloads ? (
                <Pressable
                  style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                  onPress={() => {
                    close();
                    setConfirmDeleteDl(true);
                  }}
                >
                  <Icon name="trash-outline" size={24} color={colors.text} />
                  <Text style={styles.actionText}>{t('Delete downloads')}</Text>
                </Pressable>
              ) : null}
            </>
          )
        }
      </SheetModal>
    </View>
  );
}

/**
 * One of the album rows ("Discography", "Appears on"), capped at ROW_LIMIT
 * cards with its "Show all" header for the rest.
 */
function AlbumRow({ title, albums, href }: { title: string; albums: Album[]; href: string }) {
  const t = useT();
  const { width } = useScreenSize();
  const grid = look().layout.artist.albums === 'grid';
  const cell = Math.floor((width - spacing.lg * 2 - spacing.md) / 2);
  const shown = albums.slice(0, ROW_LIMIT);
  return (
    <View style={styles.section}>
      <Link href={href} asChild>
        <Pressable style={styles.sectionHeader}>
          <Text style={styles.sectionHeaderTitle}>{title}</Text>
          {/* Only when there is something to show that is not already here. The
              row holds up to ROW_LIMIT cards, so a couple of records are all on
              screen and the link led to a page with the same two on it. */}
          {albums.length > 2 ? <Text style={styles.showAll}>{t('Show all')}</Text> : null}
        </Pressable>
      </Link>
      {grid ? (
        <View style={styles.albumGrid}>
          {shown.map((a) => (
            <AlbumCard key={a.id} album={a} width={cell} />
          ))}
        </View>
      ) : (
      <FlatList
        {...listPerf}
        horizontal
        data={shown}
        keyExtractor={(a: Album) => a.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => <AlbumCard album={item} width={CARD_W} />}
      />
      )}
    </View>
  );
}

/** The light theme's shade over the foot of the artist photo: clear for the
 *  top half, then eased (smoothstep) into a dark enough band for white text. */
const LIGHT_HERO_SHADE = (() => {
  const colors: string[] = ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'];
  const locations: number[] = [0, 0.45];
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const k = u * u * (3 - 2 * u);
    colors.push(`rgba(0,0,0,${(0.6 * k).toFixed(3)})`);
    locations.push(0.45 + 0.55 * u);
  }
  return {
    colors: colors as [string, string, ...string[]],
    locations: locations as [number, number, ...number[]],
  };
})();

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.page },
  center: { flex: 1, backgroundColor: colors.page, justifyContent: 'center' },
  // ⋯ menu row (same look as the playlist / media menu).
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.md },
  actionText: { color: colors.text, fontSize: fontSize.md },
  // Same as the song menu's, so the stars sit where they do there.
  ratingRow: { alignItems: 'center', paddingVertical: spacing.sm, marginBottom: spacing.sm },
  underPhoto: { position: 'absolute', left: 0, right: 0, height: 260 },
  headerWrap: { justifyContent: 'flex-end' },
  headerImg: { ...StyleSheet.absoluteFill },
  name: {
    color: colors.text,
    fontSize: fontSize.xxl,
    letterSpacing: tracking.display,
    fontWeight: '500',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  albumGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingHorizontal: spacing.lg },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  nameOnPhoto: {
    color: colors.onArtwork,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  // Same as the album/playlist header, so the button is the same.
  playButton: {
    backgroundColor: colors.accent,
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The place the button takes in the actions row.
  playSlot: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
  },
  // The button over the bar: `right` and the scroll's line come with the
  // render; the top is 0 and the scroll travels in the translateY.
  playDock: {
    position: 'absolute',
    top: 0,
  },
  section: { marginBottom: spacing.xl },
  popularRows: { paddingHorizontal: spacing.lg },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionHeaderTitle: { color: colors.text, fontSize: fontSize.lg, letterSpacing: tracking.heading, fontWeight: '500' },
  showAll: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500' },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    letterSpacing: tracking.heading,
    fontWeight: '500',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  bio: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    lineHeight: 22,
    paddingHorizontal: spacing.lg,
  },
  bioToggle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: '500',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  row: { paddingHorizontal: spacing.lg, gap: spacing.md },
  similar: { width: 110, alignItems: 'center', gap: spacing.xs },
  similarName: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: '500',
    textAlign: 'center',
  },
  backSlot: { width: 36, height: 36 },
  backPlain: { alignItems: 'center', justifyContent: 'center' },
  back: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  barTitle: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '500',
  },
  downloadFigures: { fontSize: fontSize.sm, fontWeight: '500' },
}));
