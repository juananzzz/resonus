/** The songs of several albums, in the albums' order. */
import { getAlbum, type Album, type Song } from '@/api/data';
import { pooled } from '@/lib/pooled';
import { queryClient } from '@/lib/query';

const AT_ONCE = 5;

/**
 * Through the cache the album screens fill. `missed` counts the albums that did
 * not answer: a gap for playing, not for downloading. None answering throws.
 */
export async function songsOfAlbums(albums: Album[]): Promise<{ songs: Song[]; missed: number }> {
  const got = await pooled(albums, AT_ONCE, (al) =>
    queryClient.fetchQuery({ queryKey: ['album', al.id], queryFn: () => getAlbum(al.id) }),
  );
  const songs: Song[] = [];
  let missed = 0;
  for (const r of got) {
    if (r.status === 'fulfilled') for (const s of r.value.songs) songs.push(s);
    else missed++;
  }
  if (albums.length > 0 && missed === albums.length) throw new Error('no album answered');
  return { songs, missed };
}
