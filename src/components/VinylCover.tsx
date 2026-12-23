/**
 * The cover as the label of a record, turning while it plays: what a theme
 * with `cover: "vinyl"` puts in the player.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Cover } from './Cover';

/** One turn, near enough a 33 rpm record slowed down to be easy on the eye. */
const TURN_MS = 7000;
/** The label's share of the record. */
const LABEL = 0.56;

export function VinylCover({ uri, size, turning }: { uri?: string; size: number; turning: boolean }) {
  const angle = useSharedValue(0);
  useEffect(() => {
    if (!turning) return;
    // From where it stopped, so pausing does not jump it back.
    angle.value = withRepeat(withTiming(angle.value + 360, { duration: TURN_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(angle);
  }, [turning, angle]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value % 360}deg` }] }));
  const label = Math.round(size * LABEL);
  const hole = Math.max(8, Math.round(size * 0.035));
  return (
    <Animated.View style={[styles.record, { width: size, height: size, borderRadius: size / 2 }, spin]}>
      {[0.95, 0.88, 0.81, 0.74, 0.67].map((s) => (
        <View key={s} style={[styles.groove, { width: size * s, height: size * s, borderRadius: size }]} />
      ))}
      {/* The light on the grooves, which is what shows that it turns. */}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: size / 2,
            experimental_backgroundImage:
              'linear-gradient(35deg, rgba(255,255,255,0) 38%, rgba(255,255,255,0.13) 50%, rgba(255,255,255,0) 62%)',
          },
        ]}
      />
      <Cover uri={uri} size={label} rounded transition={0} />
      <View style={[styles.hole, { width: hole, height: hole, borderRadius: hole }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  record: { backgroundColor: '#0C0C0D', alignItems: 'center', justifyContent: 'center' },
  groove: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  hole: { position: 'absolute', backgroundColor: '#0C0C0D', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
});
