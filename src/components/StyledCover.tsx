/**
 * The player's cover drawn as an object: a record in its sleeve, a CD, a CD
 * case or a cassette (Settings › Player › Cover art).
 *
 * Everything is laid out on a 950-unit square, the one the parts in
 * `assets/covers` were drawn on, and scaled to `size`, so every style takes
 * exactly the room the plain cover does.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { toneOf, useDominantColor } from '@/hooks/useDominantColor';
import { reelSizes } from '@/lib/coverStyle';
import { usePlayerStore } from '@/store/player';
import type { CoverStyle } from '@/store/settings';

const VINYL = require('../../assets/covers/vinyl.webp');
const CD = require('../../assets/covers/cd.webp');
const CASE = require('../../assets/covers/case.webp');
const CASSETTE = require('../../assets/covers/cassette.webp');
const REEL = require('../../assets/covers/reel.webp');

const UNITS = 950;
/** One turn of the CD, and of the cassette's reels. */
const CD_TURN = 12_000;
const REEL_TURN = 5_000;

interface Props {
  look: Exclude<CoverStyle, 'normal'>;
  size: number;
  /** Draws the picture at a size, with square corners: the style cuts it. */
  picture: (size: number) => ReactNode;
  /** The record comes out of its sleeve while the music plays. */
  playing: boolean;
  /** Turning, for the styles that turn: playing, on screen and in the middle. */
  spinning: boolean;
  /** Restarts the turn: the song, or whatever else the picture belongs to. */
  id?: string;
  /** Where the cassette's colour comes from. */
  tintUri?: string;
  /** The colour itself, when it is already known (the preview). */
  tint?: string;
  /** How far the tape has run, 0 to 1; left out, it follows the song. */
  progress?: number;
}

export function StyledCover({ look, ...props }: Props) {
  if (look === 'vinyl') return <Vinyl {...props} />;
  if (look === 'cd') return <Disc {...props} />;
  if (look === 'case') return <Case {...props} />;
  return <Cassette {...props} />;
}

type LookProps = Omit<Props, 'look'>;

/** Turns while `spinning`, and comes to rest upright. */
function useSpin(spinning: boolean, turn: number, id: string | undefined): SharedValue<number> {
  const angle = useSharedValue(0);
  // Another song in the same panel starts upright. It is off screen by then.
  useEffect(() => {
    cancelAnimation(angle);
    angle.value = 0;
  }, [angle, id]);
  useEffect(() => {
    if (!spinning) return;
    const from = angle.value % 360;
    angle.value = from;
    angle.value = withRepeat(withTiming(from + 360, { duration: turn, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(angle);
      const at = angle.value % 360;
      angle.value = at;
      angle.value = withTiming(at > 180 ? 360 : 0, { duration: 500, easing: Easing.out(Easing.cubic) });
    };
  }, [angle, spinning, turn, id]);
  return angle;
}

function useTurnStyle(angle: SharedValue<number>) {
  return useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
}

function Vinyl({ size, picture, playing }: LookProps) {
  const u = size / UNITS;
  const sleeve = 830 * u;
  const disc = 800 * u;
  // 0 in the sleeve, which would then sit centred; 1 out of it. At rest it
  // still shows an edge: with none, this is only a smaller cover.
  const target = playing ? 1 : 0.35;
  const out = useSharedValue(target);
  useEffect(() => {
    out.value = withTiming(target, { duration: 450, easing: Easing.out(Easing.cubic) });
  }, [out, target]);
  const sleeveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - out.value) * 60 * u }] }));
  const discStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (75 + out.value * 75) * u }] }));
  // The sleeve's edge, as seen from the disc.
  const shadeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (815 - out.value * 135) * u }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        style={[styles.part, styles.clip, { top: 75 * u, width: disc, height: disc, borderRadius: disc / 2 }, discStyle]}
      >
        <Image source={VINYL} style={StyleSheet.absoluteFill} />
        {/* The sleeve's shadow, on the record and nowhere else. */}
        <Animated.View style={[styles.part, { width: 26 * u, height: disc }, shadeStyle]}>
          <LinearGradient
            colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.part, { top: 60 * u, width: sleeve, height: sleeve }, sleeveStyle]}>
        <View style={[styles.clip, { width: sleeve, height: sleeve, borderRadius: 12 * u }]}>{picture(sleeve)}</View>
      </Animated.View>
    </View>
  );
}

function Disc({ size, picture, spinning, id }: LookProps) {
  const turn = useTurnStyle(useSpin(spinning, CD_TURN, id));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[styles.clip, { width: size, height: size, borderRadius: size / 2 }, turn]}>
        {picture(size)}
      </Animated.View>
      {/* Over the picture and still: the light does not turn with the disc. */}
      <Image source={CD} style={StyleSheet.absoluteFill} />
    </View>
  );
}

function Case({ size, picture }: LookProps) {
  const u = size / UNITS;
  return (
    <View
      style={[styles.clip, { marginTop: 36 * u, width: size, height: 878 * u, borderRadius: 12 * u }]}
    >
      <View style={[styles.part, { left: 71 * u }]}>{picture(879 * u)}</View>
      <Image source={CASE} style={StyleSheet.absoluteFill} contentFit="fill" />
    </View>
  );
}

function Cassette({ size, picture, spinning, id, tintUri, tint, progress }: LookProps) {
  const u = size / UNITS;
  const read = useDominantColor(tint ? undefined : tintUri);
  // One lightness for every cover, so a black or a white one still leaves a
  // cassette that shows against the page.
  const shell = toneOf(tint ?? read, 0.22, 0.4);
  const turn = useTurnStyle(useSpin(spinning, REEL_TURN, id));
  return (
    <View
      style={{
        marginTop: 120 * u,
        width: size,
        height: 710 * u,
        borderRadius: 28 * u,
        backgroundColor: shell,
      }}
    >
      <View
        style={[styles.part, styles.clip, { left: 52 * u, top: 46 * u, width: 846 * u, height: 530 * u, borderRadius: 14 * u }]}
      >
        <View style={{ marginTop: -40 * u }}>{picture(846 * u)}</View>
      </View>
      <View
        style={[
          styles.part,
          styles.clip,
          styles.window,
          {
            left: 268 * u,
            top: 425 * u,
            width: 414 * u,
            height: 130 * u,
            borderRadius: 65 * u,
            borderWidth: 7 * u,
            borderColor: shell,
          },
        ]}
      >
        <Tape u={u} progress={progress} />
        {[74, 326].map((x) => (
          <Animated.View
            key={x}
            style={[styles.part, { left: (x - 38) * u, top: 20 * u, width: 76 * u, height: 76 * u }, turn]}
          >
            <Image source={REEL} style={StyleSheet.absoluteFill} />
          </Animated.View>
        ))}
      </View>
      <Image source={CASSETTE} style={StyleSheet.absoluteFill} contentFit="fill" />
    </View>
  );
}

/** The tape on each reel. Apart, so the clock repaints this and nothing else. */
function Tape({ u, progress }: { u: number; progress?: number }) {
  // In hundredths: a song moves the tape a hundred times, not every tick.
  const live = usePlayerStore((s) =>
    progress == null && s.durationSec > 0 ? Math.round((s.positionSec / s.durationSec) * 100) / 100 : 0,
  );
  const [left, right] = reelSizes(progress ?? live);
  return [
    { x: 74, d: left },
    { x: 326, d: right },
  ].map(({ x, d }) => (
    <View
      key={x}
      style={[
        styles.part,
        styles.tape,
        { left: (x - d / 2) * u, top: (58 - d / 2) * u, width: d * u, height: d * u, borderRadius: (d / 2) * u },
      ]}
    />
  ));
}

const styles = StyleSheet.create({
  part: { position: 'absolute', left: 0, top: 0 },
  clip: { overflow: 'hidden' },
  window: { backgroundColor: '#0F0F11' },
  tape: { backgroundColor: '#5D4336' },
});
