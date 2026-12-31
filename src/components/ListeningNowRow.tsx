/**
 * A row on Home with what the other users of the server are listening to, one
 * song each. Off by default. Whoever is in incognito isn't here: their phone
 * reports nothing.
 */
import { FlatList, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { SongCard } from '@/components/SongCard';
import { useNowPlaying } from '@/hooks/useNowPlaying';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { othersListening } from '@/lib/listeningNow';
import { useAuthStore } from '@/store/auth';
import { usePlayerStore } from '@/store/player';
import { useSongMenu } from '@/store/songMenu';
import { colors, fontSize, spacing, themed, tracking, useTheme } from '@/theme';

const CARD_WIDTH = 132;

export function ListeningNowRow() {
  const { accent } = useTheme();
  const t = useT();
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const currentId = usePlayerStore((s) => s.queue[s.index]?.id);
  const openSongMenu = useSongMenu((s) => s.open);
  const { data } = useNowPlaying();

  // Offline the last answer stays in the cache, and would go on saying what
  // they were playing when the server was last heard from.
  if (!auth || offline || auth.serverType === 'jellyfin' || !data) return null;
  const others = othersListening(data, auth.username);
  if (others.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{t('Listening now')}</Text>
      <FlatList
        horizontal
        data={others}
        keyExtractor={(e) => e.username}
        extraData={currentId}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => {
          const paused = item.state === 'paused';
          return (
            <View style={{ width: CARD_WIDTH }}>
              <View
                style={styles.user}
                accessible
                accessibilityLabel={paused ? `${item.username}, ${t('Paused')}` : item.username}
              >
                <Icon name={paused ? 'pause' : 'play'} size={12} color={paused ? colors.textSecondary : accent} />
                <Text style={styles.name} numberOfLines={1}>
                  {item.username}
                </Text>
              </View>
              <SongCard
                song={item.song}
                width={CARD_WIDTH}
                isCurrent={item.song.id === currentId}
                accent={accent}
                onPress={() => void playQueue([item.song], 0, t('Listening now'))}
                onLongPress={() => {
                  haptic('light');
                  openSongMenu(item.song);
                }}
              />
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = themed((colors) => ({
  section: { marginBottom: spacing.xl },
  // As the other rows of Home have it.
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    letterSpacing: tracking.heading,
    fontWeight: '500',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  row: { paddingHorizontal: spacing.lg, gap: spacing.md },
  user: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  name: { color: colors.textSecondary, fontSize: fontSize.xs, flexShrink: 1 },
}));
