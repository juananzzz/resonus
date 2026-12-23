/**
 * The progress bar as a theme draws it: a line, a thick bar, a wave, blocks or
 * dots. Only the drawing; the slider that takes the finger lies over it,
 * unseen (`SeekBar`).
 */
import { StyleSheet, View } from 'react-native';

import type { CustomTheme } from '@/theme/custom';

const COUNT = { wave: 46, blocks: 28, dots: 30 } as const;

/** Heights that look like a song and are the same ones every time. */
const waveAt = (i: number) => 0.22 + 0.78 * Math.abs(Math.sin(i * 1.93) * Math.cos(i * 0.61 + 0.4));

export function ThemedProgress({
  kind,
  share,
  color,
  track,
  corner,
}: {
  kind: Exclude<CustomTheme['progress'], 'app'>;
  /** How much has been played, 0 to 1. */
  share: number;
  color: string;
  track: string;
  corner: number;
}) {
  if (kind === 'thin' || kind === 'thick') {
    const height = kind === 'thin' ? 3 : 14;
    const borderRadius = Math.min(corner, height / 2);
    return (
      <View pointerEvents="none" style={styles.box}>
        <View style={{ height, borderRadius, backgroundColor: track, overflow: 'hidden' }}>
          <View style={{ height, borderRadius, backgroundColor: color, width: `${share * 100}%` }} />
        </View>
      </View>
    );
  }
  const count = COUNT[kind];
  return (
    <View pointerEvents="none" style={[styles.box, styles.row]}>
      {Array.from({ length: count }, (_, i) => {
        const backgroundColor = (i + 0.5) / count <= share ? color : track;
        const size =
          kind === 'wave'
            ? { flex: 1, height: Math.round(30 * waveAt(i)), borderRadius: Math.min(corner, 2) }
            : kind === 'blocks'
              ? { flex: 1, height: 14, borderRadius: Math.min(corner, 3) }
              : { width: 6, height: 6, borderRadius: 3 };
        return <View key={i} style={[size, { backgroundColor }]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
});
