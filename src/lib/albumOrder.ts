import type { Song } from '@/api/subsonic';

type Placed = Pick<Song, 'albumId' | 'track' | 'discNumber'>;

/** Is `next` the track that comes right after `song` on the same record? */
export function followsOnAlbum(song: Placed, next: Placed): boolean {
  if (!song.albumId || song.albumId !== next.albumId || !song.track || !next.track) return false;
  const disc = song.discNumber ?? 1;
  const nextDisc = next.discNumber ?? 1;
  if (nextDisc === disc) return next.track === song.track + 1;
  return nextDisc === disc + 1 && next.track === 1;
}
