/**
 * The poster itself, drawn here on the phone: the Hologram (2026) template of
 * make a wrapped (https://github.com/DevMatei/make-a-wrapped, by DevMatei,
 * AGPL-3.0), its background and layout, in Geist (OFL-1.1). See
 * THIRD_PARTY_NOTICES.md.
 *
 * Laid out on the template's 1080×1920 canvas and drawn at `scale`, so the
 * same view is the preview on screen and, at full size, the PNG that is shared.
 * So no text here follows the app's or the phone's text size: every one has a
 * fixed place on that canvas, and a bigger one runs into the next.
 */
import { Image } from 'expo-image';
import { useFonts } from 'expo-font';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { CACHED_COVER, coverArtUrl } from '@/api/data';
import type { WrappedStats } from '@/lib/wrapped';

export const POSTER_W = 1080;
export const POSTER_H = 1920;
const TOP = 5;
const PINK = '#f79e98';
const LEFT = 81;
const RIGHT = 565;

const BACKGROUND = require('../../../assets/wrapped/holo-2026.jpg');
const FONTS = {
  'Geist-400': require('../../../assets/wrapped/Geist-400.ttf'),
  'Geist-700': require('../../../assets/wrapped/Geist-700.ttf'),
  'Geist-800': require('../../../assets/wrapped/Geist-800.ttf'),
};

export function usePosterFonts(): boolean {
  const [loaded, error] = useFonts(FONTS);
  return loaded || !!error;
}

/** The top artist's picture, else the top album's cover. */
export function posterArtwork(stats: WrappedStats): string | undefined {
  const url = stats.artists[0]?.image ?? coverArtUrl(stats.albums[0]?.coverArt, 1000);
  // Offline, only what is already in the image cache.
  return url?.startsWith(CACHED_COVER) ? url.slice(CACHED_COVER.length) : url;
}

export function PosterArt({
  stats,
  scale,
  onArtwork,
}: {
  stats: WrappedStats;
  scale: number;
  /** Once the picture is in, or has failed: the poster is complete. */
  onArtwork?: () => void;
}) {
  const s = (n: number) => n * scale;
  const font = (weight: 400 | 700 | 800, size: number, spacing = 0): TextStyle => ({
    fontFamily: `Geist-${weight}`,
    fontSize: s(size),
    letterSpacing: s(spacing),
    color: PINK,
    includeFontPadding: false,
  });
  const label = font(400, 32);
  const item = { ...font(700, 40, -0.7), lineHeight: s(56) };
  const big = font(800, 64, -3);
  const art = posterArtwork(stats);

  const at = (x: number, y: number, width?: number) => ({
    position: 'absolute' as const,
    left: s(x),
    top: s(y),
    ...(width ? { width: s(width) } : null),
  });

  const list = (names: string[], x: number, width: number) => (
    <View style={at(x, 1111, width)}>
      {names.slice(0, TOP).map((name, i) => (
        <Text allowFontScaling={false} key={i} style={item} numberOfLines={1}>
          {`${i + 1}  ${name}`}
        </Text>
      ))}
    </View>
  );

  return (
    <View style={{ width: s(POSTER_W), height: s(POSTER_H), overflow: 'hidden' }}>
      <Image source={BACKGROUND} style={StyleSheet.absoluteFill} contentFit="cover" />
      {art ? (
        <Image
          source={{ uri: art }}
          style={[at(162, 106), { width: s(756), height: s(756) }]}
          contentFit="cover"
          onLoad={onArtwork}
          onError={onArtwork}
        />
      ) : null}
      <Text allowFontScaling={false} style={[label, at(LEFT, 1048)]}>Top Artists</Text>
      <Text allowFontScaling={false} style={[label, at(RIGHT, 1048)]}>Top Songs</Text>
      {list(stats.artists.map((a) => a.name), LEFT, 465)}
      {list(stats.tracks.map((t) => t.title), RIGHT, 362)}
      <Text allowFontScaling={false} style={[label, at(LEFT, 1469)]}>Minutes Listened</Text>
      <Text allowFontScaling={false} style={[label, at(RIGHT, 1469)]}>Top Genre</Text>
      <Text allowFontScaling={false} style={[big, at(LEFT, 1532, 420)]} numberOfLines={1}>
        {stats.minutes.toLocaleString('en-US')}
      </Text>
      {stats.genre ? (
        <Text allowFontScaling={false} style={[big, { lineHeight: s(79) }, at(RIGHT, 1532, 420)]} numberOfLines={2}>
          {stats.genre}
        </Text>
      ) : null}
    </View>
  );
}
