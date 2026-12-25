/**
 * The Appearance preview: an album page, drawn from the settings Appearance
 * holds (what each song row shows, what the header carries, the corners, the
 * swipes) and from the album of the song playing, its own tracks, genres and
 * artist photo. Laid out at a phone's size with the page's own measures (see
 * `TrackListView` and `TrackRow`) and scaled as a whole, like the player's.
 *
 * Where the album has nothing for a setting to show (no description, one
 * disc, no genres, no ratings), a placeholder stands in, so turning the
 * switch still shows what it does.
 */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { COVER, coverArtUrl, getAlbum, songCoverUrl } from '@/api/data';
import type { Song } from '@/api/subsonic';
import { Backdrop } from '@/components/Backdrop';
import { Cover, useCoverRadius } from '@/components/Cover';
import { BleedFades } from '@/components/BleedArtwork';
import { ExplicitBadge } from '@/components/ExplicitBadge';
import Icon from '@/components/Icon';
import { FRAMELESS } from '@/components/PreviewZoom';
import {
  Flash,
  PHONE_H,
  PHONE_W,
  Scaled,
  useChangedRegion,
  usePreviewSong,
  Zone,
  type ZoneProps,
  SAMPLE_COVER,
  SAMPLE_TINT,
  sampleCover,
} from '@/components/PlayerPreview';
import { useAccent } from '@/hooks/useAccent';
import { useArtworkEdgeColor } from '@/hooks/useArtworkEdgeColor';
import { useDominantColor } from '@/hooks/useDominantColor';
import { easedFade } from '@/lib/fade';
import { songsLabel, useT } from '@/i18n';
import { albumTitle, splitAlbumVersion } from '@/lib/albumVersion';
import { albumGenres, discHeadersFor } from '@/lib/albumHeader';
import { formatDuration, formatTotalDuration } from '@/lib/format';
import { useAuthStore } from '@/store/auth';
import { type SwipeAction, useSettings } from '@/store/settings';
import { colors, fontSize, radius, spacing, themed, tracking, transparentOf, useTheme } from '@/theme';

/** The parts of the album page a tap can pick. */
export type AlbumZone = 'cover' | 'header' | 'rows';

/** The album page's cover size on a phone (see `coverSize` in TrackListView). */
const ALBUM_COVER = Math.round(Math.min(PHONE_W * 0.58, PHONE_H * 0.4, 250));
const STATUS_H = 36;
const ROWS = 7;

/** A cover as the page draws it: a URL through `Cover`, or the bundled
 *  sample, with the corners the settings give covers of that size. */
function Art({ art, size }: { art: string | number | undefined; size: number }) {
  const corner = useCoverRadius(size);
  if (typeof art === 'number') {
    return <Image source={art} style={{ width: size, height: size, borderRadius: corner }} contentFit="cover" />;
  }
  return <Cover uri={art} size={size} />;
}

/**
 * The songs the page shows with nothing playing: every setting of the rows
 * needs a row to show itself on. One is explicit, one a favourite; the
 * rating, the duration and the covers come out of the settings as usual.
 */
function sampleSongs(t: (s: string) => string): Song[] {
  const durations = [214, 187, 251, 199, 236, 172, 205];
  return durations.map((duration, i) => ({
    id: `sample-${i}`,
    title: `${t('Song')} ${i + 1}`,
    artist: t('Artist'),
    album: t('Album'),
    duration,
    track: i + 1,
    ...(i === 1 ? { explicitStatus: 'explicit' } : {}),
    ...(i === 2 ? { starred: '2024-01-01' } : {}),
  })) as Song[];
}

/** The icon each swipe wears, as on the row's own strip. */
const SWIPE_ICON: Record<Exclude<SwipeAction, 'off'>, keyof typeof Icon.glyphMap> = {
  queue: 'list',
  next: 'play-forward',
  favorite: 'heart',
  menu: 'ellipsis-horizontal',
};

/**
 * `kind` picks the page: an album (numbered rows, the header's artist,
 * discs, genres, the full-bleed cover) or a playlist (the queue's songs as
 * its rows, each with its artist and, where that is on, its cover). The
 * list settings mostly show on the second: album rows are numbered and never
 * carry covers.
 */
export function AlbumPagePreview({
  scale,
  stage,
  swipes = false,
  kind = 'album',
  ...zones
}: {
  scale?: number;
  /** Given, the preview comes up close to the zone open (see `ZoomStage`). */
  stage?: { width: number; height: number };
  swipes?: boolean;
  kind?: 'album' | 'playlist';
} & ZoneProps<AlbumZone>) {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const lang = useSettings((s) => s.language);
  const { song, list } = usePreviewSong();
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const albumId = song?.albumId;
  const { data } = useQuery({
    queryKey: ['album', albumId],
    queryFn: () => getAlbum(albumId!),
    enabled: canFetch && !!albumId,
  });
  const showArtwork = useSettings((s) => s.showListArtwork);
  const showDuration = useSettings((s) => s.showSongDuration);
  const showRating = useSettings((s) => s.showListRating);
  const showExplicit = useSettings((s) => s.showExplicitTag);
  const showDescription = useSettings((s) => s.showPlaylistDescription);
  const showArtistPhoto = useSettings((s) => s.showArtistPhoto);
  const showDiscs = useSettings((s) => s.showDiscHeaders);
  const showGenres = useSettings((s) => s.showGenreChips);
  const versionDisplay = useSettings((s) => s.albumVersion);
  const fullBleed = useSettings((s) => s.albumFullBleed);
  const blurred = useSettings((s) => s.albumBlurredCover);
  const albumCoverColor = useSettings((s) => s.albumCoverColor);
  const playlistCoverColor = useSettings((s) => s.playlistCoverColor);
  const coverCorners = useSettings((s) => s.coverCorners);
  const borderStyle = useSettings((s) => s.borderStyle);
  const swipeRight = useSettings((s) => s.swipeAction);
  const swipeLeft = useSettings((s) => s.swipeLeftAction);
  const density = useSettings((s) => s.listDensity);
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');

  const album = kind === 'album';
  // The album's own tracks, or failing that the queue around the song; a
  // playlist is the queue the song is in, from it on (its album when the
  // song came on its own, picked at random).
  // With nothing playing, the sample's songs and cover, so every switch still
  // has something to show itself on.
  const sample = !song;
  const songs: Song[] = sample
    ? sampleSongs(t)
    : album
      ? data?.songs ?? list.filter((s) => s.albumId === song.albumId)
      : list.length > 1
        ? list
        : data?.songs ?? list;
  const albumName = album
    ? (data ? albumTitle(data.album, versionDisplay) : song?.album ?? t('Album'))
    : t('Playlist');
  const versionNote =
    album && data && versionDisplay === 'below' ? splitAlbumVersion(data.album.name, data.album.version).version : undefined;
  const albumArtist = data?.album.artist ?? song?.artist ?? t('Artist');
  const artistId = data?.album.artistId ?? song?.artistId;
  const cover: string | number | undefined = song ? songCoverUrl(song, COVER.card) : SAMPLE_COVER;
  const coverColor = album ? albumCoverColor : playlistCoverColor;
  const tint = useDominantColor(coverColor && typeof cover === 'string' ? cover : undefined);
  const dominant = sample ? SAMPLE_TINT : tint;
  const bleeds = album && fullBleed && !!cover;
  const edge = useArtworkEdgeColor(bleeds && coverColor && typeof cover === 'string' ? cover : undefined);
  /** What the wide cover fades into. */
  const bleedInto = coverColor && sample ? SAMPLE_TINT : edge;
  const year = data?.album.year ?? song?.year;
  const totalSec = songs.reduce((acc, s) => acc + (s.duration ?? 0), 0);
  const meta = [album ? t('Album') : t('Playlist'), album && year ? String(year) : null, songsLabel(songs.length || 1, lang), totalSec > 0 ? formatTotalDuration(totalSec) : null]
    .filter(Boolean)
    .join(' · ');
  // An album's own words; a playlist's are a stand-in sentence, so the switch
  // always has something to show without quoting someone's playlist.
  const description = album ? data?.album.comment?.trim() : t('A few words about this playlist.');
  const genres = data ? albumGenres(data.album, data.songs) : [];
  const realDiscs = discHeadersFor(songs, data?.album.discTitles, true, (n) => t('Disc {n}', { n }));
  const discs = album && showDiscs ? realDiscs ?? { 0: t('Disc {n}', { n: 1 }) } : undefined;
  const anyRated = songs.slice(0, ROWS).some((s) => s.userRating);
  const explicit = songs.some((s) => s.explicitStatus === 'explicit');

  const { region, nonce } = useChangedRegion({
    cover: `${coverCorners}|${fullBleed}|${blurred}|${borderStyle}`,
    header: `${coverColor}|${showArtistPhoto}|${showGenres}|${showDescription}|${versionDisplay}`,
    rows: `${showArtwork}|${showDuration}|${showRating}|${showExplicit}|${showDiscs}|${density}`,
    swipes: `${swipeRight}|${swipeLeft}`,
  });

  const backdrop = !!(album && blurred && !fullBleed && cover);

  const row = (s: Song, i: number) => {
    const artistLine = s.artist;
    // A rating to show where the album has none, so the switch shows itself.
    const rating = s.userRating ?? (!anyRated && i === 1 ? 4 : 0);
    const offset = swipes ? (i === 0 && swipeRight !== 'off' ? 84 : i === 1 && swipeLeft !== 'off' ? -84 : 0) : 0;
    const action = offset > 0 ? swipeRight : offset < 0 ? swipeLeft : 'off';
    return (
      <View key={s.id + i}>
        {discs?.[i] ? (
          <View style={styles.discHeader}>
            <Text style={styles.discHeaderText}>{discs[i].toUpperCase()}</Text>
          </View>
        ) : null}
        <View style={styles.swipeBox}>
          {action !== 'off' ? (
            <View style={[styles.swipeStrip, { backgroundColor: accent, alignItems: offset > 0 ? 'flex-start' : 'flex-end' }]}>
              <Flash on={region === 'swipes'} nonce={nonce} />
              <Icon name={SWIPE_ICON[action]} size={22} color={colors.onAccent} />
            </View>
          ) : null}
          <View
            style={[
              styles.row,
              density === 'compact' && styles.rowCompact,
              density === 'spacious' && styles.rowSpacious,
              // Over the blurred cover a row is see-through, as on the page; one
              // slid aside still covers the swipe's strip under it.
              backdrop && offset === 0 && styles.rowClear,
              { transform: [{ translateX: offset }] },
            ]}
          >
            {/* As TrackListView sets it: an album is numbered and shows no
                covers, a playlist shows them when the setting says so. */}
            {!album && showArtwork ? (
              <Art art={sample ? sampleCover(i + 1) : songCoverUrl(s, COVER.thumb)} size={density === 'compact' ? 40 : density === 'spacious' ? 56 : 48} />
            ) : album ? (
              <View style={styles.position}>
                <Text style={[styles.positionText, s.id === song?.id && { color: accent }]}>{s.track ?? i + 1}</Text>
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, s.id === song?.id && { color: accent }]} numberOfLines={1}>
                {s.title}
              </Text>
              {artistLine || s.explicitStatus === 'explicit' ? (
                <View style={styles.subRow}>
                  <ExplicitBadge status={s.explicitStatus} />
                  {artistLine ? <Text style={styles.rowArtist} numberOfLines={1}>{artistLine}</Text> : null}
                </View>
              ) : null}
            </View>
            {s.starred ? <Icon name="heart" size={20} color={accent} /> : null}
            {showRating && canRate && rating ? (
              <View style={styles.rating}>
                {Array.from({ length: rating }).map((_, k) => (
                  <Icon key={k} name="star" size={12} color={accent} />
                ))}
              </View>
            ) : null}
            {showDuration ? <Text style={styles.duration}>{formatDuration(s.duration)}</Text> : null}
            <Icon name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
          </View>
        </View>
      </View>
    );
  };

  const frameless = stage ? FRAMELESS : null;
  const phone = (
    <View style={[styles.phone, { backgroundColor: colors.background }, frameless]}>
      <Backdrop />
      {/* The page's colour from the cover, fading into the page, as the
          album page draws it behind its header. */}
      {backdrop ? (
        <>
          <Image
            source={typeof cover === 'number' ? cover : { uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={60}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.coverWash }]} />
        </>
      ) : !coverColor || bleeds ? null : (
        <LinearGradient
          colors={[dominant, colors.page === 'transparent' ? transparentOf(dominant) : colors.page]}
          locations={[0, 0.55]}
          style={[StyleSheet.absoluteFill, { height: PHONE_H * 0.6 }]}
        />
      )}
      {album && fullBleed && cover ? (
        <Zone id="cover" zones={zones} style={styles.bleedBox}>
          <Image source={typeof cover === 'number' ? cover : { uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <BleedFades height={PHONE_W} color={bleedInto} />
          <LinearGradient {...easedFade(bleedInto, colors.page)} style={styles.bleedBelow} />
          <Flash on={region === 'cover'} nonce={nonce} />
        </Zone>
      ) : null}
      <View style={styles.page}>
        <View style={styles.topBar}>
          <Icon name="chevron-back" size={28} color={colors.text} />
        </View>
        {album && fullBleed && cover ? (
          <View style={{ height: PHONE_W - STATUS_H - 48 - 40 }} />
        ) : (
          <Zone id="cover" zones={zones} style={styles.coverCenter}>
            <View style={Platform.OS === 'android' ? styles.coverShadow : null}>
              <Art art={cover} size={ALBUM_COVER} />
            </View>
            <Flash on={region === 'cover'} nonce={nonce} />
          </Zone>
        )}

        <Zone id="header" zones={zones} style={styles.header}>
          <Flash on={region === 'header'} nonce={nonce} />
          <Text style={styles.title} numberOfLines={2}>{albumName}</Text>
          {versionNote ? <Text style={styles.titleNote} numberOfLines={2}>{versionNote}</Text> : null}
          {album ? (
          <View style={styles.subtitleRow}>
            {showArtistPhoto && (artistId || sample) ? (
              <View style={styles.artistPhoto}>
                <Image
                  source={artistId ? { uri: coverArtUrl(artistId, COVER.thumb) } : sampleCover(4)}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ) : null}
            <Text style={[styles.subtitle, styles.subtitleLink]} numberOfLines={1}>{albumArtist}</Text>
          </View>
          ) : null}
          {/* Only a description the album has: a stand-in of grey lines read
              as a page still loading. */}
          {showDescription && description ? (
            <Text style={styles.description} numberOfLines={2}>{description}</Text>
          ) : null}
          <View style={styles.metaRow}>
            <ExplicitBadge status={explicit ? 'explicit' : undefined} />
            <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
          </View>
          {album && showGenres && genres.length > 0 ? (
            <View style={styles.genres}>
              {genres.slice(0, 3).map((g) => (
                <View key={g} style={styles.genreChip}>
                  <Text style={styles.genreText}>{g}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.actions}>
            <View style={styles.actionsLeft}>
              <Icon name="heart-outline" size={28} color={colors.text} />
              <Icon name="arrow-down-circle-outline" size={28} color={colors.text} />
              <Icon name="ellipsis-horizontal" size={24} color={colors.text} />
            </View>
            <View style={styles.actionsRight}>
              <Icon name="shuffle" size={28} color={colors.text} />
              <View style={[styles.playButton, { backgroundColor: accent }]}>
                <Icon name="play" size={26} color={colors.onAccent} />
              </View>
            </View>
          </View>
        </Zone>

        <Zone id="rows" zones={zones}>
          <Flash on={region === 'rows'} nonce={nonce} />
          {(songs.length > 0 ? songs : []).slice(0, ROWS).map(row)}
        </Zone>
      </View>
    </View>
  );
  return (
    <Scaled scale={scale} stage={stage} focus={zones.zone}>
      {phone}
    </Scaled>
  );
}

const styles = themed((colors) => ({
  // The same phone as the player's preview (see `PlayerPreview`).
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
  page: { paddingHorizontal: spacing.lg },
  topBar: { height: 48, justifyContent: 'center' },
  bleedBox: { position: 'absolute', top: 0, left: 0, width: PHONE_W, height: PHONE_W },
  bleedBelow: { position: 'absolute', top: PHONE_W, left: 0, right: 0, height: 240 },
  coverCenter: { alignItems: 'center', marginBottom: spacing.lg },
  coverShadow: { borderRadius: radius.md, boxShadow: '0px 10px 32px rgba(0, 0, 0, 0.45)' },
  header: { paddingBottom: spacing.lg, gap: spacing.xs },
  title: { color: colors.text, fontSize: fontSize.xxl, letterSpacing: tracking.display, fontWeight: '500' },
  subtitleRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, marginTop: spacing.xs },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.md },
  titleNote: { color: colors.textSecondary, fontSize: fontSize.lg, marginTop: 2 },
  subtitleLink: { color: colors.text, fontWeight: '500' },
  artistPhoto: { width: 24, height: 24, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.surfaceHighlight },
  description: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: spacing.xs, lineHeight: 20 },
  descriptionStandIn: { gap: 8, marginTop: spacing.sm, marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  meta: { color: colors.textSecondary, fontSize: fontSize.sm, flexShrink: 1 },
  genres: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  genreChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
    minHeight: 24,
    justifyContent: 'center',
  },
  genreText: { color: colors.textSecondary, fontSize: fontSize.xs },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg },
  actionsLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  actionsRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  playButton: { width: 56, height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  discHeader: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    marginTop: spacing.xs,
  },
  discHeaderText: { color: colors.textSecondary, fontSize: fontSize.xs, fontWeight: '500', letterSpacing: 0.5 },
  swipeBox: { overflow: 'hidden' },
  swipeStrip: { ...StyleSheet.absoluteFill, justifyContent: 'center', paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: spacing.md,
    backgroundColor: colors.page,
  },
  rowCompact: { paddingVertical: spacing.xs },
  rowSpacious: { paddingVertical: spacing.md },
  rowClear: { backgroundColor: 'transparent' },
  position: { width: 30, alignItems: 'center' },
  positionText: { color: colors.textMuted, fontSize: fontSize.sm },
  rowTitle: { color: colors.text, fontSize: fontSize.md },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  rowArtist: { color: colors.textSecondary, fontSize: fontSize.xs, flexShrink: 1 },
  rating: { flexDirection: 'row', gap: 1 },
  duration: { color: colors.textMuted, fontSize: fontSize.sm },
}));
