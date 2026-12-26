import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { Cover } from './Cover';
import { AnimatedArtworkBackground } from './AnimatedArtworkView';
import { easedFade } from '@/lib/fade';
import { useArtworkAnimationAllowed } from '@/hooks/useArtworkMotionAllowed';

/**
 * The cover's top and bottom running into the colours around it. A pixel past
 * the picture at each end: at a fractional size its last row showed as a line.
 */
export function BleedFades({ height, color, topColor }: { height: number; color: string; topColor?: string }) {
  return (
    <>
      {topColor ? <LinearGradient {...easedFade(topColor, 'transparent', { hold: 0 })}
        style={[StyleSheet.absoluteFill, { top: -1, bottom: undefined, left: -1, right: -1, height: height * 0.26 }]} /> : null}
      <LinearGradient {...easedFade(color, 'transparent', { hold: 0 })} start={{ x: 0, y: 1 }} end={{ x: 0, y: 0 }}
        style={[StyleSheet.absoluteFill, { top: undefined, bottom: -1, left: -1, right: -1, height: height * 0.4 }]} />
    </>
  );
}

/** A single artwork surface; callers choose its frame, colour and animation owner. */
export function BleedArtwork({ uri, width, height, coverHeight = height, color, topColor, contentFit = 'contain', autoplay = true, video, onAnimatedDetected }: {
  uri?: string; width: number; height: number; color: string;
  /** The picture's own height, when the frame shows less of it: the rest is cut at the bottom. */
  coverHeight?: number; topColor?: string; contentFit?: 'contain' | 'cover';
  video?: string | null; autoplay?: boolean; onAnimatedDetected?: (uri: string, animated: boolean) => void;
}) {
  const motionAllowed = useArtworkAnimationAllowed();
  return (
    <View pointerEvents="none" style={{ width, height, overflow: 'hidden' }}>
      <Cover uri={uri} size={width} contentFit={contentFit} autoplay={autoplay && motionAllowed && !video}
        onAnimatedDetected={onAnimatedDetected} style={{ height: coverHeight, borderRadius: 0, borderWidth: 0 }} />
      {video ? <AnimatedArtworkBackground key={video} square={video} fallbackUri={uri} frame={{ width, height: coverHeight }} /> : null}
      <BleedFades height={height} color={color} topColor={topColor} />
    </View>
  );
}
