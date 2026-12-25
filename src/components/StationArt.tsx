/** A station with no logo: a little radio, its color and its spot on the dial its own. */
import { StyleSheet, View } from 'react-native';

import { art } from '@/lib/artPalette';
import { stationLook } from '@/lib/stationLook';

const TICKS = Array.from({ length: 13 }, (_, i) => i);

export function StationArt({ id, size }: { id: string; size: number }) {
  const { body, needle, spot } = stationLook(id);
  const u = size / 100;
  const at = (left: number, top: number, width: number, height: number, color: string, round = 0) => ({
    position: 'absolute' as const,
    left: left * u,
    top: top * u,
    width: width * u,
    height: height * u,
    backgroundColor: color,
    borderRadius: round * u,
  });
  // A row's thumbnail has no pixels for thirteen marks.
  const ticks = size < 80 ? TICKS.filter((i) => i % 2 === 0) : TICKS;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: body }]}>
      <View style={at(10, 20, 80, 35, art.cream, 4)} />
      {ticks.map((i) => {
        const tall = i % 4 === 0;
        return <View key={i} style={at(15.5 + i * 5.7, tall ? 25 : 29, size < 80 ? 1.8 : 1.1, tall ? 19 : 11, art.ink)} />;
      })}
      <View style={at(16 + spot * 66, 21, 2.6, 33, needle)} />
      <View style={at(14, 66, 20, 20, art.ink, 10)} />
      <View style={at(66, 66, 20, 20, art.ink, 10)} />
      {[68.5, 74.5, 80.5].map((y) => (
        <View key={y} style={at(40, y, 20, 2.4, art.ink, 1.2)} />
      ))}
    </View>
  );
}
