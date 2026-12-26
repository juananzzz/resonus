/**
 * The download button of a header, and the figures that take the place of its
 * metadata line while it runs. One size whatever it is doing, so the buttons
 * beside it never move.
 */
import { type ReactNode, useEffect } from 'react';
import { ActivityIndicator, Pressable, type StyleProp, Text, type TextStyle, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import Icon from '@/components/Icon';
import { useGroupProgress } from '@/hooks/useGroupProgress';
import { episodesLabel, songsLabel, useT } from '@/i18n';
import { useSettings } from '@/store/settings';
import { colors, radius, themed, useTheme } from '@/theme';

const SIZE = 26;
const STROKE = 2.5;

/**
 * One half of the ring: a window over that side, and behind it half a circle
 * that turns into view. Two of them make the whole turn without needing SVG.
 */
function Half({ side, value, color }: { side: 'left' | 'right'; value: SharedValue<number>; color: string }) {
  const turn = useAnimatedStyle(() => {
    const p = side === 'right' ? Math.min(value.value, 0.5) : Math.max(value.value, 0.5);
    return { transform: [{ rotate: `${p * 360 - 135}deg` }] };
  });
  return (
    <View style={[styles.half, side === 'right' ? { right: 0 } : { left: 0 }]}>
      <Animated.View
        style={[
          styles.arc,
          side === 'right' ? { right: 0 } : { left: 0 },
          { borderTopColor: color, borderRightColor: color },
          turn,
        ]}
      />
    </View>
  );
}

function Ring({ progress, color }: { progress: number; color: string }) {
  const value = useSharedValue(progress);
  useEffect(() => {
    value.value = withTiming(progress, { duration: 300 });
  }, [progress, value]);
  return (
    <View style={styles.box}>
      <View style={styles.track} />
      <Half side="right" value={value} color={color} />
      <Half side="left" value={value} color={color} />
      <View style={[styles.stop, { backgroundColor: color }]} />
    </View>
  );
}

export function DownloadButton({
  status,
  progress,
  gathering,
  onPress,
}: {
  status: 'none' | 'active' | 'done';
  progress: number;
  /** Still working out which songs: there is no progress to show yet. */
  gathering?: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const { accent } = useTheme();
  const active = status === 'active';
  return (
    <Pressable
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={
        active ? t('Stop download') : status === 'done' ? t('Remove download') : t('Download')
      }
      accessibilityValue={active ? { min: 0, max: 100, now: Math.floor(progress * 100) } : undefined}
      onPress={onPress}
      style={styles.box}
    >
      {active ? (
        <Ring progress={progress} color={accent} />
      ) : gathering ? (
        <ActivityIndicator size="small" color={accent} />
      ) : (
        <Icon
          name={status === 'done' ? 'arrow-down-circle' : 'arrow-down-circle-outline'}
          size={SIZE}
          color={status === 'done' ? accent : colors.textSecondary}
        />
      )}
    </Pressable>
  );
}

/** "12 of 19 songs · 63%" while `groupKey` downloads; `children` otherwise. */
export function DownloadMeta({
  groupKey,
  style,
  short,
  children,
}: {
  groupKey?: string;
  style: StyleProp<TextStyle>;
  /** Just the figures, where there is no room for the words. */
  short?: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { accent } = useTheme();
  const { done, total, pct } = useGroupProgress(groupKey);
  if (!total) return <>{children}</>;
  const all = groupKey?.startsWith('podcast:') ? episodesLabel(total, lang) : songsLabel(total, lang);
  return (
    <Text style={[style, styles.figures, { color: accent }]} numberOfLines={1}>
      {short ? `${done}/${total} · ${pct}%` : `${t('{n} of {songs}', { n: done, songs: all })} · ${pct}%`}
    </Text>
  );
}

const styles = themed((colors) => ({
  box: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  track: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
    borderRadius: radius.pill,
    borderWidth: STROKE,
    borderColor: colors.highlight,
  },
  half: { position: 'absolute', top: 0, width: SIZE / 2, height: SIZE, overflow: 'hidden' },
  arc: {
    position: 'absolute',
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: STROKE,
    borderColor: 'transparent',
  },
  stop: { width: 8, height: 8, borderRadius: 2 },
  figures: { fontVariant: ['tabular-nums' as const] },
}));
