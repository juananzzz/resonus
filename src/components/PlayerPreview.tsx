/**
 * Live previews for Settings › Player: a copy of the player screen and of the
 * mini player, drawn from the same settings the real ones read, so a switch
 * shows what it does the moment it is turned instead of asking the listener
 * to go and look.
 *
 * They are drawings, not the real components: the real ones are wired to the
 * player (gestures, the seek bar's clock, the cast picker) and would play,
 * skip or open things from inside a settings page. To look like them they are
 * drawn at a phone's own size, with the player's own sizes, gaps and order,
 * and only then scaled down as a whole: drawn small by eye, the first version
 * put the stars beside the quality and the quality in a pill, and the real
 * screen has neither. The song is the one playing, or a stand-in.
 */
import { ABSTRACT_ART, abstractArtAt } from '@/lib/abstractArt';
import { inkOnArtwork } from '@/lib/artworkColors';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import type { Song } from '@/api/subsonic';
import { queryClient } from '@/lib/query';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useQuery } from '@tanstack/react-query';

import { CACHED_COVER, COVER, coverArtUrl, getAlbum, getAlbumList, getArtistInfo, getRandomSongs, songCoverUrl } from '@/api/data';
import { useLyricsLineStyle } from '@/components/LyricsCard';
import { FRAMELESS, useFrameless, useInZoom, useZoneReport, ZoomStage } from '@/components/PreviewZoom';
import { BleedFades } from '@/components/BleedArtwork';
import { StyledCover } from '@/components/StyledCover';
import { MarqueeText } from '@/components/MarqueeText';
import { useBarBlur } from '@/components/BarBlur';
import Icon from '@/components/Icon';
import { useArtworkEdgeColor } from '@/hooks/useArtworkEdgeColor';
import { useDominantColor } from '@/hooks/useDominantColor';
import { useLyrics } from '@/hooks/useLyrics';
import { useT } from '@/i18n';
import { AudioQualityBadge } from '@/components/AudioQualityBadge';
import { formatDuration } from '@/lib/format';
import { useAuthStore } from '@/store/auth';
import { currentSong, usePlayerStore } from '@/store/player';
import { useSavedQueues } from '@/store/savedQueues';
import { type PlayerButtonKey, useSettings } from '@/store/settings';
import { colors, fontSize, PILL_RADIUS, radius, spacing, themed, transparentOf, useTheme } from '@/theme';
import { useAccent } from '@/hooks/useAccent';

/** A phone, in points: the previews are drawn at this size and then scaled. */
export const PHONE_W = 392;
export const PHONE_H = 850;
/** The status bar the real screen keeps clear of. */
const STATUS_H = 36;
/** The header's own height: its padding and its 40-point buttons. */
const BLEED_TOP = STATUS_H + 2 * spacing.md + 40;
/** The cover's width on the player: the screen less its side margins. */
const COVER_SIZE = PHONE_W - 2 * spacing.xl;

const BUTTON_ICON: Record<PlayerButtonKey, keyof typeof Icon.glyphMap> = {
  devices: 'laptop-outline',
  lyrics: 'mic-outline',
  speed: 'speedometer-outline',
  jam: 'people-outline',
  sleep: 'moon-outline',
  queue: 'layers-outline',
};

/**
 * The cover the previews wear with nothing playing: a picture of their own,
 * so every setting that works from the cover (the coloured and blurred
 * backgrounds, the full-bleed cover, the see-through mini player) has
 * something to show its effect on. Its colour, for the backgrounds that take
 * the cover's, is `SAMPLE_TINT`.
 */
export const SAMPLE_COVER: number = ABSTRACT_ART[0].source;
export const SAMPLE_TINT = '#6E3F8F';

/**
 * More of the same kind, for screens that draw many covers at once (Home's
 * rows, a list of songs): one picture repeated a dozen times read as a
 * placeholder stuck in a loop. `SAMPLE_COVER` stays the first, so the player
 * and an album's header keep the one their tint was picked for.
 */
export const SAMPLE_COVERS: readonly number[] = ABSTRACT_ART.map((a) => a.source);

/** The `i`th sample cover, going round the set. */
export function sampleCover(i: number): number {
  return abstractArtAt(i).source;
}
/** A song's length to draw the times with when there is no song. */
const SAMPLE_DURATION = 214;

/** A cover as an image source: a URL, or a bundled picture. */
type Art = string | number;
const source = (art: Art) => (typeof art === 'number' ? art : { uri: art });

/**
 * One visit to a Customize screen: every preview on it shares the song drawn
 * for that visit, and the next visit draws another.
 */
export const PreviewVisit = createContext(0);

/** Visits so far this run; the next one's song is drawn before it begins. */
let visits = 0;

/** A new visit's number, for `PreviewVisit` (call once per opening of a screen). */
export function nextPreviewVisit(): number {
  visits += 1;
  return visits;
}

function previewScope(): string {
  const { auth, offline } = useAuthStore.getState();
  return `${auth?.serverUrl ?? ''}|${auth?.username ?? ''}|${offline}`;
}

/** An album page preview wants a few rows to show its settings on. */
const PREVIEW_ALBUM_MIN = 5;
/** Albums asked before settling for a short one. */
const PREVIEW_ALBUM_TRIES = 3;

/** The query for one visit's songs: one shape for the hook and the prefetch. */
export function previewSongQuery(scope: string, visit: number) {
  return {
    queryKey: ['previewSongs', scope, visit],
    queryFn: async (): Promise<{ song: Song; list: Song[] } | null> => {
      // A handful, not one: the queue and a playlist are a list of songs, and
      // one alone left them a single row.
      const songs = await getRandomSongs(15);
      if (!songs.length) return null;
      // The lead is one from an album with a few tracks, so the album page's
      // rows (and a swipe each way) have something to show. Its album goes
      // into the cache the album preview reads, so it opens already full.
      let lead = songs[0];
      for (const s of songs.slice(0, PREVIEW_ALBUM_TRIES)) {
        if (!s.albumId) continue;
        const album = await getAlbum(s.albumId).catch(() => null);
        if (!album) continue;
        queryClient.setQueryData(['album', s.albumId], album);
        lead = s;
        if (album.songs.length >= PREVIEW_ALBUM_MIN) break;
      }
      // Its cover too, so the preview opens on a picture already there.
      const uri = songCoverUrl(lead, COVER.card);
      if (uri) await Image.prefetch(uri).catch(() => false);
      return { song: lead, list: [lead, ...songs.filter((s) => s.id !== lead.id)] };
    },
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  };
}

/**
 * Draws the next visit's song ahead, so a Customize screen opens on it rather
 * than on a stand-in that is replaced a moment later.
 */
export function prefetchPreviewSong(): void {
  const { auth, offline } = useAuthStore.getState();
  if (!auth && !offline) return;
  void queryClient.prefetchQuery(previewSongQuery(previewScope(), visits + 1));
}

/**
 * What the previews show: a song picked at random from the library, a new one
 * on each visit to the screen, so the settings are seen on more than one
 * cover. Until it arrives (or with no library to ask), the song playing or
 * the last one listened to. Only with nothing at all is it a grey square.
 */
export function usePreviewSong() {
  const t = useT();
  const playing = usePlayerStore(currentSong);
  const queue = usePlayerStore((s) => s.queue);
  const index = usePlayerStore((s) => s.index);
  const lastQueue = useSavedQueues((s) => {
    let newest: (typeof s.entries)[number] | undefined;
    for (const e of s.entries) if (!newest || e.updatedAt > newest.updatedAt) newest = e;
    return newest;
  });
  const last = lastQueue ? (lastQueue.queue[lastQueue.index] ?? lastQueue.queue[0] ?? null) : null;
  const scope = useAuthStore((s) => `${s.auth?.serverUrl ?? ''}|${s.auth?.username ?? ''}|${s.offline}`);
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const visit = useContext(PreviewVisit);
  const { data: drawn } = useQuery({ ...previewSongQuery(scope, visit), enabled: canFetch && visit > 0 });
  const random = drawn?.list ? drawn.song : undefined;
  const song = random ?? playing ?? last ?? null;
  // The list it sits in, from the song on: what a playlist or the queue
  // preview draws. Drawn at random, the rest of that draw.
  const list = drawn?.list
    ? drawn.list
    : playing
      ? queue.slice(index)
      : last && lastQueue
        ? lastQueue.queue.slice(Math.max(0, lastQueue.index))
        : song
          ? [song]
          : [];
  return {
    song,
    list,
    title: song?.title ?? t('Song'),
    artist: song?.artist ?? t('Artist'),
    cover: (song ? songCoverUrl(song, COVER.card) : undefined) as Art | undefined,
    album: song ? [song.album, song.year].filter(Boolean).join(' · ') : t('Album'),
    duration: song ? song.duration ?? 0 : SAMPLE_DURATION,
  };
}

export interface PreviewAlbum {
  cover?: string;
  name: string;
  artist: string;
}

/**
 * Albums from the library for a preview's shelves, a new handful each time the
 * screen is opened: real names and covers rather than grey lines, so the page
 * looks like the listener's own and not a template. Empty with no library.
 */
export function usePreviewAlbums(): PreviewAlbum[] {
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  // One draw per visit: the key changes with each opening of the screen.
  const [visit] = useState(() => Date.now());
  const { data } = useQuery({
    queryKey: ['previewAlbums', visit],
    queryFn: async () =>
      (await getAlbumList('random', 30)).map((a) => ({
        cover: coverArtUrl(a.coverArt, COVER.card),
        name: a.name,
        artist: a.artist ?? '',
      })),
    enabled: canFetch,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  return data ?? [];
}

/** The cover's colour, or the sample's when the cover is the sample. */
function usePreviewTint(cover: Art | undefined, wanted: boolean): string {
  const tint = useDominantColor(wanted && typeof cover === 'string' ? cover : undefined);
  return typeof cover === 'number' ? SAMPLE_TINT : tint;
}

/** The parts of the player a setting can change, for the flash below. */
type Region = 'screen' | 'swap' | 'album' | 'badges' | 'controls' | 'bottom' | 'card' | 'title';

/**
 * Which part of the preview the last change touched. Compared with the values
 * of the render before, so it is a change the listener made, never the first
 * paint, and a nonce so turning the same switch twice flashes twice.
 */
export function useChangedRegion<K extends string = Region>(
  values: Record<K, unknown>,
): { region: K | null; nonce: number } {
  const prev = useRef(values);
  const [state, setState] = useState<{ region: K | null; nonce: number }>({ region: null, nonce: 0 });
  useEffect(() => {
    const changed = (Object.keys(values) as K[]).find((k) => !Object.is(values[k], prev.current[k]));
    prev.current = values;
    if (changed) setState((st) => ({ region: changed, nonce: st.nonce + 1 }));
  });
  return state;
}

/**
 * An outline in the accent that lights up around the part a switch just
 * changed and fades: the eye finds the change instead of comparing the whole
 * picture against the one before. Without motion it simply shows and goes.
 */
export function Flash({ on, nonce, round = 6 }: { on: boolean; nonce: number; round?: number }) {
  const accent = useAccent();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  useEffect(() => {
    if (!on || nonce === 0) return;
    opacity.value = reduced
      ? withSequence(withTiming(1, { duration: 0 }), withDelay(900, withTiming(0, { duration: 0 })))
      : withSequence(withTiming(1, { duration: 120 }), withDelay(700, withTiming(0, { duration: 450 })));
  }, [on, nonce, reduced, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flash, { borderColor: accent, borderRadius: round }, style]}
    />
  );
}

/** The cover, or a soft block where there is none. */
export function PreviewCover({ uri, size, round, fit }: { uri?: Art; size: number; round: number; fit?: boolean }) {
  return uri != null ? (
    <Image source={source(uri)} style={{ width: size, height: size, borderRadius: round }} contentFit={fit ? 'contain' : 'cover'} />
  ) : (
    <View style={[styles.coverStandIn, { width: size, height: size, borderRadius: round }]}>
      <Icon name="musical-notes" size={size * 0.35} color={colors.textSecondary} />
    </View>
  );
}

/** A line of text drawn as a bar: what is there matters here, not what it says. */
export function Bar({ width, height = 5, opacity = 0.35 }: { width: number | `${number}%`; height?: number; opacity?: number }) {
  return <View style={{ width, height, borderRadius: height / 2, backgroundColor: colors.text, opacity }} />;
}

/** The parts of the preview a tap can pick, each with the settings that draw it. */
export type PreviewZone = 'screen' | 'header' | 'cover' | 'info' | 'controls' | 'bottom';

export interface ZoneProps<Z extends string = PreviewZone> {
  /** The parts whose settings are open: drawn outlined. A chip can hold
   *  the settings of more than one. */
  zone?: Z | readonly Z[];
  /** With it, each part is a button that opens its own settings. */
  onZone?: (zone: Z) => void;
  /** What a screen reader says for each part. */
  zoneLabel?: (zone: Z) => string;
}

/**
 * Scales a phone-sized preview without changing its layout; given the room it
 * has, it is cut out as a card around `focus` instead (see `ZoomStage`).
 */
export function Scaled({
  scale,
  stage,
  focus,
  children,
}: {
  scale?: number;
  stage?: { width: number; height: number };
  focus?: string | readonly string[];
  children: React.ReactNode;
}) {
  if (stage)
    return (
      <ZoomStage stage={stage} phone={{ width: PHONE_W, height: PHONE_H }} focus={focus}>
        {children}
      </ZoomStage>
    );
  if (scale == null || scale === 1) return <>{children}</>;
  return (
    <View style={{ width: PHONE_W * scale, height: PHONE_H * scale }}>
      <View style={{ width: PHONE_W, transform: [{ scale }], transformOrigin: 'top left' }}>{children}</View>
    </View>
  );
}

/**
 * The player, at its own size or scaled to the room it is given. Given
 * `onZone`, its parts answer a tap with the settings that draw them.
 */
export function PlayerScreenPreview({
  scale,
  stage,
  ...zones
}: { scale?: number; stage?: { width: number; height: number } } & ZoneProps = {}) {
  return (
    <Scaled scale={scale} stage={stage} focus={zones.zone}>
      <PlayerScreen {...zones} />
    </Scaled>
  );
}

/** One part of the preview: a button when the screen can open its settings. */
export function Zone<Z extends string>({
  id,
  zones,
  style,
  children,
}: {
  id: Z;
  zones: ZoneProps<Z>;
  style?: React.ComponentProps<typeof View>['style'];
  children: React.ReactNode;
}) {
  const accent = useAccent();
  // Inside a `ZoomStage`, it says where it is so the stage can come up close.
  const { ref, onLayout } = useZoneReport(id);
  // Come up close to, the part is all there is to see: no outline needed.
  const outlined = !useInZoom();
  if (!zones.onZone)
    return (
      <View ref={ref} onLayout={onLayout} style={style}>
        {children}
      </View>
    );
  const on = Array.isArray(zones.zone) ? zones.zone.includes(id) : zones.zone === id;
  return (
    <Pressable
      ref={ref}
      onLayout={onLayout}
      style={style}
      accessibilityRole="button"
      accessibilityLabel={zones.zoneLabel?.(id)}
      accessibilityState={{ selected: on }}
      onPress={() => zones.onZone?.(id)}
    >
      {children}
      {on && outlined ? (
        // The whole screen clips what hangs outside it, so its frame is drawn
        // inside the edge instead.
        <View
          pointerEvents="none"
          style={[styles.flash, styles.selected, id === 'screen' && styles.selectedInside, { borderColor: accent }]}
        />
      ) : null}
    </Pressable>
  );
}

function PlayerScreen(zones: ZoneProps) {
  useTheme();
  const t = useT();
  const frameless = useFrameless();
  const { song, title, artist, cover, album, duration } = usePreviewSong();
  const fitCover = useSettings((s) => s.fitCoverArt);
  const coverStyle = useSettings((s) => s.coverStyle);
  const background = useSettings((s) => s.playerBackground);
  const fullBleed = useSettings((s) => s.playerFullBleed);
  const showAlbumInfo = useSettings((s) => s.showAlbumInfo);
  const showQuality = useSettings((s) => s.showAudioQuality);
  const showRatingSetting = useSettings((s) => s.showRating);
  const swap = useSettings((s) => s.swapPlayerButtons);
  const seekSec = useSettings((s) => s.seekButtonsSec);
  const buttons = useSettings((s) => s.playerButtons);
  const layout = useSettings((s) => s.playerButtonsLayout);
  const showArtistCard = useSettings((s) => s.showArtistCard);
  const marquee = useSettings((s) => s.marqueeTitles);
  const animatedMode = useSettings((s) => s.animatedArtworkMode);
  // The same rule as the player: rating is a Subsonic account's.
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  const showRating = showRatingSetting && canRate;
  // The colour from the same picture the player takes it from: the full-size
  // one where the cover may bleed, else the card size. Sampled from another
  // size, quantising picks another colour and the two backgrounds differ.
  const mayBleed = fullBleed || animatedMode === 'fullBleed';
  const colorSource = song ? songCoverUrl(song, mayBleed ? COVER.full : COVER.card) : cover;
  const dominant = usePreviewTint(colorSource, background === 'color' || fullBleed || coverStyle === 'cassette');
  // As the player: the cover hangs under the header, between the colours of its own edges.
  const bleeds = fullBleed && !!cover;
  const edgeSource = bleeds && typeof colorSource === 'string' ? colorSource : undefined;
  const bottomEdge = useArtworkEdgeColor(edgeSource);
  const topEdge = useArtworkEdgeColor(edgeSource, 'top', true);
  const bleedTop = edgeSource ? topEdge : dominant;
  const base = bleeds ? (edgeSource ? bottomEdge : dominant) : background === 'color' || fullBleed ? dominant : colors.background;
  const headerInk = bleeds ? inkOnArtwork(bleedTop) : colors.text;
  const [coverRoom, setCoverRoom] = useState(COVER_SIZE);
  const coverSize = Math.max(120, Math.min(COVER_SIZE, coverRoom));

  const on = buttons.filter((b) => b.enabled);
  const devices = on.find((b) => b.key === 'devices');
  const rest = on.filter((b) => b.key !== 'devices');
  const icon = (key: PlayerButtonKey) => (
    <View key={key} style={styles.bottomButton}>
      <Icon name={BUTTON_ICON[key]} size={26} color={colors.text} />
    </View>
  );
  const { region, nonce } = useChangedRegion({
    screen: `${background}|${fullBleed}|${fitCover}`,
    swap: swap,
    album: showAlbumInfo,
    badges: `${showQuality}|${showRating}`,
    controls: seekSec,
    bottom: `${JSON.stringify(buttons)}|${layout}`,
    card: showArtistCard,
    title: marquee,
  });

  return (
    <Zone id="screen" zones={zones} style={[styles.phone, { backgroundColor: base }, frameless]}>
      {background === 'cover' && cover && !fullBleed ? (
        <>
          <Image source={source(cover)} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.coverWash }]} />
        </>
      ) : null}
      {fullBleed && cover ? (
        <>
          <View style={[styles.bleedBand, { backgroundColor: bleedTop }]} />
          <View style={styles.bleed}>
            <Image source={source(cover)} style={StyleSheet.absoluteFill} contentFit={fitCover ? 'contain' : 'cover'} />
            <BleedFades height={PHONE_W} color={base} topColor={bleedTop} />
          </View>
        </>
      ) : null}
      <LinearGradient
        colors={bleeds ? [transparentOf(base), base] : [colors.background + '00', colors.background + 'B3']}
        locations={[0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* The heart and the menu trade places here: that is a setting of the
          controls, so the header opens theirs. */}
      <Zone id="header" zones={zones} style={styles.topBar}>
        <Flash on={region === 'swap'} nonce={nonce} />
        <View style={styles.circle}>
          <Icon name="chevron-down" size={28} color={headerInk} />
        </View>
        <View style={styles.topTitleWrap}>
          <Text style={[styles.topLabel, { color: headerInk }]}>{t('PLAYING FROM')}</Text>
          <Text style={[styles.topSource, { color: headerInk }]} numberOfLines={1}>{song?.album ?? t('Album')}</Text>
        </View>
        <View style={styles.circle}>
          <Icon name={swap ? 'heart-outline' : 'ellipsis-horizontal'} size={swap ? 24 : 22} color={headerInk} />
        </View>
      </Zone>

      {/* The cover takes what the rest leaves, up to the screen's width, as on
          the player: lifted by the artist card, it gets smaller rather than
          running into the title. */}
      <View
        style={styles.coverWrap}
        onLayout={(e) => setCoverRoom(e.nativeEvent.layout.height - (showRating ? 24 + spacing.lg : 0))}
      >
        {fullBleed && cover ? (
          <View style={{ width: COVER_SIZE, height: COVER_SIZE - STATUS_H }} />
        ) : (
          <Zone id="cover" zones={zones}>
            {coverStyle === 'normal' ? (
              <PreviewCover uri={cover} size={coverSize} round={radius.md} fit={fitCover} />
            ) : (
              <View style={{ width: coverSize, height: coverSize }}>
                <StyledCover
                  look={coverStyle}
                  size={coverSize}
                  picture={(size) => <PreviewCover uri={cover} size={size} round={0} fit={fitCover} />}
                  playing
                  spinning={false}
                  tint={dominant}
                  progress={0.3}
                />
              </View>
            )}
          </Zone>
        )}
        {/* Centred under the cover, as on the player. */}
        {showRating ? (
          <View style={styles.stars}>
            <Flash on={region === 'badges'} nonce={nonce} />
            {[0, 1, 2, 3, 4].map((i) => (
              <Icon key={i} name="star-outline" size={24} color={colors.text} />
            ))}
          </View>
        ) : null}
      </View>

      {/* With the card on, the player lifts its controls to let it peek in
          under them, as the real one does. */}
      <View style={[styles.bottom, showArtistCard && (!song || song.artistId) ? styles.bottomOverCard : null]}>
        <Zone id="info" zones={zones}>
          <View style={styles.meta}>
            <Flash on={region === 'swap'} nonce={nonce} />
            <View style={{ flex: 1 }}>
              <View>
                <Flash on={region === 'title'} nonce={nonce} round={4} />
                <MarqueeText text={title} style={styles.title} enabled={marquee} />
              </View>
              <Text style={styles.artist} numberOfLines={1}>{artist}</Text>
              {showAlbumInfo ? (
                <View style={styles.albumLine}>
                  <Flash on={region === 'album'} nonce={nonce} round={4} />
                  <Text style={styles.album} numberOfLines={1}>{album || ' '}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.circle}>
              <Icon name={swap ? 'ellipsis-horizontal' : 'heart-outline'} size={swap ? 22 : 26} color={colors.text} />
            </View>
          </View>
          {showQuality ? (
            <View style={styles.subInfo}>
              <Flash on={region === 'badges'} nonce={nonce} round={4} />
              {song ? <AudioQualityBadge song={song} /> : <Text style={styles.time}>FLAC</Text>}
            </View>
          ) : null}
        </Zone>

        <View style={styles.progress}>
          <View style={styles.track}>
            <View style={styles.trackRest} />
            <View style={styles.trackFill} />
            <View style={styles.thumb} />
          </View>
          <View style={styles.times}>
            <Text style={styles.time}>{formatDuration(duration * 0.35)}</Text>
            <Text style={styles.time}>{formatDuration(duration)}</Text>
          </View>
        </View>

        <Zone id="controls" zones={zones} style={styles.controls}>
          <Flash on={region === 'controls'} nonce={nonce} />
          <Icon name="shuffle" size={26} color={colors.text} />
          {seekSec > 0 ? (
            <MaterialIcons name={`replay-${seekSec}` as 'replay-10'} size={28} color={colors.text} />
          ) : null}
          <Icon name="play-skip-back" size={34} color={colors.text} />
          <View style={styles.playButton}>
            <Icon name="play" size={30} color={colors.onInverse} />
          </View>
          <Icon name="play-skip-forward" size={34} color={colors.text} />
          {seekSec > 0 ? (
            <MaterialIcons name={`forward-${seekSec}` as 'forward-10'} size={28} color={colors.text} />
          ) : null}
          <Icon name="repeat" size={26} color={colors.text} />
        </Zone>

        <Zone id="bottom" zones={zones} style={styles.bottomZone}>
          <Flash on={region === 'bottom'} nonce={nonce} />
          {layout === 'split' ? (
            <View style={[styles.bottomRow, styles.bottomRowSpread]}>
              <View>{devices ? icon('devices') : null}</View>
              <View style={styles.bottomRight}>{rest.map((b) => icon(b.key))}</View>
            </View>
          ) : (
            <View style={[styles.bottomRow, layout === 'spread' && styles.bottomRowSpread]}>
              {on.map((b) => icon(b.key))}
            </View>
          )}
        </Zone>
      </View>

      {/* With nothing playing, the card peeks anyway, over the sample. */}
      {showArtistCard && (!song || song.artistId) ? (
        <View style={styles.cardPeek}>
          <ArtistPeek artistId={song?.artistId} />
          <Flash on={region === 'card'} nonce={nonce} round={radius.lg} />
        </View>
      ) : null}
      <Flash on={region === 'screen'} nonce={nonce} round={44} />
    </Zone>
  );
}

/**
 * The top of the artist card as it peeks under the player: the photo with its
 * label over it, from the same answer the real card asks for (and has most
 * likely cached already).
 */
function ArtistPeek({ artistId }: { artistId?: string }) {
  const t = useT();
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const { data: info } = useQuery({
    queryKey: ['artistInfo', artistId],
    queryFn: () => getArtistInfo(artistId!),
    enabled: canFetch && !!artistId,
  });
  const photo = artistId ? info?.imageUrl ?? coverArtUrl(artistId, COVER.card) : undefined;
  const art: Art | undefined = artistId ? (photo?.startsWith(CACHED_COVER) ? undefined : photo) : sampleCover(4);
  return (
    <View style={styles.peekPhoto}>
      {art != null ? <Image source={source(art)} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <Text style={styles.peekLabel}>{t('About the artist')}</Text>
    </View>
  );
}

/** The mini player itself, as the settings draw it. */
function MiniBar() {
  const { title, artist, cover } = usePreviewSong();
  const color = useSettings((s) => s.miniPlayerColorBackground);
  const pills = useSettings((s) => s.miniPlayerPills);
  const progress = useSettings((s) => s.miniPlayerProgress);
  const buttons = useSettings((s) => s.miniPlayerButtons);
  const dominant = usePreviewTint(cover, color);
  const bg = color ? dominant : colors.surfaceHighlight;
  // Not the real bar's blur: that one blurs the whole screen, this preview
  // included, and a blur inside what it blurs draws itself until the app
  // runs out of stack. The look is drawn instead: the tint let through, over
  // a blurred copy of what is behind (see `MiniHomePreview`).
  const blur = useBarBlur('miniPlayer');
  const round = pills ? PILL_RADIUS : radius.lg;
  const { region, nonce } = useChangedRegion({
    screen: `${color}|${pills}|${progress}|${buttons}|${blur}`,
    swap: null, album: null, badges: null, controls: null, bottom: null, card: null, title: null,
  });
  return (
    <View style={[styles.mini, { borderRadius: round, backgroundColor: blur ? bg + '8C' : bg }]}>
      <PreviewCover uri={cover} size={44} round={pills ? 22 : radius.sm} />
      <View style={{ flex: 1 }}>
        <Text style={styles.miniTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.miniArtist} numberOfLines={1}>{artist}</Text>
      </View>
      {buttons === 'favorite' ? <Icon name="heart-outline" size={22} color={colors.text} /> : null}
      {buttons === 'previousNext' ? <Icon name="play-skip-back" size={20} color={colors.text} /> : null}
      <Icon name="play" size={24} color={colors.text} />
      {buttons === 'next' || buttons === 'previousNext' ? (
        <Icon name="play-skip-forward" size={20} color={colors.text} />
      ) : null}
      {progress ? (
        <View style={[styles.miniTrack, pills && { left: 18, right: 18 }]}>
          <View style={styles.miniFill} />
        </View>
      ) : null}
      <Flash on={region === 'screen'} nonce={nonce} round={round} />
    </View>
  );
}

/**
 * The mini player where it is seen: over Home, above the tab bar, in the same
 * phone as the player's preview and at the same size as the real one.
 */
export function MiniHomePreview({ scale, stage }: { scale?: number; stage?: { width: number; height: number } }) {
  const frameless = stage ? FRAMELESS : null;
  useTheme();
  const t = useT();
  const { cover } = usePreviewSong();
  const albums = usePreviewAlbums();
  const at = (i: number): PreviewAlbum | undefined => (albums.length ? albums[i % albums.length] : undefined);
  const blur = useBarBlur('miniPlayer');
  return (
    <Scaled scale={scale} stage={stage} focus="mini">
      <View style={[styles.phone, styles.home, frameless]}>
        <Text style={styles.homeTitle}>{t('Home')}</Text>
        <View style={styles.homeGrid}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View key={i} style={styles.homeTile}>
              <PreviewCover uri={at(i)?.cover} size={56} round={0} />
              <Text style={styles.homeTileText} numberOfLines={2}>
                {at(i)?.name ?? ''}
              </Text>
            </View>
          ))}
        </View>
        {/* Two shelves, the second running on under the mini player as a page
            does: with one, the space over the bar was a bare patch. */}
        {[
          { title: t('Recently played'), covers: [6, 7] },
          { title: t('Discover'), covers: [8, 9] },
        ].map((shelf) => (
          <View key={shelf.title} style={{ gap: spacing.md }}>
            <Text style={styles.homeSection}>{shelf.title}</Text>
            <View style={styles.homeRow}>
              {shelf.covers.map((i) => (
            <View key={i} style={styles.homeCard}>
              {at(i)?.cover ? (
                <Image source={{ uri: at(i)!.cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : null}
            </View>
              ))}
            </View>
          </View>
        ))}
        {/* What scrolls under the bar, blurred as the real bar blurs it, so
            the see-through tint has something to show through. */}
        {blur && cover ? (
          <Image source={source(cover)} style={styles.homeUnder} contentFit="cover" blurRadius={18} />
        ) : null}
        <Zone id="mini" zones={{}} style={styles.homeMini}>
          <MiniBar />
        </Zone>
        <View style={styles.homeTabs}>
          {(['home', 'search', 'disc-outline', 'library-outline', 'settings-outline'] as const).map((n) => (
            <Icon key={n} name={n} size={26} color={colors.textSecondary} />
          ))}
        </View>
      </View>
    </Scaled>
  );
}

/**
 * The lyrics screen, as its settings draw it: the background, and the lines in
 * the size, weight and alignment chosen, the song's own lyrics when it has
 * them. The line being sung is lit and the rest dimmed, or blurred where that
 * is on (Android, as on the real screen).
 */
export function LyricsScreenPreview({ scale, stage }: { scale?: number; stage?: { width: number; height: number } }) {
  const frameless = stage ? FRAMELESS : null;
  useTheme();
  const t = useT();
  const { song, title, artist, cover } = usePreviewSong();
  const background = useSettings((s) => s.lyricsBackground);
  const blurInactive = useSettings((s) => s.blurInactiveLyrics) && Platform.OS === 'android';
  const size = useSettings((s) => s.lyricsSize);
  const weight = useSettings((s) => s.lyricsWeight);
  const align = useSettings((s) => s.lyricsAlign);
  const lineStyle = useLyricsLineStyle(true);
  const { data } = useLyrics(song ?? undefined);
  const dominant = usePreviewTint(cover, background === 'color');
  const lines = (data?.lines ?? [])
    .map((l) => l.value)
    .filter((v) => v.trim().length > 0)
    .slice(0, 9);
  // A song with no lyrics, or no song: lines of the preview's own, so the
  // size, weight, alignment and blur still have words to show themselves on.
  const sample = lines.length === 0;
  const shown = sample
    ? [
        t('These lines stand in for the lyrics'),
        t('of a song that has none'),
        t('The line being sung is the lit one'),
        t('and the rest wait their turn'),
        t('Size, weight and alignment'),
        t('are the ones you choose below'),
      ]
    : lines;
  const { region, nonce } = useChangedRegion({
    screen: background,
    swap: null,
    album: null,
    badges: null,
    controls: null,
    bottom: null,
    card: null,
    title: `${size}|${weight}|${align}|${blurInactive}`,
  });
  return (
    <Scaled scale={scale} stage={stage}>
      <View style={[styles.phone, { backgroundColor: background === 'color' ? dominant : colors.background }, frameless]}>
        {background === 'cover' && cover ? (
          <>
            <Image source={source(cover)} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.coverWash }]} />
          </>
        ) : null}
        <View style={styles.lyricsHeader}>
          <Icon name="close" size={26} color={colors.text} />
          <View style={styles.lyricsTitleBox}>
            <Text style={styles.lyricsTitle} numberOfLines={1}>{title}</Text>
            <Text style={styles.lyricsArtist} numberOfLines={1}>{artist}</Text>
          </View>
          <View style={{ width: 26 }} />
        </View>
        <View style={styles.lyricsBody}>
          <Flash on={region === 'title'} nonce={nonce} />
          {sample ? <Text style={styles.sampleNote}>{t('Example lyrics')}</Text> : null}
          {shown.map((line, i) => {
            const lit = i === 2;
            return (
              <Text
                key={i}
                numberOfLines={2}
                style={[
                  lineStyle,
                  { color: colors.text, opacity: lit ? 1 : 0.42 },
                  // A blur RN can draw on text: the glyphs see-through and
                  // their shadow soft, which is how a blurred line reads.
                  !lit && blurInactive
                    ? { color: 'transparent', textShadowColor: colors.text, textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } }
                    : null,
                ]}
              >
                {line}
              </Text>
            );
          })}
        </View>
        <View style={styles.lyricsControls}>
          <View style={styles.track}>
            <View style={styles.trackRest} />
            <View style={styles.trackFill} />
            <View style={styles.thumb} />
          </View>
          <View style={styles.lyricsButtons}>
            <Icon name="play-skip-back" size={32} color={colors.text} />
            <View style={[styles.playButton, { width: 60, height: 60 }]}>
              <Icon name="play" size={28} color={colors.onInverse} />
            </View>
            <Icon name="play-skip-forward" size={32} color={colors.text} />
          </View>
        </View>
        <Flash on={region === 'screen'} nonce={nonce} round={44} />
      </View>
    </Scaled>
  );
}

/**
 * The queue, as its one setting draws it: with what is behind the song
 * playing, dimmed under its own header, or starting at the song playing. The
 * listener's own queue, a few rows of it.
 */
export function QueuePreview({ scale, stage }: { scale?: number; stage?: { width: number; height: number } }) {
  const frameless = stage ? FRAMELESS : null;
  useTheme();
  const t = useT();
  // The preview's song and the rest of its draw, as the player preview beside
  // it shows that song rather than the one playing (see `usePreviewSong`).
  const { list: queue } = usePreviewSong();
  const index = 0;
  const showPrevious = useSettings((s) => s.showPlayedInQueue);
  const { region, nonce } = useChangedRegion({
    screen: showPrevious,
    swap: null,
    album: null,
    badges: null,
    controls: null,
    bottom: null,
    card: null,
    title: null,
  });
  const previous = showPrevious ? queue.slice(Math.max(0, index - 3), index) : [];
  const current = queue[index];
  // A few, enough to read as a queue: more only made the screen too tall to
  // come up close to.
  const next = queue.slice(index + 1, index + 1 + 4);
  const row = (s: (typeof queue)[number], key: string, state: 'previous' | 'current' | 'next') => (
    <View key={key} style={[styles.qRow, state === 'previous' && { opacity: 0.55 }]}>
      <PreviewCover uri={songCoverUrl(s, COVER.thumb)} size={44} round={radius.sm} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.qTitle, state === 'current' && { color: colors.accent }]} numberOfLines={1}>
          {s.title}
        </Text>
        <Text style={styles.qArtist} numberOfLines={1}>{s.artist}</Text>
      </View>
      <Icon name="reorder-two" size={24} color={colors.textSecondary} />
    </View>
  );
  return (
    <Scaled scale={scale} stage={stage} focus="queue">
      <View style={[styles.phone, { backgroundColor: colors.background }, frameless]}>
        <Zone id="queue" zones={{}}>
        <View style={styles.qHeader}>
          <Icon name="chevron-down" size={28} color={colors.text} />
          <Text style={styles.qHeaderTitle}>{t('Queue')}</Text>
          <Icon name="ellipsis-horizontal" size={22} color={colors.text} />
        </View>
        <View style={styles.qList}>
          {showPrevious ? (
            <View>
              <Flash on={region === 'screen'} nonce={nonce} />
              <Text style={styles.qSection}>{t('Previous::queue')}</Text>
              {previous.length > 0
                ? previous.map((s, i) => row(s, `p${i}`, 'previous'))
                : // Nothing has played before this song yet: two from the end
                  // of the queue stand in, so turning the switch shows what it
                  // does whatever the queue holds.
                  queue.slice(index + 1).slice(-2).map((s, i) => row(s, `s${i}`, 'previous'))}
            </View>
          ) : null}
          {current ? (
            <>
              <Text style={[styles.qSection, showPrevious && { marginTop: spacing.lg }]}>{t('Now playing')}</Text>
              {row(current, 'c', 'current')}
            </>
          ) : (
            <Text style={styles.qSection}>{t('Queue')}</Text>
          )}
          {next.length > 0 ? (
            <>
              <Text style={[styles.qSection, { marginTop: spacing.lg }]}>
                {t('Next in queue')}
              </Text>
              {next.map((s, i) => row(s, `n${i}`, 'next'))}
            </>
          ) : null}
        </View>
        </Zone>
      </View>
    </Scaled>
  );
}

const styles = themed((colors) => ({
  coverStandIn: { backgroundColor: colors.surfaceHighlight, alignItems: 'center', justifyContent: 'center' },
  // A phone, frame and all, at its own size: everything inside is the player's
  // own measure (see player.tsx), and the whole is scaled where it is shown.
  phone: {
    width: PHONE_W,
    height: PHONE_H,
    alignSelf: 'center',
    borderRadius: 48,
    borderWidth: 8,
    borderColor: colors.surfaceHighlight,
    overflow: 'hidden',
    paddingTop: STATUS_H,
  },
  bleedBand: { position: 'absolute', top: 0, left: 0, width: PHONE_W, height: BLEED_TOP },
  bleed: { position: 'absolute', top: BLEED_TOP, left: 0, width: PHONE_W, height: PHONE_W },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  circle: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitleWrap: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
  topLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: '500', letterSpacing: 1.2 },
  topSource: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  coverWrap: { flex: 1, minHeight: 0, alignItems: 'center', marginTop: spacing.lg, overflow: 'hidden' },
  stars: { flexDirection: 'row', gap: 6, marginTop: spacing.lg },
  bottom: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl + spacing.md },
  bottomOverCard: { paddingBottom: 56 + spacing.lg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: '500' },
  artist: { color: colors.text, fontSize: fontSize.md, marginTop: spacing.xs },
  albumLine: { alignSelf: 'flex-start', maxWidth: '100%', marginTop: 2 },
  album: { color: colors.textSecondary, fontSize: fontSize.sm },
  subInfo: { marginTop: -spacing.sm, marginBottom: spacing.xs, alignSelf: 'flex-start' },
  progress: { marginBottom: spacing.xs, marginTop: spacing.sm },
  track: { height: 14, justifyContent: 'center' },
  trackRest: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.textSecondary, opacity: 0.5 },
  trackFill: { position: 'absolute', left: 0, width: '35%', height: 3, borderRadius: 2, backgroundColor: colors.text },
  thumb: {
    position: 'absolute',
    left: '35%',
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.text,
  },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  time: { color: colors.textTime, fontSize: fontSize.xs },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: spacing.sm,
  },
  playButton: {
    backgroundColor: colors.text,
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomZone: { minHeight: 44, marginTop: spacing.lg },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  bottomRowSpread: { justifyContent: 'space-between', gap: 0, paddingHorizontal: 0 },
  bottomRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  bottomButton: { height: 40, justifyContent: 'center' },
  cardPeek: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: -40,
    height: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  peekPhoto: { flex: 1, backgroundColor: colors.surfaceHighlight },
  peekLabel: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    color: '#fff',
    fontSize: fontSize.sm,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  // A step outside what it marks, so it frames the part rather than cutting it.
  flash: { ...StyleSheet.absoluteFill, margin: -8, borderWidth: 3 },
  // The part whose settings are open: a thin line, held and fainter.
  selected: { borderRadius: 12, borderWidth: 1.5, borderStyle: 'solid', opacity: 0.7 },
  selectedInside: { margin: 6, borderRadius: 36 },
  home: { backgroundColor: colors.background, paddingHorizontal: spacing.lg, gap: spacing.md },
  homeTitle: { color: colors.text, fontSize: fontSize.xxl, marginTop: spacing.lg, marginBottom: spacing.sm },
  homeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  homeTile: {
    width: (PHONE_W - 16 - 2 * spacing.lg - spacing.sm) / 2,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  homeTileText: { flex: 1, color: colors.text, fontSize: fontSize.xs, fontWeight: '600', paddingRight: spacing.sm },
  homeSection: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  homeRow: { flexDirection: 'row', gap: spacing.md },
  homeCard: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHighlight,
    overflow: 'hidden',
  },
  homeMini: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: 96 },
  homeUnder: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: 96, height: 60, borderRadius: radius.lg },
  homeTabs: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: 20,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  mini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    overflow: 'hidden',
  },
  lyricsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  lyricsTitleBox: { flex: 1, alignItems: 'center' },
  lyricsTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  lyricsArtist: { color: colors.textSecondary, fontSize: fontSize.xs },
  sampleNote: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  lyricsBody: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.xxl, gap: spacing.sm, overflow: 'hidden' },
  lyricsControls: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl + spacing.md, gap: spacing.md },
  lyricsButtons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xxl },
  qHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  qHeaderTitle: { color: colors.text, fontSize: fontSize.lg, fontWeight: '500' },
  qList: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  qSection: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500', marginBottom: spacing.sm },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  qTitle: { color: colors.text, fontSize: fontSize.md },
  qArtist: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  miniTitle: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  miniArtist: { color: colors.textSecondary, fontSize: fontSize.xs },
  miniTrack: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
    overflow: 'hidden',
  },
  miniFill: { width: '35%', height: 3, backgroundColor: colors.text },
}));
