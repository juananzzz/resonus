/**
 * What is behind a screen when it is not a flat colour: a photo of the
 * listener's, blurred, or one colour, flat or as a soft wash (Settings › Appearance).
 *
 * Every screen draws its own rather than all of them showing one underneath:
 * two screens cross each other on the way in and out, and see-through ones
 * would show the text of both at once. The picture is one, already in memory.
 */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { backdropUri } from '@/lib/backdrop';
import { useSettings } from '@/store/settings';
import { groundOf, hasCustomTheme, look, useTheme, useThemeMode } from '@/theme';
import { alpha, mix } from '@/theme/custom';

/** Dark text on a pale page has less to spare: a photo's shadows eat it. */
const LIGHT_SHARE = 0.7;

export function Backdrop() {
  const colors = useTheme();
  const light = useThemeMode() === 'light';
  const kind = useSettings((s) => s.backdrop);
  const photo = useSettings((s) => s.backdropPhoto);
  const color = useSettings((s) => s.backdropColor);
  const flat = useSettings((s) => s.backdropColorStyle) === 'plain';
  const blur = useSettings((s) => s.backdropBlur);
  const intensity = useSettings((s) => s.backdropIntensity);
  if (hasCustomTheme()) return <ThemeGround />;
  if (kind === 'none') return null;
  // Just the colour, with nothing over it.
  if (kind === 'color' && flat) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: groundOf(color) }]} />;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <View style={[StyleSheet.absoluteFill, { opacity: (intensity / 100) * (light ? LIGHT_SHARE : 1) }]}>
        {kind === 'photo' && photo ? (
          <Image
            source={{ uri: backdropUri(photo) }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={blur}
          />
        ) : null}
        {kind === 'color' ? <Wash color={color} /> : null}
      </View>
    </View>
  );
}

/** Two soft lights of the colour picked, and only that one, from opposite corners. */
function Wash({ color }: { color: string }) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          // A little of it everywhere, or the middle stays the flat grey.
          backgroundColor: `${color}48`,
          experimental_backgroundImage:
            `radial-gradient(ellipse 110% 60% at 10% 0%, ${color} 0%, ${color}00 100%), ` +
            `radial-gradient(ellipse 100% 55% at 100% 85%, ${color}90 0%, ${color}00 100%)`,
        },
      ]}
    />
  );
}

/** What a theme somebody made puts behind the screens. */
export function ThemeGround() {
  const { ground, background, background2 } = look();
  if (ground === 'flat') return null;
  // Every pattern is a tile, drawn over and over by the system.
  const tile = (image: string, size: number) => ({
    experimental_backgroundImage: image,
    experimental_backgroundSize: `${size}px ${size}px`,
    experimental_backgroundRepeat: 'repeat',
  });
  const mark = mix(background, background2, 0.55);
  const drawn = {
    gradient: { experimental_backgroundImage: `linear-gradient(160deg, ${background} 20%, ${background2} 130%)` },
    glow: {
      experimental_backgroundImage:
        `radial-gradient(ellipse 100% 50% at 0% 0%, ${alpha(background2, 0.55)} 0%, ${alpha(background2, 0)} 100%), ` +
        `radial-gradient(ellipse 100% 50% at 100% 100%, ${alpha(background2, 0.45)} 0%, ${alpha(background2, 0)} 100%)`,
    },
    // Of the way to the tile's corner: a dot of a point and a half.
    dots: tile(`radial-gradient(circle at 50% 50%, ${mark} 0%, ${mark} 11%, ${alpha(mark, 0)} 16%)`, 18),
    grid: tile(
      `linear-gradient(${mark} 1px, ${alpha(mark, 0)} 1px), linear-gradient(90deg, ${mark} 1px, ${alpha(mark, 0)} 1px)`,
      26,
    ),
    lines: tile(`linear-gradient(${mark} 1px, ${alpha(mark, 0)} 1px)`, 5),
  }[ground];
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: background }, drawn as object]} />;
}
