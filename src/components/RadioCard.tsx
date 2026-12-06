/** Radio card for the Home shelf: the radio's picture, its name and who
 *  else plays in it underneath. */
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Cover } from './Cover';
import Icon from './Icon';
import { songsLabel, useT } from '@/i18n';
import { useAccent } from '@/hooks/useAccent';
import { haptic } from '@/lib/haptics';
import { usePlayerStore } from '@/store/player';
import { collageCovers, textOn } from '@/lib/radioArt';
import { PlayingBars } from './PlayingBars';
import { openRadioMenu } from './RadioMenuSheet';
import { useSettings } from '@/store/settings';
import { type RadioDef } from '@/store/radios';
import { tintForMode } from '@/hooks/useDominantColor';
import { colors, fontSize, lineHeight, radius, spacing, themed, useTheme, useThemeMode } from '@/theme';

/**
 * The radio's picture, drawn as views: the seed artist in a big circle over
 * the radio's colour, two of its neighbours in small ones tucked under its
 * lower edge, and a small RADIO tag. Every circle sits whole inside the
 * square and wears a ring, so a picture as dark as the colour behind it
 * (an all-black cover) still reads as a circle rather than a hole.
 *
 * No name on the picture: the card says it underneath, in the same place an
 * album card says its title.
 */
function RadioCollage({
  def,
  width,
  bare,
  color,
}: {
  def: RadioDef;
  width: number;
  /** The background, when it is not the one the radio was built with. */
  color?: string;
  /** No tag: the screen that wears this as its header says what it is. */
  bare?: boolean;
}) {
  const bg = color || def.color || colors.surfaceHighlight;
  const ink = textOn(bg);
  const light = ink !== '#FFFFFF';
  const covers = collageCovers(def);
  const big = Math.round(width * COLLAGE.big);
  const small = Math.round(width * COLLAGE.small);
  const ring = Math.max(2, Math.round(width * 0.015));
  const smallTop = Math.round(width * COLLAGE.smallTop);
  const inset = Math.round(width * 0.1);
  const disc = (uri: string | undefined, size: number, left: number, top: number, edge: string, key: string) => (
    <View
      key={key}
      style={[
        styles.disc,
        { left, top, width: size + ring * 2, height: size + ring * 2, borderWidth: ring, borderColor: edge },
      ]}
    >
      <Cover uri={uri} size={size} rounded placeholderIcon="person-outline" transition={0} />
    </View>
  );
  return (
    <View style={[styles.collage, { width, height: width, backgroundColor: bg }]}>
      {/* Only on the card: in the screen's header the square is a part of a
          wider frame, and a shade of its own would show where it ends. */}
      {bare ? null : (
        <LinearGradient
          colors={light ? ['rgba(255,255,255,0.18)', 'rgba(0,0,0,0.06)'] : ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.32)']}
          style={StyleSheet.absoluteFill}
        />
      )}
      {disc(
        covers[0],
        big,
        Math.round((width - big) / 2) - ring,
        Math.round(width * COLLAGE.bigTop) - ring,
        light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.22)',
        'seed',
      )}
      {/* Ringed in the background colour: they sit in front of the big one
          and the ring is what cuts them out of it. */}
      {covers.length > 1 ? disc(covers[1], small, inset - ring, smallTop - ring, bg, 'left') : null}
      {covers.length > 2 ? disc(covers[2], small, width - inset - small - ring, smallTop - ring, bg, 'right') : null}
      {bare ? null : (
        <View style={[styles.tag, { backgroundColor: light ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.16)' }]}>
          <Icon name="radio-outline" size={11} color={ink} />
          <Text style={[styles.tagText, { color: ink }]}>RADIO</Text>
        </View>
      )}
    </View>
  );
}

/** Where the circles sit, as fractions of the square's side. */
const COLLAGE = { big: 0.56, bigTop: 0.15, small: 0.28, smallTop: 0.56 };
/** The band the circles take, top of the big one to the bottom of the small
 *  ones: what the radio screen's header fits between its bars and its edge. */
const COLLAGE_BAND = { top: COLLAGE.bigTop - 0.02, height: COLLAGE.smallTop + COLLAGE.small + 0.02 - (COLLAGE.bigTop - 0.02) };

/** The radio's picture, shared with the radio screen so the shelf and the
 *  screen show one image. `cropHeight` turns the square into a shorter,
 *  full-bleed rectangle for the screen's header, with the circles fitted
 *  into it whole; `bare` leaves the tag off, for that header. */
export function RadioArt({
  def,
  width,
  cropHeight,
  bare,
  padTop = 0,
}: {
  def: RadioDef;
  width: number;
  cropHeight?: number;
  bare?: boolean;
  /** What covers the top of a cropped header (status bar and top bar): the
   *  circles are fitted below it instead of hanging under it. */
  padTop?: number;
}) {
  // The screen's header takes the colour in the current appearance, like the
  // gradient it runs into; the card keeps the radio's own.
  const mode = useThemeMode();
  const tint = bare && def.color ? tintForMode(def.color, mode, true) : undefined;
  const height = cropHeight ?? width;
  // Corners only when the art is the card's full square: the screen's cover
  // runs edge to edge of the display and has none.
  const frame = {
    width,
    height,
    overflow: 'hidden' as const,
    borderRadius: cropHeight == null ? radius.md : 0,
    backgroundColor: tint || def.color || colors.surfaceHighlight,
  };
  if (height >= width) {
    return (
      <View style={frame}>
        <RadioCollage def={def} width={width} bare={bare} color={tint} />
      </View>
    );
  }
  // Scaled so the band the circles take fits between the bars and the
  // bottom edge, and centred there; the rest of the square is the same
  // colour as the frame, so where it ends does not show.
  const room = height - padTop - spacing.lg;
  const side = Math.min(width * 1.4, room / COLLAGE_BAND.height);
  const top = padTop + (room - side * COLLAGE_BAND.height) / 2 - side * COLLAGE_BAND.top;
  return (
    <View style={frame}>
      <View style={{ position: 'absolute', left: (width - side) / 2, top }}>
        <RadioCollage def={def} width={side} bare color={tint} />
      </View>
    </View>
  );
}

export const RadioCard = memo(function RadioCard({
  def,
  width,
}: {
  def: RadioDef;
  width: number;
}) {
  // Memoised, so it has to ask for a repaint on a theme change itself.
  useTheme();
  const t = useT();
  const lang = useSettings((s) => s.language);
  const playingHere = usePlayerStore((s) => s.sourceHref === `/artist-radio/${def.seed.id}`);
  const accent = useAccent();
  const similar = def.similar.slice(0, 3).map((a) => a.name);
  // Under the name, who else plays; with nobody beside it, how much is in it.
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
          openRadioMenu(def, def.tracks ?? []);
        }}
      >
        <RadioArt def={def} width={width} />
        {/* Laid out like an album card's title and artist. The radio that is
            playing says so where a list's playing row does: the bars, and
            its name in the accent. */}
        <View style={styles.caption}>
          {playingHere ? <PlayingBars size={12} /> : null}
          <Text style={[styles.name, playingHere && { color: accent }]} numberOfLines={1}>
            {def.seed.name}
          </Text>
        </View>
        <Text style={styles.artists} numberOfLines={1}>
          {artists}
        </Text>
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
  name: {
    flexShrink: 1,
    color: t.text,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    fontWeight: '500',
  },
  artists: {
    color: t.textSecondary,
    fontSize: fontSize.xs,
    lineHeight: lineHeight.xs,
  },
  collage: {
    // The radius is the frame's, outside.
    overflow: 'hidden',
  },
  disc: {
    position: 'absolute',
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  tag: {
    position: 'absolute',
    left: spacing.sm,
    top: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  tagText: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
}));
