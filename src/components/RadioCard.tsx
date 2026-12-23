/** Radio card for the Home shelf: the radio's picture, its name and who
 *  else plays in it underneath. */
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { Cover } from './Cover';
import { COVER } from '@/api/data';
import { songsLabel, useT } from '@/i18n';
import { useAccent } from '@/hooks/useAccent';
import { haptic } from '@/lib/haptics';
import { usePlayerStore } from '@/store/player';
import { collageCovers } from '@/lib/radioArt';
import { hslToHex, toHsl } from '@/lib/radioColors';
import { POSTER_LEADING, posterInks, posterName, type PosterInks } from '@/lib/radioPoster';
import { PlayingBars } from './PlayingBars';
import { openRadioMenu } from './RadioMenuSheet';
import { useSettings } from '@/store/settings';
import { useRadios, type RadioDef } from '@/store/radios';
import { useUnwantedKey } from '@/store/ratings';
import { radioShown } from '@/lib/radioBuild';
import { tintForMode } from '@/hooks/useDominantColor';
import { fontSize, lineHeight, radius, spacing, themed, useTheme, useThemeMode, type ThemeMode } from '@/theme';

/** Blending needs Android 10; before that the photo keeps its colours. */
const CAN_BLEND = Platform.OS !== 'android' || Number(Platform.Version) >= 29;

/** The radio's two colours. Its neighbours on the shelf count, so no two
 *  side by side come out the same; the screen asks the same way. */
export function useRadioInks(id: string): PosterInks {
  const defs = useRadios((s) => s.defs);
  return useMemo(() => posterInks(id, defs.map((d) => d.seed.id)), [id, defs]);
}

/**
 * The seed's photo printed on the paper: taken to grey, given more contrast
 * and multiplied by the paper's colour. A server with no picture of the
 * artist answers with an error, and then there is only paper: the name is a
 * poster on its own.
 */
function PrintedPhoto({
  uri,
  paper,
  width,
  height,
  style,
}: {
  uri: string | undefined;
  paper: string;
  width: number;
  height: number;
  style?: ViewStyle;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!uri || failed === uri) return null;
  const side = Math.max(width, height);
  return (
    <View style={[styles.photo, { width, height }, style]}>
      {/* Faces sit above the middle, so what is cropped comes off the bottom. */}
      <View style={{ position: 'absolute', left: (width - side) / 2, top: (height - side) * 0.25 }}>
        <Cover uri={uri} size={side} transition={0} onFailed={setFailed} style={styles.square} />
      </View>
      {CAN_BLEND ? (
        <>
          <View style={[StyleSheet.absoluteFill, styles.grey]} />
          <View style={[StyleSheet.absoluteFill, styles.darker]} />
          <View style={[StyleSheet.absoluteFill, styles.lighter]} />
          <View style={[StyleSheet.absoluteFill, styles.print, { backgroundColor: paper }]} />
          {/* A little paper through the ink, or an all-black cover is a hole. */}
          <View style={[StyleSheet.absoluteFill, styles.lift, { backgroundColor: paper }]} />
        </>
      ) : null}
    </View>
  );
}

/**
 * The radio's picture, like a gig poster in two inks: the name as large as it
 * goes, the seed's photo in the bottom right corner and RADIO beside it.
 */
function RadioPoster({ def, width }: { def: RadioDef; width: number }) {
  const { paper, ink } = useRadioInks(def.seed.id);
  const pad = Math.round(width * 0.05);
  const name = posterName(def.seed.name, width - pad * 2, width * 0.37);
  return (
    <View style={[styles.poster, { width, height: width, backgroundColor: paper }]}>
      <PrintedPhoto
        uri={collageCovers(def)[0]}
        paper={paper}
        width={Math.round(width * 0.65)}
        height={Math.round(width * 0.57)}
        style={styles.corner}
      />
      <View style={{ position: 'absolute', left: pad, right: pad, top: pad - name.size * 0.2 }}>
        {name.lines.map((line, i) => (
          // A Text per line, each in its own full height and pulled up over
          // the one before: a tight lineHeight cuts the accents off capitals.
          <Text
            key={i}
            allowFontScaling={false}
            numberOfLines={1}
            // The sizes are worked out for the system's font; a wider one the
            // user picked shrinks to fit.
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            style={[
              styles.name,
              {
                color: ink,
                fontSize: name.size,
                lineHeight: name.size * NAME_BOX,
                letterSpacing: name.size * -0.04,
                marginTop: i ? name.size * (POSTER_LEADING - NAME_BOX) : 0,
              },
            ]}
          >
            {line}
          </Text>
        ))}
      </View>
      <Text allowFontScaling={false} style={[styles.kicker, { color: ink, left: pad, bottom: pad }]}>
        RADIO
      </Text>
    </View>
  );
}

/** Height of a line's own box, in ems: room for an accent on a capital. */
const NAME_BOX = 1.2;

/** The page under a radio's header: its paper, deep enough in the dark theme
 *  for the grey text on it, which the yellow and the pink were not. */
export function radioPage(paper: string, mode: ThemeMode): string {
  if (mode === 'light') return tintForMode(paper, mode, true);
  const [h, s] = toHsl(paper);
  return hslToHex(h, Math.min(s, 60), 18);
}

/** The radio screen's header: the poster's photo from edge to edge in the
 *  same ink, melting into the page. The name is in the title under it. */
export function RadioHeader({ def, width, height }: { def: RadioDef; width: number; height: number }) {
  const mode = useThemeMode();
  const { paper } = useRadioInks(def.seed.id);
  const page = radioPage(paper, mode);
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: paper }}>
      <PrintedPhoto uri={collageCovers(def, COVER.full)[0]} paper={paper} width={width} height={height} />
      {/* For the bar's buttons, which are dark in the light theme. */}
      <LinearGradient
        colors={mode === 'light' ? [`${page}E6`, `${page}00`] : ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)']}
        locations={mode === 'light' ? [0.1, 0.5] : [0, 0.4]}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[`${page}00`, page]}
        locations={[0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

export const RadioCard = memo(function RadioCard({
  def: saved,
  width,
}: {
  def: RadioDef;
  width: number;
}) {
  // Memoised, so it has to ask for a repaint on a theme change itself.
  useTheme();
  const t = useT();
  const lang = useSettings((s) => s.language);
  useUnwantedKey();
  const def = radioShown(saved);
  const playingHere = usePlayerStore((s) => s.sourceHref === `/artist-radio/${def.seed.id}`);
  const accent = useAccent();
  const similar = def.similar.slice(0, 3).map((a) => a.name);
  // Who else plays; with nobody beside the seed, how much is in it.
  const artists =
    similar.length > 0
      ? similar.join(', ')
      : def.tracks
        ? songsLabel(def.tracks.length, lang)
        : t('Radio');

  return (
    <Link href={`/artist-radio/${def.seed.id}`} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.container, { width }])}
        accessibilityRole="button"
        accessibilityLabel={def.seed.name}
        onLongPress={() => {
          haptic('light');
          openRadioMenu(saved, def.tracks ?? []);
        }}
      >
        <RadioPoster def={def} width={width} />
        {/* The name is on the picture; underneath, who else plays. The radio
            that is playing says so where a list's playing row does: the
            bars, and its line in the accent. */}
        <View style={styles.caption}>
          {playingHere ? <PlayingBars size={12} /> : null}
          <Text style={[styles.artists, playingHere && { color: accent }]} numberOfLines={1}>
            {artists}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
});

const styles = themed((t) => ({
  container: { gap: spacing.xs },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  artists: {
    flexShrink: 1,
    color: t.textSecondary,
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
  },
  poster: { overflow: 'hidden', borderRadius: radius.md },
  photo: { overflow: 'hidden', isolation: 'isolate' },
  corner: { position: 'absolute', right: 0, bottom: 0 },
  square: { borderRadius: 0, borderWidth: 0 },
  grey: { backgroundColor: '#808080', mixBlendMode: 'saturation' },
  darker: { backgroundColor: '#DADADA', mixBlendMode: 'color-burn' },
  lighter: { backgroundColor: '#303030', mixBlendMode: 'color-dodge' },
  print: { mixBlendMode: 'multiply' },
  lift: { mixBlendMode: 'screen', opacity: 0.14 },
  name: { fontWeight: '900', includeFontPadding: false },
  kicker: { position: 'absolute', fontSize: 10, lineHeight: 12, fontWeight: '800' },
}));
