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
import { groundOf, useTheme, useThemeMode } from '@/theme';

/** Dark text on a pale page has less to spare: a photo's shadows eat it. From
 *  the middle of the slider up it gives way, so the top is the photo as it is. */
const lightShare = (intensity: number) => 0.7 + 0.3 * Math.max(0, intensity / 50 - 1);

export function Backdrop() {
  const colors = useTheme();
  const light = useThemeMode() === 'light';
  const kind = useSettings((s) => s.backdrop);
  const photo = useSettings((s) => s.backdropPhoto);
  const color = useSettings((s) => s.backdropColor);
  const flat = useSettings((s) => s.backdropColorStyle) === 'plain';
  const blur = useSettings((s) => s.backdropBlur);
  const intensity = useSettings((s) => s.backdropIntensity);
  if (kind === 'none') return null;
  // Just the colour, with nothing over it.
  if (kind === 'color' && flat) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: groundOf(color) }]} />;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <View style={[StyleSheet.absoluteFill, { opacity: (intensity / 100) * (light ? lightShare(intensity) : 1) }]}>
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
