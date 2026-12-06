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
import { StyleSheet, Text, View } from 'react-native';

import { COVER, songCoverUrl } from '@/api/data';
import Icon from '@/components/Icon';
import { useDominantColor } from '@/hooks/useDominantColor';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { currentSong, usePlayerStore } from '@/store/player';
import { type PlayerButtonKey, useSettings } from '@/store/settings';
import { colors, fontSize, PILL_RADIUS, radius, spacing, themed, useTheme } from '@/theme';

/** The preview's width; the player keeps a phone's proportions under it. */
const PHONE_W = 168;
const PHONE_H = 340;
const COVER_SIZE = PHONE_W - 2 * 14;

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
    title: song?.title ?? t('Song'),
    artist: song?.artist ?? t('Artist'),
    cover: song ? songCoverUrl(song, COVER.card) : undefined,
  };
}

/** The cover, or a soft block where there is none. */
function PreviewCover({ uri, size, round }: { uri?: string; size: number; round: number }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: round }} contentFit="cover" />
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

export function PlayerScreenPreview() {
  useTheme();
  const { title, artist, cover } = usePreviewSong();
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

  return (
    <View style={[styles.phone, { backgroundColor: base }]}>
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

      <View style={styles.phoneHeader}>
        <Icon name="chevron-down" size={13} color={colors.text} />
        <Bar width={50} height={4} />
        {swap ? (
          <Icon name="heart-outline" size={13} color={colors.text} />
        ) : (
          <Icon name="ellipsis-horizontal" size={13} color={colors.text} />
        )}
      </View>

      {fullBleed && cover ? (
        <View style={{ height: COVER_SIZE + 8 }} />
      ) : (
        <View style={styles.coverBox}>
          <PreviewCover uri={cover} size={COVER_SIZE} round={radius.sm} />
        </View>
      )}

      <View style={styles.titleRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.phoneTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.phoneArtist} numberOfLines={1}>{artist}</Text>
          {showAlbumInfo ? <Bar width="60%" height={4} opacity={0.25} /> : null}
        </View>
        {swap ? (
          <Icon name="ellipsis-horizontal" size={13} color={colors.text} />
        ) : (
          <Icon name="heart-outline" size={13} color={colors.text} />
        )}
      </View>

      {showQuality || showRating ? (
        <View style={styles.badges}>
          {showQuality ? <View style={styles.qualityPill}><Bar width={22} height={3} opacity={0.6} /></View> : null}
          {showRating ? (
            <View style={styles.stars}>
              {[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star-outline" size={8} color={colors.text} />)}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.seek}>
        <View style={styles.seekFill} />
      </View>

      <View style={styles.controls}>
        <Icon name="shuffle" size={11} color={colors.text} />
        {seekSec > 0 ? <MaterialIcons name={`replay-${seekSec}` as 'replay-10'} size={12} color={colors.text} /> : null}
        <Icon name="play-skip-back" size={14} color={colors.text} />
        <View style={styles.play}>
          <Icon name="play" size={13} color={colors.onInverse} />
        </View>
        <Icon name="play-skip-forward" size={14} color={colors.text} />
        {seekSec > 0 ? <MaterialIcons name={`forward-${seekSec}` as 'forward-10'} size={12} color={colors.text} /> : null}
        <Icon name="repeat" size={11} color={colors.text} />
      </View>

      {on.length > 0 ? (
        layout === 'split' ? (
          <View style={[styles.bottomRow, styles.spread]}>
            <View>{devices ? icon('devices') : null}</View>
            <View style={styles.bottomGroup}>{rest.map((b) => icon(b.key))}</View>
          </View>
        ) : (
          <View style={[styles.bottomRow, layout === 'spread' && styles.spread]}>
            {on.map((b) => icon(b.key))}
          </View>
        )
      ) : null}

      {showArtistCard ? <View style={styles.cardPeek} /> : null}
    </View>
  );
}

export function MiniPlayerPreview() {
  useTheme();
  const { title, artist, cover } = usePreviewSong();
  const color = useSettings((s) => s.miniPlayerColorBackground);
  const pills = useSettings((s) => s.miniPlayerPills);
  const progress = useSettings((s) => s.miniPlayerProgress);
  const buttons = useSettings((s) => s.miniPlayerButtons);
  const dominant = useDominantColor(color ? cover : undefined);
  const bg = color ? dominant : colors.surfaceHighlight;
  const round = pills ? PILL_RADIUS : radius.lg;

  return (
    // Blur is not drawn: a sharp copy of what it blurs read as clutter over
    // the title. Its tint is the same either way, and that is what shows.
    <View style={styles.miniStage}>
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
      </View>
    </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
    paddingBottom: 10,
  },
  coverBox: { alignItems: 'center', paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  phoneTitle: { color: colors.text, fontSize: 11, fontWeight: '600' },
  phoneArtist: { color: colors.textSecondary, fontSize: 9 },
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
  miniStage: {
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    padding: spacing.sm,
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
