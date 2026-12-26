/** Full-screen player (modal): cover art, progress and controls. */
import { stationLook, stationOf } from '@/lib/stationLook';
import { albumHref } from '@/lib/albumHref';
import { inkOnArtwork } from '@/lib/artworkColors';
import { playerArtworkLayout } from '@/lib/artworkLayout';
import { useArtworkAnimationAllowed } from '@/hooks/useArtworkMotionAllowed';
import Icon from '@/components/Icon';
import { OnDot } from '@/components/OnDot';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  ReduceMotion,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { CACHED_COVER, COVER, canGoIntoPlaylist, songCoverUrl, star, unstar, type Song } from '@/api/data';
import { episodeHeart, heartedSong, togglePodcastHeart } from '@/api/podcasts';
import { ArtistPlayerCard } from '@/components/ArtistPlayerCard';
import { AudioQualityBadge } from '@/components/AudioQualityBadge';
import { SeekBar } from '@/components/SeekBar';
import { ThemeGround } from '@/components/Backdrop';
import { VinylCover } from '@/components/VinylCover';
import { Cover, coverRadius, useRedrawOnReturn, useSettledSource } from '@/components/Cover';
import {
  AnimatedArtworkBackground,
  AnimatedArtworkView,
  canPlayAnimatedCovers,
} from '@/components/AnimatedArtworkView';
import { ExplicitBadge } from '@/components/ExplicitBadge';
import { FavoriteButton } from '@/components/FavoriteButton';
import { StyledCover } from '@/components/StyledCover';
import { CoverLyrics, LyricsCard } from '@/components/LyricsCard';
import { MarqueeText } from '@/components/MarqueeText';
import { JamCatchUp, JamControl, JamCoverPeople, JamFloats, useJamWaiting } from '@/components/jam/JamPlayer';
import { OutputSheet } from '@/components/OutputSheet';
import { SpeedSheet } from '@/components/SpeedSheet';
import { StarRating } from '@/components/StarRating';
import { StatusBar } from 'expo-status-bar';
import { BleedArtwork } from '@/components/BleedArtwork';
import { useArtworkEdgeColor, useWarmArtworkEdges } from '@/hooks/useArtworkEdgeColor';
import { useAnimatedCover } from '@/hooks/useAnimatedCover';
import { useAnimatedArtwork } from '@/hooks/useAnimatedArtwork';
import { useAudioRoute } from '@/hooks/useAudioRoute';
import { tintForMode, toneOf, useCoverWash, useDominantColor } from '@/hooks/useDominantColor';
import { useFavoriteIds } from '@/hooks/useFavoriteIds';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useLyrics } from '@/hooks/useLyrics';
import { usePlayGlyph } from '@/hooks/usePlayGlyph';
import { useScreenSize } from '@/hooks/useScreenSize';
import { secondsLabel, useT } from '@/i18n';
import { playerOnTop, revealOffset } from '@/lib/playerReveal';
import { artistTargets } from '@/lib/artistNav';
import { routeLook } from '@/lib/audioRouteTypes';
import { formatGroupedDeviceLabel } from '@/lib/format';
import { applyStarChange, resyncFavorites } from '@/lib/favoritesCache';
import { CONTROLS } from '@/theme/advanced';
import { haptic } from '@/lib/haptics';
import { listeners } from '@/lib/jam';
import { SkipPeek } from '@/components/SkipPeek';
import { localHttpAvailable } from '@/lib/localHttp';
import { pushOnce } from '@/lib/pushOnce';
import { pushOrReplace } from '@/lib/pushOrReplace';
import { usePodcastFavoriteIds } from '@/lib/podcastFavorites';
import { getItem, setItem } from '@/lib/storage';
import { requestSearchFocus } from '@/lib/tabOrigin';
import { useArtistPicker } from '@/store/artistPicker';
import { useAuthStore } from '@/store/auth';
import { jamAvailable, jamName, leaderOf, useJam, usePlaying } from '@/store/jam';
import { openJamSheet } from '@/store/jamSheet';
import { useJukebox } from '@/store/jukebox';
import {
  currentSong,
  mixSeedOf,
  peekSkip,
  playingQueued,
  SOURCE_FAVORITES,
  SOURCE_HISTORY,
  useLiveInfo,
  usePlayerStore,
} from '@/store/player';
import { setPlayerLeaving } from '@/store/playerLeaving';
import { usePlaylistPicker } from '@/store/playlistPicker';
import { useSettings, type CoverTapAction, type PlayerButton } from '@/store/settings';
import { useSongMenu } from '@/store/songMenu';
import { useToast } from '@/store/toast';
import { useUpnp } from '@/store/upnp';
import {
  BACKGROUND_TINTS,
  cardEdge,
  colors,
  fontSize,
  hasCustomTheme,
  look,
  partLook,
  radius,
  spacing,
  themed,
  tracking,
  transparentOf,
  useTheme,
  useThemeMode,
} from '@/theme';
import { motion } from '@/theme/motion';

/** Floor: below this the cover stops giving up space and the page scrolls. */
const COVER_MIN = 200;
/**
 * Share of the spare height that goes ABOVE the cover; the rest falls below it,
 * between the artwork and the info block. With few options enabled there is a
 * lot of spare height and it has to go somewhere: piling it all on one side
 * left an obvious hole there, so it gets split. Slightly under half so the
 * cover sits a touch high, which reads better than dead centre.
 */
const COVER_TOP_SHARE = 0.4;
/**
 * The least room between the cover and the rating under it. Above that floor
 * the spare height is shared out evenly between the three gaps the rating
 * makes (over the cover, cover to stars, stars to title), so the stars sit in
 * the middle of what is left instead of hanging off the artwork with a hole
 * under them (#259).
 */
/** How a theme spreads the row of controls. */
const SPREAD = { between: 'space-between', around: 'space-evenly', center: 'center', left: 'flex-start', right: 'flex-end' } as const;

const STARS_GAP_MIN = spacing.md;
/** How far a finger has to travel across the cover to count as a skip. */
const SWIPE_SHARE = 0.25;
const DISMISS_THRESHOLD = 120;
/**
 * What the player measured last time it was open, so the next one can draw the
 * cover at its final size instead of waiting a layout pass for it (#155). None
 * of it belongs to the song; `for` is the screen height it does belong to, and
 * on another one it would size the page for a screen nobody is on (#131).
 */
type PlayerLayout = {
  for: number;
  pageH: number;
  coverH: number;
  coverW: number;
  starsH: number;
};
let lastLayout: PlayerLayout | null = null;
/** Kept across launches too, so the first open of a run is not the one that
 *  waits to measure. Read once, early; a first open that beats it measures. */
const LAYOUT_KEY = 'resonus.playerLayout';
getItem(LAYOUT_KEY)
  .then((raw) => {
    if (!raw || lastLayout) return;
    const v = JSON.parse(raw) as PlayerLayout;
    if ([v.for, v.pageH, v.coverH, v.coverW, v.starsH].every((n) => typeof n === 'number')) {
      lastLayout = v;
    }
  })
  .catch(() => {});
// How much of the lyrics card peeks below the first page (invites swipe).
const LYRICS_PEEK = 56;
/**
 * Up to this much bottom inset is a gesture handle (24), which may sit on the
 * peeking card. Above it are buttons (48), which the card has to clear or
 * they cover its title (#379).
 */
const GESTURE_INSET_MAX = 32;
/**
 * Crossfade between one blurred backdrop and the next. Long on purpose: the
 * background changing is not an event, it is the room's light following the
 * song. Nothing is ever asked to fade while this one is still running (see
 * `useSettledSource`).
 */
const BACKDROP_FADE = 600;
// The still copy of an animated cover, beside the title: the height of the two
// lines of text it stands next to.
const MINI_COVER = 56;

function CircleButton({
  name,
  label,
  onPress,
  color = colors.text,
}: {
  name: keyof typeof Icon.glyphMap;
  label: string;
  color?: string;
  onPress: (e: GestureResponderEvent) => void;
}) {
  return (
    <Pressable
      style={styles.circle}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <Icon name={name} size={22} color={color} />
    </Pressable>
  );
}

/**
 * Position and opacity of a carousel panel (recycled).
 *
 * The 3 panels form an infinite strip: panel `k` is placed at the nearest
 * multiple of 3 screens to the center, so it always stays ≤1.5 screens away
 * and the jump from one end to the other happens off-screen. Everything is
 * calculated on the UI thread from `offset` (which accumulates, never resets),
 * so committing a swipe doesn't move any visible panel: the one that was the
 * neighbor stays centered and only the hidden panel's content changes.
 */
/**
 * The sleep timer's way in, which says when it is on: in the accent, with the
 * minutes left beside it, or with nothing beside it when it waits for the song
 * to end. Its own component so the minute tick repaints this and not the
 * player.
 */
function SleepButton({ onPress, color }: { onPress: () => void; color: string }) {
  const t = useT();
  const endsAt = usePlayerStore((s) => s.sleepEndsAt);
  const atSongEnd = usePlayerStore((s) => s.sleepAtSongEnd);
  const songsLeft = usePlayerStore((s) => s.sleepSongsLeft);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!endsAt) return;
    // The tick only repaints the minutes left: nothing to repaint in background
    // (timers keep running there on iOS), so it runs in the foreground only,
    // repainting at once on return to catch up.
    let id: ReturnType<typeof setInterval> | null = null;
    const disarm = () => {
      if (id) {
        clearInterval(id);
        id = null;
      }
    };
    const arm = () => {
      if (AppState.currentState === 'active' && !id) id = setInterval(tick, 15_000);
    };
    arm();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        tick();
        arm();
      } else disarm();
    });
    return () => {
      disarm();
      sub.remove();
    };
  }, [endsAt]);
  const on = !!endsAt || atSongEnd || songsLeft > 0;
  return (
    <Pressable
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={t('Sleep timer')}
      onPress={onPress}
      style={styles.bottomButton}
    >
      <Icon name="moon-outline" size={look().advanced.player?.buttonSize ?? 26} color={on ? colors.accent : color} />
      <OnDot on={on} />
      {endsAt ? (
        <Text style={styles.speedText}>
          {`${Math.max(1, Math.ceil((endsAt - Date.now()) / 60_000))}′`}
        </Text>
      ) : songsLeft > 1 ? (
        // Songs left rather than minutes: the count is what this timer has.
        // At one, the lit moon alone says "end of this song", as it always did.
        <Text style={styles.speedText}>{`${songsLeft}♪`}</Text>
      ) : null}
    </Pressable>
  );
}

function usePaneStyle(offset: SharedValue<number>, k: number, step: SharedValue<number>) {
  return useAnimatedStyle(() => {
    // A screen's width, and it is a shared value rather than a constant
    // because the screen can be turned while the player is open: read once,
    // the strip would keep parking its neighbours a portrait width away (#131).
    const w = step.value;
    const m = k + 3 * Math.round((-offset.value / w - k) / 3);
    const x = m * w + offset.value;
    return {
      transform: [{ translateX: x }],
      opacity: interpolate(Math.abs(x), [0, w * 0.6], [1, 0.4], Extrapolation.CLAMP),
    };
  });
}

export default function PlayerScreen() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  useSettings((s) => s.appFont); // re-render when font changes
  const router = useRouter();
  const isFocused = useIsFocused();
  const { reveal } = useLocalSearchParams<{ reveal?: string }>();
  // Only a pull out of the mini player places it. A value left over from a
  // pull that never got its player would open this one off the screen: an
  // invisible sheet over the app taking every touch (#324).
  useLayoutEffect(() => {
    if (!reveal) revealOffset.value = -1;
  }, [reveal]);
  useEffect(() => {
    playerOnTop.current = isFocused;
    return () => {
      playerOnTop.current = false;
    };
  }, [isFocused]);
  const song = usePlayerStore(currentSong);
  const live = useLiveInfo(song);
  const source = usePlayerStore((s) => s.source);
  const sourceHref = usePlayerStore((s) => s.sourceHref);
  // Set once playback crosses into what autoplay added on its own: from there
  // the album or the playlist the queue started as is not what is playing.
  const mixSeed = usePlayerStore(mixSeedOf);
  // Set only while what plays is a song someone added to the queue by hand.
  const queuedNow = usePlayerStore(playingQueued);
  const isPlaying = usePlaying();
  const durationSec = usePlayerStore((s) => s.durationSec);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const toggle = usePlayerStore((s) => s.toggle);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  // Holding next or previous shows where it would go, without going.
  const [peek, setPeek] = useState<{ song: Song; dir: 'next' | 'previous' } | null>(null);
  const holdPeek = (dir: 'next' | 'previous') => {
    const target = peekSkip(dir);
    if (!target) return;
    haptic('light');
    setPeek({ song: target, dir });
  };
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const rateSong = usePlayerStore((s) => s.rateSong);
  const speed = usePlayerStore((s) => s.speed);
  const openMenu = useSongMenu((s) => s.open);
  const openArtistPicker = useArtistPicker((s) => s.open);
  const t = useT();
  const lang = useSettings((s) => s.language);
  const showQualityBadge = useSettings((s) => s.showAudioQuality);
  const showRating = useSettings((s) => s.showRating);
  const showAlbumInfo = useSettings((s) => s.showAlbumInfo);
  const showLyricsCard = useSettings((s) => s.showLyricsCard);
  const showArtistCard = useSettings((s) => s.showArtistCard);
  // Ignored on a local profile over a server: there is no heart there, so there
  // is nothing to swap and moving the ⋯ down would just leave the corner empty.
  const swapButtons = useSettings((s) => s.swapPlayerButtons);
  // Only the player honours this: in lists and grids letterboxing every cover
  // would leave each row a different size and look ragged.
  const fitCoverArt = useSettings((s) => s.fitCoverArt);
  const coverTapAction = useSettings((s) => s.coverTapAction);
  const coverDoubleTapAction = useSettings((s) => s.coverDoubleTapAction);
  const marqueeTitles = useSettings((s) => s.marqueeTitles);
  const ownButtons = useSettings((s) => s.playerButtons);
  const themeButtons = look().advanced.player?.buttons;
  const playerButtons: PlayerButton[] = themeButtons ? themeButtons.map((key) => ({ key, enabled: true })) : ownButtons;
  const coverCorners = useSettings((s) => s.coverCorners);
  const coverStyle = useSettings((s) => s.coverStyle);
  const coverStyleMotion = useSettings((s) => s.coverStyleMotion);
  const buttonsLayout = useSettings((s) => s.playerButtonsLayout);
  const spreadButtons = buttonsLayout === 'spread';
  const local = useLocalProfile();
  // The local profile can cast now that the phone serves its own files
  // (`lib/localHttp`), so the only reason left to hide the button there is a
  // build without the native module behind it.
  const canDevices = !local || localHttpAvailable;
  const seekButtonsSec = useSettings((s) => s.seekButtonsSec);
  const serverType = useAuthStore((s) => s.auth?.serverType);
  const hasAccount = useAuthStore((s) => !!s.auth);
  const canJam = useAuthStore((s) => jamAvailable(s.auth, s.offline));
  const jamRole = useJam((s) => s.role);
  const jamCount = useJam((s) => listeners(s.state?.members));
  const jamRemote = useJam((s) => s.remote);
  const jamLeader = useJam((s) => leaderOf(s.state)?.user ?? '');
  const jamPaused = useJam((s) => s.paused);
  const jamWaiting = useJamWaiting();
  const playGlyph = usePlayGlyph(!!jamWaiting);
  // A follower without the controls gets a vote and a way to add instead.
  // Shuffle and repeat belong to whoever leads, whatever the others may do.
  const inOthersJam = useJam((s) => s.role === 'guest');
  const jamHeld = useJam((s) => s.role === 'guest' && s.state?.ctl !== 'all');
  const upnpDevices = useUpnp((s) => s.devices);
  const upnpConnectedDevice = useUpnp((s) =>
    s.connected ? s.devices.find((device) => device.id === s.deviceId) ?? null : null,
  );
  const upnpDevice = useMemo(() => {
    if (!upnpConnectedDevice) return null;
    if (!upnpConnectedDevice.isSonos) return upnpConnectedDevice.name;
    const groupKey = upnpConnectedDevice.groupId ?? upnpConnectedDevice.id;
    const groupName = formatGroupedDeviceLabel(
      upnpDevices
        .filter((device) => device.isSonos && (device.groupId ?? device.id) === groupKey)
        .map((device) => device.name),
    );
    if (groupName) return groupName;
    return upnpConnectedDevice.name;
  }, [upnpConnectedDevice, upnpDevices]);
  const jukeboxActive = useJukebox((s) => s.active);
  const remoteDevice = upnpDevice ?? (jukeboxActive ? t('Server speakers (Jukebox)') : null);
  // Not casting, and only if asked for (#274), the phone's own output when it
  // is worth naming (headphones, the car): its icon on the devices button and
  // its name beside it, the way a cast target shows. The speaker keeps the
  // plain button.
  const showLocalOutput = useSettings((s) => s.showLocalOutput);
  const audioRoute = useAudioRoute();
  const routeShown =
    remoteDevice || !showLocalOutput || !audioRoute ? null : routeLook(audioRoute.kind);
  const localDevice = routeShown ? audioRoute?.name || t(routeShown.fallback) : null;
  const deviceLabel = remoteDevice ?? localDevice;
  const [outputOpen, setOutputOpen] = useState(false);
  // The speed sheet holds its own visibility (see `SheetModal`): opening it
  // repaints the modal and not this screen, which is the whole reason the
  // player's other menus are built this way.
  const openSpeedSheet = useRef<() => void>(() => {});
  // With local lyrics (.lrc/USLT/LRCLIB) offline mode also has lyrics;
  // only radio (direct url) is excluded. Hiding the card (setting) doesn't
  // disable lyrics: tapping cover art still opens the full screen.
  const canLyrics = !song?.url;
  // Stars (setRating) are a Subsonic thing: enabled in Settings and require
  // a non-Jellyfin server account; not applicable to radio (direct url) or
  // the local profile (no account). Offline queues and uploads on reconnect.
  // Read up here because the slot's measurements depend on whether this row
  // exists, and those are settled before the screen is shown.
  const canRate = showRating && hasAccount && serverType !== 'jellyfin' && !song?.url;
  // Whether the lyrics card is wanted for this song at all: a setting, and not
  // a radio. Whether it is actually shown is `showsLyricsCard` below, which
  // also needs there to be lyrics.
  const wantsLyricsCard = canLyrics && showLyricsCard;
  // Same shape for the artist card: an artist to ask about, and the setting on.
  // Whether it draws anything is the card's own question (it needs a
  // biography), and the room below is kept either way, as for the lyrics.
  const wantsArtistCard = !!song?.artistId && showArtistCard;
  // The room below the first page goes by the settings, not by the song: a
  // track with no artist to ask about moved the controls and the bottom row
  // up a peek's worth, for that one track (#259). A station keeps it too,
  // although it has neither card: going from songs to the radio and back
  // moved the whole player the same way (#258).
  const cardRoom = showLyricsCard || showArtistCard;
  /**
   * The heart's state, and it does not ask whether the file is on the phone.
   *
   * That question used to be in here as `!song.localUri || offline`, and it is
   * not the same one: `markUnplayableOffline` stamps `localUri` onto every
   * downloaded song in a list built offline, so a server song wears the mark
   * too, and the queue is saved with it on. Once the network is back the mark
   * stays and `offline` does not, and this went quiet against a song that has a
   * server and a starred list like any other — leaving the heart on whatever
   * `song.starred` said whenever the queue happened to be recorded.
   *
   * Where to fetch a starred list from at all is the hook's own question (it
   * takes the local profile's), so all that is left to ask here is whether
   * there is a song.
   */
  const favIds = useFavoriteIds(!!song);
  // A podcast episode's heart is the device's own, filed in SQLite, so it reads
  // from the podcast favorites rather than the server's starred list.
  const podcastFav = usePodcastFavoriteIds(!!song?.podcastChannelId);

  // The data layer resolves the cover: from the server (online) or from the
  // local index by album (offline). Base64 is no longer stored per song.
  // A radio has no album, but the station may carry its own image (the server
  // holds it, so it's the same one every client shows).
  const playerFullBleed = useSettings((s) => s.playerFullBleed);
  const motionMode = useSettings((s) => s.animatedArtworkMode);
  // Off, the player costs what it always did: the size `warmArtwork` already
  // loaded, and no edge sampling.
  const mayBleed = playerFullBleed || motionMode === 'fullBleed';
  const coverOf = (s?: Song | null) =>
    s ? songCoverUrl(s, mayBleed ? COVER.full : COVER.card) : undefined;
  const cover = coverOf(song);
  // Spotify-style background: gradient from the cover's dominant color
  // (toggle in Settings → Theme). The color transitions smoothly on song
  // change: a flat color is animated and the gradient toward the background is
  // a fixed overlay (same look as animating the gradient, which can't be done).
  const { width: screenW, height: screenH, landscape } = useScreenSize();
  // The shapes of the theme that is on; the app's own when none is.
  const theme = look();
  const playerBackground = useSettings((s) => s.playerBackground);
  const background = theme.playerBack === 'theme' ? 'none' : playerBackground;
  const colorBackground = background === 'color';
  const [headerHeight, setHeaderHeight] = useState(64);
  const bottomEdge = useArtworkEdgeColor(mayBleed ? cover : undefined);
  const topEdge = useArtworkEdgeColor(mayBleed ? cover : undefined, 'top', true);
  const motionAllowed = useArtworkAnimationAllowed();
  // An animated cover (GIF, animated WebP, APNG) can take the whole screen
  // instead of playing inside the square, with a still copy of itself next to
  // the title, when its background mode is selected. A cover only in the image cache
  // (`CACHED_COVER`, offline) is not a URL and would leave the background
  // empty, so it keeps the ordinary layout, where `Cover` knows how to read it.
  const { isAnimated: isAnimatedDetected, onCoverLoad } = useAnimatedCover(cover);
  const animatedCovers = useSettings((s) => s.animatedCovers);
  const animatedImage = animatedCovers && isAnimatedDetected && !!cover && !cover.startsWith(CACHED_COVER);
  // HLS cover clips from the animated-artwork endpoint win over sniffed
  // GIF/WebP: they were asked for, so they are the animated cover when the
  // background option is on — fullscreen video with a still copy by the
  // title, same as the GIF path. With the option off the clip plays inside
  // the square instead.
  // Only a clip this build can play, with clip videos on: otherwise the
  // background drew nothing while the still cover stood aside for it, and
  // the player had no cover at all.
  // Android has no switch for it (an empty server is the same thing), so a
  // value left off there by an older build is not obeyed.
  const animatedCoverVideo = useSettings((s) => s.animatedCoverVideo || Platform.OS !== 'ios');
  const fetchedClips = useAnimatedArtwork(song);
  const animatedClips = animatedCoverVideo && canPlayAnimatedCovers() ? fetchedClips : null;
  const artworkLayout = playerArtworkLayout({
    motionMode, hasMotion: animatedImage || !!animatedClips?.square,
    staticFullBleed: playerFullBleed && look().playerBack === 'app', hasCover: !!cover, landscape,
  });
  const fullBleed = artworkLayout === 'fullBleed';
  const [inlineLyrics, setInlineLyrics] = useState(false);
  const isAnimatedCover = artworkLayout === 'background' && animatedImage;
  // The original background variant uses the square clip. Full bleed fits it
  // inside the artwork frame; cover mode renders it only in the carousel.
  const animatedVideoBackground = artworkLayout !== 'cover' ? animatedClips?.square : null;
  // With the lyrics in place of the cover the header sits on the page's colour.
  const headerInk = fullBleed && !inlineLyrics ? inkOnArtwork(topEdge) : colors.text;
  // The backdrop holds the previous artwork on purpose while the next decodes,
  // so on its own it cannot tell "not decoded yet" from "never will be". Coming
  // back from the background is the second case (see `useRedrawOnReturn`), and
  // here it would be the whole screen wearing another song's colours.
  const backdropRef = useRef<Image>(null);
  // Same story for the full-screen animated cover: coming back from the
  // background the view can claim it drew a picture it is not showing.
  const animatedBgRef = useRef<Image>(null);
  // One cover at a time, and never mid-fade: skipping through a queue is faster
  // than the fade is long, and handing them over as they come is what made the
  // background jump back to the cover you started from.
  const backdropSource = useSettledSource(
    background === 'cover' ? cover : undefined,
    BACKDROP_FADE,
  );
  const backdrop = useRedrawOnReturn(backdropRef, backdropSource.shown);
  const wash = useCoverWash(backdropSource.shown);
  const animatedBg = useRedrawOnReturn(animatedBgRef, isAnimatedCover ? cover : undefined);
  // The full-screen animated cover needs the colour too, whatever the
  // background setting says: the gradient under it fades into that colour.
  // And under the blurred cover: it paints the frames before the picture has
  // decoded, so the screen opens on the cover's colour rather than on grey.
  const coverTint = useDominantColor(
    colorBackground || background === 'cover' || isAnimatedCover || !!animatedVideoBackground ? cover : undefined,
  );
  const lightMode = useThemeMode() === 'light';
  // A station with no logo: the color of its drawing.
  const drawn = cover ? undefined : stationOf(song);
  const dominant = drawn ? tintForMode(stationLook(drawn).body, lightMode ? 'light' : 'dark') : coverTint;
  // Play, the played part of the bar and, on light, the controls: pale with a
  // deep icon on dark, deep with a pale icon on light. Neutral whatever
  // background shade is picked, so they never pick up its hue.
  const tintBase = BACKGROUND_TINTS.neutral.dark.surfaceHighlight;
  const neutralFill = lightMode ? toneOf(tintBase, 0.22, 0.2) : toneOf(tintBase, 0.9, 0.3);
  const neutralInk = lightMode ? toneOf(tintBase, 0.97, 0.2) : toneOf(tintBase, 0.14, 0.3);
  const playFill =
    theme.colors.playButton ??
    (theme.playColor === 'accent' ? colors.accent : theme.playColor === 'text' ? colors.text : neutralFill);
  // An outline and a bare one have nothing behind the icon but the page.
  const hollow = theme.play === 'outline' || theme.play === 'bare';
  const playInk =
    theme.colors.playIcon ??
    (hollow
      ? playFill
      : theme.playColor === 'accent'
        ? colors.onAccent
        : theme.playColor === 'text'
          ? colors.onInverse
          : neutralInk);
  const ink = hasCustomTheme() || !lightMode ? colors.text : toneOf(tintBase, 0.2, 0.2);
  // Under the blurred artwork the flat colour is only seen until the image
  // decodes: the cover's own colour, so the blur fades in over its own hue.
  const targetBg = fullBleed ? bottomEdge : colorBackground || background === 'cover' ? dominant : colors.playerPlain;
  const centred = theme.align === 'center';
  const vinyl = theme.cover === 'vinyl' && !fullBleed;
  const bgColor = useSharedValue(targetBg);
  useEffect(() => {
    // reduceMotion Never: the color fade is part of the look and some devices
    // (battery saver / "reduce motion") would skip it.
    bgColor.value = withTiming(targetBg, { duration: motion.duration.tint, reduceMotion: ReduceMotion.Never });
  }, [targetBg, bgColor]);
  const bgStyle = useAnimatedStyle(() => ({ backgroundColor: bgColor.value }));
  // Same query used by the lyrics card (cached): here only to know if there
  // are lyrics and let the card peek below the first page.
  const { data: lyrics, isLoading: lyricsLoading } = useLyrics(
    canLyrics ? (song ?? undefined) : undefined,
  );
  // The only reason this screen scrolls at all: the room left under the first
  // page and the card itself both read this, and they must stay in step or the
  // player can be dragged for no reason (#107). What does NOT read it is the
  // room kept for the peek, which is `wantsLyricsCard`: see the first page's
  // height below.
  const showsLyricsCard = wantsLyricsCard && !!lyrics;

  // The player is scrollable (like Spotify): the first "page" fills the
  // screen and the lyrics card peeks below. The real height comes from the
  // ScrollView's onLayout, or from the open before this one (`lastLayout`).
  // Only on the very first open of a run is there nothing to go on, and then
  // it is approximated from the safe-area inset: the top one only, since the
  // ScrollView runs to the bottom edge of the screen so the lyrics card does
  // too, and it is the controls that keep clear of the navigation bar (see
  // `styles.bottom` below).
  const insets = useSafeAreaInsets();
  const approxPageH = screenH - insets.top;
  // The card's peek already lies over the navigation bar, so the bar is not
  // kept clear a second time above it: that took the bar's height from the
  // cover with gesture navigation and left the card under the buttons with
  // three-button navigation (#379).
  const peekRoom = LYRICS_PEEK + (insets.bottom > GESTURE_INSET_MAX ? insets.bottom : 0);
  /** What the open before this one measured, if it was on this screen. */
  const remembered = lastLayout?.for === screenH ? lastLayout : null;
  const [pageH, setPageH] = useState(remembered?.pageH ?? 0);
  /**
   * Height left over for the cover once everything else has taken its share.
   * The cover is the ONLY elastic piece of the player: the title, the optional
   * rows (rating, album, quality badge) and the controls all have a fixed
   * height, so with every option enabled they stopped fitting. `coverWrap` is
   * `flex: 1`, so this measurement already discounts whatever is above and
   * below it — including any row added in the future, with no constants to
   * keep in sync.
   */
  /** Where the cover really ends up in its slot: centred there on its side. */
  const [coverY, setCoverY] = useState(0);
  const [coverBoxH, setCoverBoxH] = useState(remembered?.coverH ?? 0);
  /** And how wide it is, which stops being the screen the moment the cover and
   *  the controls sit side by side. */
  const [coverBoxW, setCoverBoxW] = useState(remembered?.coverW ?? 0);
  /** Height of the rating row, measured so it can be subtracted from the slot. */
  const [starsH, setStarsH] = useState(remembered?.starsH ?? 0);
  /** The layout has run, so the numbers above are measured and not remembered.
   *  What is remembered may be wrong, and the cover must not be seen correcting
   *  itself: that is the jump. */
  const [laidOut, setLaidOut] = useState(false);
  // Turned on its side with the player open, all of these are measured again on
  // their own. Clearing them here did it after the new ones had arrived, and
  // the cover stayed pinned to the top.
  // The cover's size and vertical offset both come from the measured slot
  // (`coverBoxH`) and the page height (`pageH`), neither known on the first
  // paint. Rendered eagerly, the cover flashes full-width pinned to the top and
  // then resizes/drops into place once measured — the visible "jump" on open.
  // Keep it hidden until the slot has been measured UNDER THE REAL page height
  // (not the first-paint approximation): revealing on the approximate measure
  // makes the cover settle a few px on screen on a fast reopen. We flip `stable`
  // from the cover slot's onLayout once the ScrollView's real height is known
  // (or right away if the approximation already matched it); a timeout is a
  // safety net so the cover can never stay hidden if the callbacks don't line up.
  //
  // With a remembered layout none of that waiting happens: the cover is drawn
  // from the first frame at the size it had. Hiding it until the layout agreed
  // is what made every open arrive in pieces, the page first and the cover and
  // stars a fifth of a second later. The block under the cover has a fixed
  // height (see the album line and the quality badge), so what was remembered
  // holds for every song on this screen.
  const [coverStable, setCoverStable] = useState(!!remembered);
  const coverAppear = useSharedValue(remembered ? 1 : 0);
  /** The numbers this open started with, to know later whether they held. */
  const startedWith = useRef(remembered);
  /** So the reveal below happens once, whatever moves after it. */
  const revealed = useRef(!!remembered);
  useEffect(() => {
    if (!coverStable || revealed.current) return;
    revealed.current = true;
    // Confirmed what it was drawn at: nothing to reveal, so no fade. The fade
    // is for a size nobody has seen yet.
    const g = startedWith.current;
    const asRemembered =
      !!g && g.pageH === pageH && g.coverH === coverBoxH && g.coverW === coverBoxW && g.starsH === starsH;
    if (asRemembered) coverAppear.set(1);
    else coverAppear.value = withTiming(1, {
        duration: motion.duration.fade,
        reduceMotion: motion.reduceMotion.essential,
      });
  }, [coverStable, pageH, coverBoxH, coverBoxW, starsH, coverAppear]);
  useEffect(() => {
    const id = setTimeout(() => setCoverStable(true), 300);
    /**
     * A timer is no safety net while the app is away: React Native stops
     * firing them in the background, and no layout happens there either, so a
     * player mounted on the way out had nothing left to reveal it. It came
     * back with the artwork at zero opacity and stayed that way, through track
     * changes and all, until the screen was closed and opened again, which
     * mounts it afresh (reported by @ztx-lyghters).
     *
     * Coming back to the foreground is the other moment worth revealing at. By
     * then the measurements this waits for have either happened or are about
     * to, and the jump it exists to prevent belongs to opening the screen, not
     * to returning to an app that was already showing it.
     */
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setCoverStable(true);
    });
    return () => {
      clearTimeout(id);
      sub.remove();
    };
  }, []);
  /**
   * Everything the slot is made of has to be known before any of it is shown,
   * and there are two measurements, not one. The page's real height is the
   * obvious one. The other is the rating row, which starts at zero and is
   * subtracted from the cover: until it has been measured the cover is drawn a
   * row too tall and then shrinks, and the stars under it move up by the
   * difference. That is the jump, and it happens on every open with the rating
   * on, whatever the page height turns out to be.
   */
  useEffect(() => {
    if (laidOut && pageH > 0 && coverBoxH > 0 && (!canRate || starsH > 0)) setCoverStable(true);
  }, [laidOut, pageH, coverBoxH, starsH, canRate]);
  /** Kept for the next open, and only whole: half a layout is a memory that
   *  draws the next one wrong. */
  useEffect(() => {
    if (!laidOut || pageH <= 0 || coverBoxH <= 0 || coverBoxW <= 0) return;
    if (canRate && starsH <= 0) return;
    const next = { for: screenH, pageH, coverH: coverBoxH, coverW: coverBoxW, starsH };
    if (JSON.stringify(next) === JSON.stringify(lastLayout)) return;
    lastLayout = next;
    void setItem(LAYOUT_KEY, JSON.stringify(next));
  }, [laidOut, screenH, pageH, coverBoxH, coverBoxW, starsH, canRate]);
  /**
   * Coming back to the player from the queue or the lyrics screen, which open
   * on top of it as native modals. The player is not unmounted there, so
   * everything it had worked out is still worked out — but Android detaches the
   * screen under a modal, and what came back was a player with no artwork in it
   * and swipes that seemed to do nothing, because the covers were being dragged
   * around invisible. Written straight, with no fade: this cover was already on
   * screen before leaving, so there is nothing to reveal, only to re-assert.
   * The first focus is the screen opening and belongs to the reveal above.
   */
  const wasFocused = useRef(false);
  const wasBlurred = useRef(false);
  useEffect(() => {
    if (!isFocused) {
      // Only after the screen has been focused once: the first focus is this
      // one opening, whenever it arrives, and revealing there would skip the
      // wait that keeps the cover from settling into place.
      if (wasFocused.current) wasBlurred.current = true;
      return;
    }
    const returning = wasFocused.current && wasBlurred.current;
    wasFocused.current = true;
    wasBlurred.current = false;
    if (!returning) return;
    setCoverStable(true);
    coverAppear.set(1);
  }, [isFocused, coverAppear]);
  const coverAppearStyle = useAnimatedStyle(() => ({ opacity: coverAppear.value }));
  // The swipe-to-close gesture should only work when scrolled to the top;
  // otherwise it would steal the gesture when returning from the lyrics card.
  const [atTop, setAtTop] = useState(true);
  /** Scrolled until the cover's top is off the status bar. */
  const [pastCover, setPastCover] = useState(false);
  const pastCoverSV = useSharedValue(false);

  // Cover art swipe: left → next, right → previous. It mirrors the prev/next
  // buttons, which don't wrap: you can't go back before the first track, and
  // forward stops at the last one — except with repeat 'all', which wraps
  // forward (same rule as `nextIndex` in the store). Wrapping backwards was
  // especially bad with autoplay on: from the first track it jumped to the last
  // (a freshly autoplay-added one), stranding the user far from the start (#35).
  const jumpTo = usePlayerStore((s) => s.jumpTo);
  const index = usePlayerStore((s) => s.index);
  const queueLen = usePlayerStore((s) => s.queue.length);
  const canPrev = !jamHeld && queueLen > 1 && index > 0;
  const canNext = !jamHeld && queueLen > 1 && (index < queueLen - 1 || repeat === 'all');
  // Neighbors in the queue, so the carousel can show them when dragging. Absent
  // at the edges (no wrap), so there's nothing to drag toward past the ends.
  // Stable references: only re-renders if the song changes.
  const prevSong = usePlayerStore((s) =>
    s.queue.length > 1 && s.index > 0 ? s.queue[s.index - 1] : undefined,
  );
  const nextSong = usePlayerStore((s) => {
    if (s.queue.length <= 1) return undefined;
    if (s.index < s.queue.length - 1) return s.queue[s.index + 1];
    return s.repeat === 'all' ? s.queue[0] : undefined;
  });
  const prevCover = coverOf(prevSong);
  const nextCover = coverOf(nextSong);
  useWarmArtworkEdges(mayBleed ? nextCover : undefined);
  /**
   * Net committed advances of the carousel: integer mirror of `-offset/W` at
   * rest. It is kept twice on purpose. `spins` is React's, because it decides
   * which song each panel shows; `spinsSV` is the gesture's, and the one all
   * the arithmetic uses.
   *
   * They are the same number, but not at the same time: a swipe reaches React
   * one render later, and a second swipe landing before that render measured
   * its travel from a count one behind. The strip then came to rest a screen
   * away from the song it was showing — the cover of the following track, on
   * every song from then on, while the title and the music were right.
   */
  const [spins, setSpins] = useState(0);
  const spinsSV = useSharedValue(0);
  /** The song about to change was reached by swiping: the strip is there already. */
  const swiped = useRef(false);
  /**
   * Any other change to a neighbour (the buttons, a song ending) moves the
   * strip on as well, at once: its cover is already drawn one panel away.
   * Loading it into the centred panel left a hole there for a few frames.
   */
  const [strip, setStrip] = useState({ id: song?.id, next: nextSong?.id, prev: prevSong?.id, moved: 0 });
  if (strip.id !== song?.id || strip.next !== nextSong?.id || strip.prev !== prevSong?.id) {
    const changed = !!song && strip.id !== song.id;
    const by = !changed || swiped.current ? 0 : song.id === strip.next ? 1 : song.id === strip.prev ? -1 : 0;
    if (changed) swiped.current = false;
    if (by) setSpins((n) => n + by);
    setStrip({ id: song?.id, next: nextSong?.id, prev: prevSong?.id, moved: strip.moved + by });
  }
  const offset = useSharedValue(0);
  const dragBase = useSharedValue(0);
  /**
   * The width the strip of covers travels by, on the UI thread.
   *
   * `offset` counts in screens, so when the screen changes width the strip is
   * resting at a distance that no longer means what it meant: turning the
   * phone left the cover parked off to one side. Both are put back in step
   * here, which is instant and invisible because nothing is moving at the time.
   */
  const stepSV = useSharedValue(screenW);
  useEffect(() => {
    stepSV.value = screenW;
    offset.value = -spinsSV.value * screenW;
  }, [screenW, stepSV, offset, spinsSV]);
  const movedSeen = useRef(0);
  useLayoutEffect(() => {
    const by = strip.moved - movedSeen.current;
    movedSeen.current = strip.moved;
    if (!by) return;
    const to = spinsSV.value + by;
    spinsSV.value = to;
    offset.value = -to * screenW;
  }, [strip.moved, screenW, offset, spinsSV]);
  /**
   * The strip travelled, so the song follows it. Where to is worked out here
   * and not in the gesture: `canNext` and `canPrev` are as old as the closure
   * that captured them, and counting an advance the queue can't make would
   * leave the strip off by a screen just the same. With nowhere to go, the
   * travel is given back instead.
   */
  const commitSwipe = (advance: 1 | -1) => {
    const { queue, index: i, repeat: r } = usePlayerStore.getState();
    const to =
      advance === 1
        ? i < queue.length - 1
          ? i + 1
          : r === 'all' && queue.length > 1
            ? 0
            : -1
        : i > 0
          ? i - 1
          : -1;
    if (to < 0) {
      spinsSV.value -= advance;
      offset.value = withSpring(-spinsSV.value * screenW, { damping: 20, stiffness: 200 });
      return;
    }
    swiped.current = true;
    setSpins((n) => n + advance);
    // A swipe across the cover is ⏭ with a finger, not picking a song out of a
    // list, and it is the very gesture #110 is about: stepping past a track in
    // the car without the room hearing it.
    jumpTo(to, 'skip');
  };
  const coverPan = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-20, 20])
    .onStart(() => {
      dragBase.value = offset.value;
    })
    .onUpdate((e) => {
      // Dragging right reveals the previous track, left reveals the next. Past
      // the first/last track there's nowhere to go: the drag gets friction and
      // is clamped so no (absent) neighbor panel can slide into view.
      const goingPrev = e.translationX > 0;
      const blocked = goingPrev ? !canPrev : !canNext;
      const raw = dragBase.value + (blocked ? e.translationX / 4 : e.translationX);
      const rest = spinsSV.value;
      const min = canNext ? -(rest + 1) * screenW : -rest * screenW;
      const max = canPrev ? -(rest - 1) * screenW : -rest * screenW;
      offset.value = Math.min(max, Math.max(min, raw));
    })
    .onEnd((e) => {
      const swipe = screenW * SWIPE_SHARE;
      const wantNext = canNext && (e.translationX < -swipe || e.velocityX < -600);
      const wantPrev = canPrev && (e.translationX > swipe || e.velocityX > 600);
      const advance = wantNext ? 1 : wantPrev ? -1 : 0;
      const base = spinsSV.value;
      const target = -(base + advance) * screenW;
      if (advance !== 0) {
        // The carousel finishes the travel with the neighbor centered; the
        // track changes at the end. If React lags, it's not noticeable: the
        // centered panel already shows the right cover and the swap happens
        // in the hidden panel.
        offset.value = withTiming(
          target,
          { duration: motion.duration.move, easing: motion.easing.move },
          (finished) => {
            // Counted where the strip actually arrived, and only if it did: a
            // travel cut short by the next swipe never happened.
            if (finished) {
              spinsSV.value = base + advance;
              scheduleOnRN(commitSwipe, advance as 1 | -1);
            }
          },
        );
      } else {
        offset.value = withSpring(target, { damping: 20, stiffness: 200 });
      }
    });
  // Opens while the query is still out; once it answers with nothing, the
  // tap stays put rather than opening an empty screen. Coexists with swipe:
  // tap only wins if there was no drag.
  const canOpenLyrics = !!song && canLyrics && (lyricsLoading || !!lyrics);
  // What tap does based on setting: «inline» shows lyrics in place of the
  // cover (toggle), «screen» opens the full screen, «none» nothing.
  // When the song changes, go back to the cover (each song is tapped separately).
  useEffect(() => {
    setInlineLyrics(false);
  }, [song?.id]);
  /**
   * The heart, from a gesture instead of from the button.
   *
   * The shared list of favourites is written first and the server told after:
   * the heart in the header reads that list, so it turns over with the tap
   * rather than with the round trip, and goes back if the request is refused.
   */
  const toggleFavorite = async () => {
    const current = usePlayerStore.getState();
    const track = currentSong(current);
    if (!track) return;
    // A podcast episode: the device's own SQLite favorite, no server starring.
    if (track.podcastChannelId) {
      const next = !podcastFav.has(track.id);
      haptic('medium');
      try {
        await togglePodcastHeart(track.id, 'episode', track.podcastChannelId);
        useToast.getState().show(next ? t('Added to favorites') : t('Removed from favorites'));
      } catch {
        useToast.getState().show(t("Couldn't complete the action"));
      }
      return;
    }
    const next = !(favIds ? favIds.has(track.id) : !!track.starred);
    haptic('medium');
    applyStarChange('song', track.id, next, track);
    try {
      if (next) await star(track.id);
      else await unstar(track.id);
      useToast.getState().show(next ? t('Added to favorites') : t('Removed from favorites'));
    } catch {
      resyncFavorites();
      useToast.getState().show(t("Couldn't complete the action"));
    }
  };
  /**
   * Every action the cover offers, wherever it was asked for.
   *
   * One tap and two share the list, so this is the one place that knows how to
   * run any of them. Lyrics open immediately and show their loading or empty
   * state until the query returns.
   *
   * Handed to `scheduleOnRN` by name, with the action as its argument: a
   * gesture's `onEnd` is a worklet, and a function written inside one is not
   * something the JS thread can be asked to run.
   */
  const runCoverAction = (action: CoverTapAction) => {
    switch (action) {
      case 'inline':
        if (canOpenLyrics) setInlineLyrics((v) => !v);
        break;
      case 'screen':
        if (canOpenLyrics) pushOnce('/lyrics');
        break;
      case 'playPause':
        toggle();
        break;
      case 'favorite':
        void toggleFavorite();
        break;
      case 'album':
        // On iOS the player modal is replaced (a push out of it would land the
        // album in a sheet); elsewhere it is the guarded push it always was.
        if (song?.albumId) {
          if (Platform.OS === 'ios') pushOrReplace(albumHref(song), 'player');
          else pushOnce(albumHref(song));
        }
        break;
      default:
        break;
    }
  };
  const coverTap = Gesture.Tap()
    .maxDistance(10)
    .onEnd((_e, success) => {
      if (success) scheduleOnRN(runCoverAction, coverTapAction);
    });
  /**
   * Two taps on the cover (#156), for the hand that is not looking at the
   * screen. Triple was asked for as well and is not here: every tap before it
   * would have to wait out the ones that might follow, three taps inside half a
   * second is the hardest thing to hit while walking, and Android already
   * spends it on the magnifier.
   */
  const coverDoubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDistance(10)
    .onEnd((_e, success) => {
      if (success) scheduleOnRN(runCoverAction, coverDoubleTapAction);
    });
  // Only when there is a second action to wait for: `Exclusive` holds the
  // single tap back until the double has been ruled out, and that wait is the
  // whole cost of this. Off, the tap fires as it always has.
  const coverTaps =
    coverDoubleTapAction === 'none' ? coverTap : Gesture.Exclusive(coverDoubleTap, coverTap);
  const coverGesture = Gesture.Race(coverPan, coverTaps);
  const paneStyles = [
    usePaneStyle(offset, 0, stepSV),
    usePaneStyle(offset, 1, stepSV),
    usePaneStyle(offset, 2, stepSV),
  ];
  // Which song (current, next or previous) belongs to each panel based on
  // committed advances; same recycling formula as the UI position.
  const paneRel = (k: number) => k + 3 * Math.round((spins - k) / 3) - spins;

  // Swiping down closes the player (our own gesture: the native modal
  // doesn't support it on Android).
  const transY = useSharedValue(0);
  const closePlayer = () => router.back();
  const dismissPan = Gesture.Pan()
    .enabled(atTop)
    .activeOffsetY(15)
    .failOffsetX([-25, 25])
    .onUpdate((e) => {
      transY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > DISMISS_THRESHOLD || e.velocityY > 800) {
        scheduleOnRN(setPlayerLeaving, true);
        transY.value = withTiming(screenH, { duration: motion.duration.move }, (f) => {
          if (f) scheduleOnRN(closePlayer);
        });
      } else {
        transY.value = withSpring(0, { damping: 20, stiffness: 200 });
      }
    });
  // While it is being pulled up out of the mini player, the finger places it
  // (see `playerReveal`); otherwise its own drag down does.
  // A pull that was let go of ends with the player closing while still held
  // at the bottom; it is released here, once it is off the screen for good.
  useEffect(() => () => {
    revealOffset.value = -1;
    setPlayerLeaving(false);
  }, []);
  const rootStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: revealOffset.value >= 0 ? revealOffset.value : transY.value }],
  }));
  // The full-screen animated cover travels with the content instead of staying
  // pinned to the screen, so scrolling down to the lyrics moves it out of the
  // way. On the UI thread: read off a plain `onScroll` it followed the finger a
  // JS frame late, which is the tearing #154 was about.
  const scrollY = useSharedValue(0);
  const atTopSV = useSharedValue(true);
  const animatedBgStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -scrollY.value }],
  }));
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
    const next = e.contentOffset.y <= 4;
    if (next !== atTopSV.value) {
      atTopSV.value = next;
      // Only on the crossing, not on every frame: this one is a React state,
      // it decides whether the drag-to-dismiss gesture is armed.
      scheduleOnRN(setAtTop, next);
    }
    const past = e.contentOffset.y > headerHeight + screenW * 0.3;
    if (past !== pastCoverSV.value) {
      pastCoverSV.value = past;
      scheduleOnRN(setPastCover, past);
    }
  });

  // If there's no song (e.g. after emptying the queue), close the player. In an
  // effect (not in render) to avoid updating the Stack while painting another
  // component, and only if the player is the visible screen: if the queue
  // screen is on top, let it show its empty state instead of closing it.
  useEffect(() => {
    if (!song && isFocused) router.back();
  }, [song, isFocused, router]);

  if (!song) return null;

  // The central list wins when loaded (refreshes when starred from any
  // screen); `song.starred` from the queue becomes stale, so it only serves
  // as a fallback for local songs or while loading.
  const favorited = heartedSong(song, podcastFav, favIds);
  // The heart writes the device's own SQLite favorite for an episode, so the
  // button is told which show it belongs to.
  const podcastHeart = episodeHeart(song);
  /**
   * What holding the heart does: opens the app's playlist sheet with this song
   *  (#286). Nothing about the favourite happens in a hold, and the sheet is
   *  the one mounted in the root layout, so opening it is a store write and not
   *  a navigation: the player stays where it is with the sheet over it.
   *
   *  A station and a podcast episode are handed nothing: their id names no
   *  track a playlist can name (`canGoIntoPlaylist`), so their heart stays a
   *  tap and a hold does nothing, as it always did.
   */
  const openPlaylistSheet = canGoIntoPlaylist(song)
    ? () => usePlaylistPicker.getState().open([song])
    : undefined;
  // What the header announces, most specific first (#65). A song added by hand
  // is the queue's own, so the queue is what it says, and only for as long as
  // that song plays. A mix that autoplay grew takes over next, since by then
  // the source underneath is the album that ran out. Otherwise it is the source
  // as before: a station says "Stations", the two sentinels are translated, and a
  // queue that never had a source (one recovered from the server) leaves
  // "NOW PLAYING" as it did. A podcast episode is a file, not a station, so it
  // names its show (the source) exactly as an album names its record.
  const sourceLabel = queuedNow
    ? t('Queue')
    : mixSeed
      ? t('Mix of “{name}”', { name: mixSeed.title })
      : !source
        ? null
        : song.url && !song.vod
          ? t('Stations')
          : source === SOURCE_FAVORITES
            ? t('Favorites')
            : source === SOURCE_HISTORY
              ? t('History')
              : source;
  // The header leads wherever it says it is playing from, so while it names the
  // queue it opens the queue. A mix is the one thing with nowhere to go: the
  // songs playing are not in that album, so it stops being a link until the
  // queue goes back into it.
  const canOpenSource = queuedNow || (!!sourceHref && !mixSeed);
  // Artist · Album · Year on a single line, but with two tap targets: the
  // artist name goes to the artist, and «Album · Year» to the album.
  // A radio announcing what it plays takes over both lines, same as it does
  // everywhere else. A stream that announces nothing leaves them as they were:
  // the station's name and "Radio".
  const title = live?.title ?? song.title;
  const artistName = live?.artist ?? song.artist ?? t('Unknown artist');
  // With the two lines above taken by the track, this one is all that is left to
  // say which station it is, so a radio puts its name here and does it whether
  // or not album info is on: this is not album info.
  const albumInfo = live
    ? song.title
    : showAlbumInfo
      ? [song.album, song.year].filter(Boolean).join(' · ')
      : '';
  // Square, capped at the width of the slot it sits in: it only shrinks when
  // the height demands it, so on a tall screen with few options it looks
  // exactly as it did before. The rating row shares the slot, so it comes off
  // the top first. Side by side the slot is half the screen, which is why the
  // cap is measured rather than taken from the screen (#131).
  const coverMax = (landscape ? screenW / 2 : screenW) - spacing.xl * 2;
  const starsBlock = canRate ? starsH + STARS_GAP_MIN : 0;
  const coverSize = coverBoxH
    ? Math.max(COVER_MIN, Math.round((Math.min(coverBoxW || coverMax, coverBoxH - starsBlock) * theme.coverSize) / 100))
    : Math.round((coverMax * theme.coverSize) / 100);
  const coverCorner = coverRadius(coverCorners, coverSize);
  // Left-over height once the cover and the stars have taken their share, split
  // between the two sides. Padding doesn't feed back into the measurement: the
  // slot's height comes from `flex: 1`, not from its contents.
  const coverSlack = Math.max(0, coverBoxH - coverSize - starsBlock);
  // With the rating the spare height goes in three equal parts, so what the
  // eye sees above the cover, under it and under the stars is the same. The
  // first already has the top bar's padding and the slot's own margin in it,
  // and the second the stars' floor. Without the rating, the old split.
  const aboveCover = spacing.md + spacing.lg;
  const evenGap = (coverSlack + aboveCover + STARS_GAP_MIN) / 3;
  const coverTopPad = canRate
    ? Math.round(Math.max(0, evenGap - aboveCover))
    : Math.round(coverSlack * COVER_TOP_SHARE);
  const starsGap = canRate ? Math.round(Math.max(STARS_GAP_MIN, evenGap)) : 0;
  const duration = durationSec || song.duration || 0;
  const repeatActive = repeat !== 'off';
  /**
   * The speed button, off by default and turned on in Settings › Player.
   *
   * It shows up uninvited in one case: a speed that is not 1. Somebody who
   * turns the button off while a record is playing at three quarters would
   * otherwise be left with no way back to normal, and nothing on screen saying
   * why the music sounds like that.
   *
   * Both cases still need the speed to be able to do anything: a station
   * arrives in real time and a renderer plays at its own pace, so there is
   * nothing to offer while either is what is playing. A podcast episode is a
   * file behind a URL, not a station (`vod`).
   */
  const canSpeed = (!song.url || song.vod) && !remoteDevice;
  // The ⋯ menu always leads to the queue, and to devices and speed when their
  // buttons are hidden (#248): the devices button also shows while casting,
  // and the speed button while not at 1×, and then it is there.
  const buttonOn = (key: string) => playerButtons.some((b) => b.key === key && b.enabled);
  const menuOptions = () => ({
    // Lyrics like devices and speed: in the menu when its button is not on screen.
    showLyrics: canOpenLyrics && !buttonOn('lyrics'),
    queue: true,
    devices: !buttonOn('devices') && canDevices && !remoteDevice ? () => setOutputOpen(true) : undefined,
    speed: !buttonOn('speed') && canSpeed && speed === 1 ? () => openSpeedSheet.current() : undefined,
  });

  /** One button of the bottom row, or nothing when it is hidden. */
  const buttonSize = theme.advanced.player?.buttonSize ?? 26;
  const bottomButton = ({ key, enabled }: { key: string; enabled: boolean }) => {
    switch (key) {
      case 'devices':
        // Connected to a remote device it's always shown: it's the
        // only way to disconnect the cast. Never disabled any more:
        // downloads cast from the phone, so offline there is
        // something to send, and going offline mid-cast used to
        // leave the way out barred.
        return (enabled && canDevices) || remoteDevice ? (
          <Pressable
            key={key}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Devices')}
            onPress={() => setOutputOpen(true)}
            style={styles.deviceRow}
          >
            <Icon
              name={routeShown?.icon ?? 'laptop-outline'}
              size={buttonSize}
              color={deviceLabel ? colors.accent : ink}
            />
            {deviceLabel ? (
              <Text style={[styles.deviceName, { color: colors.accent }]} numberOfLines={1}>
                {deviceLabel}
              </Text>
            ) : null}
          </Pressable>
        ) : null;
      case 'lyrics':
        return enabled ? (
          <Pressable
            key={key}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Lyrics')}
            disabled={!canOpenLyrics}
            onPress={() => pushOnce('/lyrics')}
            style={[styles.bottomButton, !canOpenLyrics && styles.bottomButtonOff]}
          >
            <Icon name="mic-outline" size={buttonSize} color={ink} />
          </Pressable>
        ) : null;
      case 'speed':
        // Also while hidden, as long as the speed is not 1×: a mode
        // that is on has to be seen to be turned off.
        return enabled || speed !== 1 ? (
          <Pressable
            key={key}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Playback speed')}
            disabled={!canSpeed}
            onPress={() => openSpeedSheet.current()}
            style={[styles.bottomButton, !canSpeed && styles.bottomButtonOff]}
          >
            <Icon
              name="speedometer-outline"
              size={buttonSize}
              color={speed === 1 ? ink : colors.accent}
            />
            {/* The number only once it says something, in the accent
                like the device name beside its own icon. */}
            {speed === 1 ? null : <Text style={styles.speedText}>{`${speed}×`}</Text>}
          </Pressable>
        ) : null;
      case 'sleep':
        return enabled ? (
          <SleepButton
            key={key}
            color={ink}
            onPress={() => openMenu(song, undefined, { ...menuOptions(), sleep: true })}
          />
        ) : null;
      case 'jam':
        // Always there while in one: it is the way to the others, and out.
        return (enabled && canJam) || jamRole !== 'off' ? (
          <Pressable
            key={key}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Jam')}
            onPress={openJamSheet}
            style={styles.bottomButton}
          >
            <Icon name="people-outline" size={buttonSize} color={jamRole === 'off' ? ink : colors.accent} />
            <OnDot on={jamRole !== 'off'} />
          </Pressable>
        ) : null;
      case 'queue':
        return enabled ? (
          <Pressable
            key={key}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('View queue')}
            onPress={() => pushOnce('/queue')}
            style={styles.bottomButton}
          >
            <Icon name="layers-outline" size={buttonSize} color={ink} />
          </Pressable>
        ) : null;
    }
    return null;
  };
  // Devices on the left and the rest on the right (#259), when there is a
  // devices button to put there: without one the row is grouped as before.
  const devicesShown = buttonOn('devices') && canDevices ? true : !!remoteDevice;
  const splitRow = buttonsLayout === 'split' && devicesShown;

  const fine = theme.advanced.player;
  const skipSize = fine?.skipSize ?? 34;
  const smallSize = fine?.smallSize ?? 26;
  const playShare = (fine?.playSize ?? 72) / 72;
  // Each one by its name, for a theme to choose which and in what order.
  const control = {
    shuffle: (
      <Pressable
              key="shuffle"
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('Shuffle')}
                  onPress={toggleShuffle}
                  disabled={inOthersJam}
                  style={inOthersJam && { opacity: 0.35 }}
                >
                  <Icon
                    name="shuffle"
                    size={smallSize}
                    color={shuffle ? colors.accent : ink}
                  />
                  <OnDot on={shuffle} />
                </Pressable>
    ),
    previous: (
      <Pressable
              key="previous"
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('Previous')}
                  onPress={previous}
                  onLongPress={() => holdPeek('previous')}
                  delayLongPress={300}
                  onPressOut={() => setPeek(null)}
                >
                  <Icon name="play-skip-back" size={skipSize} color={ink} />
                </Pressable>
    ),
    back: seekButtonsSec > 0 ? (
      <Pressable
              key="back"
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('Back {count}', { count: secondsLabel(seekButtonsSec, lang) })}
                onPress={() =>
                  seekTo(
                    Math.max(0, usePlayerStore.getState().positionSec - seekButtonsSec),
                  )
                }
              >
                <MaterialIcons
                  name={`replay-${seekButtonsSec}` as 'replay-10'}
                  size={28}
                  color={ink}
                />
              </Pressable>
    ) : null,
    play: (
      <Pressable
              key="play"
              style={[
                styles.playButton,
                { backgroundColor: hollow ? 'transparent' : playFill },
                playShare !== 1 && { width: 72 * playShare, height: 72 * playShare },
                theme.play === 'square' && { borderRadius: radius.md },
                theme.play === 'pill' && { width: 104 * playShare },
                theme.play === 'outline' && { borderRadius: radius.lg, borderWidth: Math.max(2, theme.border), borderColor: playFill },
                hasCustomTheme() && theme.play !== 'bare' && theme.border >= 2 && { borderWidth: theme.border, borderColor: cardEdge().borderColor },
                hasCustomTheme() && !hollow && { boxShadow: cardEdge().boxShadow },
                partLook('play'),
              ]}
              accessibilityRole="button"
              accessibilityLabel={isPlaying ? t('Pause') : t('Play')}
              onPress={() => {
                playGlyph.release();
                toggle();
              }}
               // Real stop: stops and clears queue, mini player and
               // notification. No need to close the player manually: the
               // "no song" effect already closes it, and the Undo toast stays
               // on the screen underneath.
              onLongPress={() => {
                haptic('medium');
                void usePlayerStore
                  .getState()
                  .stopAndClear()
                  .then((undo) => {
                    if (!undo) return;
                    useToast.getState().show(t('Playback stopped'), { label: t('Undo'), run: undo });
                  });
              }}
            >
              {/* Phosphor's play triangle is not centred in its own box: it is
                  drawn from 256 to 960 of a 1024-unit em, so the tip almost
                  touches the right edge while the base sits a quarter of the
                  way in. Centred as it comes, the icon still reads as pushed
                  right, so the box itself moves left - padding on the right,
                  the only side with room to take it. */}
              {playGlyph.glyph === 'spinner' ? (
                <ActivityIndicator size="small" color={playInk} />
              ) : (
                <Icon
                  name={playGlyph.glyph}
                  size={(theme.play === 'bare' ? 52 : 34) * playShare}
                  color={playInk}
                  style={playGlyph.glyph === 'play' && { paddingRight: 4.5 }}
                />
              )}
            </Pressable>
    ),
    forward: seekButtonsSec > 0 ? (
      <Pressable
              key="forward"
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('Forward {count}', { count: secondsLabel(seekButtonsSec, lang) })}
                onPress={() =>
                  // Cap before the end: skipping past didJustFinish manually
                  // would leave auto-advance without triggering.
                  seekTo(
                    duration > 0
                      ? Math.min(duration - 1, usePlayerStore.getState().positionSec + seekButtonsSec)
                      : usePlayerStore.getState().positionSec + seekButtonsSec,
                  )
                }
              >
                <MaterialIcons
                  name={`forward-${seekButtonsSec}` as 'forward-10'}
                  size={28}
                  color={ink}
                />
              </Pressable>
    ) : null,
    next: (
      <Pressable
              key="next"
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('Next')}
                  onPress={next}
                  onLongPress={() => holdPeek('next')}
                  delayLongPress={300}
                  onPressOut={() => setPeek(null)}
                >
                  <Icon name="play-skip-forward" size={skipSize} color={ink} />
                </Pressable>
    ),
    repeat: (
      <Pressable
              key="repeat"
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('Repeat')}
                  onPress={cycleRepeat}
                  disabled={inOthersJam}
                  style={inOthersJam && { opacity: 0.35 }}
                >
                  <Icon
                    name={repeat === 'one' ? 'repeat-outline' : 'repeat'}
                    size={smallSize}
                    color={repeatActive ? colors.accent : ink}
                  />
                  <OnDot on={repeatActive} />
                </Pressable>
    ),
  };

  // The page's pieces but the cover, which has a slot of its own. A theme can
  // move them, and what it puts before the cover goes over it.
  const piece = {
    title: (
      <Fragment key="title">
          <View style={styles.meta}>
            {/* With the cover on the wall behind, a still copy of it sits by
                the title, the height of the two lines of text. */}
            {artworkLayout === 'background' && (isAnimatedCover || animatedVideoBackground) && cover ? (
              <Cover
                uri={cover}
                size={MINI_COVER}
                contentFit={fitCoverArt ? 'contain' : 'cover'}
                transition={0}
                autoplay={false}
                station={stationOf(song)}
              />
            ) : null}
            {/* As wide as the heart on the other side, or the middle is not. */}
            {centred ? <View style={styles.balance} /> : null}
            <View style={[{ flex: 1 }, centred && styles.centred]}>
              {song.albumId ? (
                <Pressable
                  style={[styles.tapText, centred && styles.tapCentred]}
                  hitSlop={6}
                  onPress={() => pushOrReplace(albumHref(song), 'player')}
                >
                  <MarqueeText text={title} style={[styles.title, !!fine?.titleSize && { fontSize: fine.titleSize }]} enabled={marqueeTitles} />
                </Pressable>
              ) : (
                <MarqueeText text={title} style={[styles.title, !!fine?.titleSize && { fontSize: fine.titleSize }]} enabled={marqueeTitles} />
              )}
              {(() => {
                const targets = artistTargets(song);
                const goArtist =
                  targets.length === 0
                    ? undefined
                    : () =>
                        targets.length > 1
                          ? openArtistPicker(targets)
                          : pushOrReplace(`/artist/${targets[0].id}`, 'player');
                const goAlbum = song.albumId
                  ? () => pushOrReplace(albumHref(song), 'player')
                  : undefined;
                return (
                  <>
                    {/* The badge sits beside the artist and not the title: the
                        title is a marquee, and anything sharing a row with it
                        would be dragged along by the scroll. */}
                    <View style={styles.artistRow}>
                      <ExplicitBadge status={song.explicitStatus} />
                      <Text
                        style={[styles.artist, !!fine?.artistSize && { fontSize: fine.artistSize }]}
                        numberOfLines={1}
                        onPress={goArtist}
                        suppressHighlighting
                      >
                        {artistName}
                      </Text>
                    </View>
                    {/* Its own line: next to the artist the two ran together and
                        the album was hard to pick out. It scrolls like the
                        title does, since the year sits at the end of it and a
                        long album name was all anyone ever saw (#183). */}
                    {/* Kept, empty, for a song with neither album nor year: the
                        cover takes what the block leaves, and a line that came
                        and went per song resized it on the skip. */}
                    {albumInfo ? (
                      goAlbum ? (
                        <Pressable style={[styles.albumLine, centred && styles.tapCentred]} hitSlop={6} onPress={goAlbum}>
                          <MarqueeText
                            text={albumInfo}
                            style={styles.album}
                            enabled={marqueeTitles}
                          />
                        </Pressable>
                      ) : (
                        <View style={[styles.albumLine, centred && styles.tapCentred]}>
                          <MarqueeText
                            text={albumInfo}
                            style={styles.album}
                            enabled={marqueeTitles}
                          />
                        </View>
                      )
                    ) : showAlbumInfo ? (
                      <View style={[styles.albumLine, centred && styles.tapCentred]}>
                        <Text style={styles.album}>{'\u00A0'}</Text>
                      </View>
                    ) : null}
                  </>
                );
              })()}
            </View>
            {swapButtons ? (
              <CircleButton
                name="ellipsis-horizontal"
                label={t('More options')}
                onPress={() => openMenu(song, undefined, menuOptions())}
              />
            ) : theme.layout.hide.includes('playerHeart') ? (
              <View style={styles.balance} />
            ) : (
              <FavoriteButton
                id={song.id}
                starred={favorited}
                podcast={podcastHeart}
                size={26}
                hold={openPlaylistSheet}
              />
            )}
          </View>
          {showQualityBadge ? (
            <View style={styles.subInfo}>
              <AudioQualityBadge song={song} />
            </View>
          ) : null}
      </Fragment>
    ),
    // Its own component so a position tick does not repaint this one, which is
    // large: cover, gradient, quality badge, controls, queue sheet (#50). The
    // seek buttons read the position when they are pressed instead of
    // subscribing to it.
    progress: (
      <Fragment key="progress">
          <SeekBar duration={duration} style={styles.progress} tint={playFill} />
      </Fragment>
    ),
    // Lifted while the card is up, which sits over the seek bar.
    controls: (
      <Fragment key="controls">
          <View
            style={[
              styles.controls,
              fine?.spread && { justifyContent: SPREAD[fine.spread] },
              fine?.gap !== undefined && { gap: fine.gap },
              peek && styles.controlsOver,
            ]}
          >
            {peek ? <SkipPeek key={`${peek.dir}:${peek.song.id}`} song={peek.song} dir={peek.dir} /> : null}
            {jamHeld ? (
              <>
                <JamControl icon="heart" label={t('Vote')} color={ink} onPress={() => pushOnce('/queue')} />
                {control.play}
                <JamControl
                icon="add"
                label={t('Add song')}
                color={ink}
                onPress={() => {
                  requestSearchFocus();
                  router.back();
                  router.navigate('/search');
                }}
              />
              </>
            ) : (
              (fine?.controls ?? CONTROLS).map((name) => control[name])
            )}
          </View>
      </Fragment>
    ),
    // Grouped in the middle, each one where it always is: one that cannot do
    // anything for this song is dimmed rather than taken out, so the others do
    // not move from song to song.
    buttons: (
      <Fragment key="buttons">
          <View
            style={[
              styles.bottomRow,
              (spreadButtons || splitRow) && styles.bottomRowSpread,
              // Set a little apart from the controls, in the room the padding
              // below gave up.
              { marginTop: cardRoom ? spacing.lg : spacing.xl },
            ]}
          >
            {splitRow ? (
              <>
                {bottomButton({ key: 'devices', enabled: true })}
                <View style={styles.bottomRight}>
                  {playerButtons.filter((b) => b.key !== 'devices').map(bottomButton)}
                </View>
              </>
            ) : (
              playerButtons.map(bottomButton)
            )}
          </View>
      </Fragment>
    ),
  };
  const shownPieces = theme.order.filter((p) => p === 'cover' || !theme.hidden.includes(p));
  const coverAt = shownPieces.indexOf('cover');
  const draw = (list: typeof shownPieces) => list.map((p) => (p === 'cover' ? null : piece[p]));
  // On its side the cover has its own column and the rest are all in the other.
  const above = landscape ? [] : shownPieces.slice(0, coverAt);
  const below = landscape ? shownPieces : shownPieces.slice(coverAt + 1);

  return (
    <GestureDetector gesture={dismissPan}>
      <Animated.View style={[styles.root, rootStyle]}>
        {/* Only while the cover is what the status bar sits on: scrolled down
            to the lyrics, or under another screen, the page's own applies. */}
        {fullBleed && !inlineLyrics && !pastCover && isFocused ? (
          <StatusBar style={headerInk === '#171717' ? 'dark' : 'light'} />
        ) : null}
        {fullBleed ? (
          // Match the cover gradient's endpoint in the same React render.
          // A separately animated base can retain its old shade on return
          // from the background, exposing a hard edge below the artwork.
          <View style={[StyleSheet.absoluteFill, { backgroundColor: bottomEdge }]} />
        ) : (
          <Animated.View style={[StyleSheet.absoluteFill, bgStyle]} />
        )}
        {theme.playerBack === 'theme' && !theme.colors.player && !fullBleed ? <ThemeGround /> : null}
        {fullBleed && !inlineLyrics ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, animatedBgStyle]}>
            <View style={{ height: insets.top + headerHeight, backgroundColor: topEdge }} />
            {/* The next cover, decoded before its turn as the carousel does, so
                a skip does not go through an empty frame. */}
            {nextCover && nextCover !== cover ? (
              <Cover uri={nextCover} size={screenW} contentFit={fitCoverArt ? 'contain' : 'cover'} transition={0} autoplay={false}
                style={styles.nextBleed} />
            ) : null}
            <BleedArtwork uri={cover} width={screenW} coverHeight={screenW} color={bottomEdge}
              // On a short screen the title starts before the picture ends.
              height={coverBoxH > 0 ? Math.min(screenW, coverBoxH) : screenW}
              topColor={topEdge} contentFit={fitCoverArt ? 'contain' : 'cover'} video={animatedVideoBackground} autoplay={animatedCovers} onAnimatedDetected={onCoverLoad} />
          </Animated.View>
        ) : animatedVideoBackground && cover ? (
          /* The endpoint clip itself, unblurred, over the whole screen. */
          <Animated.View style={[StyleSheet.absoluteFill, animatedBgStyle]}>
            <AnimatedArtworkBackground key={animatedVideoBackground} square={animatedVideoBackground} fallbackUri={cover} />
            {/* Its bottom edge fades into the cover's own colour, so the
                picture ends somewhere instead of being cut off. Inside the
                same wrapper: it has to travel with it. */}
            <LinearGradient
              colors={[transparentOf(dominant), dominant]}
              style={StyleSheet.absoluteFill}
              locations={[0.7, 1]}
            />
          </Animated.View>
        ) : isAnimatedCover && cover ? (
          /* The animated cover itself, unblurred, over the whole screen. */
          <Animated.View style={[StyleSheet.absoluteFill, animatedBgStyle]}>
            <Image
              key={animatedBg.nonce}
              ref={animatedBgRef}
              source={{ uri: cover }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={BACKDROP_FADE}
              autoplay={motionAllowed}
              onDisplay={animatedBg.onDisplay}
            />
            {/* Its bottom edge fades into the cover's own colour, so the
                picture ends somewhere instead of being cut off. Inside the
                same wrapper: it has to travel with it. */}
            <LinearGradient
              colors={[transparentOf(dominant), dominant]}
              style={StyleSheet.absoluteFill}
              locations={[0.7, 1]}
            />
          </Animated.View>
        ) : background === 'cover' && backdropSource.shown ? (
          <>
            {/* The artwork itself, blurred, filling the screen. No
                `recyclingKey`: it blanks the view the moment the song changes,
                which is what put a black frame between one cover and the next.
                Left alone, the previous one stays up until the new one has
                decoded and the transition dissolves between the two. */}
            <Image
              key={backdrop.nonce}
              ref={backdropRef}
              source={{ uri: backdropSource.shown }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              blurRadius={60}
              transition={BACKDROP_FADE}
              autoplay={false}
              onDisplay={() => {
                backdrop.onDisplay();
                backdropSource.onDisplay();
              }}
            />
            {/* Wash: blurring alone doesn't guarantee contrast — a busy cover
                would swallow the text. It darkens under the dark appearance
                and lightens under the light one, since what has to survive it
                is the page's own text colour either way. */}
            <View style={[styles.coverScrim, { backgroundColor: wash }]} />
          </>
        ) : null}
        {/* Only the lower half, where the controls are: the top is left to
            the cover's colour. */}
        <LinearGradient
          colors={fullBleed ? [transparentOf(bottomEdge), bottomEdge] : [colors.background + '00', colors.background + 'B3']}
          locations={[0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
        {/* Insets from JS, not a native `SafeAreaView`: that one pads a frame
            late, and the page measured in that frame overwrote the remembered
            layout, so a pulled-up player was seen settling in three steps. */}
        <View
          style={[
            styles.safe,
            { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
          ]}
        >
        <Animated.ScrollView
          style={{ flex: 1 }}
          // Keeps the lyrics card clear of the navigation bar, and only then:
          // with no card below it the first page is the whole content and it is
          // shorter than the screen, so this padding was pure overflow and the
          // player scrolled by that much for nothing (#107).
          contentContainerStyle={
            showsLyricsCard || wantsArtistCard
              ? // The cards carry no bottom margin of their own, so the last one
                // gets its air from here.
                { paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.xl }
              : undefined
          }
          // Only the measurement. Whether the slot is ready to be shown is
          // decided in one place above, since it takes more than this one
          // number: revealing from here, as soon as the approximation turned
          // out to be right, is what let the stars appear before they had been
          // measured and then move.
          onLayout={(e) => {
            setPageH(e.nativeEvent.layout.height);
            setLaidOut(true);
          }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
        <View
          style={{
            // The peek's room is kept for every song that could have lyrics, not
            // only for the ones that turn out to have them (`showsLyricsCard`).
            // Tying it to the actual lyrics moved the whole player: skipping
            // through a queue where some songs have lyrics and some don't, the
            // cover resized and the title, the slider and the controls slid up
            // and down a peek's worth on every track. Everything is at the same
            // height now, whoever is playing.
            //
            // The cost is the strip of empty background under a song with no
            // lyrics. That is the same trade as before, taken the other way: the
            // gap is quiet, the layout jumping on every skip is not. A radio,
            // with no lyrics ever, keeps the room as well (`cardRoom`).
            height:
              (pageH || approxPageH) - (cardRoom ? peekRoom : 0),
          }}
        >
        <View style={styles.topBar} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
          <CircleButton color={headerInk} name="chevron-down" label={t('Close')} onPress={() => router.back()} />
          <Pressable
            style={styles.topTitleWrap}
            disabled={!canOpenSource && jamRole === 'off'}
            accessibilityRole={canOpenSource || jamRole !== 'off' ? 'button' : undefined}
            onPress={() => {
              if (jamRole !== 'off') return openJamSheet();
              if (!canOpenSource) return;
              // The queue goes on top of the player, like its own button does:
              // you are looking at where this song sits, not leaving for
              // another screen. Anywhere else replaces the player, since the
              // album or the playlist is somewhere to stay.
              if (queuedNow) {
                pushOnce('/queue');
                return;
              }
              router.back();
              router.navigate(sourceHref as never);
            }}
          >
            {jamRole !== 'off' ? (
              <>
                <Text style={[styles.topLabel, { color: headerInk }]} numberOfLines={1}>
                  {(jamRole === 'lead' ? t('Your Jam') : t("{name}'s Jam", { name: jamName(jamLeader) })).toUpperCase()}
                </Text>
                <Text style={[styles.topSource, { color: headerInk }]} numberOfLines={1}>
                  {jamWaiting ?? (jamRemote ? t('No sound on this phone') : t('{count} listening', { count: jamCount }))}
                </Text>
              </>
            ) : theme.layout.hide.includes('playerSource') ? null : sourceLabel ? (
              <>
                <Text style={[styles.topLabel, { color: headerInk }]}>{t('PLAYING FROM')}</Text>
                <Text style={[styles.topSource, { color: headerInk }]} numberOfLines={1}>
                  {sourceLabel}
                </Text>
              </>
            ) : (
              <Text style={[styles.topTitle, { color: headerInk }]}>{t('NOW PLAYING')}</Text>
            )}
          </Pressable>
          {/* Both of these used to sit behind `song.localUri && !offline`, meant
              to read as "the phone's own library, which has no server to favourite
              against or open a menu on". It never read as that. `markUnplayableOffline`
              puts `localUri` on every downloaded song in a list built offline, so a
              server song carries it too and the queue is saved with it on; that is
              what the `&& !offline` was patched in for when the ⋯ went missing
              offline. What it left is the same thing the other way round: a queue
              built offline, the network back, `offline` false and the mark still
              there — and then the corner button and the one under the title both
              disappear, together, for as long as those songs are queued. Nothing
              takes the mark off, so closing the player and opening it again shows
              exactly the same thing.

              There is no condition left because there was never a real one: the
              phone's own library is a profile with no account, and that profile is
              always in offline mode (see `switchProfile`), so the old test could
              only ever be true about a song it was wrong about. */}
          {swapButtons ? (
            // Swapped: the heart takes the corner. It only reports state here —
            // tapping it still works, it's just the awkward spot to reach.
            <View style={styles.topFavorite}>
              <FavoriteButton
                id={song.id}
                starred={favorited}
                podcast={podcastHeart}
                size={24}
                hold={openPlaylistSheet}
              />
            </View>
          ) : (
            <CircleButton color={headerInk} name="ellipsis-horizontal" label={t('More options')} onPress={() => openMenu(song, undefined, menuOptions())} />
          )}
        </View>

        {/* Side by side once the screen is wider than it is tall: the cover
            takes the left and everything that is not the cover takes the
            right. Stacked, a phone lying on its side has some 330 points of
            height for a square picture AND a title AND a slider AND the
            controls, and what happens is that the controls go off the bottom
            of a page that cannot scroll. In portrait this is one more box
            around what was already a column, and nothing moves (#131). */}
        <View style={landscape ? styles.pageColumns : styles.pageStack}>
        {above.length > 0 ? <View style={styles.above}>{draw(above)}</View> : null}
        <View
          style={[
            styles.coverWrap,
            landscape && styles.coverColumn,
            {
              paddingTop: fullBleed ? 0 : coverTopPad,
              ...(fullBleed ? { marginTop: 0 } : {}),
              // Side by side the cover is the thing that reaches the bottom
              // edge, and the navigation bar is down there: in a column it was
              // the block of controls that kept clear of it for both.
              paddingBottom: landscape ? insets.bottom + spacing.md : 0,
            },
          ]}
          onLayout={(e) => {
            setCoverBoxH(e.nativeEvent.layout.height);
            setCoverBoxW(e.nativeEvent.layout.width - spacing.xl * 2);
            setLaidOut(true);
          }}
        >
          <GestureDetector gesture={coverGesture}>
            {/* Recycled carousel: the current cover centered and the neighbors at
                one screen, already entering on drag. No fade (transition 0): a
                panel's content only changes off-screen and a fade is pointless
                here. An animated cover is not here at all: it is the background,
                and the empty slot it leaves is what the picture shows through. */}
            <Animated.View
              style={[{ width: fullBleed ? screenW - insets.left - insets.right : coverSize, height: fullBleed ? Math.max(coverSize, coverBoxH - starsBlock) : coverSize }, coverAppearStyle]}
              onLayout={(e) => setCoverY(e.nativeEvent.layout.y)}
            >
              {!fullBleed && !isAnimatedCover && !animatedVideoBackground ? (
                paneStyles.map((paneStyle, k) => {
                  const rel = paneRel(k);
                  const paneSong = rel === 0 ? song : rel === 1 ? nextSong : prevSong;
                  const paneCover = rel === 0 ? cover : rel === 1 ? nextCover : prevCover;
                  return (
                    <Animated.View key={k} style={[styles.coverPane, paneStyle]}>
                      {/* With lyrics in place the cover is hidden: the lyrics
                          (transparent background) sit on top of the player background. */}
                      {paneSong && !inlineLyrics && !theme.hidden.includes('cover') && !vinyl && coverStyle !== 'normal' ? (
                        // Still, even when the cover could move: the object is
                        // what moves here.
                        <StyledCover
                          look={coverStyle}
                          size={coverSize}
                          picture={(size) => (
                            <Cover
                              uri={paneCover}
                              size={size}
                              style={styles.squareCover}
                              contentFit={fitCoverArt ? 'contain' : 'cover'}
                              transition={0}
                              autoplay={false}
                              onAnimatedDetected={rel === 0 ? onCoverLoad : undefined}
                              station={stationOf(paneSong)}
                            />
                          )}
                          // Without motion the record stays out of its sleeve.
                          playing={isPlaying || !coverStyleMotion}
                          spinning={rel === 0 && isPlaying && motionAllowed && coverStyleMotion}
                          id={paneSong.id}
                          tintUri={paneCover}
                          progress={rel === 0 ? undefined : 0}
                        />
                      ) : paneSong && !inlineLyrics && !theme.hidden.includes('cover') ? (
                        <>
                        {vinyl ? (
                          <VinylCover uri={paneCover} size={coverSize} turning={theme.spin && rel === 0 && isPlaying} />
                        ) : (
                        <Cover
                          uri={paneCover}
                          size={coverSize}
                          contentFit={fitCoverArt ? 'contain' : 'cover'}
                          transition={0}
                          // An endpoint clip provides the motion: a webp
                          // underneath stays a still poster instead of playing
                          // a second animation behind (or through) it.
                          autoplay={rel === 0 && !animatedClips?.square}
                          onAnimatedDetected={rel === 0 ? onCoverLoad : undefined}
                          station={stationOf(paneSong)}
                        />
                        )}
                        {rel === 0 && !vinyl && animatedClips?.square ? (
                          <AnimatedArtworkView
                            square={animatedClips.square}
                            size={coverSize}
                            corner={coverCorner}
                          />
                        ) : null}
                        </>
                      ) : null}
                    </Animated.View>
                  );
                })
              ) : null}
            </Animated.View>
          </GestureDetector>
          {jamRole !== 'off' && !inlineLyrics ? (
            <View
              style={[styles.jamOverCover, { top: coverY, width: coverSize, height: coverSize }]}
              pointerEvents="box-none"
            >
              {jamPaused ? <JamCatchUp /> : null}
              <JamFloats height={coverSize} />
              <JamCoverPeople ring={colors.background} inside={landscape} />
            </View>
          ) : null}
          {/* Lyrics in place of the cover (setting): same frame, on top. */}
          {inlineLyrics && canLyrics ? (
            <View style={[styles.lyricsOverlay, { height: coverSize }]}>
              <CoverLyrics size={coverSize} onClose={() => setInlineLyrics(false)} />
            </View>
          ) : null}
          {/* Inside the slot and right after the cover, so it hangs from the
              artwork instead of from the title: the spare height falls below
              both. Its measured height is discounted from `coverSize`. */}
          {canRate ? (
            // Faded in with the cover, not before it: it is measured on the
            // first pass whatever its opacity, and showing it while the cover
            // above it is still resolving is what put the stars on screen at
            // one height and then moved them.
            <Animated.View
              style={[styles.belowCover, { marginTop: fullBleed ? STARS_GAP_MIN : starsGap }, coverAppearStyle]}
              onLayout={(e) => setStarsH(e.nativeEvent.layout.height)}
            >
              <StarRating
                kind="song"
                id={song.id}
                rating={song.userRating}
                size={24}
                onRated={(r) => rateSong(song.id, r)}
              />
            </Animated.View>
          ) : null}
        </View>

        {/* The bottom inset is kept here rather than on the page: the
            scroll has to reach the bottom edge for the lyrics card, and it is
            this block, the last thing on the first page, that must not end up
            under the navigation bar. With a card below, the card's room
            (`peekRoom`) already holds the bar. */}
        <View
          style={[
            styles.bottom,
            landscape && styles.bottomColumn,
            // With no card peeking below, the row of buttons would sit on the
            // navigation bar; the room comes out of the spare height above.
            // Over a card it sits close to it and a little further from the
            // controls, which is what reads as one row belonging to the card's
            // edge rather than to the controls (#259).
            {
              paddingBottom: cardRoom ? 0 : insets.bottom + spacing.xl,
            },
          ]}
        >
          {draw(below)}
        </View>
        </View>
        </View>
        {showsLyricsCard ? <LyricsCard /> : null}
        {wantsArtistCard ? <ArtistPlayerCard /> : null}
        </Animated.ScrollView>
        </View>
        <OutputSheet visible={outputOpen} onClose={() => setOutputOpen(false)} />
        <SpeedSheet openRef={openSpeedSheet} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  // Darkens the blurred artwork so the white text keeps its contrast whatever
  // the cover is. Tuned by eye: any lighter and pale covers wash the title out.
  nextBleed: { position: 'absolute', opacity: 0, borderRadius: 0 },
  coverScrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.coverWash },
  // Horizontal padding lives in each section (not here): so the slider can
  // overshoot its internal margin without the ScrollView clipping the thumb.
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  circle: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleWrap: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  topTitle: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: '500',
    letterSpacing: 1.5,
  },
  topLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 1.2,
  },
  topSource: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  // The elastic slot: takes whatever the rest leaves over, and `coverSize` is
  // measured from here. `minHeight: 0` so it can actually shrink.
  // `flex-start` plus a computed `paddingTop` instead of `center`: this way the
  // split of the spare height is ours to decide (see COVER_TOP_SHARE) rather
  // than a fixed 50/50, which left too big a hole above the cover.
  coverWrap: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
    marginTop: spacing.lg,
  },
  /** Everything under the top bar, stacked, which is what it has always been. */
  pageStack: { flex: 1, minHeight: 0 },
  /** And the same two blocks turned into columns (#131). */
  pageColumns: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch' },
  /** The cover's half: it no longer hangs from the top, it sits in the middle
   *  of its own column, and the split of the spare height above and below
   *  (`coverTopPad`) does the rest. */
  coverColumn: { marginTop: 0, justifyContent: 'center' },
  /**
   * And the other half, with what is left of it centred: a title and a slider
   * pinned to the bottom of a short screen read as an afterthought.
   *
   * It stops growing well before the column does. Across half a tablet the
   * shuffle and the repeat end up a forearm apart with the play button alone
   * in the middle, which is not a set of controls, it is five buttons that
   * happen to be on the same line.
   */
  bottomColumn: { flex: 1, justifyContent: 'center', maxWidth: 560, alignSelf: 'center' },
  // Carousel panels are absolute (usePaneStyle positions them); the row that
  // reserves the cover art slot is sized inline, since it's dynamic now.
  coverPane: { position: 'absolute', top: 0, left: 0 },
  // A styled cover cuts its own corners.
  squareCover: { borderRadius: 0, borderWidth: 0 },
  jamOverCover: { position: 'absolute', alignSelf: 'center' },
  // Lyrics overlay on top of the cover frame: same height (set inline, it
  // follows the cover) and horizontally centered (coverWrap is wider than the
  // cover; without this the lyrics would be left-aligned).
  lyricsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  // Natural height (no `flex: 1`): the slack goes to `coverWrap`, which is what
  // gives it up when the options don't fit. `paddingBottom` is overridden at
  // the call site to add the safe area on top of it.
  balance: { width: 26 },
  centred: { alignItems: 'center' },
  tapCentred: { alignSelf: 'center' },
  /** What a theme puts over the cover. */
  above: { paddingHorizontal: spacing.xl, marginTop: spacing.sm },
  bottom: {
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  // The tappable area fits the text (not the full width), to avoid navigating
  // when tapping the empty space on the right.
  // Hugs the text: the tappable area is just the title/artist, not the row.
  tapText: { alignSelf: 'flex-start', maxWidth: '100%' },
  title: { color: colors.text, fontSize: fontSize.xl, letterSpacing: tracking.title, fontWeight: '500' },
  // The gap the artist line used to keep for itself now belongs to the row it
  // shares with the badge, so the two line up on their middles.
  artistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.xs,
  },
  // In the text colour, so artist and album are two steps and not one grey.
  artist: {
    color: colors.text,
    fontSize: fontSize.md,
    flexShrink: 1,
  },
  // The gap belongs to the line and not to the text: the text is handed to a
  // marquee, which draws it twice.
  albumLine: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: 2 },
  // A step below the artist by size, so the three lines read as a hierarchy
  // (title → artist → album). The muted grey was lost over the backdrop.
  album: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
  },
  subInfo: { marginTop: -spacing.sm, marginBottom: spacing.xs },
  progress: { marginBottom: spacing.xs },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: spacing.sm,
  },
  controlsOver: { zIndex: 10, elevation: 10 },
  playButton: {
    backgroundColor: colors.text,
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Stars centered below the cover (optional element).
  // Its top margin is the even share worked out with `coverTopPad`.
  belowCover: { alignItems: 'center' },
  // Same footprint as the CircleButton it replaces when swapped, so the
  // centered title doesn't shift.
  topFavorite: { width: 40, alignItems: 'center', justifyContent: 'center' },
  // A group in the middle, or (setting) spread to the edges.
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  // Edge to edge like the controls above, so the outer icons sit under the
  // shuffle and the repeat instead of a step further in (#259).
  bottomRowSpread: { justifyContent: 'space-between', gap: 0, paddingHorizontal: 0 },
  /** The right-hand group of the split row: devices alone on the left. */
  bottomRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, flexShrink: 0 },
  // Like Spotify Connect: icon + device name in accent when casting.
  // The same box as the other buttons in the row; only the device name, while
  // casting, makes it wider, and it is capped so the row stays centred. With
  // every button on and a long name it is the one that gives way, the name
  // cut short, instead of pushing the row past both edges of the screen.
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
    maxWidth: 160,
    flexShrink: 1,
    minWidth: 0,
  },
  deviceName: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: '500',
    flexShrink: 1,
  },
  bottomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
  },
  bottomButtonOff: { opacity: 0.35 },
  // In the accent like the device name beside its own icon: it is a mode that
  // is on, which is what the accent means everywhere else on this screen.
  speedText: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
}));
