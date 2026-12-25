/** A playlist folder's picture: a crate with the covers of its first two. */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { COVER, coverArtUrl, type Playlist } from '@/api/data';
import { art } from '@/lib/artPalette';
import { hashText } from '@/lib/hashText';
import { usePlaylistFolders } from '@/store/playlistFolders';
import { Cover, useCoverRadius } from './Cover';

const CRATE = require('../../assets/images/placeholders/crate.webp');
const WALLS = [art.forest, art.plum, art.wine, art.navy, art.olive, art.lagoon];

export function FolderArt({ id, playlists, size }: { id: string; playlists: Playlist[]; size: number }) {
  const corner = useCoverRadius(size);
  const order = usePlaylistFolders((s) => s.folders.find((f) => f.id === id)?.playlists);
  const place = (p: Playlist) => order?.indexOf(p.id) ?? 0;
  // The ones with a picture first: a crate of blanks says nothing. Then as they
  // were put in, whatever way the screen sorts them: one folder, one picture.
  const [front, back] = [...playlists].sort(
    (a, b) => Number(!!b.coverArt) - Number(!!a.coverArt) || place(a) - place(b),
  );
  const record = (p: Playlist, side: number, left: number, top: number, turn: string) => (
    <View style={{ position: 'absolute', left: left * size, top: top * size, transform: [{ rotate: turn }] }}>
      <Cover
        uri={coverArtUrl(p.coverArt ?? p.id, size > 100 ? COVER.card : COVER.thumb)}
        size={side * size}
        style={{ borderRadius: 0, borderWidth: 0 }}
      />
    </View>
  );
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: corner,
        overflow: 'hidden',
        backgroundColor: WALLS[hashText(id) % WALLS.length],
      }}
    >
      {back ? record(back, 0.53, 0.29, 0.09, '5deg') : null}
      {front ? record(front, 0.56, 0.16, 0.19, '-4deg') : null}
      <Image source={CRATE} style={StyleSheet.absoluteFill} contentFit="cover" />
    </View>
  );
}
