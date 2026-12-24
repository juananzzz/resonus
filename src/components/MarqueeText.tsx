/**
 * Single-line text that, if it overflows, scrolls in a loop (Spotify-style
 * marquee): pause, linear pass with a second copy chasing the text, twice, and
 * then it rests. If it fits, it stays as a normal Text that hugs its content (so the
 * wrapping Pressable is only tappable over the text, not the full row width).
 *
 * The reliable real-width measurement comes from an invisible horizontal
 * ScrollView: its content is not constrained by the parent width. (A bare
 * Text inside a View measures at most the available width, so overflow would
 * never be detected.)
 */
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Gap between the end of the text and the copy chasing it. */
const GAP = 48;
/** Scrolling speed (px/s). */
const SPEED = 30;
/** Wait before each pass. */
const PAUSE_MS = 2500;
/**
 * Passes before it rests. Every frame of this redraws the whole window, blurred
 * bars included, so a long title kept the phone drawing for as long as the
 * screen was on.
 */
const PASSES = 2;

export function MarqueeText({
  text,
  style,
  enabled = true,
  active = true,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  /** With false it never scrolls: long text is truncated with ellipsis. */
  enabled?: boolean;
  /** With false no new pass starts; the one under way is finished. */
  active?: boolean;
}) {
  // Container width (with short text ≈ the text itself; with long text, the
  // available space, because maxWidth caps it) and real text width.
  const [containerW, setContainerW] = useState(0);
  const [textW, setTextW] = useState(0);
  const offset = useSharedValue(0);

  const overflows = enabled && containerW > 0 && textW > containerW + 1;

  const distance = textW + GAP;

  // Another text, or another width for it: from the start.
  useEffect(() => {
    cancelAnimation(offset);
    offset.value = 0;
  }, [overflows, distance, text, offset]);

  useEffect(() => {
    if (!overflows) return;
    // Constant speed, from wherever it is to the end of the pass.
    const pass = (from: number) =>
      withTiming(-distance, {
        duration: ((distance + from) / SPEED) * 1000,
        easing: Easing.linear,
        // Never: without marquee the long title gets cut off with no way to
        // read it, so it animates even with "reduce motion".
        reduceMotion: ReduceMotion.Never,
      });
    // The end of a pass looks just like the start of one.
    const at = offset.value <= -distance ? 0 : offset.value;
    if (!active) {
      // Not left halfway through a word: the pass is finished, and that is all.
      if (at < 0) offset.value = pass(at);
      return;
    }
    const passes = withRepeat(
      withDelay(PAUSE_MS, pass(0), ReduceMotion.Never),
      PASSES,
      false,
      undefined,
      ReduceMotion.Never,
    );
    offset.value = at;
    offset.value =
      at < 0
        ? withSequence(ReduceMotion.Never, pass(at), withTiming(0, { duration: 0 }), passes)
        : passes;
  }, [overflows, distance, text, active, offset]);

  useEffect(() => () => cancelAnimation(offset), [offset]);

  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <View style={styles.hug} onLayout={(e) => setContainerW(e.nativeEvent.layout.width)}>
      {/* Invisible real-width measurer, out of flow. */}
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        pointerEvents="none"
        style={styles.measurer}
      >
        {/* key: when the text changes it remounts and onLayout always re-measures. */}
        <Text
          key={text}
          numberOfLines={1}
          style={style}
          onLayout={(e) => setTextW(e.nativeEvent.layout.width)}
        >
          {text}
        </Text>
      </ScrollView>

      {overflows ? (
        <View style={[styles.clip, { width: containerW }]}>
          <ScrollView
            horizontal
            scrollEnabled={false}
            showsHorizontalScrollIndicator={false}
            pointerEvents="none"
          >
            <Animated.View style={[styles.row, anim]}>
              <Text numberOfLines={1} style={style}>
                {text}
              </Text>
              <Text numberOfLines={1} style={[style, { paddingLeft: GAP }]}>
                {text}
              </Text>
            </Animated.View>
          </ScrollView>
        </View>
      ) : (
        <Text numberOfLines={1} style={style}>
          {text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Hugs the content without exceeding the space (like the old `tapText`).
  hug: { alignSelf: 'flex-start', maxWidth: '100%' },
  measurer: { position: 'absolute', opacity: 0, height: 0 },
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
});
