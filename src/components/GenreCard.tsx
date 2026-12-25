/** Colored card for a genre, with its first covers fanned out. Links to /genre/[name]. */
import { Link } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COVER, coverArtUrl } from '@/api/data';
import { Cover } from '@/components/Cover';
import { art as palette } from '@/lib/artPalette';
import { useGenreArt } from '@/hooks/useGenreArt';
import { albumsLabel } from '@/i18n';
import { useSettings } from '@/store/settings';
import { fontSize, radius, spacing, themed, useTheme } from '@/theme';
import { bump } from '@/lib/perfLog';
import { laidOutWhole } from '@/lib/wordBreak';

/**
 * The card's height, and the size of the covers on it. Both fixed: the columns
 * decide how wide a card is (#131), and the art keeps its own proportion at
 * any of those widths.
 */
export const GENRE_CARD_HEIGHT = 108;
const ART_SIZE = 92;
/** As far as a name shrinks to keep a long word whole (see `laidOutWhole`). */
const NAME_MIN_SIZE = 12;

export const GenreCard = memo(function GenreCard({
  name,
  tint,
  albumCount,
  width,
}: {
  name: string;
  /** The card's color, out of `genreTints`. */
  tint: string;
  albumCount?: number;
  width?: number;
}) {
  bump('render · GenreCard');
  // Not for the card's own colour, which no longer follows the appearance, but
  // for the grey behind a cover that has not arrived: on Search the grid is
  // memoised, so nothing above would repaint these.
  useTheme();
  const lang = useSettings((s) => s.language);
  const albums = useGenreArt(name, albumCount);
  /**
   * The same card under both appearances. Splitting it by appearance was tried
   * and put back: the deep card the light theme was given is a wall of heavy
   * blocks on white, and on near-black it swallows every dark cover standing on
   * it. Dark writing on a coloured block works on either page.
   */
  // A word too wide for the space beside the covers was cut in two with no
  // hyphen ("Adult Cont" / "emporary"), or cut off with "…": the name steps
  // down a size until it fits whole, or until it would be too small to read. Kept per name, so
  // a card handed another genre starts again from the full size.
  const [fit, setFit] = useState<{ name: string; size: number }>({ name, size: fontSize.md });
  const nameSize = fit.name === name ? fit.size : fontSize.md;
  // An album with no artwork is left out rather than given a placeholder: a
  // grey square is more conspicuous on one of these than a card with no art.
  // One that fails to load goes the same way, or it hangs there as a grey slab.
  const [broken, setBroken] = useState<string[]>([]);
  const art = (albums ?? [])
    .map((a) => coverArtUrl(a.coverArt ?? a.id, COVER.thumb))
    .filter((uri): uri is string => !!uri && !broken.includes(uri));

  return (
    <Link href={`/genre/${encodeURIComponent(name)}`} asChild>
      <Pressable
        // Painted once and moved as a texture: two turned covers with shadows,
        // clipped to a rounded card, cost every frame of a scroll otherwise,
        // and the grid stuttered more with each card whose art arrived.
        renderToHardwareTextureAndroid
        style={StyleSheet.flatten([
          styles.card,
          { backgroundColor: tint },
          width != null ? { width } : { flex: 1 },
        ])}
      >
        {/* Back one first, so the more turned one lands on top of it. The card
            has no padding of its own: these are positioned against its edges,
            and the label carries the insets instead. */}
        {art.map((uri, i) => (
          <View key={i} style={i === 0 ? styles.back : styles.front}>
            <Cover
              uri={uri}
              size={ART_SIZE}
              style={styles.cover}
              onFailed={(u) => setBroken((b) => (b.includes(u) ? b : [...b, u]))}
            />
          </View>
        ))}
        <View style={styles.label}>
          <Text
            style={[styles.name, { color: palette.ink, fontSize: nameSize }]}
            numberOfLines={2}
            textBreakStrategy="simple"
            onTextLayout={(e) => {
              if (nameSize > NAME_MIN_SIZE && !laidOutWhole(e.nativeEvent.lines.map((l) => l.text), name)) {
                setFit({ name, size: nameSize - 1 });
              }
            }}
          >
            {name}
          </Text>
          {albumCount != null ? (
            // Shrinks rather than cutting "3772 albums" to "3772 albu…".
            <Text
              style={[styles.count, { color: palette.ink }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {albumsLabel(albumCount, lang)}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
});

const styles = themed((colors) => ({
  card: { height: GENRE_CARD_HEIGHT, borderRadius: radius.lg, overflow: 'hidden' },
  /** The right inset is what keeps the name clear of the covers. */
  label: { paddingTop: spacing.md, paddingLeft: spacing.md, paddingRight: ART_SIZE },
  name: { fontSize: fontSize.md, fontWeight: '500' },
  count: { fontSize: fontSize.sm, marginTop: 2 },
  // Both hang off the right edge and out of the bottom; the card clips them,
  // which is what makes the pair read as a stack rather than as two pictures.
  // The background is not decoration: Android takes the shadow from the view's
  // outline, and a view with nothing behind it has none, so a rounded cover
  // would be given a square one.
  back: {
    position: 'absolute',
    top: 16,
    right: -6,
    transform: [{ rotate: '10deg' }],
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  front: {
    position: 'absolute',
    top: 28,
    right: -26,
    transform: [{ rotate: '25deg' }],
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  cover: { borderRadius: radius.lg },
}));
