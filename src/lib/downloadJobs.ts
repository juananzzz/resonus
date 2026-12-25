/**
 * The downloads asked for and not finished: what each one is, and the songs it
 * still owes. Pure half of `store/downloadJobs`, which keeps them on disk.
 */
import type { Album, Playlist, Song } from '@/api/subsonic';

export interface EpisodeRef {
  id: string;
  url?: string;
  channelId: string;
  title?: string;
}

export interface DownloadJob {
  /** The group's key in `useDownloads.active`. */
  key: string;
  /** What to call it. Without one (favorites, a loose batch) the screen says it. */
  title?: string;
  /** Cover id for `coverArtUrl`. */
  cover?: string;
  /** What was missing when it started; those that failed, once it has ended. */
  songs: Song[];
  albums: Album[];
  /** Songs in the whole list, those already here included: what it counts over. */
  total?: number;
  /** A playlist's own entry in the local profile, written when it ends. */
  playlist?: { id: string; name: string; comment?: string; songIds: string[] };
  /** Podcast episodes, instead of songs. */
  episodes?: EpisodeRef[];
  /** Asked for by the app itself, which never spends mobile data on it. */
  wifiOnly?: boolean;
  /** It ended and these would not come. Without it, it was cut short. */
  failed?: boolean;
}

export type DownloadJobs = Record<string, DownloadJob>;

/**
 * What a list still has to download, and its count: over the whole list, each
 * item once, so one with 102 of 120 already here starts at 102. `whole` is that
 * list's size when `items` is only the rest of it, in a download taken up again.
 */
export function planDownload<T extends { id: string }>(
  items: T[],
  /** null for one that is not downloaded at all, such as a radio. */
  isHere: (item: T) => boolean | null,
  whole = 0,
): { pending: T[]; done: number; total: number } {
  const seen = new Set<string>();
  const pending: T[] = [];
  let here = 0;
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const is = isHere(item);
    if (is) here++;
    else if (is === false) pending.push(item);
  }
  const total = Math.max(whole, here + pending.length);
  return { pending, done: total - pending.length, total };
}

/** What a download still owes, or null when that is nothing. */
export function jobAfter(
  job: DownloadJob,
  end: { stopped: boolean; cutShort: boolean; failed: ReadonlySet<string> },
): DownloadJob | null {
  if (end.stopped) return null;
  // Its songs already here are skipped when it starts again.
  if (end.cutShort) return { ...job, failed: undefined };
  if (end.failed.size === 0) return null;
  const songs = job.songs.filter((s) => end.failed.has(s.id));
  const albumIds = new Set(songs.map((s) => s.albumId));
  return {
    ...job,
    songs,
    albums: job.albums.filter((a) => albumIds.has(a.id)),
    episodes: job.episodes?.filter((e) => end.failed.has(e.id)),
    failed: true,
  };
}

/** Reads what was saved, dropping anything that is not a download. */
export function parseJobs(raw: string): DownloadJobs {
  const out: DownloadJobs = {};
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return out; // cut short while being written
  }
  if (!Array.isArray(saved)) return out;
  for (const j of saved as Partial<DownloadJob>[]) {
    if (!j || typeof j.key !== 'string' || !Array.isArray(j.songs)) continue;
    if (j.songs.length === 0 && !j.episodes?.length) continue;
    out[j.key] = { ...j, key: j.key, songs: j.songs, albums: j.albums ?? [] };
  }
  return out;
}
