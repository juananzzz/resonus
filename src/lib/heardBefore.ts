/** Which songs belong to a year, for its Wrapped. */
import type { Song } from '@/api/subsonic';

export function stamp(value?: string): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

/**
 * Whether a song last played at `at` was heard before the year ended. In
 * January last year's favorites are being played again, and only the last play
 * has a date: those stay in, unless the song is newer than the year or has
 * been played just the once.
 */
export function heardBefore(song: Pick<Song, 'created' | 'playCount'>, at: number, to: number): boolean {
  if (at < to) return true;
  const added = stamp(song.created);
  return (song.playCount ?? 0) > 1 && (added == null || added < to);
}
