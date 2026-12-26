/** Playlist folder row for the Library's lists, next to `PlaylistRow`. */
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Playlist } from '@/api/data';
import Icon from '@/components/Icon';
import { usePressFeedback } from '@/hooks/usePressFeedback';
import { haptic } from '@/lib/haptics';
import { folderHref, type PlaylistFolder } from '@/lib/playlistFolders';
import { useFolderSheet } from '@/store/playlistFolders';
import { useSettings } from '@/store/settings';
import { colors, fontSize, spacing, themed, useTheme } from '@/theme';
import { FolderArt } from './FolderArt';

export function FolderRow({
  folder,
  playlists,
  sub,
  pinned,
}: {
  folder: PlaylistFolder;
  playlists: Playlist[];
  sub: string;
  pinned?: boolean;
}) {
  const size = useSettings((s) =>
    s.listDensity === 'compact' ? 44 : s.listDensity === 'spacious' ? 64 : 56,
  );
  const { accent } = useTheme();
  const press = usePressFeedback();
  return (
    <Animated.View style={press.style}>
      <Link href={folderHref(folder.id)} asChild>
        <Pressable
          style={StyleSheet.flatten(styles.row)}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          onLongPress={() => {
            haptic('light');
            useFolderSheet.getState().open({ kind: 'menu', folderId: folder.id });
          }}
        >
          <FolderArt id={folder.id} playlists={playlists} size={size} />
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1}>
              {folder.name}
            </Text>
            <View style={styles.subLine}>
              {pinned ? <Icon name="pin" size={13} color={accent} /> : null}
              <Text style={styles.sub} numberOfLines={1}>
                {sub}
              </Text>
            </View>
          </View>
          <Icon name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      </Link>
    </Animated.View>
  );
}

const styles = themed((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  info: { flex: 1 },
  name: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  subLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  sub: { color: colors.textSecondary, fontSize: fontSize.xs, flexShrink: 1 },
}));
