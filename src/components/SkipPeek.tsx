/** The song next or previous would go to, shown while the button is held. */
import { Text, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { COVER, songCoverUrl, type Song } from '@/api/data';
import { useT } from '@/i18n';
import { fontSize, radius, spacing, themed, useTheme } from '@/theme';
import { Cover } from './Cover';

interface Props {
  song: Song;
  dir: 'next' | 'previous';
}

export function SkipPeek({ song, dir }: Props) {
  const t = useT();
  useTheme();
  return (
    <View pointerEvents="none" style={styles.anchor}>
      <Animated.View
        entering={ZoomIn.springify().damping(16).stiffness(260).withInitialValues({ transform: [{ scale: 0.85 }] })}
        exiting={FadeOut.duration(120)}
        style={[styles.card, dir === 'next' ? styles.right : styles.left]}
      >
        <Cover uri={songCoverUrl(song, COVER.thumb)} size={44} />
        <View style={styles.text}>
          <Text style={styles.label} numberOfLines={1}>
            {dir === 'next' ? t('Next') : t('Previous')}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {song.title}
          </Text>
          {song.artist ? (
            <Text style={styles.artist} numberOfLines={1}>
              {song.artist}
            </Text>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = themed((colors) => ({
  // Above the controls row, over the seek bar, the width of the row.
  anchor: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '100%',
    marginBottom: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: '78%',
    padding: spacing.sm,
    paddingRight: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  text: { flexShrink: 1 },
  label: { color: colors.textSecondary, fontSize: fontSize.xs, fontWeight: '600' },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  artist: { color: colors.textSecondary, fontSize: fontSize.sm },
}));
