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
import { collageCovers } from '@/lib/radioArt';
import { auroraTones, radioPageColor } from '@/lib/radioColors';
import { PlayingBars } from './PlayingBars';
import { openRadioMenu } from './RadioMenuSheet';
import { useSettings } from '@/store/settings';
import { type RadioDef } from '@/store/radios';
import { tintForMode } from '@/hooks/useDominantColor';
import { colors, fontSize, lineHeight, radius, spacing, themed, useTheme, useThemeMode } from '@/theme';

/**
 * The circles of the radio's picture: the seed artist in a big one, two of
 * its neighbours in small ones tucked under its lower edge, and a small
 * RADIO tag. They sit over the blurred photo `RadioArt` lays behind them,
 * which is always darkened, so the rings and the tag are always light on
 * dark. Every circle wears a ring, so a picture as dark as what is behind it
 * (an all-black cover) still reads as a circle rather than a hole.
 *
 * No name on the picture: the card says it underneath, in the same place an
 * album card says its title.
 */
function RadioCollage({ def, width, bare }: { def: RadioDef; width: number; bare?: boolean }) {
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
    <View style={{ width, height: width }}>
      {disc(
        covers[0],
        big,
        Math.round((width - big) / 2) - ring,
        Math.round(width * COLLAGE.bigTop) - ring,
        'rgba(255,255,255,0.4)',
        'seed',
      )}
      {/* Dark rings: they sit in front of the big one and the ring is what
          cuts them out of it. */}
      {covers.length > 1 ? disc(covers[1], small, inset - ring, smallTop - ring, SMALL_RING, 'left') : null}
      {covers.length > 2 ? disc(covers[2], small, width - inset - small - ring, smallTop - ring, SMALL_RING, 'right') : null}
      {bare ? null : (
        <View style={styles.tag}>
          <Icon name="radio-outline" size={11} color="#FFFFFF" />
          <Text style={styles.tagText}>RADIO</Text>
        </View>
      )}
    </View>
  );
}

const SMALL_RING = 'rgba(16,16,20,0.85)';

/** `#rrggbb` with an alpha. */
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/**
 * The aurora: washes of colour from three directions, every one of them
 * turned out of the radio's own colour (`auroraTones`), over a diagonal from
 * warm to deep. No flat background anywhere, and no two radios alike.
 * `fadeTo` melts the bottom into the page colour under a header.
 */
function Aurora({ def, fadeTo }: { def: RadioDef; fadeTo?: string }) {
  const tone = auroraTones(def.color || '#444444');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={[tone.warm, def.color || tone.cool, tone.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[alpha(tone.cool, 0.9), alpha(tone.cool, 0)]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.3, y: 0.7 }}
        style={StyleSheet.absoluteFill}
      />
      {/* The glow rises from the bottom on the card only: under a header the
          bottom is where the page's colour takes over, and a third colour
          crossing it there muddies into brown. */}
      {fadeTo ? (
        <LinearGradient
          colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0)', fadeTo]}
          locations={[0, 0.4, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <LinearGradient
          colors={[alpha(tone.glow, 0.6), alpha(tone.glow, 0)]}
          start={{ x: 0, y: 1 }}
          end={{ x: 0.55, y: 0.35 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

/**
 * The card's picture: the aurora, the seed's photo as a circle so big it
 * runs off the bottom right corner, the name large in the space it leaves,
 * and two neighbours in a small stack at the bottom left.
 */
function AuroraCard({ def, width }: { def: RadioDef; width: number }) {
  const covers = collageCovers(def);
  const big = Math.round(width * 0.9);
  const small = Math.round(width * 0.2);
  const ring = Math.max(2, Math.round(width * 0.02));
  const edge = Math.round(width * 0.07);
  return (
    <>
      <Aurora def={def} />
      <View
        style={[
          styles.disc,
          {
            left: Math.round(width * 0.4),
            top: Math.round(width * 0.34),
            width: big + ring * 2,
            height: big + ring * 2,
            borderWidth: ring,
            borderColor: 'rgba(255,255,255,0.28)',
          },
        ]}
      >
        <Cover uri={covers[0]} size={big} rounded placeholderIcon="person-outline" transition={0} />
      </View>
      {covers.slice(1, 3).map((uri, i) => (
        <View
          key={i}
          style={[
            styles.disc,
            {
              left: edge + i * Math.round(small * 0.7),
              bottom: edge,
              width: small + 4,
              height: small + 4,
              borderWidth: 2,
              borderColor: '#FFFFFF',
            },
          ]}
        >
          <Cover uri={uri} size={small} rounded placeholderIcon="person-outline" transition={0} />
        </View>
      ))}
      <View style={[styles.auroraText, { width: width * 0.62, left: spacing.sm + 2, top: spacing.sm }]}>
        <Text style={styles.auroraKicker}>RADIO</Text>
        <Text style={styles.auroraName} numberOfLines={2}>
          {def.seed.name}
        </Text>
      </View>
    </>
  );
}

/** Where the circles sit, as fractions of the square's side. */
const COLLAGE = { big: 0.54, bigTop: 0.2, small: 0.27, smallTop: 0.6 };
/** The band the circles take, top of the big one to the bottom of the small
 *  ones: what the radio screen's header fits between its bars and its edge. */
const COLLAGE_BAND = { top: COLLAGE.bigTop - 0.02, height: COLLAGE.smallTop + COLLAGE.small + 0.02 - (COLLAGE.bigTop - 0.02) };
/** The band with the seed alone: no room kept under it for circles that
 *  are not there, or the header opens a hole between the picture and the
 *  title. */
const SEED_BAND = { top: COLLAGE.bigTop - 0.02, height: COLLAGE.big + 0.04 };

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
  const tint = bare && def.color ? tintForMode(radioPageColor(def.color), mode, true) : undefined;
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
        {bare ? (
          <>
            <Aurora def={def} />
            <RadioCollage def={def} width={width} bare />
          </>
        ) : (
          <AuroraCard def={def} width={width} />
        )}
      </View>
    );
  }
  // Scaled so the band the circles take fits between the bars and the
  // bottom edge, and centred there; the rest of the square is the same
  // colour as the frame, so where it ends does not show.
  const band = collageCovers(def).length > 1 ? COLLAGE_BAND : SEED_BAND;
  const room = height - padTop - spacing.lg;
  const side = Math.min(width * 1.4, room / band.height);
  const top = padTop + (room - side * band.height) / 2 - side * band.top;
  return (
    <View style={frame}>
      <Aurora def={def} fadeTo={frame.backgroundColor} />
      <View style={{ position: 'absolute', left: (width - side) / 2, top }}>
        <RadioCollage def={def} width={side} bare />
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
          openRadioMenu(def, def.tracks ?? []);
        }}
      >
        <RadioArt def={def} width={width} />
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
    backgroundColor: 'rgba(255,255,255,0.16)',
    left: spacing.sm,
    top: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  tagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  auroraText: { position: 'absolute' },
  auroraKicker: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowRadius: 4,
  },
  auroraName: {
    color: '#FFFFFF',
    fontSize: fontSize.lg,
    lineHeight: 22,
    fontWeight: '800',
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 8,
  },
}));
