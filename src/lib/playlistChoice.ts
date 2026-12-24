/** What the "Add to a playlist" sheet lists, and in which order. */
import { matches } from './librarySort';

/** Up to this many fit on screen at once, and need neither a search nor recents. */
const FEW = 6;
const RECENTS = 3;

export function playlistChoice<T extends { id: string; name: string }>(
  playlists: T[],
  recentIds: string[],
  query: string,
): { searchable: boolean; recent: T[]; rest: T[] } {
  const searchable = playlists.length > FEW;
  if (!searchable) return { searchable, recent: [], rest: playlists };
  if (query.trim()) {
    return { searchable, recent: [], rest: playlists.filter((p) => matches(query, p.name)) };
  }
  const byId = new Map(playlists.map((p) => [p.id, p]));
  const recent = recentIds.flatMap((id) => byId.get(id) ?? []).slice(0, RECENTS);
  const up = new Set(recent.map((p) => p.id));
  return { searchable, recent, rest: playlists.filter((p) => !up.has(p.id)) };
}
