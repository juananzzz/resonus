/** The songs of a playlist folder, asked for a few playlists at a time. */
import { getPlaylist, type Playlist, type Song } from '@/api/data';
import { queryClient } from '@/lib/query';

const AT_ONCE = 4;

export interface FolderPart {
  playlist: Playlist;
  songs: Song[];
}

/** One list that does not answer leaves the rest; none answering throws. */
export async function folderParts(playlists: Playlist[]): Promise<FolderPart[]> {
  const parts: FolderPart[] = [];
  for (let i = 0; i < playlists.length; i += AT_ONCE) {
    const some = playlists.slice(i, i + AT_ONCE);
    const got = await Promise.allSettled(
      some.map((p) => queryClient.fetchQuery({ queryKey: ['playlist', p.id], queryFn: () => getPlaylist(p.id) })),
    );
    got.forEach((r, n) => {
      if (r.status === 'fulfilled') parts.push({ playlist: some[n], songs: r.value.songs });
    });
  }
  if (playlists.length > 0 && parts.length === 0) throw new Error('no playlist answered');
  return parts;
}

/** All of it as one list: a song in two of them comes once. */
export function songsOf(parts: FolderPart[]): Song[] {
  const songs = new Map<string, Song>();
  for (const s of parts.flatMap((p) => p.songs)) if (!songs.has(s.id)) songs.set(s.id, s);
  return [...songs.values()];
}
