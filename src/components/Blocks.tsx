/**
 * The blocks a theme lays a screen out with (`theme/layout`, docs/THEMES.md):
 * Home when the theme brings one, and the screens of its own.
 */
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Fragment, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  getAlbumList,
  getAlbumsByGenre,
  getArtists,
  getPlaylist,
  getPlaylists,
  getRandomSongs,
  getSongList,
  getSongsByGenre,
  getStarred,
  type Album,
  type Artist,
  type Playlist,
  type Song,
} from '@/api/data';
import { AlbumCard } from '@/components/AlbumCard';
import { AlbumRow } from '@/components/AlbumRow';
import { ArtistCard } from '@/components/ArtistCard';
import { ArtistRow } from '@/components/ArtistRow';
import { HomeChips, HomeShelf, QuickGrid, SongListCarousel, styles as home, useShelfCard } from '@/components/HomeShelves';
import Icon from '@/components/Icon';
import { PlaylistCard } from '@/components/PlaylistCard';
import { PlaylistRow } from '@/components/PlaylistRow';
import { TrackRow } from '@/components/TrackRow';
import { useScreenSize } from '@/hooks/useScreenSize';
import { songsLabel, useT } from '@/i18n';
import { listPerf } from '@/lib/listPerf';
import { playShuffle } from '@/lib/playShuffle';
import { hrefOf, iconOf, labelOf } from '@/lib/themeTabs';
import { useAuthStore } from '@/store/auth';
import { usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { cardEdge, colors, fontSize, lineHeight, look, radius, spacing, themed } from '@/theme';
import type { Block, GoTo } from '@/theme/layout';

type AlbumsBlock = Extract<Block, { type: 'albums' }>;
type SongsBlock = Extract<Block, { type: 'songs' }>;
type ArtistsBlock = Extract<Block, { type: 'artists' }>;
type PlaylistsBlock = Extract<Block, { type: 'playlists' }>;

const useCanFetch = () => useAuthStore((s) => !!s.auth || s.offline);

function Heading({ title }: { title?: string }) {
  return title ? <Text style={home.sectionTitle}>{title}</Text> : null;
}

/** The same things as a shelf, a grid or a list. */
function Shaped<T extends { id: string }>({
  block,
  items,
  card,
  row,
}: {
  block: { title?: string; shape: 'row' | 'grid' | 'list'; columns: number };
  items: T[] | undefined;
  card: (item: T, width: number) => React.ReactElement;
  row: (item: T, index: number) => React.ReactElement;
}) {
  const shelfCard = useShelfCard();
  const { width } = useScreenSize();
  if (!items || items.length === 0) return null;
  // Rounded down, or the last of a row goes to the next one.
  const cell = Math.floor((width - spacing.lg * 2 - spacing.md * (block.columns - 1)) / block.columns);
  return (
    <View style={home.section}>
      <Heading title={block.title} />
      {block.shape === 'row' ? (
        <FlatList
          {...listPerf}
          horizontal
          data={items}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={home.rowContent}
          renderItem={({ item }) => card(item, shelfCard)}
        />
      ) : block.shape === 'grid' ? (
        <View style={styles.grid}>
          {items.map((item) => (
            <Fragment key={item.id}>{card(item, cell)}</Fragment>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item, i) => (
            <Fragment key={item.id}>{row(item, i)}</Fragment>
          ))}
        </View>
      )}
    </View>
  );
}

function useStarred(on: boolean) {
  const canFetch = useCanFetch();
  return useQuery({ queryKey: ['starred'], queryFn: () => getStarred(), enabled: canFetch && on }).data;
}

function Albums({ block }: { block: AlbumsBlock }) {
  const { from, genre, count } = block;
  const canFetch = useCanFetch();
  const starred = useStarred(from === 'favorites');
  const { data } = useQuery({
    queryKey: ['albumList', 'block', from, genre ?? '', count],
    queryFn: () =>
      from === 'genre' ? getAlbumsByGenre(genre!, count) : getAlbumList(from as Exclude<typeof from, 'genre' | 'favorites'>, count),
    enabled: canFetch && from !== 'favorites',
  });
  return (
    <Shaped<Album>
      block={block}
      items={from === 'favorites' ? starred?.albums.slice(0, count) : data}
      card={(album, width) => <AlbumCard album={album} width={width} />}
      row={(album) => <AlbumRow album={album} />}
    />
  );
}

function Songs({ block }: { block: SongsBlock }) {
  const { from, genre, playlist, count } = block;
  const t = useT();
  const canFetch = useCanFetch();
  const starred = useStarred(from === 'favorites');
  const playing = usePlayerStore((s) => s.queue[s.index]?.id);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const showArtwork = useSettings((s) => s.showListArtwork);
  const { data } = useQuery({
    queryKey: ['browseSongs', 'block', from, genre ?? playlist ?? '', count],
    queryFn: async () => {
      if (from === 'genre') return getSongsByGenre(genre!, count);
      if (from === 'random') return getRandomSongs(count);
      if (from === 'playlist') {
        // By name: a theme somebody shares cannot know the ids of your server.
        const own = (await getPlaylists()).find((p) => p.name.toLowerCase() === playlist!.toLowerCase());
        return own ? (await getPlaylist(own.id)).songs.slice(0, count) : [];
      }
      return getSongList(from as 'recent' | 'frequent', count);
    },
    enabled: canFetch && from !== 'favorites',
  });
  const songs = from === 'favorites' ? starred?.songs.slice(0, count) : data;
  if (!songs || songs.length === 0) return null;
  const title = block.title ?? t('Songs');
  if (block.shape === 'row') {
    return (
      <View style={home.section}>
        <Heading title={block.title} />
        <SongListCarousel songs={songs} currentId={playing} title={title} />
      </View>
    );
  }
  const row = (song: Song, i: number) => (
    <TrackRow
      song={song}
      position={i + 1}
      isCurrent={song.id === playing}
      showArtwork={showArtwork}
      onPress={() => void playQueue(songs, i, title)}
    />
  );
  // Songs have no cards: a grid of them is the list.
  return <Shaped<Song> block={{ ...block, shape: 'list' }} items={songs} card={(s) => row(s, 0)} row={row} />;
}

function Artists({ block, reshuffleKey }: { block: ArtistsBlock; reshuffleKey: number }) {
  const { from, count } = block;
  const canFetch = useCanFetch();
  const starred = useStarred(from === 'favorites');
  const { data } = useQuery({ queryKey: ['artists'], queryFn: () => getArtists(), enabled: canFetch && from !== 'favorites' });
  const items = useMemo(() => {
    if (from === 'favorites') return starred?.artists.slice(0, count);
    if (from === 'all' || !data) return data?.slice(0, count);
    const dealt = [...data];
    for (let i = dealt.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dealt[i], dealt[j]] = [dealt[j], dealt[i]];
    }
    return dealt.slice(0, count);
    // A pull brings others.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, count, data, starred, reshuffleKey]);
  return (
    <Shaped<Artist>
      block={block}
      items={items}
      card={(artist, width) => <ArtistCard artist={artist} width={width} />}
      row={(artist) => <ArtistRow artist={artist} />}
    />
  );
}

function Playlists({ block }: { block: PlaylistsBlock }) {
  const lang = useSettings((s) => s.language);
  const canFetch = useCanFetch();
  const { data } = useQuery({ queryKey: ['playlists'], queryFn: () => getPlaylists(), enabled: canFetch });
  return (
    <Shaped<Playlist>
      block={block}
      items={data?.slice(0, block.count)}
      card={(playlist, width) => <PlaylistCard playlist={playlist} width={width} />}
      row={(playlist) => <PlaylistRow playlist={playlist} sub={songsLabel(playlist.songCount ?? 0, lang)} />}
    />
  );
}

/** Goes where a button of a theme says. */
function open(item: GoTo): void {
  if (item.to === 'shuffle') void playShuffle();
  else router.navigate(hrefOf(item.to));
}

function Buttons({ items, columns }: { items: GoTo[]; columns: number }) {
  const t = useT();
  const { width } = useScreenSize();
  const cell = Math.floor((width - spacing.lg * 2 - spacing.sm * (columns - 1)) / columns);
  return (
    <View style={[home.section, styles.buttons]}>
      {items.map((item, i) => (
        <Pressable
          key={`${item.to}${i}`}
          accessibilityRole="button"
          onPress={() => open(item)}
          style={[styles.button, { width: cell }, columns > 2 && styles.buttonTall]}
        >
          <Icon name={iconOf(item)} size={22} color={colors.accent} />
          <Text style={[styles.buttonText, columns > 2 && styles.buttonTextTall]} numberOfLines={1}>
            {labelOf(item, t)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Blocks({ blocks, reshuffleKey }: { blocks: Block[]; reshuffleKey: number }) {
  const offline = useAuthStore((s) => s.offline);
  const draw = (b: Block) => {
    switch (b.type) {
      case 'shelf':
        if (b.name === 'quickGrid') return <QuickGrid />;
        if (b.name === 'chips') return <HomeChips offline={offline} />;
        return <HomeShelf name={b.name} title={b.title} reshuffleKey={reshuffleKey} />;
      case 'albums':
        return <Albums block={b} />;
      case 'songs':
        return <Songs block={b} />;
      case 'artists':
        return <Artists block={b} reshuffleKey={reshuffleKey} />;
      case 'playlists':
        return <Playlists block={b} />;
      case 'text':
        return <Text style={[styles.text, styles[b.size], { textAlign: b.align }]}>{b.text}</Text>;
      case 'buttons':
        return <Buttons items={b.items} columns={b.columns} />;
      case 'line':
        return <View style={styles.line} />;
      case 'space':
        return <View style={{ height: b.size }} />;
    }
  };
  return (
    <>
      {blocks.map((b, i) => (
        <Fragment key={i}>{draw(b)}</Fragment>
      ))}
    </>
  );
}

const styles = themed((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingHorizontal: spacing.lg },
  list: { paddingHorizontal: spacing.lg },
  text: { color: colors.text, paddingHorizontal: spacing.lg, marginBottom: spacing.lg },
  small: { fontSize: fontSize.sm, lineHeight: lineHeight.sm, color: colors.textSecondary },
  medium: { fontSize: fontSize.md },
  large: { fontSize: fontSize.xl, fontWeight: '500' },
  // The step of the scale as soon as a theme sets its letters, to follow it.
  huge: { fontSize: look().advanced.text ? fontSize.xxl : 40, fontWeight: '600' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    ...cardEdge(),
  },
  buttonTall: { flexDirection: 'column', gap: spacing.xs },
  buttonText: { flex: 1, color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  buttonTextTall: { flex: 0, fontSize: fontSize.xs },
  line: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
}));
