/**
 * Album row for lists: small cover art, name, and artist. The list-mode
 * sibling of `AlbumCard`; until now it only existed loose inside the Library.
 *
 * The pin is optional because pinning belongs to the Library: when browsing
 * there are no pinned items to show.
 */
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import Icon from '@/components/Icon';
import { COVER, coverArtUrl, type Album } from '@/api/data';
import { usePressFeedback } from '@/hooks/usePressFeedback';
import { useAlbumTitle } from '@/hooks/useAlbumTitle';
import { haptic } from '@/lib/haptics';
import { useSettings } from '@/store/settings';
import { useMediaMenu } from '@/store/mediaMenu';
import { DIM_OPACITY, fontSize, spacing, themed, useTheme } from '@/theme';
import { bump } from '@/lib/perfLog';
import { Cover } from './Cover';
import { DownloadSub } from './DownloadSub';
import { ExplicitBadge, useExplicitBadge } from './ExplicitBadge';

interface Props {
  album: Album;
  /** Marks the album as pinned, with a pin next to the artist. */
  pinned?: boolean;
  /** The line under the name, when the artist alone won't do. */
  sub?: string;
  /** Offline with nothing to play. */
  dimmed?: boolean;
  /** Every song on the phone: the same ↓ a song row gets. */
  downloaded?: boolean;
}

export function AlbumRow({ album, pinned, sub, dimmed, downloaded }: Props) {
  const coverSize = useSettings((s) =>
    s.listDensity === 'compact' ? 44 : s.listDensity === 'spacious' ? 64 : 56,
  );
  bump('render · AlbumRow');
  const openMenu = useMediaMenu((s) => s.open);
  // Subscribed, not read straight off `colors`: without it the pin would keep
  // the previous accent while the screen stays mounted.
  const { accent } = useTheme();
  const explicit = useExplicitBadge(album.explicitStatus);
  const albumTitle = useAlbumTitle();
  const press = usePressFeedback();
  const line = sub ?? album.artist;

  // The fade sits outside the Link: its child is handed to a `Slot`, which
  // refuses an array of styles, and an animated one cannot be flattened into
  // the single object it wants.
  return (
    <Animated.View style={press.style}>
      <Link href={`/album/${album.id}`} asChild>
        <Pressable
          style={StyleSheet.flatten([styles.row, dimmed && styles.dimmed])}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          onLongPress={() => {
            haptic('light');
            openMenu({ kind: 'album', album });
          }}
        >
          <Cover uri={coverArtUrl(album.coverArt ?? album.id, COVER.thumb)} size={coverSize} />
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1}>
              {albumTitle(album)}
            </Text>
            {line || pinned || explicit || downloaded ? (
              <View style={styles.subLine}>
                {downloaded ? <Icon name="arrow-down-circle" size={13} color={accent} /> : null}
                {pinned ? (
                  <Icon name="pin" size={13} color={accent} />
                ) : null}
                <ExplicitBadge status={album.explicitStatus} />
                <DownloadSub groupKey={`album:${album.id}`} style={styles.sub}>
                  {line ? (
                    <Text style={styles.sub} numberOfLines={1}>
                      {line}
                    </Text>
                  ) : null}
                </DownloadSub>
              </View>
            ) : null}
          </View>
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
  dimmed: { opacity: DIM_OPACITY },
}));
