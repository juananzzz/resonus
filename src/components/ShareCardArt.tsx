/**
 * A song as a picture for stories: its cover, its name and, if picked, a few
 * lines of its lyrics, on the cover's own colour.
 *
 * Laid out on a 1080×1920 canvas, the size of a story, and drawn at `scale`:
 * the same view is the preview on screen and, at full size off screen, the PNG
 * that is shared (the way the Wrapped poster is made).
 *
 * Three backgrounds to pick from: a gradient of the cover's colour, the cover
 * itself blurred, or near black.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { toneOf } from '@/hooks/useDominantColor';

export const CARD_W = 1080;
/** What is behind the card: the cover's colour, the cover itself blurred, or near black. */
export type CardBackground = 'color' | 'blur' | 'dark';
export const CARD_H = 1920;

const LOGO = require('../../assets/images/icon-transparent.png');

export function ShareCardArt({
  scale,
  cover,
  color,
  title,
  artist,
  lines,
  background = 'color',
  onCover,
  onBackdrop,
}: {
  scale: number;
  cover?: string;
  /** The cover's colour, `#rrggbb`. */
  color: string;
  title: string;
  artist?: string;
  /** Lyrics lines to quote, in order; none leaves the cover bigger. */
  lines: string[];
  background?: CardBackground;
  /** Once the cover is in, or has failed: the picture is complete. */
  onCover?: () => void;
  /** The same for the blurred cover behind, when that is the background. */
  onBackdrop?: () => void;
}) {
  const s = (n: number) => n * scale;
  const quoting = lines.length > 0;
  // Deep enough under white text whatever the cover, and still its hue.
  const top = toneOf(color, 0.34, 0.55);
  const bottom = toneOf(color, 0.1, 0.45);

  const art = (size: number, corner: number) => (
    <View
      style={{
        width: s(size),
        height: s(size),
        borderRadius: s(corner),
        overflow: 'hidden',
        backgroundColor: 'rgba(255,255,255,0.08)',
      }}
    >
      {cover ? (
        <Image
          source={{ uri: cover }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={0}
          onLoad={onCover}
          onError={onCover}
        />
      ) : null}
    </View>
  );

  return (
    <View style={{ width: s(CARD_W), height: s(CARD_H), overflow: 'hidden' }}>
      {background === 'dark' ? (
        <LinearGradient colors={['#1c1c1e', '#050505']} style={StyleSheet.absoluteFill} />
      ) : background === 'blur' && cover ? (
        <>
          {/* Blurred on the CPU (`blurRadius`), so it is in the pixels the
              capture reads, unlike a blur view drawn by the GPU. Scaled with
              the card so the preview and the PNG look alike. */}
          <Image
            source={{ uri: cover }}
            style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.3 }] }]}
            contentFit="cover"
            blurRadius={Math.max(4, s(60))}
            transition={0}
            onLoad={onBackdrop}
            onError={onBackdrop}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.8)']}
            style={StyleSheet.absoluteFill}
          />
        </>
      ) : (
        <LinearGradient colors={[top, bottom]} style={StyleSheet.absoluteFill} />
      )}
      {quoting ? (
        // A lyrics card: the words are the picture, so they get the room, and
        // the song is said small above them, cover beside its name.
        <View style={[styles.body, { paddingHorizontal: s(110), paddingBottom: s(120) }]}>
          <View style={[styles.row, { gap: s(36) }]}>
            {art(200, 24)}
            <View style={styles.rowText}>
              <Text style={[styles.title, { fontSize: s(50), lineHeight: s(62) }]} numberOfLines={2}>
                {title}
              </Text>
              {artist ? (
                <Text
                  style={[styles.artist, { fontSize: s(38), lineHeight: s(50), marginTop: s(6) }]}
                  numberOfLines={1}
                >
                  {artist}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={{ marginTop: s(96), gap: s(24) }}>
            {lines.map((line, i) => (
              <Text
                key={i}
                style={[styles.line, { fontSize: s(68), lineHeight: s(86) }]}
                numberOfLines={3}
              >
                {line}
              </Text>
            ))}
          </View>
        </View>
      ) : (
        <View style={[styles.body, { paddingHorizontal: s(130), paddingBottom: s(120) }]}>
          {art(820, 36)}
          <Text
            style={[styles.title, { fontSize: s(64), lineHeight: s(78), marginTop: s(64) }]}
            numberOfLines={2}
          >
            {title}
          </Text>
          {artist ? (
            <Text
              style={[styles.artist, { fontSize: s(42), lineHeight: s(54), marginTop: s(12) }]}
              numberOfLines={1}
            >
              {artist}
            </Text>
          ) : null}
        </View>
      )}
      <View style={[styles.footer, { bottom: s(96), gap: s(18) }]}>
        <Image source={LOGO} style={{ width: s(56), height: s(56), borderRadius: s(14) }} />
        <Text style={[styles.brand, { fontSize: s(38) }]}>Resonus</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center' },
  title: { color: '#ffffff', fontWeight: '800', includeFontPadding: false },
  artist: { color: 'rgba(255,255,255,0.75)', fontWeight: '500', includeFontPadding: false },
  line: { color: '#ffffff', fontWeight: '800', includeFontPadding: false },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowText: { flex: 1 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { color: 'rgba(255,255,255,0.85)', fontWeight: '700', includeFontPadding: false },
});
