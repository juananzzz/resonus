/**
 * Live previews for Settings › Player: a small copy of the player screen and
 * of the mini player, drawn from the same settings the real ones read, so a
 * switch shows what it does the moment it is turned instead of asking the
 * listener to go and look.
 *
 * They are drawings, not the real components: the real ones are wired to the
 * player (gestures, the seek bar's clock, the cast picker) and would play,
 * skip or open things from inside a settings page. What they share with the
 * real ones is what the settings change: the background, the corners, which
 * lines and buttons are there and where. The song is the one playing, or a
 * plain stand-in when nothing is.
 */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { COVER, songCoverUrl } from '@/api/data';
import Icon from '@/components/Icon';
import { useDominantColor } from '@/hooks/useDominantColor';
import { useT } from '@/i18n';
import { qualityLabel } from '@/lib/audioQuality';
import { useAuthStore } from '@/store/auth';
import { useDownloads } from '@/store/downloads';
import { currentSong, usePlayerStore } from '@/store/player';
import { type PlayerButtonKey, useSettings } from '@/store/settings';
import { colors, fontSize, PILL_RADIUS, radius, spacing, themed, useTheme } from '@/theme';
import { useAccent } from '@/hooks/useAccent';

/** The preview's width; the player keeps a phone's proportions under it. */
const PHONE_W = 168;
export const PHONE_H = 340;
const COVER_SIZE = PHONE_W - 2 * 14;
/** A phone's mini player width, drawn at that size and shrunk into the preview. */
const MINI_W = 360;

const BUTTON_ICON: Record<PlayerButtonKey, keyof typeof Icon.glyphMap> = {
  devices: 'laptop-outline',
  lyrics: 'mic-outline',
  speed: 'speedometer-outline',
  sleep: 'moon-outline',
  queue: 'layers-outline',
};

/** What both previews show: the song playing, else a stand-in. */
function usePreviewSong() {
  const t = useT();
  const song = usePlayerStore(currentSong);
  return {
    song,
    title: song?.title ?? t('Song'),
    artist: song?.artist ?? t('Artist'),
    cover: song ? songCoverUrl(song, COVER.card) : undefined,
    album: song ? [song.album, song.year].filter(Boolean).join(' · ') : '',
  };
}

/** The quality label the player would show for this song, from the same rule. */
function usePreviewQuality(song: ReturnType<typeof usePreviewSong>['song']): string | null {
  const maxBitRate = useSettings((s) => s.maxBitRate);
  const streamFormat = useSettings((s) => s.streamFormat);
  const dlUri = useDownloads((s) => (song ? s.files[song.id] : undefined));
  const dlBitRate = useDownloads((s) => (song ? s.dlBitRates[song.id] : undefined));
  return song ? qualityLabel(song, maxBitRate, dlUri, dlBitRate, streamFormat) : null;
}

/** The parts of the player a setting can change, for the flash below. */
type Region = 'screen' | 'swap' | 'album' | 'badges' | 'controls' | 'bottom' | 'card';

/**
 * Which part of the preview the last change touched. Compared with the values
 * of the render before, so it is a change the listener made, never the first
 * paint, and a nonce so turning the same switch twice flashes twice.
 */
function useChangedRegion(values: Record<Region, unknown>): { region: Region | null; nonce: number } {
  const prev = useRef(values);
  const [state, setState] = useState<{ region: Region | null; nonce: number }>({ region: null, nonce: 0 });
  useEffect(() => {
    const changed = (Object.keys(values) as Region[]).find((k) => !Object.is(values[k], prev.current[k]));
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
function Flash({ on, nonce, round = 6 }: { on: boolean; nonce: number; round?: number }) {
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
function PreviewCover({ uri, size, round, fit }: { uri?: string; size: number; round: number; fit?: boolean }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: round }} contentFit={fit ? 'contain' : 'cover'} />
  ) : (
    <View style={[styles.coverStandIn, { width: size, height: size, borderRadius: round }]}>
      <Icon name="musical-notes" size={size * 0.35} color={colors.textSecondary} />
    </View>
  );
}

/** A line of text drawn as a bar: what is there matters here, not what it says. */
function Bar({ width, height = 5, opacity = 0.35 }: { width: number | `${number}%`; height?: number; opacity?: number }) {
  return <View style={{ width, height, borderRadius: height / 2, backgroundColor: colors.text, opacity }} />;
}

/** The parts of the preview a tap can pick, each with the settings that draw it. */
export type PreviewZone = 'screen' | 'info' | 'controls' | 'bottom';

interface ZoneProps {
  /** The part whose settings are open: drawn outlined. */
  zone?: PreviewZone;
  /** With it, each part is a button that opens its own settings. */
  onZone?: (zone: PreviewZone) => void;
  /** What a screen reader says for each part. */
  zoneLabel?: (zone: PreviewZone) => string;
}

/** Scales a phone-sized preview without changing its layout. */
function Scaled({ scale, children }: { scale?: number; children: React.ReactNode }) {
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
export function PlayerScreenPreview({ scale, ...zones }: { scale?: number } & ZoneProps = {}) {
  return (
    <Scaled scale={scale}>
      <PlayerScreen {...zones} />
    </Scaled>
  );
}

/** One part of the preview: a button when the screen can open its settings. */
function Zone({
  id,
  zones,
  style,
  children,
}: {
  id: PreviewZone;
  zones: ZoneProps;
  style?: React.ComponentProps<typeof View>['style'];
  children: React.ReactNode;
}) {
  const accent = useAccent();
  if (!zones.onZone) return <View style={style}>{children}</View>;
  return (
    <Pressable
      style={style}
      accessibilityRole="button"
      accessibilityLabel={zones.zoneLabel?.(id)}
      accessibilityState={{ selected: zones.zone === id }}
      onPress={() => zones.onZone?.(id)}
    >
      {children}
      {zones.zone === id ? (
        <View pointerEvents="none" style={[styles.flash, styles.selected, { borderColor: accent }]} />
      ) : null}
    </Pressable>
  );
}

function PlayerScreen(zones: ZoneProps) {
  useTheme();
  const { song, title, artist, cover, album } = usePreviewSong();
  const quality = usePreviewQuality(song);
  const fitCover = useSettings((s) => s.fitCoverArt);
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
  // The same rule as the player: rating is a Subsonic account's.
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  const showRating = showRatingSetting && canRate;
  const dominant = useDominantColor(background === 'color' || fullBleed ? cover : undefined);
  const base = background === 'color' || fullBleed ? dominant : colors.background;

  const on = buttons.filter((b) => b.enabled);
  const devices = on.find((b) => b.key === 'devices');
  const rest = on.filter((b) => b.key !== 'devices');
  const icon = (key: PlayerButtonKey) => <Icon key={key} name={BUTTON_ICON[key]} size={13} color={colors.text} />;
  const { region, nonce } = useChangedRegion({
    screen: `${background}|${fullBleed}|${fitCover}`,
    swap: swap,
    album: showAlbumInfo,
    badges: `${showQuality}|${showRating}`,
    controls: seekSec,
    bottom: `${JSON.stringify(buttons)}|${layout}`,
    card: showArtistCard,
  });

  return (
    <Zone id="screen" zones={zones} style={[styles.phone, { backgroundColor: base }]}>
      {background === 'cover' && cover && !fullBleed ? (
        <>
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={30} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.coverWash }]} />
        </>
      ) : null}
      {fullBleed && cover ? (
        <Image source={{ uri: cover }} style={styles.bleed} contentFit="cover" />
      ) : null}
      <LinearGradient
        colors={[colors.background + '00', colors.background + 'B3']}
        locations={[0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* The heart and the menu trade places here: that is a setting of the
          controls, so the header opens theirs. */}
      <Zone id="controls" zones={zones} style={styles.phoneHeader}>
        <Flash on={region === 'swap'} nonce={nonce} />
        <Icon name="chevron-down" size={13} color={colors.text} />
        <Bar width={50} height={4} />
        {swap ? (
          <Icon name="heart-outline" size={13} color={colors.text} />
        ) : (
          <Icon name="ellipsis-horizontal" size={13} color={colors.text} />
        )}
      </Zone>

      {fullBleed && cover ? (
        <View style={{ height: COVER_SIZE + 8 }} />
      ) : (
        <View style={styles.coverBox}>
          <PreviewCover uri={cover} size={COVER_SIZE} round={radius.sm} fit={fitCover} />
        </View>
      )}

      <Zone id="info" zones={zones}>
      <View style={styles.titleRow}>
        <Flash on={region === 'swap'} nonce={nonce} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.phoneTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.phoneArtist} numberOfLines={1}>{artist}</Text>
          {showAlbumInfo ? (
            <View>
              <Flash on={region === 'album'} nonce={nonce} round={3} />
              {album ? (
                <Text style={styles.phoneAlbum} numberOfLines={1}>{album}</Text>
              ) : (
                <Bar width="60%" height={4} opacity={0.25} />
              )}
            </View>
          ) : null}
        </View>
        {swap ? (
          <Icon name="ellipsis-horizontal" size={13} color={colors.text} />
        ) : (
          <Icon name="heart-outline" size={13} color={colors.text} />
        )}
      </View>

      {showQuality || showRating ? (
        <View style={styles.badges}>
          <Flash on={region === 'badges'} nonce={nonce} />
          {showQuality ? (
            <View style={styles.qualityPill}>
              {quality ? (
                <Text style={styles.qualityText} numberOfLines={1}>{quality}</Text>
              ) : (
                <Bar width={22} height={3} opacity={0.6} />
              )}
            </View>
          ) : null}
          {showRating ? (
            <View style={styles.stars}>
              {[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star-outline" size={8} color={colors.text} />)}
            </View>
          ) : null}
        </View>
      ) : null}
      </Zone>

      <View style={styles.seek}>
        <View style={styles.seekFill} />
      </View>

      <Zone id="controls" zones={zones} style={styles.controls}>
        <Flash on={region === 'controls'} nonce={nonce} />
        <Icon name="shuffle" size={11} color={colors.text} />
        {seekSec > 0 ? <MaterialIcons name={`replay-${seekSec}` as 'replay-10'} size={12} color={colors.text} /> : null}
        <Icon name="play-skip-back" size={14} color={colors.text} />
        <View style={styles.play}>
          <Icon name="play" size={13} color={colors.onInverse} />
        </View>
        <Icon name="play-skip-forward" size={14} color={colors.text} />
        {seekSec > 0 ? <MaterialIcons name={`forward-${seekSec}` as 'forward-10'} size={12} color={colors.text} /> : null}
        <Icon name="repeat" size={11} color={colors.text} />
      </Zone>

      <Zone id="bottom" zones={zones} style={styles.bottomZone}>
      {on.length > 0 ? (
        layout === 'split' ? (
          <View style={[styles.bottomRow, styles.spread]}>
            <Flash on={region === 'bottom'} nonce={nonce} />
            <View>{devices ? icon('devices') : null}</View>
            <View style={styles.bottomGroup}>{rest.map((b) => icon(b.key))}</View>
          </View>
        ) : (
          <View style={[styles.bottomRow, layout === 'spread' && styles.spread]}>
            <Flash on={region === 'bottom'} nonce={nonce} />
            {on.map((b) => icon(b.key))}
          </View>
        )
      ) : null}
      </Zone>

      {showArtistCard ? (
        <View style={styles.cardPeek}>
          <Flash on={region === 'card'} nonce={nonce} round={radius.md} />
        </View>
      ) : null}
      <Flash on={region === 'screen'} nonce={nonce} round={19} />
    </Zone>
  );
}

/** The mini player itself, as the settings draw it. */
function MiniBar() {
  const { title, artist, cover } = usePreviewSong();
  const color = useSettings((s) => s.miniPlayerColorBackground);
  const pills = useSettings((s) => s.miniPlayerPills);
  const progress = useSettings((s) => s.miniPlayerProgress);
  const buttons = useSettings((s) => s.miniPlayerButtons);
  const dominant = useDominantColor(color ? cover : undefined);
  const bg = color ? dominant : colors.surfaceHighlight;
  const round = pills ? PILL_RADIUS : radius.lg;
  const { region, nonce } = useChangedRegion({
    screen: `${color}|${pills}|${progress}|${buttons}`,
    swap: null, album: null, badges: null, controls: null, bottom: null, card: null,
  });
  // Blur is not drawn: a sharp copy of what it blurs read as clutter over the
  // title. Its tint is the same either way, and that is what shows.
  return (
    <View style={[styles.mini, { borderRadius: round, backgroundColor: bg }]}>
      <PreviewCover uri={cover} size={40} round={pills ? 20 : radius.sm} />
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
 * phone as the player's preview. Its bar is drawn at a phone's real width, so
 * the shapes the settings give it read as they will.
 */
export function MiniHomePreview({ scale }: { scale?: number }) {
  useTheme();
  const t = useT();
  return (
    <Scaled scale={scale}>
      <View style={[styles.phone, styles.home]}>
        <Text style={styles.homeTitle}>{t('Home')}</Text>
        <View style={styles.homeGrid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.homeTile}>
              <View style={styles.homeTileArt} />
              <Bar width="55%" height={4} opacity={0.3} />
            </View>
          ))}
        </View>
        <Bar width="40%" height={6} opacity={0.4} />
        <View style={styles.homeRow}>
          <View style={styles.homeCard} />
          <View style={styles.homeCard} />
        </View>
        <View style={styles.homeMini}>
          <View style={{ width: MINI_W, transform: [{ scale: (PHONE_W - 14) / MINI_W }], transformOrigin: 'left' }}>
            <MiniBar />
          </View>
        </View>
        <View style={styles.homeTabs}>
          {(['home', 'search', 'disc-outline', 'library-outline'] as const).map((n) => (
            <Icon key={n} name={n} size={12} color={colors.textSecondary} />
          ))}
        </View>
      </View>
    </Scaled>
  );
}

const styles = themed((colors) => ({
  coverStandIn: { backgroundColor: colors.surfaceHighlight, alignItems: 'center', justifyContent: 'center' },
  phone: {
    width: PHONE_W,
    height: PHONE_H,
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: 3,
    borderColor: colors.surfaceHighlight,
    overflow: 'hidden',
    paddingHorizontal: 11,
  },
  bleed: { position: 'absolute', top: 0, left: 0, width: PHONE_W, height: PHONE_W + 4 },
  phoneHeader: {
    marginTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 3,
    paddingBottom: 3,
    marginBottom: 7,
  },
  coverBox: { alignItems: 'center', paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  phoneTitle: { color: colors.text, fontSize: 11, fontWeight: '600' },
  phoneArtist: { color: colors.textSecondary, fontSize: 9 },
  phoneAlbum: { color: colors.textSecondary, fontSize: 8 },
  qualityText: { color: colors.textSecondary, fontSize: 7 },
  // A step outside what it marks, so it frames the part rather than cutting it.
  flash: { ...StyleSheet.absoluteFill, margin: -3, borderWidth: 1.5 },
  // The part whose settings are open: the same frame, held and fainter.
  selected: { borderRadius: 6, opacity: 0.6, borderStyle: 'dashed' },
  bottomZone: { minHeight: 26 },
  home: { backgroundColor: colors.background, paddingTop: 16, gap: 8 },
  homeTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  homeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  homeTile: {
    width: (PHONE_W - 22 - 6 - 5) / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: 4,
    overflow: 'hidden',
  },
  homeTileArt: { width: 18, height: 18, backgroundColor: colors.surfaceHighlight },
  homeRow: { flexDirection: 'row', gap: 6 },
  homeCard: { flex: 1, aspectRatio: 1, borderRadius: 6, backgroundColor: colors.surfaceHighlight },
  homeMini: { position: 'absolute', left: 7, right: 7, bottom: 32, height: 36, justifyContent: 'center' },
  homeTabs: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 },
  qualityPill: {
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.textSecondary,
  },
  stars: { flexDirection: 'row', gap: 1 },
  seek: { height: 2, borderRadius: 1, backgroundColor: colors.highlight, marginTop: 10, overflow: 'hidden' },
  seekFill: { width: '35%', height: 2, backgroundColor: colors.text },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  play: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 12,
  },
  spread: { justifyContent: 'space-between' },
  bottomGroup: { flexDirection: 'row', gap: 14 },
  cardPeek: {
    position: 'absolute',
    left: 11,
    right: 11,
    bottom: -14,
    height: 26,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHighlight,
  },
  mini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    overflow: 'hidden',
  },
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
