/** A station with no logo: a little radio, its color and its spot on the dial its own. */
import { StyleSheet, View } from 'react-native';

import { stationLook, stationShapes } from '@/lib/stationLook';

export function StationArt({ id, size }: { id: string; size: number }) {
  const u = size / 100;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: stationLook(id).body }]}>
      {stationShapes(id, size < 80).map((s, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: s.x * u,
            top: s.y * u,
            width: s.w * u,
            height: s.h * u,
            backgroundColor: s.color,
            borderRadius: s.round * u,
          }}
        />
      ))}
    </View>
  );
}
