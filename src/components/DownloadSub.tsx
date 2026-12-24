/**
 * The line under an album's or a playlist's name while it is being downloaded:
 * how many songs are done, the percentage and a thin bar. The rest of the time
 * it is whatever the row says there (`children`).
 *
 * Its own component so that only this line follows the progress, not the row.
 */
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import Icon from '@/components/Icon';
import { songsLabel, useT } from '@/i18n';
import { useDownloads } from '@/store/downloads';
import { useSettings } from '@/store/settings';
import { radius, themed, useTheme } from '@/theme';

interface Props {
  /** The download's key in the store (`album:<id>`, `playlist:<id>`, `favorites`). */
  groupKey?: string;
  style: StyleProp<TextStyle>;
  /** Just the figures, for a grid card. */
  short?: boolean;
  children: ReactNode;
}

export function DownloadSub({ groupKey, style, short, children }: Props) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const { accent } = useTheme();
  // Whole percents: the file under way reports far more often than that shows.
  const [done, total, pct] = useDownloads(
    useShallow((s) => {
      const g = groupKey ? s.active[groupKey] : undefined;
      if (!g) return [0, 0, 0];
      const part = (g.done + g.fraction) / Math.max(1, g.total);
      return [g.done, g.total, Math.min(100, Math.floor(part * 100))];
    }),
  );
  if (!total) return <>{children}</>;
  return (
    <>
      <Icon name="arrow-down-circle-outline" size={13} color={accent} />
      <Text style={[style, styles.text, { color: accent }]} numberOfLines={1}>
        {short
          ? `${done}/${total} · ${pct}%`
          : `${t('{n} of {songs}', { n: done, songs: songsLabel(total, lang) })} · ${pct}%`}
      </Text>
      {/* Out of the layout, so the row does not grow while it downloads. */}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
      </View>
    </>
  );
}

const styles = themed((colors) => ({
  text: { fontVariant: ['tabular-nums' as const] },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -5,
    height: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.highlight,
    overflow: 'hidden',
  },
  fill: { height: 2, borderRadius: radius.pill },
}));
