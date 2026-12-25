/** A playlist folder's picture: a folder with the covers of its first three sticking out. */
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { COVER, coverArtUrl, type Playlist } from '@/api/data';
import { folderColors } from '@/lib/folderColors';
import { usePlaylistFolders } from '@/store/playlistFolders';
import { Cover } from './Cover';

/** The back with its tab, in white: each folder tints it. */
const BACK = require('../../assets/images/placeholders/folder.webp');

export function FolderArt({ id, playlists, size }: { id: string; playlists: Playlist[]; size: number }) {
  const order = usePlaylistFolders((s) => s.folders.find((f) => f.id === id)?.playlists);
  const place = (p: Playlist) => order?.indexOf(p.id) ?? 0;
  // The ones with a picture first: a folder of blanks says nothing. Then as they
  // were put in, whatever way the screen sorts them: one folder, one picture.
  const [first, second, third] = [...playlists].sort(
    (a, b) => Number(!!b.coverArt) - Number(!!a.coverArt) || place(a) - place(b),
  );
  const { front, back, sleeves } = folderColors(id);
  const u = size / 100;
  const at = (left: number, top: number, width: number, height: number) => ({
    position: 'absolute' as const,
    left: left * u,
    top: top * u,
    width: width * u,
    height: height * u,
  });
  // With fewer than three, a plain sleeve takes the place: no half-empty folder.
  const cover = (p: Playlist | undefined, sleeve: string, side: number, left: number, top: number, turn: string) => (
    <View
      style={[
        at(left, top, side, side),
        { transform: [{ rotate: turn }], borderRadius: 2.5 * u, backgroundColor: sleeve },
      ]}
    >
      {p ? (
        <Cover
          uri={coverArtUrl(p.coverArt ?? p.id, size > 100 ? COVER.card : COVER.thumb)}
          size={side * u}
          style={{ borderRadius: 2.5 * u, borderWidth: 0 }}
        />
      ) : null}
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      <Image source={BACK} style={StyleSheet.absoluteFill} contentFit="fill" tintColor={back} />
      {cover(second, sleeves[0], 40, 8, 17, '-7deg')}
      {cover(third, sleeves[1], 40, 52, 17, '7deg')}
      {first ? cover(first, sleeves[0], 46, 27, 9, '-2deg') : null}
      {/* The front's shadow on what is inside. */}
      <View style={[at(4, 44, 92, 8), styles.shade]} />
      <View
        style={[
          at(4, 48, 92, 45),
          {
            backgroundColor: front,
            borderTopLeftRadius: 5 * u,
            borderTopRightRadius: 5 * u,
            borderBottomLeftRadius: 7 * u,
            borderBottomRightRadius: 7 * u,
          },
        ]}
      />
      <View style={[at(40, 68, 20, 5), { borderRadius: 2.5 * u, backgroundColor: back }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  shade: { backgroundColor: '#000', opacity: 0.22 },
});
